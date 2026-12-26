// Run: node --test src/app/poster/guide/guide-list.test.mjs
// The list of guides (page.tsx) and the guides themselves ([topic]/page.tsx) are two files: every guide has its row, with the same title.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const list = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
const guides = readFileSync(new URL("./[topic]/page.tsx", import.meta.url), "utf8");

test("every guide has a row in the list, with the same English and Hindi title", () => {
  const topics = [...guides.matchAll(/^ {2}([a-z]+): \{\s*\n\s*hi: \{ title: "([^"]+)"[^\n]*\n\s*en: \{ title: "([^"]+)"/gm)].map((m) => ({ key: m[1], hi: m[2], en: m[3] }));
  assert.ok(topics.length >= 3, "the guides were not found: has [topic]/page.tsx changed its shape?");
  for (const t of topics) {
    assert.ok(list.includes(`key: "${t.key}"`), `no row for the guide "${t.key}"`);
    assert.ok(list.includes(`en: "${t.en}"`), `English title differs for "${t.key}"`);
    assert.ok(list.includes(`hi: "${t.hi}"`), `Hindi title differs for "${t.key}"`);
  }
  assert.equal([...list.matchAll(/\{ key: "/g)].length, topics.length, "the list has a row with no guide behind it");
});
