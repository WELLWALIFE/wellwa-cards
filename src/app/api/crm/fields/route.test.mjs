// Run: node --test src/app/api/crm/fields/route.test.mjs
// A business's own fields on a customer ("Size", "Metal" ...) through the real route, against a stand-in database: what was typed is kept, or the
// person reads that it was not. Until 28 Dec 2026 the answer was "saved" while the list of fields could not be read, and nothing was kept.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";

const ME = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", LEAD = "00000000-0000-4000-8000-0000000000bb";
let lead, quiet = () => 0;
globalThis.fetch = async (input, init = {}) => {
  const u = new URL(String(input)), table = u.pathname.split("/").pop(), method = init.method ?? "GET";
  const json = (x, status = 200) => new Response(x === null ? null : JSON.stringify(x), { status });
  if (u.pathname.startsWith("/auth/v1/")) return json({ id: ME, user_metadata: {} });
  const no = quiet(table, method); if (no === "throw") throw new TypeError("fetch failed"); if (no) return json({ message: "busy" }, no);
  if (table === "owner_prefs") return json([{ crm: { fields: [{ key: "size", label: "Size", type: "text" }] } }]);
  if (table === "leads" && method === "PATCH") { Object.assign(lead, JSON.parse(init.body)); return json(null, 204); }
  return json(table === "leads" ? [structuredClone(lead)] : []);
};
const at = (p) => new URL(p, import.meta.url).pathname;
const J = createJiti(import.meta.url, { alias: { "@": at("../../../../"), "server-only": at("../../../../../node_modules/next/dist/compiled/server-only/empty.js") } });
const R = await J.import("./route.ts");
const type = async (size) => { const r = await R.PATCH(new Request("http://app.test/api/crm/fields", { method: "PATCH", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ lead_id: LEAD, values: { size } }) })); return { status: r.status, ...(await r.json()) }; };

test("what was typed is kept, or the person reads that it was not", async () => {
  lead = { id: LEAD, owner_id: ME, phone: "9000000014", name: "TEST", status: "new", tags: [], extra: { size: "38", old: "kept" } };
  for (const how of [503, 402, "throw"]) {
    quiet = (t) => (t === "owner_prefs" ? how : 0);
    const r = await type("40"); assert.equal(r.status, 503, String(how)); assert.ok(r.error); assert.deepEqual(lead.extra, { size: "38", old: "kept" });
  }
  quiet = () => 0;
  assert.deepEqual((await type("40")).values, { size: "40", old: "kept" }); assert.deepEqual(lead.extra, { size: "40", old: "kept" });
});
