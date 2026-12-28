// Run: node --test src/lib/public-name.test.mjs
// The public links of "More tools": with the card's address in them, and the older ones that carried the account's name (28 Dec 2026: every
// complaint, event, feedback, job and leave link of an account whose name is not its card's address said "not found"). Then the form behind
// them (api/f). The database is a stand-in fetch; nothing leaves this machine.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const ME = "11111111-1111-4111-8111-111111111111", OFF = "22222222-2222-4222-8222-222222222222", JOB = "33333333-3333-4333-8333-333333333333", CAMP = "44444444-4444-4444-8444-444444444444", FORM = "55555555-5555-4555-8555-555555555555";
const FAR = "2099-01-01T00:00:00.000Z";
const cards = [
  { id: "c1", username: "asha-silk-house", owner_id: ME, active: true, data: { company: "Asha Silk", language: "hi" }, created_at: "1" },
  { id: "c2", username: "asha-second", owner_id: ME, active: true, data: {}, created_at: "2" },
  { id: "c3", username: "closed-shop", owner_id: OFF, active: false, data: {}, created_at: "1" }];
const people = [{ id: ME, username: "Next_Asha" }, { id: OFF, username: "Closed_1" }, { id: "x1", username: "twin" }, { id: "x2", username: "TWIN" }];
const records = { [JOB]: { id: JOB, kind: "job", title: "Shop helper", status: "open", data: {} }, [CAMP]: { id: CAMP, kind: "event", title: "Water camp", status: "open", data: { seats: 6 } }, [FORM]: { id: FORM, kind: "survey", title: "How was it?", status: "open", data: {} } };
let answers = [], posts = [];
const like = (pattern, s) => { let re = ""; for (let i = 0; i < pattern.length; i++) { const c = pattern[i]; if (c === "\\") re += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); else if (c === "_") re += "."; else if (c === "*" || c === "%") re += ".*"; else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); } return new RegExp(`^${re}$`, "i").test(s); };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), q = u.searchParams, eq = (k) => (q.get(k) ?? "").replace(/^eq\./, ""), J = (x) => new Response(JSON.stringify(x));
  if (init.method === "POST" && u.pathname.startsWith("/rest/v1/")) { posts.push([u.pathname.slice(9), JSON.parse(init.body)]); return J([{ id: "new1" }]); }
  if (u.pathname === "/rest/v1/cards") return J(cards.filter((c) => (!q.get("username") || c.username === eq("username")) && (!q.get("owner_id") || c.owner_id === eq("owner_id")) && (!q.get("active") || String(c.active) === eq("active"))).slice(0, Number(q.get("limit") ?? 99)));
  if (u.pathname === "/rest/v1/profiles" && q.get("username")) return J(people.filter((p) => like(q.get("username").replace(/^ilike\./, ""), p.username)).slice(0, 2));
  if (u.pathname === "/rest/v1/profiles") return J([{ plan: "pro", plan_expires_at: FAR, saas_expires_at: FAR, saas_tier: "growth" }]);
  if (u.pathname === "/rest/v1/biz_records" && q.get("parent_id")) return J(answers.map((n) => ({ data: { count: n } })));
  if (u.pathname === "/rest/v1/biz_records") { const r = records[eq("id")]; return J(r && r.kind === eq("kind") ? [r] : []); }
  return J([]);
};
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const N = await jiti.import("./public-name.ts");
const F = await jiti.import("../app/api/f/route.ts");

test("the links carry the card's address, and it opens; so does the account's name", async () => {
  assert.equal(await N.publicNameOf(ME), "asha-silk-house");
  assert.equal(await N.publicNameOf(OFF), "", "no live card: no link");
  for (const name of ["asha-silk-house", "ASHA-Silk-House", "Next_Asha", "next_asha"]) assert.equal((await N.publicCard(name))?.id, "c1", name);
});
test("nobody else's: a switched-off card, a name that only looks alike, two of one name, no name at all", async () => {
  for (const name of ["closed-shop", "closed_1", "nextxasha", "twin", "", "%E0%A4", "a/b", "nobody-here"]) assert.equal(await N.publicCard(name), null, name);
});

let ip = 0;
const send = async (body, from = `10.0.0.${++ip}`) => {
  posts = [];
  const r = await F.POST(new Request("http://site.test/api/f", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": from, host: "site.test", origin: "http://site.test", "sec-fetch-site": "same-origin" }, body: JSON.stringify({ username: "Next_Asha", hi: true, ...body }) }));
  return { status: r.status, ...(await r.json()), into: posts.map((p) => p[0]) };
};
const RAVI = { person: "Ravi", phone: "98765 43210" };
test("an applicant is kept with the job, and is no customer", async () => {
  const r = await send({ kind: "job", id: JOB, values: { ...RAVI, resume: "WhatsApp पर भेज दूँगा" } });
  assert.equal(r.ok, true, r.error); assert.ok(r.into.includes("biz_records")); assert.ok(!r.into.includes("leads"));
  assert.equal(posts.find((p) => p[0] === "biz_records")[1].data.resume, "WhatsApp पर भेज दूँगा");
});
test("somebody who registers for an event is one; the seats count the people, not the names", async () => {
  answers = [2, undefined];                                    // two names, three people: three seats of six are left
  assert.ok((await send({ kind: "event", id: CAMP, values: { ...RAVI, count: "3" } })).into.includes("leads"));
  const four = await send({ kind: "event", id: CAMP, values: { ...RAVI, count: "4" } });
  assert.equal(four.status, 409); assert.match(four.error, /सिर्फ़ 3 सीटें/); assert.deepEqual(four.into, []);
  answers = [6]; assert.match((await send({ kind: "event", id: CAMP, values: RAVI, hi: false })).error, /all the seats/);
  answers = [];
});
test("feedback without a name goes through; what is wrong is said in the form's language", async () => {
  assert.equal((await send({ kind: "survey", id: FORM, values: { answers: "Good" } })).ok, true);
  assert.match((await send({ kind: "ticket", values: { ...RAVI, phone: "12345", title: "x" } })).error, /10 अंकों/);
  assert.match((await send({ kind: "ticket", values: { ...RAVI, title: "" }, hi: false })).error, /Fill "Problem"/);
  assert.equal((await send({ kind: "job", id: CAMP, values: RAVI })).status, 404, "another tool's record");
});
test("a restaurant's guests share one address: forty orders in a row are taken, a flood is not", async () => {
  let taken = 0, last = null;
  for (let i = 0; i < 95; i++) { last = await send({ kind: "table", values: { title: `Table ${i}`, items: "2 tea" } }, "10.9.9.9"); if (last.ok) taken++; }
  assert.equal(taken, 90); assert.equal(last.status, 429); assert.match(last.error, /कुछ मिनट/);
});
