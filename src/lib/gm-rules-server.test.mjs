// Run: node --test src/lib/gm-rules-server.test.mjs
// The AI Manager's standing rules against a stand-in for the database, with the clock held still, the AI and the sending replaced: a
// rule runs once at its time, tells the owner only, and is scheduled again. The real database's reading of the questions is seen only
// after migration 0138 has run.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const RealDate = Date; let NOW = 0;
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
const at = (day, hm) => RealDate.parse(`${day}T${hm}:00+05:30`), iso = (ms) => new RealDate(ms).toISOString();
let db, migrated = true, seq = 0;
const reset = () => { db = { mgr_rules: [], mgr_talk: [], mgr_settings: [], gm_settings: [] }; };
const holds = (v, expr) => { const [op, ...rest] = expr.split("."), arg = rest.join("."); if (op === "is") return arg === "null" ? v == null : v === (arg === "true"); if (v == null) return false; if (op === "eq") return String(v) === arg; if (op === "in") return arg.replace(/^\(|\)$/g, "").split(",").includes(String(v)); if (op === "lte") return RealDate.parse(v) <= RealDate.parse(arg); if (op === "lt") return RealDate.parse(v) < RealDate.parse(arg); throw new Error(op); };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), t = u.pathname.split("/").pop(), method = init.method ?? "GET", rep = String(init.headers?.Prefer ?? "").includes("representation");
  const answer = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status });
  if (!db[t] || (!migrated && t === "mgr_rules")) return answer(404, { code: "PGRST205" });
  const f = [...u.searchParams].filter(([k]) => !["select", "order", "limit"].includes(k)), hit = db[t].filter((r) => f.every(([k, e]) => holds(r[k], e)));
  if (method === "GET") return answer(200, hit);
  const body = init.body ? JSON.parse(init.body) : null;
  if (method === "POST") { const made = (Array.isArray(body) ? body : [body]).map((b) => ({ id: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, created_at: iso(NOW), ...(t === "mgr_rules" ? { paused: false, last_at: null, last_text: "", last_ok: null } : {}), ...b })); db[t].push(...made); return answer(201, rep ? made : null); }
  if (method === "PATCH") { for (const r of hit) Object.assign(r, body); return answer(200, rep ? hit : null); }
  if (method === "DELETE") { db[t] = db[t].filter((r) => !hit.includes(r)); return answer(200, rep ? hit : null); }
};
const S = await createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } }).import("./gm-rules-server.ts");
let n = 0;
function world({ speak = "less" } = {}) {
  reset(); migrated = true; S.forgetRules();
  const owner = `aaaaaaaa-aaaa-4aaa-8aaa-${String(++n).padStart(12, "0")}`, wa = [], push = [], asked = [];
  db.mgr_settings.push({ owner_id: owner, owner_phone: "+919999900001", line_phone: "", lang: "hi", morning_hour: 9 });
  db.gm_settings.push({ owner_id: owner, limits: { speak, mgr_name: "Meera" } });
  const out = { whatsapp: async (o, t) => { wa.push(t); return true; }, push: async (o, type, x) => { push.push(x); } };
  const w = { owner, wa, push, asked, out, text: "शर्मा जी: ₹500", answer: async (id, r) => { asked.push(r.ask); if (w.text === null) throw new Error("down"); return { text: w.text, ok: true }; } };
  w.run = (day, hm) => { NOW = at(day, hm); return S.rulesDue(NOW, out, w.answer); };
  return w;
}
const MON = { title: "उधार की list", ask: "किससे पैसे लेने हैं?", repeat: "weekly", days: [1], times: ["09:00"] };

