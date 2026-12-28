// Run: node --test src/lib/shop-settings.test.mjs
// Everything a shop sets stands in one field of the database. These tests hold two rules, through the real savers and three of the routes: a save
// never costs a shop its other settings, and "the database gave no answer" is never taken for "nothing is set". The database is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const SRC = new URL("../", import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": SRC, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });

const OWNER = "00000000-0000-4000-8000-00000000000a", STAFF = "00000000-0000-4000-8000-0000000000aa";
/** What a real shop has in there. */
const FULL = () => ({
  mobileSetup: { gstOn: true, gstin: "06AABCU9603R1ZM", stateCode: "06", phone: "9000000019", address: "TEST road 1" }, jobSetup: { items: ["TEST kurta"], staff: { [STAFF]: { title: "Tailor", rights: ["orders"] } } },
  jewelSetup: { phone: "9000000019" }, msGst: { legal: "TEST Traders" }, msRecurring: [{ id: "aa11aa11aa11", on: true, name: "TEST one", phone: "9000000018", what: "Rent", paise: 100000, gstBp: 0, day: 5, every: 1, next: "2099-01-05" }],
  onlinePay: { keyId: "rzp_test_madeupkey", sealed: "madeup" }, blocked: ["9000000017"], stopAll: true, birthday_wish: true, followup: { on: false, steps: [] },
});
let bills = [], sent = [];   // what the bill book holds, and every try to reach a customer
let crm, reads = 0, writes = [], quiet = () => false, slow = 0;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), t = u.pathname.split("/").pop(), method = init.method ?? "GET", out = (s, b) => new Response(b === null ? null : JSON.stringify(b), { status: s });
  if (slow) await new Promise((r) => setTimeout(r, slow));
  if (t === "owner_prefs" && method === "GET") { reads += 1; const how = quiet("read", reads); if (how === "throw") throw new TypeError("fetch failed"); return how ? out(how, { message: "busy" }) : out(200, crm === null ? [] : [{ crm: structuredClone(crm) }]); }
  if (t === "owner_prefs" && method === "POST") { const how = quiet("write", writes.length + 1), b = JSON.parse(init.body); writes.push(b); if (how) return out(how, { message: "busy" }); if ("crm" in b) crm = b.crm; return out(201, null); }
  if (t === "ms_bills" && method === "GET") return out(200, bills.filter((b) => !u.searchParams.get("client_id") || `eq.${b.client_id}` === u.searchParams.get("client_id")));
  if (t === "ms_bills" && method === "POST") { const b = { ...JSON.parse(init.body), id: `00000000-0000-4000-8000-${String(bills.length + 1).padStart(12, "0")}`, token: "abcdef0123456789" }; bills.unshift(b); return out(201, [b]); }
  if (u.hostname !== "db.test") { sent.push(u.pathname); return out(200, { ok: true, state: "connected" }); }
  if (t === "profiles") return out(200, [{ id: OWNER, plan: "pro", plan_expires_at: null, saas_expires_at: null, full_name: "TEST" }]);
  if (u.pathname.startsWith("/auth/v1/")) return out(200, { id: OWNER, user_metadata: {} });
  return out(200, []);
};
const fresh = (over = {}) => { crm = { ...FULL(), ...over }; reads = 0; writes = []; quiet = () => false; slow = 0; bills = []; sent = []; };
const rest = (o, ...mine) => Object.fromEntries(Object.entries(o).filter(([k]) => !mine.includes(k)));

