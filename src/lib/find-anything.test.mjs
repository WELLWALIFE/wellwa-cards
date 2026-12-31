// Run: node --test src/lib/find-anything.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const F = await jiti.import("./find-anything.ts");
const C = await jiti.import("./tool-catalog.ts");
const S = await jiti.import("./setup-all.ts");
const top = (q, n = 3, o) => F.findAnything(q, o).slice(0, n).map((x) => x.href);

test("the word a person knows finds the screen, in English, Hindi or Hindi in English letters", () => {
  for (const [q, href] of [["password", "/poster/account/password"], ["logo", "/poster/brand/setup"], ["udhaar", "/poster/mobile/ledger"], ["उधार", "/poster/mobile/ledger"], ["domain", "/poster/site/link"],
    ["upi", "/poster/mobile/settings"], ["set up", "/poster/setup/all"], ["setup", "/poster/setup/all"], ["Set-up", "/poster/setup/all"], ["भाषा", "/poster/setup/all?go=language"], ["language", "/poster/setup/all?go=language"], ["log out", "/poster/more"],
    ["logout", "/poster/more"], ["wallet", "/poster/business/wallet"], ["booking", "/poster/leads?tab=bookings"], ["gst", "/poster/mobile/reports"], ["whatsapp jodna", "/poster/leads?tab=wa"], ["staff", "/poster/staff"], ["repair", "/poster/mobile/repairs"],
    ["delete account", "/poster/account/delete"], ["credits", "/poster/plan?go=credits"], ["credit history", "/poster/credits"], ["bill", "/poster/mobile/bill"], ["karmchari", "/poster/staff"], ["review", "/poster/testimonials"], ["kharcha", "/poster/mobile/expenses"]])
    assert.ok(top(q).includes(href), `${q} -> ${top(q).join(" ")}`);
  assert.equal(F.findAnything("zzzzqq").length, 0);
  assert.deepEqual(F.findAnything(" ").map((x) => x.href), F.OFTEN);
});

test("an account without the partner side is not shown the partner pages", () => {
  assert.ok(F.findAnything("wallet", { partner: false }).every((x) => !x.partner));
  assert.equal(F.findAnything("kyc", { partner: false }).length, 0);
});

test("every tool and every page is in it once, with its words and a screen that exists", () => {
  const hrefs = F.FIND_ALL.map((x) => x.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  for (const t of C.ALL_TOOLS) assert.ok(hrefs.includes(t.href), t.href);
  for (const x of F.FIND_ALL) {
    for (const k of ["emoji", "en", "hi", "noteEn", "noteHi"]) assert.ok(x[k].trim(), `${x.href} ${k}`);
    const path = x.href.split("?")[0].replace(/^\/poster\/biz\/.+/, "/poster/biz/[kind]");
    assert.ok(fs.existsSync(new URL(`../app${path}/page.tsx`, import.meta.url)), x.href);
    const go = new URL(x.href, "http://x").searchParams.get("go");
    if (go && path === "/poster/setup/all") assert.ok(S.SETUP_KEYS.includes(go), x.href);
  }
});

test("every setting of the Set-up page can also be found by its own name", () => {
  for (const l of S.setupView(S.NO_FACTS).lines) assert.ok(F.findAnything(l.en.split(/[:,]/)[0]).length > 0, l.en);
});

test("no picture that older phones cannot draw (Emoji 13 and later is an empty box on Android 10 and Windows 10)", () => {
  const NEW = /[\u{1F6D6}\u{1F6D7}\u{1F6DC}-\u{1F6DF}\u{1F6FB}\u{1F6FC}\u{1F7F0}\u{1F90C}\u{1F972}\u{1F977}-\u{1F979}\u{1F9A3}\u{1F9A4}\u{1F9AB}-\u{1F9AD}\u{1F9CB}\u{1F9CC}\u{1FA74}-\u{1FA77}\u{1FA7B}\u{1FA7C}\u{1FA83}-\u{1FA8F}\u{1FA96}-\u{1FAFF}]/u;
  const all = [...F.FIND_ALL, ...S.setupView(S.NO_FACTS).lines, ...C.TOOL_GROUPS];
  for (const x of all) assert.doesNotMatch(x.emoji, NEW, `${x.en}: ${x.emoji}`);
});

test("a whole question works too, and the extra words belong to a tool that exists", () => {
  for (const [q, href] of [["how to change my logo", "/poster/brand/setup"], ["naam kaise badalna hai", "/poster/onboard?step=you&back=/poster/more"], ["AI band karna", "/poster/setup/all?go=who"], ["chhutti", "/poster/biz/leave"], ["hajri", "/poster/biz/timesheet"], ["ग्राहक", "/poster/crm"]])
    assert.ok(top(q, 4).includes(href), `${q} -> ${top(q, 4).join(" ")}`);
  for (const h of Object.keys(F.WORDS)) assert.ok(C.ALL_TOOLS.some((t) => t.href === h), h);
});
