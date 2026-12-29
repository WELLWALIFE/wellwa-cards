// Udhaar collection (lib/udhaar.ts, lib/udhaar-server.ts, api/mobile/collect, api/cron/udhaar): the day's list and why each one is on
// it, the reminder in the customer's tone, the per-customer automatic schedule (off until switched on, every N days, at most max_n, back
// to 0 when paid), and the owner's push at the hour they picked. Against the database in memory. Run: node --test src/lib/udhaar.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { uid } from "./books-sample.mjs";

const TODAY = "2026-12-29", NOW = Date.parse(`${TODAY}T05:30:00Z`); mock.timers.enable({ apis: ["Date"], now: NOW });   // 11:00 IST
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon"; process.env.WA_BRIDGE_URL = "http://manager.test"; process.env.CRON_KEY = "k";
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const [M, U, COLLECT, CRON] = await Promise.all([jiti.import("./mobile.ts"), jiti.import("./udhaar.ts"), jiti.import("../app/api/mobile/collect/route.ts"), jiti.import("../app/api/cron/udhaar/route.ts")]);
const OWNER = uid(1, 9), A = "+919876543210", B = "+919812345678", C = "+919700000001";
const bill = (n, phone, name, paise, daysAgo, extra = {}) => ({ id: uid(100 + n, 9), owner_id: OWNER, kind: "sale", number: n, fin_year: "2026-27", code: `MB/2026-27/${n}`, status: "open", customer_name: name, customer_phone: phone, lines: [], payments: [], total_paise: paise, balance_paise: paise, gst_paise: 0, profit_paise: 0, gst_on: false, notes: "", token: `t${n}00000000000000`, created_at: new Date(NOW - daysAgo * 86400_000).toISOString(), ...extra });