const S = await jiti.import("@/lib/shop-settings"), ms = await jiti.import("@/lib/mobile-server"), jobs = await jiti.import("@/lib/jobs-server"), jw = await jiti.import("@/lib/jewellery-server");
const gst = await jiti.import("@/lib/gst-server"), rec = await jiti.import("@/lib/recurring-server"), pro = await jiti.import("@/lib/crm-pro");
const block = await jiti.import("@/lib/crm-block"), send = await jiti.import("@/lib/customer-send"), api = await jiti.import("@/lib/api-answer"), pay = await jiti.import("@/lib/merchant-pay");
const { cleanMsSetup } = await jiti.import("@/lib/mobile");
const plan = { id: "bb22bb22bb22", on: true, name: "TEST two", phone: "9000000016", what: "Milk", paise: 5000, gstBp: 0, day: 7, every: 1, next: "2099-01-07" };
/** Every saver, the part it owns, and what it answers when it did not save. */
const SAVERS = [
  ["bill settings", ["mobileSetup"], () => ms.saveMsSetup(OWNER, cleanMsSetup({ gstOn: false, phone: "9000000011" })), false],
  ["orders settings", ["jobSetup"], () => jobs.saveJobSetup(OWNER, { items: ["TEST shirt"], fields: [], kinds: [], steps: [], staff: {} }), false],
  ["jewellery settings", ["jewelSetup"], () => jw.saveJwSetup(OWNER, { phone: "9000000012" }), false],
  ["GST name and address", ["msGst"], () => gst.saveSeller(OWNER, { legal: "TEST Other" }), false],
  ["monthly bills", ["msRecurring"], () => rec.changePlans(OWNER, (now) => [...now, plan]), null],
  ["CRM settings", ["daily_summary"], () => pro.savePrefs(OWNER, { daily_summary: true }), null],
  ["a personal number", ["blocked"], () => block.blockNumber(OWNER, "9000000015").then((r) => r.ok, () => false), false],
  ["a personal number taken off", ["blocked"], () => block.unblockNumber(OWNER, "9000000017").catch(() => false), false],
  ["the big switch", ["stopAll", "stopAllAt"], () => send.setStopAll(OWNER, false), false],
  ["who answers", ["apiAnswer"], () => api.setApiMode(OWNER, "ai_then_me"), false],
  ["the Razorpay keys, taken away", ["onlinePay"], () => pay.removeMerchantKeys(OWNER), false],
];

test("a save changes its own part and keeps every other one", async () => {
  for (const [what, mine, save] of SAVERS) {
    fresh(); const before = structuredClone(crm);
    assert.ok(await save(), `${what}: saved`);
    for (const [k, v] of Object.entries(rest(before, ...mine))) assert.deepEqual(crm[k], v, `${what} keeps ${k}`);
    assert.notDeepEqual(crm[mine[0]], before[mine[0]], `${what}: its own part is new`);
  }
});

test("no answer while reading: nothing is written, and the one who saves is told", async () => {
  for (const [what, , save, not] of SAVERS) for (const how of [503, 402, 429, "throw"]) {
    fresh(); quiet = (w) => (w === "read" ? how : false);
    assert.equal(await save(), not, `${what}, ${how}`);
    assert.equal(writes.length, 0, `${what}, ${how}: not a single write`);
    assert.deepEqual(crm, FULL(), `${what}, ${how}: everything as it was`);
  }
});

test("no answer while writing: the one who saves is told", async () => {
  for (const [what, , save, not] of SAVERS) { fresh(); quiet = (w) => (w === "write" ? 503 : false); assert.equal(await save(), not, what); }
});

test("a shop that has set nothing yet can save", async () => {
  for (const [what, mine, save] of SAVERS) { fresh(); crm = null; assert.ok(await save(), what); if (!/taken|big switch/.test(what)) assert.ok(mine[0] in crm, what); }
  assert.deepEqual(await (fresh(), crm = null, S.readCrm(OWNER)), {}, "nothing set yet is an empty one");
  quiet = () => 503; assert.equal(await S.readCrm(OWNER), null, "no answer is not");
});

