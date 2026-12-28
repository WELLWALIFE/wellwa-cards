// Run: node --test src/app/api/jobs/staff/route.test.mjs
// The staff of the Orders through the real route, against a stand-in database: what could not be saved is never called done, and a person is
// removed whole (list, rights, steps) or stays whole, so that Remove can be pressed again.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";

const MAN = "00000000-0000-4000-8000-0000000000aa", NEW = "00000000-0000-4000-8000-0000000000ab";
let n = 0, S;
/** A new shop each time: its settings are remembered for a minute. quiet(table, method) = the status the database refuses with. */
function world() {
  S = { id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(++n).padStart(12, "0")}`, quiet: () => 0,
    crm: { onlinePay: { keyId: "rzp_test_madeupkey", sealed: "madeup" }, blocked: ["9000000017"], jobSetup: { items: [{ name: "Kurta", fields: [] }], steps: [{ key: "cutting", name: "Cutting", who: `a:${MAN}` }], staff: { [MAN]: { title: "Tailor", rights: ["book"] } } } },
    agents: [{ id: MAN, agent_user_id: null, name: "TEST tailor", phone: "+919000000015", role: "agent", join_code: "x", active: true, joined_at: null, created_at: "" }] };
}
globalThis.fetch = async (input, init = {}) => {
  const u = new URL(String(input)), table = u.pathname.split("/").pop(), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null;
  const json = (x, status = 200) => new Response(x === null ? null : JSON.stringify(x), { status });
  if (u.pathname.startsWith("/auth/v1/")) return json({ id: S.id, user_metadata: {}, app_metadata: { addons: { orders: { on: true } } } });
  const no = S.quiet(table, method); if (no) return json({ message: "busy" }, no);
  if (table === "owner_prefs") { if (method === "GET") return json([{ crm: structuredClone(S.crm) }]); S.crm = body.crm; return json(null, 201); }
  if (table !== "crm_agents") return json([]);
  if (method === "POST") { const row = { agent_user_id: null, active: true, joined_at: null, created_at: "", ...body, id: NEW }; S.agents.push(row); return json([row], 201); }
  const id = u.searchParams.get("id")?.slice(3), mine = S.agents.filter((a) => !id || a.id === id);
  if (method === "DELETE") { S.agents = S.agents.filter((a) => a.id !== id); return json(null, 204); }
  if (method === "PATCH") mine.forEach((a) => Object.assign(a, body));
  return json(structuredClone(mine));
};
const at = (p) => new URL(p, import.meta.url).pathname;
const J = createJiti(import.meta.url, { alias: { "@": at("../../../../"), "server-only": at("../../../../../node_modules/next/dist/compiled/server-only/empty.js") } });
const R = await J.import("./route.ts");
const call = async (method, body, q = "") => {
  const r = await R[method](new Request(`http://app.test/api/jobs/staff${q}`, { method, headers: { authorization: `Bearer t-${S.id}`, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { status: r.status, ...(await r.json()) };
};
const add = () => call("POST", { name: "TEST helper", phone: "9000000013", title: "Helper", rights: ["measure"] });
const change = () => call("PATCH", { id: MAN, title: "Master", rights: ["book", "measure"] });
const remove = () => call("DELETE", null, `?id=${MAN}`);
const listed = () => S.agents.map((a) => a.id), jobs = () => S.crm.jobSetup;

test("everything answers: added, changed, removed, and the shop's other settings stay", async () => {
  world();
  assert.equal((await add()).member.title, "Helper"); assert.deepEqual(jobs().staff[NEW], { title: "Helper", rights: ["measure"] });
  assert.equal((await change()).member.title, "Master"); assert.deepEqual(jobs().staff[MAN], { title: "Master", rights: ["book", "measure"] });
  assert.deepEqual(await remove(), { status: 200, ok: true });
  assert.deepEqual([listed(), Object.keys(jobs().staff), jobs().steps[0].who], [[NEW], [NEW], ""], "out of the list, the rights and the steps");
  assert.deepEqual([S.crm.onlinePay.keyId, S.crm.blocked], ["rzp_test_madeupkey", ["9000000017"]]);
});

for (const [what, quiet] of [["cannot be written", (t, m) => (t === "owner_prefs" && m === "POST" ? 503 : 0)], ["were known a moment ago and cannot be read now", (t) => (t === "owner_prefs" ? 503 : 0)]]) {
  test(`the settings ${what}: nobody reads "done", and nothing is half done`, async () => {
    const silent = async (go) => { world(); await call("GET"); S.quiet = quiet; const was = structuredClone(S.crm), r = await go(); assert.ok(r.status >= 500 && r.error, `${go.name}: ${JSON.stringify(r)}`); assert.deepEqual(S.crm, was, go.name); return r; };
    await silent(change);
    await silent(remove); assert.deepEqual(listed(), [MAN], "still in the list, so Remove can be pressed again");
    S.quiet = () => 0; assert.equal((await remove()).status, 200); assert.deepEqual([listed(), jobs().staff, jobs().steps[0].who], [[], {}, ""]);
    // Whoever was added stands in the list; the screen gets them with the message and opens them there.
    const r = await silent(add); assert.equal(r.member.id, NEW); assert.deepEqual(listed(), [MAN, NEW]);
  });
}

test("the list cannot be changed: said, and the next try finishes it", async () => {
  world(); S.quiet = (t, m) => (t === "crm_agents" && m === "DELETE" ? 503 : 0);
  const had = structuredClone(jobs().staff[MAN]);
  const r = await remove(); assert.equal(r.status, 502); assert.ok(r.error); assert.deepEqual(listed(), [MAN]);
  assert.deepEqual(jobs().staff[MAN], had, "who is still there has the rights they had, not those of somebody without any set");
  S.quiet = () => 0; assert.equal((await remove()).status, 200); assert.deepEqual([listed(), jobs().staff, jobs().steps[0].who], [[], {}, ""]);
});