function open(setup = {}) {
  const x = standIn(); const sends = []; const real = x.fetch;
  globalThis.fetch = (url, init = {}) => { const u = String(url); if (/^http:\/\/[^/]+\/send$/.test(u)) { sends.push(JSON.parse(init.body)); return Promise.resolve(new Response(JSON.stringify({ ok: true, status: "sent" }), { status: 200 })); } return real(url, init); };
  x.put("profiles", [{ id: OWNER, full_name: "TEST Owner", plan: "pro", plan_expires_at: null, saas_expires_at: null }]);
  x.put("owner_prefs", [{ owner_id: OWNER, crm: { mobileSetup: { ...M.DEFAULT_MS_SETUP, shopName: "TEST Kirana", upi: "test@upi", ...setup } } }]);
  x.put("ms_bills", [bill(1, A, "Asha", 250000, 40), bill(2, A, "Asha", 50000, 3), bill(3, B, "Bablu", 120000, 5, { due_date: "2026-12-28" }), bill(4, C, "Chetan", 900000, 2), bill(5, C, "", 1000, 60, { status: "paid", balance_paise: 0 })]);
  const call = async (method, body, query = "") => { const r = await COLLECT[method](new Request(`http://app.test/api/mobile/collect${query}`, { method, headers: { Authorization: `Bearer ${x.token(OWNER)}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, d: await r.json() }; };
  const cron = async () => { const r = await CRON.GET(new Request("http://app.test/api/cron/udhaar", { headers: { "x-cron-key": "k" } })); return { status: r.status, d: await r.json() }; };
  return { ...x, sends, call, cron, pref: (phone) => x.db.ms_udhaar?.find((p) => p.phone === phone) };
}

test("pure: the list says why today; the firm tone names the days; auto obeys every/max", () => {
  const groups = new Map([[A, [{ id: "1", token: "", code: "MB/1", customer_name: "Asha", customer_phone: A, balance_paise: 1000, created_at: "2026-11-01T06:00:00Z", reminded_at: null }]], [B, [{ id: "2", token: "", code: "MB/2", customer_name: "Bablu", customer_phone: B, balance_paise: 2000, created_at: "2026-12-27T06:00:00Z", reminded_at: null, due_date: "2026-12-29" }]], [C, [{ id: "3", token: "", code: "MB/3", customer_name: "Chetan", customer_phone: C, balance_paise: 3000, created_at: "2026-12-27T06:00:00Z", reminded_at: null }]]]);
  const l = U.collectList(groups, [{ phone: C, name: "Chetan ji", day: 29, tone: "soft", auto: false, every_days: 7, max_n: 3, sent_n: 0, last_at: null, promise: null, note: "" }], TODAY);
  assert.deepEqual(l.today.map((c) => [c.phone, c.why]), [[C, ["day"]], [B, ["due"]], [A, ["old"]]]); assert.deepEqual(l.later, []); assert.equal(l.today[0].name, "Chetan ji");
  // Reminded this week: a merely old udhaar is not asked again; a promise that passed is.
  groups.get(A)[0].reminded_at = "2026-12-26T06:00:00Z";
  const l2 = U.collectList(groups, [{ phone: A, name: "", day: 0, tone: "firm", auto: false, every_days: 7, max_n: 3, sent_n: 0, last_at: null, promise: "2026-12-28", note: "" }], TODAY);
  assert.deepEqual(l2.today.find((c) => c.phone === A).why, ["promise"]);
  assert.deepEqual(U.collectList(groups, [], TODAY).later.map((c) => c.phone), [C, A]);
  assert.match(U.firmMessage("Asha", "TEST Kirana", [{ code: "MB/1", balance_paise: 250000, created_at: "", link: "https://x/mb/1" }], 40, "test@upi"), /Asha जी.*₹2,500 40 दिन से बाक़ी.*आज ही चुका दें[\s\S]*https:\/\/x\/mb\/1[\s\S]*UPI: test@upi/s);
  const p = { phone: A, name: "", day: 0, tone: "soft", auto: true, every_days: 7, max_n: 3, sent_n: 0, last_at: null, promise: null, note: "" };
  assert.equal(U.autoDue(p, NOW), true); assert.equal(U.autoDue({ ...p, auto: false }, NOW), false); assert.equal(U.autoDue({ ...p, sent_n: 3 }, NOW), false);
  assert.equal(U.autoDue({ ...p, sent_n: 1, last_at: new Date(NOW - 6 * 86400_000).toISOString() }, NOW), false); assert.equal(U.autoDue({ ...p, sent_n: 1, last_at: new Date(NOW - 7 * 86400_000).toISOString() }, NOW), true);
  assert.equal(U.cleanPref({ phone: "98765 43210", day: 31, every_days: 0, max_n: 99, tone: "rude", auto: "yes" }).phone, A); assert.deepEqual([U.cleanPref({ phone: "98765 43210", day: 31, every_days: 0, max_n: 99 }).day, U.cleanPref({ phone: A, every_days: 0 }).every_days, U.cleanPref({ phone: A, max_n: 99 }).max_n, U.cleanPref({ phone: A, tone: "rude" }).tone, U.cleanPref({ phone: A, auto: "yes" }).auto], [28, 1, 10, "soft", false]);
  assert.equal(U.cleanPref({ phone: "123" }), null);
  assert.match(U.collectPush(l.today).title, /^💰 आज 3 ग्राहक से ₹60 लेना है$/);
});

test("the shop's list, a one-tap reminder in the customer's tone, and the saved choices", async () => {
  const x = open();
  let r = await x.call("GET"); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.ready, true);
  assert.deepEqual(r.d.today.map((c) => [c.phone, c.why, c.paise]), [[A, ["old"], 300000], [B, ["due"], 120000]]); assert.deepEqual(r.d.later.map((c) => c.phone), [C]);
  r = await x.call("POST", { action: "pref", pref: { phone: B, tone: "firm", day: 29, auto: true, every_days: 3, max_n: 2 } }); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.pref.tone, "firm"); assert.equal(r.d.pref.sent_n, 0);
  r = await x.call("POST", { action: "pref", pref: { phone: B, promise: "2026-12-30" } }); assert.equal(r.d.pref.tone, "firm", "a second save keeps what was set before"); assert.equal(r.d.pref.promise, "2026-12-30"); assert.equal(x.db.ms_udhaar.length, 1);
  r = await x.call("POST", { action: "remind", phone: B }); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.sent, true);
  assert.equal(x.sends.length, 1); assert.equal(x.sends[0].to, B); assert.match(x.sends[0].text, /Bablu जी.*₹1,200 5 दिन से बाक़ी.*आज ही चुका दें/s); assert.match(x.sends[0].text, /\/mb\/.*\?t=t300000000000000/);
  assert.ok(x.db.ms_bills.find((b) => b.number === 3).reminded_at, "the bill remembers the reminder"); assert.equal(x.pref(B).sent_n, 0, "a reminder by hand does not count against the automatic ones");
  r = await x.call("POST", { action: "remind", phone: A }); assert.match(x.sends[1].text, /^नमस्ते Asha जी 🙏\nTEST Kirana पर आपका ₹3,000 बाकी है:/, "no choice made: the polite tone");
  r = await x.call("POST", { action: "remind", phone: "+919999999999" }); assert.equal(r.status, 404);
});

test("automatic reminders: only for the customer switched on, every N days, at most max_n, back to 0 when paid; the owner's push at their hour", async () => {
  const x = open({ collectHour: 11 });
  await x.call("POST", { action: "pref", pref: { phone: A, auto: true, every_days: 7, max_n: 2 } });
  await x.call("POST", { action: "pref", pref: { phone: B, auto: false, tone: "firm" } });
  let r = await x.cron(); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.deepEqual([r.d.hour, r.d.shops, r.d.pushed, r.d.sent], [11, 1, 1, 1]);
  assert.deepEqual(x.sends.map((s) => s.to), [A], "B owes too, but asked for nothing automatic"); assert.equal(x.pref(A).sent_n, 1); assert.ok(x.pref(A).last_at);
  r = await x.cron(); assert.equal(r.d.sent, 0, "the same day: not again"); assert.equal(x.sends.length, 1);
  mock.timers.setTime(NOW + 7 * 86400_000); r = await x.cron(); assert.equal(r.d.sent, 1); assert.equal(x.pref(A).sent_n, 2);
  mock.timers.setTime(NOW + 14 * 86400_000); r = await x.cron(); assert.equal(r.d.sent, 0, "max_n reached: it stops"); assert.equal(x.sends.length, 2);
  // Paid in full: the count goes back to 0, so the next udhaar is reminded afresh.
  for (const b of x.db.ms_bills) if (b.customer_phone === A) { b.status = "paid"; b.balance_paise = 0; }
  r = await x.cron(); assert.equal(r.d.reset, 1); assert.equal(x.pref(A).sent_n, 0); assert.equal(x.pref(A).last_at, null);
  // Not 11 o'clock: no automatic reminder, but the push at the picked hour.
  mock.timers.setTime(Date.parse("2027-01-13T12:30:00Z")); x.db.owner_prefs[0].crm.mobileSetup.collectHour = 18; x.db.ms_bills.find((b) => b.number === 1).status = "open"; x.db.ms_bills.find((b) => b.number === 1).balance_paise = 250000;
  r = await x.cron(); assert.deepEqual([r.d.hour, r.d.pushed, r.d.sent], [18, 1, 0]);
  assert.equal((await CRON.GET(new Request("http://app.test/api/cron/udhaar"))).status, 401);
});

test("the owner's stop-all is obeyed by the automatic run, not by a tap", async () => {
  const x = open(); x.db.owner_prefs[0].crm.stopAll = true;
  await x.call("POST", { action: "pref", pref: { phone: A, auto: true } });
  const r = await x.cron(); assert.equal(r.d.sent, 0); assert.equal(x.pref(A).sent_n, 0);
  const h = await x.call("POST", { action: "remind", phone: A }); assert.equal(h.d.sent, true); assert.equal(x.sends.length, 1);
});

test("migration 0153 not run: the list and the tap work, the choices say so", async () => {
  const x = open(); x.off.add("ms_udhaar");
  let r = await x.call("GET"); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.ready, false); assert.equal(r.d.today.length, 2);
  r = await x.call("POST", { action: "pref", pref: { phone: A, auto: true } }); assert.equal(r.status, 409); assert.equal(r.d.code, "not_yet");
  r = await x.call("POST", { action: "remind", phone: A }); assert.equal(r.d.sent, true);
  const c = await x.cron(); assert.equal(c.status, 200); assert.equal(c.d.sent, 0);
});