test("two saves of one moment: both stand", async () => {
  fresh(); slow = 5;
  assert.ok((await Promise.all(SAVERS.map(([, , save]) => save()))).every(Boolean));
  const now = crm;
  assert.equal(now.mobileSetup.gstOn, false); assert.equal(now.msGst.legal, "TEST Other"); assert.equal(now.msRecurring.length, 2); assert.equal(now.daily_summary, true); assert.equal(now.jewelSetup.phone, "9000000012");
  assert.deepEqual([now.onlinePay, now.stopAll, now.apiAnswer, now.blocked, now.birthday_wish], [undefined, undefined, "ai_then_me", ["9000000015"], true]);
  // One that fails holds nobody up.
  fresh(); let n = 0; quiet = (w) => (w === "read" && (n += 1) === 1 ? "throw" : false);
  const [a, b] = await Promise.all([SAVERS[0][2](), SAVERS[3][2]()]);
  assert.equal(a, false); assert.equal(b, true); assert.equal(crm.mobileSetup.gstOn, true); assert.equal(crm.msGst.legal, "TEST Other");
});

test("bill settings that could not be read are never the empty ones", async () => {
  const other = "00000000-0000-4000-8000-00000000000b";
  fresh(); quiet = (w) => (w === "read" ? 503 : false);
  await assert.rejects(ms.msSetup(other), /not read/);
  await assert.rejects(jobs.jobSetup(other), /not read/);
  await assert.rejects(jw.jwSetup(other), /not read/);
  // The very next question is asked again: the failure is not remembered for a minute.
  quiet = () => false;
  assert.equal((await ms.msSetup(other)).gstin, "06AABCU9603R1ZM");
  assert.deepEqual(Object.keys((await jobs.jobSetup(other)).staff), [STAFF]);
  // Known from before and older than a minute: still those, while there is no answer.
  const real = Date.now; Date.now = () => real() + 5 * 60_000;
  try {
    quiet = (w) => (w === "read" ? "throw" : false);
    assert.equal((await ms.msSetup(other)).gstin, "06AABCU9603R1ZM");
    assert.deepEqual(Object.keys((await jobs.jobSetup(other)).staff), [STAFF]);
  } finally { Date.now = real; }
});

test("personal numbers: a list that could not be read never brings the others back into the CRM", async () => {
  // First no answer, then one: until 28 Dec 2026 the new number was then saved alone, and the AI wrote to all the others again.
  const other = "00000000-0000-4000-8000-00000000000c";
  fresh({ blocked: ["9000000017", "9000000014"] }); quiet = (w, n) => (w === "read" && n === 1 ? 503 : false);
  await assert.rejects(block.blockNumber(other, "9000000015")); assert.deepEqual(crm.blocked, ["9000000017", "9000000014"]);
  assert.equal((await block.blockNumber(other, "9000000015")).ok, true); assert.deepEqual(crm.blocked, ["9000000015", "9000000017", "9000000014"]);
  // What is known stays known while there is no answer, also after its minute.
  const real = Date.now; Date.now = () => real() + 5 * 60_000; quiet = (w) => (w === "read" ? "throw" : false);
  try { assert.equal(await block.isBlocked(other, "+91 90000 00017"), true); } finally { Date.now = real; }
  // Nothing known and no answer: asked again with the very next message, not after a minute.
  const third = "00000000-0000-4000-8000-00000000000d";
  assert.equal(await block.isBlocked(third, "9000000017"), false); quiet = () => false; assert.equal(await block.isBlocked(third, "9000000017"), true);
});

test("a tap that changes nothing writes nothing", async () => {
  fresh({ apiAnswer: "ai_then_me" }); assert.equal(await api.setApiMode(OWNER, "ai_then_me"), true); assert.equal(writes.length, 0);
});

test("monthly bills that could not be read: none is made, none is forgotten", async () => {
  fresh(); quiet = (w) => (w === "read" ? 503 : false);
  assert.equal(await rec.plansOf(OWNER), null);
  await assert.rejects(rec.runPlans(OWNER, cleanMsSetup({})), /could not be read/);
  assert.equal(writes.length, 0);
});

