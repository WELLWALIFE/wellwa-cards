// Run: node --test src/lib/outside-help.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as O from "./outside-help.ts";
test("every site: an https address, both languages, fields that have a name and a place to fill them", () => {
  assert.equal(new Set(O.OUTSIDE_KEYS).size, O.OUTSIDE.length);
  for (const x of O.OUTSIDE) {
    assert.match(x.key, /^[a-z_]+$/);
    for (const u of [x.url, ...(x.links ?? []).map((l) => l.url)]) assert.equal(new URL(u).protocol, "https:", x.key);
    if (x.group === "gov") for (const u of [x.url, ...(x.links ?? []).map((l) => l.url)]) assert.match(new URL(u).hostname, /\.gov\.in$/, x.key);
    for (const [en, hi] of [x.what, x.fee, ...x.papers, ...x.steps, ...(x.note ? [x.note] : [])]) { assert.ok(en && hi, x.key); assert.ok(!/[\u0900-\u097F]/.test(en), en); }
    assert.ok(x.steps.length >= 2, x.key); assert.equal(new Set(x.fields).size, x.fields.length, x.key);
    for (const f of x.fields) { assert.ok(O.FIELD_NAMES[f]); assert.match(O.FIELD_AT[f], /^\/poster/); }
  }
  assert.equal(O.outsideOf("udyam").free, true); assert.equal(O.outsideOf("nope"), null);
});
