import test from "node:test";
import assert from "node:assert/strict";
import { visitWindow } from "./visit-window.ts";
const at = (s) => visitWindow(Date.parse(s));

test("27 Dec: only today's number, and nothing from the night before", () => {
  const w = at("2026-12-26T19:34:00Z");   // 27 Dec, 01:04 in India
  assert.equal(w.today, "2026-12-26T18:30:00.000Z"); assert.equal(w.split, w.today); assert.equal(w.span, "day");
  assert.equal(at("2026-12-27T18:29:59Z").span, "day");
});
test("28 Dec to 2 Jan: since 27 Dec; then the last seven days", () => {
  const w = at("2026-12-27T18:31:00Z");
  assert.equal(w.span, "young"); assert.equal(w.split, "2026-12-26T18:30:00.000Z"); assert.equal(w.today, "2026-12-27T18:30:00.000Z");
  assert.equal(at("2027-01-02T18:00:00Z").span, "young");
  const l = at("2027-01-02T18:31:00Z"); assert.equal(l.span, "week"); assert.equal(l.split, l.week);
});
