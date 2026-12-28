// Run: node --test src/lib/lead-in.test.mjs
// The same number writing again: one row for each person, and the name they gave themselves takes the place of our stand-in, never of a name
// the shop knows them by.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const at = (p) => new URL(p, import.meta.url).pathname;
const { mergeLeadId, mergeIntoLead } = await createJiti(import.meta.url, { alias: { "@": at("..").replace(/\/$/, ""), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } }).import("./lead-in.ts");

let row, wrote;
globalThis.fetch = async (url, init = {}) => {
  if ((init.method ?? "GET") === "GET") { assert.match(String(url), /phone=like\.\*9811122333&select=id,name,/); return new Response(JSON.stringify(row ? [row] : []), { status: 200 }); }
  wrote = JSON.parse(init.body); return new Response(null, { status: 204 });
};
const again = async (name, more) => { row = name === undefined ? null : { id: "l1", name, message: "Asked about a wedding", tags: ["vip"], value_paise: 0 }; wrote = null; const id = await mergeLeadId("o1", "+91 98111 22333", "Laddu × 1", more); return [id, wrote]; };

test("a stand-in goes when they say their name", async () => {
  for (const was of ["Website order", "website visitor", "", null, "+91 98111 22333", "9811122333"]) { const [id, w] = await again(was, { name: "  Ravi   Kumar " }); assert.equal(id, "l1"); assert.equal(w.name, "Ravi Kumar", String(was)); }
});

test("a name the shop knows stays, and nothing is put in its place that is not a name", async () => {
  for (const [was, now] of [["Ravi ji", "Ravi Kumar"], ["Ravi ji", "Website order"], ["Website order", "Website order"], ["Website order", ""], ["Website order", undefined], ["Website order", "98111 22333"], ["", "Website visitor"], ["रवि", "Ravi"]]) {
    const [, w] = await again(was, { name: now, tag: "order", value_paise: 54950 }); assert.ok(!("name" in w), `${was} / ${now}`);
    assert.deepEqual([w.tags, w.value_paise, w.unread], [["vip", "order"], 54950, 1]); assert.match(w.message, /^\d+ \w+: Laddu × 1\n— Asked about a wedding$/);
  }
});

test("nobody with this number: nothing is written, and the caller makes the row", async () => {
  assert.deepEqual(await again(undefined, { name: "Ravi" }), [null, null]); row = null; assert.equal(await mergeIntoLead("o1", "98111 22333", "hello"), false); assert.equal(await mergeIntoLead("o1", "123", "hello"), false);
});