test("a monthly bill whose next day could not be saved waits for the next run and goes out once", async () => {
  const due = { ...plan, next: "2026-01-07" }, tries = () => sent.filter((x) => /send/.test(x)).length;
  fresh({ stopAll: false, msRecurring: [due] }); quiet = (w) => (w === "write" ? 503 : false);
  assert.deepEqual(await rec.runPlans(OWNER, cleanMsSetup({})), { made: 0, sent: 0 });
  assert.deepEqual([bills.length, tries(), crm.msRecurring[0].next], [1, 0, "2026-01-07"], "made, not sent, still due");
  quiet = () => false;
  assert.equal((await rec.runPlans(OWNER, cleanMsSetup({}))).made, 1);
  assert.deepEqual([bills.length, tries(), crm.msRecurring[0].lastCode], [1, 1, bills[0].code], "the same bill, sent now");
  assert.deepEqual(await rec.runPlans(OWNER, cleanMsSetup({})), { made: 0, sent: 0 });
  assert.deepEqual([bills.length, tries()], [1, 1], "and never again this month");
});

test("the CRM's settings form is never filled with the defaults when nobody answered", async () => {
  fresh(); quiet = (w) => (w === "read" ? 503 : false);
  assert.equal(await pro.readPrefs(OWNER), null);
  quiet = () => false;
  assert.equal((await pro.readPrefs(OWNER)).birthday_wish, true);
});

test("the screens say that it could not be read, and save nothing", async () => {
  const ask = (path, method = "GET", body) => new Request(`http://localhost/api/${path}`, { method, headers: { authorization: "Bearer test", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const auto = await jiti.import("@/app/api/crm/automations/route"), bills = await jiti.import("@/app/api/mobile/recurring/route"), setup = await jiti.import("@/app/api/mobile/setup/route");
  // Everything answers: the routes work with this stand-in at all.
  fresh();
  assert.equal((await auto.GET(ask("crm/automations"))).status, 200);
  const list = await bills.GET(ask("mobile/recurring")); assert.equal(list.status, 200); assert.equal((await list.json()).plans.length, 1);
  assert.equal((await setup.GET(ask("mobile/setup"))).status, 200);
  // The settings are known for a minute; after that, and with no answer, the last ones stay, but the list of monthly bills cannot be told.
  quiet = (w) => (w === "read" ? 503 : false); writes = [];
  for (const [what, r] of [["CRM settings", await auto.GET(ask("crm/automations"))], ["CRM settings, save", await auto.PUT(ask("crm/automations", "PUT", { daily_summary: true }))], ["monthly bills", await bills.GET(ask("mobile/recurring"))],
    ["monthly bills, add", await bills.POST(ask("mobile/recurring", "POST", { plan }))], ["monthly bills, remove", await bills.DELETE(ask("mobile/recurring?id=aa11aa11aa11", "DELETE"))], ["bill settings, save", await setup.PUT(ask("mobile/setup", "PUT", { setup: { phone: "9000000011" } }))]]) {
    assert.ok(r.status >= 500, `${what}: ${r.status}`); assert.ok((await r.json()).error, what);
  }
  assert.equal(writes.length, 0); assert.deepEqual(crm, FULL());
});

test("this field is written in one place only", () => {
  const files = fs.readdirSync(SRC, { recursive: true }).map((f) => String(f).split(path.sep).join("/")).filter((f) => /\.(ts|tsx)$/.test(f));
  const by = files.filter((f) => fs.readFileSync(SRC + f, "utf8").split("\n").some((l) => /owner_prefs/.test(l) && /method: "(POST|PATCH|PUT)"/.test(l) && /\bcrm\b/.test(l.slice(l.indexOf("JSON.stringify")))));
  assert.deepEqual(by, ["lib/shop-settings.ts"], "a new saver belongs into changeCrm()");
});