test("said once: it runs every Monday at nine, once, and tells the owner", async () => {
  const w = world(); NOW = at("2026-12-27", "10:00");
  const { rule } = await S.addRule(w.owner, MON, true);
  assert.equal(rule.next_at, iso(at("2026-12-28", "09:00"))); assert.equal("owner_id" in rule, false);
  assert.deepEqual(await w.run("2026-12-28", "08:59"), { due: 0, ran: 0, late: 0 });
  assert.deepEqual(await w.run("2026-12-28", "09:00"), { due: 1, ran: 1, late: 0 });
  assert.deepEqual(await w.run("2026-12-28", "09:01"), { due: 0, ran: 0, late: 0 });
  assert.deepEqual(w.wa, ["📌 *उधार की list*\nशर्मा जी: ₹500\n\n— Meera"]);
  assert.equal(w.push[0].path, "/poster/manager/desk?rules=1"); assert.equal(w.push[0].body, "शर्मा जी: ₹500");
  const r = (await S.rulesOf(w.owner))[0];
  assert.deepEqual([r.last_text, r.last_ok, r.next_at], ["शर्मा जी: ₹500", true, iso(at("2027-01-04", "09:00"))]);
  assert.equal(db.mgr_talk[0].text, "[उधार की list] शर्मा जी: ₹500");
});
test("two passes at once tell it once; the AI down: the owner is told so; three hours late: left out", async () => {
  const w = world(); NOW = at("2026-12-27", "10:00"); await S.addRule(w.owner, MON, true);
  await Promise.all([w.run("2026-12-28", "09:00"), w.run("2026-12-28", "09:00")]);
  assert.equal(w.wa.length, 1);
  w.text = null; await w.run("2027-01-04", "09:00");
  assert.match(w.wa[1], /जवाब तैयार नहीं हो पाया/); assert.equal((await S.rulesOf(w.owner))[0].last_ok, false);
  assert.deepEqual(await w.run("2027-01-11", "12:00"), { due: 1, ran: 0, late: 1 }); assert.equal(w.wa.length, 2);
  assert.equal((await S.rulesOf(w.owner))[0].next_at, iso(at("2027-01-18", "09:00")));
});
test("speaking off: prepared for the screen, nothing is sent", async () => {
  const w = world({ speak: "off" }); NOW = at("2026-12-27", "10:00"); await S.addRule(w.owner, MON, true);
  await w.run("2026-12-28", "09:00");
  assert.deepEqual([w.wa.length, w.push.length, (await S.rulesOf(w.owner))[0].last_text], [0, 0, "शर्मा जी: ₹500"]);
});
test("pause, start again, change, remove; another account's rule is out of reach", async () => {
  const w = world(); NOW = at("2026-12-27", "10:00"); const { rule } = await S.addRule(w.owner, MON, true);
  assert.equal((await S.pauseRule(w.owner, rule.id, true)).next_at, null);
  assert.equal((await w.run("2026-12-28", "09:00")).due, 0);
  assert.equal((await S.pauseRule(w.owner, rule.id, false)).next_at, iso(at("2027-01-04", "09:00")));
  assert.equal((await S.editRule(w.owner, rule.id, { ...MON, days: [2], times: ["18:00"] })).next_at, iso(at("2026-12-29", "18:00")));
  const other = "bbbbbbbb-aaaa-4aaa-8aaa-000000000001";
  assert.deepEqual([await S.pauseRule(other, rule.id, true), await S.removeRule(other, rule.id), await S.runRuleNow(other, rule.id, w.answer)], [null, false, null]);
  assert.equal((await S.runRuleNow(w.owner, rule.id, w.answer)).last_text, "शर्मा जी: ₹500"); assert.equal(w.wa.length, 0);
  assert.equal(await S.removeRule(w.owner, rule.id), true); assert.deepEqual(await S.rulesOf(w.owner), []);
});
test("before the migration: refused in plain words, nothing runs", async () => {
  const w = world(); migrated = false; S.forgetRules(); NOW = at("2026-12-27", "10:00");
  assert.match((await S.addRule(w.owner, MON, true)).no, /थोड़ी देर बाद/); assert.deepEqual(await S.rulesOf(w.owner), []); assert.deepEqual(await w.run("2026-12-28", "09:00"), { due: 0, ran: 0, late: 0 });
});
