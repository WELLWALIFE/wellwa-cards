// Run: node --test src/lib/partner-server.test.mjs
// The caring partner's server part (src/lib/partner-server.ts) against a stand-in for the database (the same REST questions, answered
// from memory), with the clock held still and the sending caught. It proves the flow: schedule → ring at the minute → answer or nudge
// → missed → the day's words. It cannot prove that the real database understands every question (seen only after migration 0132 has
// run), nor that a message reaches a real phone.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";

/* ---------------- the clock ---------------- */
const RealDate = Date;
let NOW = 0;
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
const at = (day, hm) => RealDate.parse(`${day}T${hm}:00+05:30`);
const iso = (ms) => new RealDate(ms).toISOString();
const DAY = "2026-12-24", NEXT = "2026-12-25";      // Thursday, Friday

/* ---------------- the stand-in database ---------------- */
const TABLES = ["mgr_self", "mgr_self_log", "mgr_settings", "gm_settings", "wa_messages", "mgr_messages"];
let db, migrated = true, seq = 0, asked = [];
const reset = () => { db = Object.fromEntries(TABLES.map((t) => [t, []])); };
reset();
const SELF = () => ({ due_at: null, repeat: "", on_day: null, at_hour: null, done_at: null, done_day: null, reminded_at: null, reminded_day: null, ...(migrated ? { kind: "", times: [], days: [], until_day: null, paused: false, next_at: null, rung_at: null, rung_slot: null, nudged_at: null, sched: 0, replied_at: null } : {}) });
const DEFAULTS = { mgr_self: SELF, mgr_settings: () => ({ owner_phone: "", line_phone: "", lang: "hi", morning_hour: 9, care_am: null, care_mid: null, care_pm: null }) };
const UNIQUE = { mgr_settings: ["owner_id"] };
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const cmp = (v, arg) => (typeof v === "number" ? v - Number(arg) : String(v).includes("T") && String(arg).includes("T") ? RealDate.parse(v) - RealDate.parse(arg) : String(v) < arg ? -1 : String(v) > arg ? 1 : 0);
function holds(v, expr) {
  const [op, ...rest] = expr.split("."), arg = rest.join(".");
  if (op === "not") return v == null ? arg === "is.null" ? false : false : arg === "is.null" ? true : !holds(v, arg);
  if (op === "is") return arg === "null" ? v == null : v === (arg === "true");
  if (v == null) return false;
  if (op === "eq") return String(v) === arg;
  if (op === "neq") return String(v) !== arg;
  if (op === "gt") return cmp(v, arg) > 0;
  if (op === "gte") return cmp(v, arg) >= 0;
  if (op === "lt") return cmp(v, arg) < 0;
  if (op === "lte") return cmp(v, arg) <= 0;
  if (op === "in") return arg.replace(/^\(|\)$/g, "").split(",").includes(String(v));
  throw new Error(`the stand-in does not know "${op}"`);
}
const WORDS = new Set(["select", "order", "limit", "offset", "on_conflict"]);
const NEW_COLS = /next_at|sched|replied_at|rung_|nudged_at|kind|times|paused|care_/;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), table = u.pathname.split("/").pop(), method = init.method ?? "GET", prefer = String(init.headers?.Prefer ?? "");
  const answer = (status, body) => new Response(body === null ? "" : JSON.stringify(body), { status });
  if (!db[table] || (!migrated && table === "mgr_self_log")) return answer(404, { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` });
  // Before the migration: a question that names a new column fails, as the real database's does.
  if (!migrated && NEW_COLS.test(`${u.search} ${method === "GET" ? "" : init.body ?? ""}`)) return answer(400, { code: "42703", message: "column does not exist" });
  const filters = [...u.searchParams].filter(([k]) => !WORDS.has(k));
  // "or=(a,b,and(c,d))": the parts between the outer brackets, each a condition or a group of its own.
  const parts = (e) => { const t = e.slice(1, -1), out = []; let depth = 0, from = 0; for (let i = 0; i <= t.length; i++) { if (t[i] === "(") depth++; else if (t[i] === ")") depth--; else if (i === t.length || (t[i] === "," && !depth)) { out.push(t.slice(from, i)); from = i + 1; } } return out; };
  const part = (r, p) => { const g = /^(and|or)(\(.*\))$/.exec(p); if (g) return g[1] === "or" ? parts(g[2]).some((x) => part(r, x)) : parts(g[2]).every((x) => part(r, x)); const [col, ...x] = p.split("."); return holds(r[col], x.join(".")); };
  const one = (r, k, e) => (k === "or" ? parts(e).some((p) => part(r, p)) : holds(r[k], e));
  asked.push(`${method} ${table}`);
  const rows = () => db[table].filter((r) => filters.every(([k, e]) => one(r, k, e)));
  if (method === "GET") {
    const order = (u.searchParams.get("order") ?? "").split(",").filter(Boolean).map((o) => o.split("."));
    const out = [...rows()].sort((a, b) => { for (const [k, dir] of order) { const c = cmp(a[k] ?? "", String(b[k] ?? "")); if (c) return dir === "desc" ? -c : c; } return 0; });
    const from = Number(u.searchParams.get("offset") ?? 0), n = Number(u.searchParams.get("limit") ?? 1e9);
    return answer(200, out.slice(from, from + n));
  }
  const body = init.body ? JSON.parse(init.body) : null;
  if (method === "POST") {
    const keys = (u.searchParams.get("on_conflict") ?? "").split(",").filter(Boolean), uniq = keys.length ? keys : UNIQUE[table] ?? [], made = [];
    for (const row of Array.isArray(body) ? body : [body]) {
      const old = uniq.length ? db[table].find((r) => uniq.every((k) => r[k] === row[k])) : null;
      if (old && keys.length && prefer.includes("merge-duplicates")) { Object.assign(old, row); made.push(old); continue; }
      if (old && keys.length && prefer.includes("ignore-duplicates")) continue;
      if (old) return answer(409, { message: "duplicate key value violates unique constraint" });
      const fresh = { id: uuid(), created_at: new Date().toISOString(), ...(DEFAULTS[table]?.() ?? {}), ...row };
      db[table].push(fresh); made.push(fresh);
    }
    return answer(201, prefer.includes("return=representation") ? made : null);
  }
  if (method === "PATCH") { const hit = rows(); for (const r of hit) Object.assign(r, body); return answer(200, prefer.includes("return=representation") ? hit : null); }
  if (method === "DELETE") { const hit = new Set(rows()); db[table] = db[table].filter((r) => !hit.has(r)); return answer(204, null); }
  return answer(405, { message: "no" });
};

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./partner-server.ts");

/* ---------------- an owner, and what was sent ---------------- */
let owners = 0;
function world({ speak, phone = "+919999900001", name = "", quiet, morning = 6 } = {}) {
  reset(); migrated = true; S.forgetPartner();
  const owner = `aaaaaaaa-aaaa-4aaa-8aaa-${String(++owners).padStart(12, "0")}`;
  db.mgr_settings.push({ ...DEFAULTS.mgr_settings(), owner_id: owner, owner_phone: phone, morning_hour: morning });
  if (speak || name || quiet) db.gm_settings.push({ owner_id: owner, limits: { ...(speak ? { speak } : {}), mgr_name: name, ...(quiet ?? {}) } });
  const sent = { wa: [], push: [] };
  const out = { whatsapp: async (o, text) => { sent.wa.push(text); return !!o.owner_phone; }, push: async (o, type, n) => { sent.push.push({ type, ...n }); } };
  const add = async (input) => S.addSelf(owner, input, NOW);
  const row = (id) => db.mgr_self.find((r) => r.id === id);
  const logs = () => db.mgr_self_log.map((l) => `${l.day} ${l.slot} ${l.status}`).sort();
  const run = async (day, hm) => { NOW = at(day, hm); return S.ringDue(NOW, out); };
  const says = (text, day, hm) => db.wa_messages.push({ owner_id: owner, phone, direction: "in", kind: "text", text, sent_at: iso(at(day, hm)) });
  return { owner, sent, out, add, row, logs, run, says };
}
const MED = { title: "दवा", kind: "medicine", repeat: "daily", times: ["09:00", "21:00"] };

test("a new reminder is scheduled at once, and rings at its exact minute: WhatsApp and the phone, once", async () => {
  const w = world({ name: "Meera" });
  NOW = at(DAY, "08:00");
  const x = await w.add(MED);
  assert.equal(w.row(x.id).next_at, iso(at(DAY, "09:00")));
  assert.equal(w.row(x.id).sched, 1);
  assert.deepEqual(await w.run(DAY, "08:59"), { ready: true, due: 0, rung: 0, nudged: 0, missed: 0, words: 0 });
  assert.equal((await w.run(DAY, "09:00")).rung, 1);
  assert.equal(w.sent.wa.length, 1);
  assert.match(w.sent.wa[0], /^💊 \*दवा का समय\* · सुबह 9:00[\s\S]*1 हो गया · 2 दस मिनट बाद · 3 आज नहीं\n— Meera$/);
  assert.deepEqual(w.sent.push, [{ type: "customer_alert", title: "💊 दवा का समय · सुबह 9:00", body: "हो जाए तो यहाँ दबा दें।", path: `/poster/manager/desk?ring=${x.id}`, ref: `ring:${x.id}:${DAY} 09:00` }]);
  const r = w.row(x.id);
  assert.deepEqual([r.rung_slot, r.next_at, r.reminded_day], [`${DAY} 09:00`, iso(at(DAY, "21:00")), DAY]);
  assert.equal((await w.run(DAY, "09:01")).rung, 0);                       // the next minute: nothing again
  assert.equal(w.sent.wa.length, 1);
  // The evening ring has its own name, so the phone's "already sent" check never swallows it.
  await S.answerRing(w.owner, w.row(x.id), "done", at(DAY, "09:05"));
  await w.run(DAY, "21:00");
  assert.equal(w.sent.push[1].ref, `ring:${x.id}:${DAY} 21:00`);
});

test("two runs that overlap ring once: the row is claimed with its old time", async () => {
  const w = world();
  NOW = at(DAY, "08:00");
  await w.add(MED);
  NOW = at(DAY, "09:00");
  const both = await Promise.all([S.ringDue(NOW, w.out), S.ringDue(NOW, w.out)]);
  assert.equal(both[0].rung + both[1].rung, 1);
  assert.equal(w.sent.wa.length, 1);
});

test("done, on the screen or by a word: written down, the ring closes, no nudge follows", async () => {
  const w = world({ speak: "normal" });
  NOW = at(DAY, "08:00");
  const x = await w.add(MED);
  await w.run(DAY, "09:00");
  w.says("हो गया", DAY, "09:03");
  await w.run(DAY, "09:04");                                               // the minute pass reads the answer itself
  assert.deepEqual(w.logs(), [`${DAY} 09:00 done`]);
  assert.equal(w.row(x.id).rung_slot, null);
  assert.equal(w.sent.wa.length, 2);
  assert.match(w.sent.wa[1], /शाबाश/);
  // The 15-minute run meets the same message later: it is kept away from the AI, and nothing is said twice.
  const taken = await S.ringReplies(w.owner, db.wa_messages, async (t) => w.sent.wa.push(t), at(DAY, "09:10"));
  assert.deepEqual([...taken], [iso(at(DAY, "09:03"))]);
  assert.equal(w.sent.wa.length, 2);
  assert.equal((await w.run(DAY, "09:20")).nudged, 0);
  assert.equal((await w.run(DAY, "10:40")).missed, 0);
});

test("a longer sentence is never taken as an answer, and an answer with no ring open goes to the AI as before", async () => {
  const w = world();
  NOW = at(DAY, "08:00");
  await w.add(MED);
  const none = await S.ringReplies(w.owner, [{ text: "1", kind: "text", sent_at: iso(at(DAY, "08:30")) }], async () => assert.fail("nothing to answer"), at(DAY, "08:31"));
  assert.equal(none.size, 0);
  await w.run(DAY, "09:00");
  const long = await S.ringReplies(w.owner, [{ text: "haan Nitin ko bolo kal 5 demo kare", kind: "text", sent_at: iso(at(DAY, "09:02")) }], async () => assert.fail("not an answer"), at(DAY, "09:03"));
  assert.equal(long.size, 0);
  assert.deepEqual(w.logs(), []);
});

test("in 10 minutes: the same ring comes again once, and can then be closed", async () => {
  const w = world({ speak: "normal" });
  NOW = at(DAY, "08:00");
  const x = await w.add(MED);
  await w.run(DAY, "09:00");
  w.says("2", DAY, "09:02");
  await w.run(DAY, "09:02");
  assert.match(w.sent.wa[1], /10 मिनट बाद/);
  assert.deepEqual([w.row(x.id).next_at, w.row(x.id).sched, w.row(x.id).rung_slot], [iso(at(DAY, "09:12")), 2, `${DAY} 09:00`]);
  for (const m of ["09:05", "09:11"]) assert.deepEqual([(await w.run(DAY, m)).rung, (await w.run(DAY, m)).nudged], [0, 0], m);
  assert.equal((await w.run(DAY, "09:12")).rung, 1);
  assert.equal(w.sent.push.at(-1).ref, `ring:${x.id}:${DAY} 09:00:09:12`);                     // its own name on the phone
  assert.deepEqual([w.row(x.id).next_at, w.row(x.id).sched, w.row(x.id).rung_slot], [iso(at(DAY, "21:00")), 1, `${DAY} 09:00`]);
  assert.equal(await S.answerRing(w.owner, w.row(x.id), "done", at(DAY, "09:14")), true);
  assert.equal(await S.answerRing(w.owner, { ...w.row(x.id), rung_slot: `${DAY} 09:00` }, "skip", at(DAY, "09:14")), false);   // a second tap from another phone: the first one stands
  assert.deepEqual(w.logs(), [`${DAY} 09:00 done`]);
});

test("no answer: one nudge after 15 minutes with normal, none with less; missed after 90 minutes either way", async () => {
  for (const speak of ["normal", "less"]) {
    const w = world({ speak });
    NOW = at(DAY, "08:00");
    const x = await w.add({ ...MED, times: ["09:00"] });
    await w.run(DAY, "09:00");
    assert.equal((await w.run(DAY, "09:14")).nudged, 0);
    assert.equal((await w.run(DAY, "09:15")).nudged, speak === "normal" ? 1 : 0, speak);
    assert.equal((await w.run(DAY, "09:16")).nudged, 0);
    assert.equal(w.sent.wa.length, speak === "normal" ? 2 : 1, speak);
    if (speak === "normal") assert.equal(w.sent.push[1].ref, `nudge:${x.id}:${DAY} 09:00`);
    assert.equal((await w.run(DAY, "10:29")).missed, 0);
    assert.equal((await w.run(DAY, "10:30")).missed, 1);
    assert.deepEqual(w.logs(), [`${DAY} 09:00 missed`]);
    assert.equal(w.row(x.id).rung_slot, null);
    assert.equal((await w.run(DAY, "10:31")).missed, 0);
  }
});

test("not today: written as skipped, and tomorrow it rings again", async () => {
  const w = world();
  NOW = at(DAY, "08:00");
  const x = await w.add({ ...MED, times: ["09:00"] });
  await w.run(DAY, "09:00");
  w.says("आज नहीं", DAY, "09:01");
  await w.run(DAY, "09:01");
  assert.deepEqual(w.logs(), [`${DAY} 09:00 skip`]);
  assert.equal((await w.run(NEXT, "09:00")).rung, 1);
  assert.equal(w.row(x.id).rung_slot, `${NEXT} 09:00`);
});

test("the server was away: a ring more than half an hour late is not rung, it is written as missed", async () => {
  const w = world();
  NOW = at(DAY, "08:00");
  const x = await w.add(MED);
  const late = await w.run(DAY, "09:31");
  assert.deepEqual([late.rung, late.missed], [0, 1]);
  assert.equal(w.sent.wa.length + w.sent.push.length, 0);
  assert.deepEqual(w.logs(), [`${DAY} 09:00 missed`]);
  assert.equal(w.row(x.id).next_at, iso(at(DAY, "21:00")));
  // Half an hour or less: it still rings.
  const w2 = world();
  NOW = at(DAY, "08:00");
  await w2.add(MED);
  assert.equal((await w2.run(DAY, "09:30")).rung, 1);
});

test("a row from before the migration is taken once: repeating work from its hour, one-time work only if never reminded", async () => {
  const w = world();
  const old = (x) => { const r = { id: uuid(), owner_id: w.owner, created_at: iso(at("2026-12-01", "10:00")), ...SELF(), ...x }; db.mgr_self.push(r); return r; };
  const daily = old({ title: "Cash गिनना", repeat: "daily", at_hour: 20 }), list = old({ title: "सोचना", repeat: "daily" });
  const told = old({ title: "Bank", due_at: iso(at(DAY, "10:00")), reminded_at: iso(at(DAY, "10:05")) }), open = old({ title: "CA को call", due_at: iso(at(DAY, "17:00")) });
  await w.run(DAY, "12:00");
  assert.deepEqual([daily, list, told, open].map((r) => [r.sched, r.next_at]), [[1, iso(at(DAY, "20:00"))], [1, null], [1, null], [1, iso(at(DAY, "17:00"))]]);
  assert.equal((await w.run(DAY, "17:00")).rung, 1);
  assert.match(w.sent.wa[0], /^📝 \*CA को call\* · शाम 5:00/);
  assert.equal(open.next_at, null);                                        // one-time work: once
  await S.answerRing(w.owner, open, "done", at(DAY, "17:02"));
  assert.ok(open.done_at);
  assert.equal((await w.run(DAY, "20:00")).rung, 1);
});

test("how much it speaks: off sends nothing at all, but the ring still stands on the screen", async () => {
  const w = world({ speak: "off" });
  NOW = at(DAY, "08:00");
  const x = await w.add(MED);
  await w.run(DAY, "09:00");
  await w.run(DAY, "09:15");
  assert.equal(w.sent.wa.length + w.sent.push.length, 0);
  assert.equal(w.row(x.id).rung_slot, `${DAY} 09:00`);
  assert.equal((await S.partnerState(w.owner, at(DAY, "09:16"))).ringing[0].id, x.id);
});

test("quiet hours: a ring the owner set inside them still comes; the nudge does not", async () => {
  const w = world({ speak: "normal", quiet: { quiet_from: 21, quiet_to: 8 } });
  NOW = at(DAY, "20:00");
  await w.add({ title: "नींद", kind: "sleep", repeat: "daily", times: ["22:30"] });
  assert.equal((await w.run(DAY, "22:30")).rung, 1);
  assert.equal(w.sent.wa.length, 1);
  assert.equal((await w.run(DAY, "22:45")).nudged, 0);
  assert.equal(w.sent.wa.length, 1);
});

test("no WhatsApp at all: the ring comes as the phone notification only", async () => {
  const w = world({ phone: "" });
  NOW = at(DAY, "08:00");
  await w.add(MED);
  await w.run(DAY, "09:00");
  assert.equal(w.sent.push.length, 1);
});

test("done ahead of time on the screen: that ring stays silent; paused work never rings; an edit reschedules", async () => {
  const w = world();
  NOW = at(DAY, "08:00");
  const x = await w.add(MED), y = await w.add({ title: "पानी", kind: "water", repeat: "daily", times: ["09:00"] });
  assert.equal(await S.answerRing(w.owner, w.row(x.id), "done", at(DAY, "08:50"), { slot: `${DAY} 09:00` }), true);
  assert.equal(await S.pauseSelf(w.owner, y.id, true, NOW), true);
  const r = await w.run(DAY, "09:00");
  assert.deepEqual([r.rung, w.sent.wa.length], [0, 0]);
  assert.equal(w.row(x.id).next_at, iso(at(DAY, "21:00")));
  assert.equal(await S.pauseSelf(w.owner, y.id, false, at(DAY, "09:05")), true);
  assert.equal(w.row(y.id).next_at, iso(at(NEXT, "09:00")));
  await S.editSelf(w.owner, y.id, { title: "पानी", kind: "water", repeat: "daily", times: ["09:30", "15:00"], days: [4] }, at(DAY, "09:06"));
  assert.deepEqual([w.row(y.id).next_at, w.row(y.id).times, w.row(y.id).days], [iso(at(DAY, "09:30")), ["09:30", "15:00"], [4]]);
});

test("the day's words: only with normal or more, once a day, only when something is on today, never in the quiet hours", async () => {
  const w = world({ speak: "normal", name: "Meera", morning: 9 });
  NOW = at(DAY, "07:00");
  const x = await w.add(MED);
  assert.equal((await w.run(DAY, "08:59")).words, 0);
  assert.equal((await w.run(DAY, "09:00")).words, 1);                      // mgr_settings.morning_hour is 9 here; the 09:00 ring goes too
  const am = w.sent.wa.find((t) => t.includes("सुप्रभात"));
  assert.ok(am.includes("💊 सुबह 9:00 · दवा") && am.includes("💊 रात 9:00 · दवा") && am.endsWith("— Meera"));
  assert.equal(w.sent.push.find((p) => p.type === "daily_summary").ref, `care:am:${DAY}`);
  assert.equal((await w.run(DAY, "09:01")).words, 0);
  await S.answerRing(w.owner, w.row(x.id), "done", at(DAY, "09:10"));
  assert.equal((await w.run(DAY, "14:00")).words, 0);                      // mid-day is for "more" only
  assert.equal((await w.run(DAY, "20:00")).words, 1);                      // one hour before the quiet hours (21:00)
  const pm = w.sent.wa.at(-1);
  assert.ok(pm.includes("✅ हो गया: दवा") && pm.includes("🕘 अभी बाकी: दवा") && pm.includes("कल सबसे पहले: 💊 सुबह 9:00 · दवा"));
  assert.equal((await w.run(DAY, "20:05")).words, 0);
  assert.deepEqual([db.mgr_settings[0].care_am, db.mgr_settings[0].care_pm, db.mgr_settings[0].care_mid], [DAY, DAY, null]);

  const less = world({ speak: "less" });
  NOW = at(DAY, "07:00");
  await less.add(MED);
  assert.equal((await less.run(DAY, "09:00")).words + (await less.run(DAY, "20:00")).words, 0);

  const more = world({ speak: "more" });
  NOW = at(DAY, "07:00");
  await more.add(MED);
  assert.equal((await more.run(DAY, "14:03")).words, 1);
  assert.match(more.sent.wa.at(-1), /आधा दिन निकल गया/);

  const empty = world({ speak: "normal" });
  NOW = at(DAY, "07:00");
  await empty.add({ title: "Sunday का काम", repeat: "daily", days: [0], times: ["10:00"] });
  assert.equal((await empty.run(DAY, "09:00")).words, 0);                  // Thursday: nothing of theirs today
});

test("the screen's state: reminders with their next ring, today in order, the ring that waits, the week, its name", async () => {
  const w = world({ speak: "normal", name: "Meera" });
  NOW = at(DAY, "08:00");
  const x = await w.add(MED);
  await w.add({ title: "बैंक में cash", due: "" });
  await w.run(DAY, "09:00");
  const st = await S.partnerState(w.owner, at(DAY, "09:01"));
  assert.deepEqual([st.ready, st.name, st.speak, st.has_phone], [true, "Meera", "normal", true]);
  assert.deepEqual(st.today.map((s) => `${s.hm || "-"} ${s.title} ${s.state}`), ["09:00 दवा ringing", "21:00 दवा waiting", "- बैंक में cash waiting"]);
  assert.deepEqual([st.ringing.length, st.ringing[0].id, st.ringing[0].hm], [1, x.id, "09:00"]);
  assert.equal(st.items.find((i) => i.id === x.id).next_at, iso(at(DAY, "21:00")));
  assert.equal(st.week.length, 1);
  assert.equal(st.week[0].marks.at(-1).mark, "none");
});

test("before migration 0132: nothing is run, the old row is saved the old way, the state is the old list", async () => {
  const w = world();
  migrated = false; S.forgetPartner();
  assert.deepEqual(await w.run(DAY, "09:00"), { ready: false, due: 0, rung: 0, nudged: 0, missed: 0, words: 0 });
  const x = await w.add({ title: "दवा", kind: "medicine", repeat: "daily", times: ["09:30", "21:00"] });
  assert.deepEqual(db.mgr_self[0], { id: x.id, created_at: x.created_at, ...SELF(), owner_id: w.owner, title: "दवा", repeat: "daily", at_hour: 9 });
  assert.equal(await S.scheduleSelf(x), false);
  const st = await S.partnerState(w.owner, at(DAY, "09:01"));
  assert.deepEqual([st.ready, st.week.length, st.today.length, st.today[0].hm, st.items[0].next_at], [false, 0, 1, "09:00", null]);
  const none = await S.ringReplies(w.owner, [{ text: "1", kind: "text", sent_at: iso(at(DAY, "09:02")) }], async () => assert.fail("no"), at(DAY, "09:03"));
  assert.equal(none.size, 0);
});

test("a minute with nothing due asks the database one question; a ring still comes at its minute, and its answer is waited for", async () => {
  const w = world({ name: "Meera" });
  NOW = at(DAY, "08:20");
  await w.add(MED);
  await S.ringDue(at(DAY, "08:30"), w.out);                    // the first look also asks whether the tables are there
  asked = [];
  for (const hm of ["08:31", "08:45", "08:59"]) await w.run(DAY, hm);
  assert.deepEqual(asked, ["GET mgr_self", "GET mgr_self", "GET mgr_self"]);
  assert.equal((await w.run(DAY, "09:00")).rung, 1);
  asked = [];
  await w.run(DAY, "09:20");                                   // the ring waits for its answer: the whole pass runs
  assert.ok(asked.length > 3, asked.join(" "));
});

test("the first question gets no answer: the whole pass runs, and the ring is not lost", async () => {
  const w = world({ name: "Meera" });
  NOW = at(DAY, "08:20");
  await w.add(MED);
  const real = globalThis.fetch; let refused = 0;
  globalThis.fetch = async (url, init) => (String(url).includes("mgr_self?or=(sched") ? (refused += 1, new Response("{}", { status: 500 })) : real(url, init));
  try { assert.equal((await w.run(DAY, "09:00")).rung, 1); } finally { globalThis.fetch = real; }
  assert.equal(refused, 1);
});
