import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const here = path.dirname(fileURLToPath(import.meta.url));
const jiti = createJiti(import.meta.url);
const { REPORT_DOORS, CA_FILES, doorHref, doorAt } = await jiti.import("./reports-door.ts");
const AS = "0a1b2c3d-1111-2222-3333-444455556666";

test("four doors, each to a page that exists, each named in both languages", () => {
  assert.deepEqual(REPORT_DOORS.map((d) => d.key), ["shop", "books", "marketing", "staff"]);
  assert.equal(new Set(REPORT_DOORS.map((d) => d.href)).size, REPORT_DOORS.length);
  for (const d of REPORT_DOORS) {
    assert.ok(d.en && d.hi, d.key);
    assert.ok(fs.existsSync(path.join(here, "..", "app", ...d.href.split("/").filter(Boolean), "page.tsx")), `${d.href} has no page`);
  }
});

test("the CA files stand behind the books door", () => {
  assert.equal(CA_FILES, REPORT_DOORS.find((d) => d.key === "books").href);
});

test("the shop that is open is kept only on the pages of Bills & accounts", () => {
  const by = Object.fromEntries(REPORT_DOORS.map((d) => [d.key, d]));
  assert.equal(doorHref(by.shop, AS), `/poster/mobile/reports?as=${AS}`);
  assert.equal(doorHref(by.books, AS), `/poster/mobile/books/reports?as=${AS}`);
  assert.equal(doorHref(by.marketing, AS), "/poster/report");
  assert.equal(doorHref(by.staff, AS), "/poster/crm/leaderboard");
  assert.equal(doorHref(by.shop), "/poster/mobile/reports");
  assert.equal(doorHref(by.shop, null), "/poster/mobile/reports");
  assert.equal(doorHref(by.shop, "x&next=evil"), "/poster/mobile/reports");
});

test("every report page knows its own door", () => {
  assert.equal(doorAt("/poster/mobile/reports"), "shop");
  assert.equal(doorAt("/poster/mobile/reports/"), "shop");
  assert.equal(doorAt("/poster/mobile/books/reports?r=pl"), "books");
  assert.equal(doorAt("/poster/report"), "marketing");
  assert.equal(doorAt("/poster/crm/leaderboard"), "staff");
  assert.equal(doorAt("/poster/reports-x"), null);
  assert.equal(doorAt("/poster/mobile"), null);
});
