// The first-open card of a tool (lib/tool-intro.ts): every tool has one, in both languages, and an example belongs to a real tool.
import test from "node:test";
import assert from "node:assert/strict";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const jiti = createJiti(import.meta.url, { alias: { "@": join(root, "src") } });
const I = await jiti.import("./tool-intro.ts");
const C = await jiti.import("./tool-catalog.ts");

test("every tool has a card with its name and its line, in Hindi and in English", () => {
  let n = 0;
  for (const t of C.ALL_TOOLS) {
    if (["/poster", "/poster/setup/all"].includes(t.href) || t.href.includes("#")) continue;
    const [p, q] = t.href.split("?");
    for (const hi of [true, false]) {
      const c = I.introFor(p, q ? `?${q}` : "", hi);
      assert.ok(c, `${t.href} has no card`);
      assert.equal(c.href, t.href, `${t.href} opens the card of ${c.href}`);
      assert.ok(c.name && c.note, `${t.href}: name or line missing`);
    }
    n++;
  }
  assert.ok(n > 60, `only ${n} tools`);
});

test("Home, the Set-up list and a screen that is no tool's show nothing", () => {
  for (const p of ["/poster", "/poster/setup/all", "/poster/account", "/poster/nothing-here"]) assert.equal(I.introFor(p, "", true), null, p);
});

test("an address with a question in it is that tool only with the same answer", () => {
  assert.equal(I.toolOpen("/poster/leads", "?tab=wa").href, "/poster/leads?tab=wa");
  assert.equal(I.toolOpen("/poster/leads", "?tab=bookings").href, "/poster/leads?tab=bookings");
  assert.equal(I.toolOpen("/poster/mobile/bill", "").href, "/poster/mobile/bill");
  assert.equal(I.toolOpen("/poster/mobile/bill", "?kind=estimate").href, "/poster/mobile/bill?kind=estimate");
  assert.equal(I.toolOpen("/poster/crm", "?tag=order").href, "/poster/crm?tag=order");
  assert.equal(I.toolOpen("/poster/crm", "").href, "/poster/crm");
});

test("a page inside a tool does not show the tool's card again", () => {
  assert.equal(I.introFor("/poster/crm/lead/123", "", true), null);
});

test("every example is of a real tool, has both languages, and names nobody's whole phone number", () => {
  const hrefs = new Set(C.ALL_TOOLS.map((t) => t.href));
  for (const [href, e] of Object.entries(I.EXAMPLES)) {
    assert.ok(hrefs.has(href), `${href} is no tool`);
    for (const s of [...e.lines, e.out]) { assert.ok(s[0] && s[1], `${href}: a language is missing`); assert.ok(!/\d{10}/.test(s.join(" ")), `${href}: a whole phone number`); }
    const c = I.introFor(href.split("?")[0], href.includes("?") ? `?${href.split("?")[1]}` : "", true);
    assert.ok(c.example && c.example.lines.length === e.lines.length);
  }
});

test("what the phone remembers", () => {
  assert.deepEqual(I.seenList("not json"), []);
  assert.deepEqual(I.seenList('["/poster/crm",3]'), ["/poster/crm"]);
  assert.equal(I.isSeen(["/poster/crm"], "/poster/crm"), true);
  assert.equal(I.isSeen(["/poster/crm"], "/poster/idea"), false);
  assert.equal(I.isSeen(["*"], "/poster/idea"), true);
  assert.deepEqual(I.withSeen(["a"], "a"), ["a"]);
  assert.deepEqual(I.withSeen(["a"], "b"), ["a", "b"]);
});

test("a filled sample belongs to a real tool, says the same in both languages, and its total is the sum where the rows are the parts", () => {
  for (const [href, sh] of Object.entries(I.SAMPLES)) {
    assert.ok(C.ALL_TOOLS.some((t) => t.href === href), href);
    for (const pair of [sh.title, ...sh.rows.flat(), ...(sh.total ?? []), ...sh.after]) { assert.ok(pair[0].trim() && pair[1].trim(), href); assert.ok(pair[0].length <= 60 && pair[1].length <= 60, `${href}: ${pair[0]}`); }
    assert.ok(sh.after.length >= 2 && sh.rows.length >= 2, href);
    // No phone number, no real person's details: nothing that could be taken for a record.
    assert.doesNotMatch(JSON.stringify(sh), /\d{10}/, href);
    const c = I.introFor(href.split("?")[0], "", true);
    assert.equal(c.sample.title, sh.title[1]); assert.equal(c.sample.rows.length, sh.rows.length);
  }
  const n = (v) => Number(v.replace(/[^0-9]/g, ""));
  for (const href of ["/poster/mobile/expenses", "/poster/mobile/collect"]) { const sh = I.SAMPLES[href]; assert.equal(sh.rows.reduce((a, r) => a + n(r[1][0]), 0), n(sh.total[1][0]), href); }
  assert.equal(I.introFor("/poster/tools", "", true)?.sample ?? null, null);
});
