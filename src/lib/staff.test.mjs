import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./staff.ts");
const M = await jiti.import("./mobile.ts");
const ALL = S.STAFF_TASKS.map((t) => t.key);

test("ticks: only known ones, once, and 'every customer' only with the CRM", () => {
  assert.deepEqual(S.cleanTasks(["bill", "admin", "bill", "crm_all"]), ["bill"]);
  assert.deepEqual(S.cleanTasks(["crm_all", "crm"]), ["crm", "crm_all"]);
  assert.deepEqual(S.cleanTasks("crm"), []); assert.deepEqual(S.cleanTasks(null), []);
  for (const d of S.DESIGNATIONS) assert.deepEqual(S.cleanTasks(d.tasks), d.tasks, d.en);
  assert.equal(S.needsLogin(["work"]), false); assert.equal(S.needsLogin(["work", "bill"]), true); assert.equal(S.needsLogin([]), false);
});

test("bills: rights that exist, never the settings", () => {
  for (const r of S.billRights(ALL)) assert.ok(M.MS_ALL_RIGHTS.includes(r), r);
  assert.ok(!S.billRights(ALL).includes("setup"));
  assert.deepEqual(S.billRights(["crm", "work"]), []); assert.deepEqual(S.billRights(["bill"]), ["bill"]); assert.deepEqual(S.billRights(["stock"]), ["stock"]);
  // The CA's tick is one right of its own; with the expenses beside it the CA's office also writes the books.
  assert.deepEqual(S.billRights(["ca"]), ["books"]); assert.deepEqual(S.billRights(["ca", "expense"]), ["expense", "books"]); assert.ok(!S.billRights(["accounts"]).includes("books")); assert.ok(!M.MS_MANAGER_RIGHTS.includes("books") && M.MS_MANAGER_RIGHTS.length === M.MS_ALL_RIGHTS.length - 1);
});

test("server: a route opens only with its tick; money, account and staff routes never open", () => {
  const files = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.isDirectory()) walk(`${d}/${f.name}`); else if (f.name === "route.ts") files.push(d); } };
  const root = new URL("../app/api", import.meta.url).pathname; walk(root);
  const paths = files.map((f) => `/api${f.slice(root.length)}`.replace(/\[[^\]]+\]/g, "x"));
  const open = paths.filter((p) => ["GET", "POST", "PUT", "PATCH", "DELETE"].some((m) => S.routeFor(p, m, ALL)));
  assert.ok(open.length > 40);
  for (const p of open) assert.doesNotMatch(p, /billing|\/pay|credit|addons|account|admin|partner|staff$|staff\/login|domain|order$|crm\/(team|integrations|automations|flow|fb-leads|customers)|manager|google|\/(social|ads|media|share|wa)\/|whatsapp/, p);
  assert.deepEqual(open.filter((p) => S.routeFor(p, "POST", []) || S.routeFor(p, "GET", [])).sort(), ["/api/crm/workspace", "/api/staff/attendance", "/api/staff/me", "/api/staff/password"]);   // attendance by a tap (29 Dec 2026): every login
  assert.equal(S.routeFor("/api/crm/leads", "GET", ["bill"]), null); assert.equal(S.routeFor("/api/crm/leads", "GET", ["crm"]), "staff");
  assert.equal(S.routeFor("/api/mobile/bills", "POST", ["crm"]), null); assert.equal(S.routeFor("/api/mobile/bills/abc", "GET", ["accounts"]), "staff");
  assert.equal(S.routeFor("/api/mobile/books/ca", "POST", ["ca"]), "staff"); assert.equal(S.routeFor("/api/biz", "GET", ["ca"]), null); assert.equal(S.routeFor("/api/crm/leads", "GET", ["ca"]), null);
  assert.equal(S.routeFor("/api/card/edit", "POST", ["poster"]), null); assert.equal(S.routeFor("/api/card/edit", "POST", ["website"]), "owner");
  assert.equal(S.routeFor("/api/poster/profiles", "POST", ALL), null); assert.equal(S.routeFor("/api/poster/profiles", "GET", ["poster"]), "owner");
  assert.equal(S.routeFor("/api/crm/leads-x", "GET", ALL), null); assert.equal(S.routeFor("/api/mobilex", "GET", ALL), null);
});

test("screens: each tile's screen opens with its tick, the owner's screens never", () => {
  for (const t of S.STAFF_TILES) { assert.ok(S.pageOk(t.href, t.any), t.href); assert.ok(fs.existsSync(new URL(`../app${t.href}/page.tsx`, import.meta.url)), t.href); assert.equal(S.pageOk(t.href, ["work"]), false, t.href); }
  for (const p of ["/poster/staff", "/poster/plan", "/poster/settings", "/poster/more", "/poster/manager", "/poster/tools", "/poster/mobile/settings", "/poster/connect", "/poster/site", "/poster/crmx"]) assert.equal(S.pageOk(p, ALL), false, p);
  for (const p of ["/poster/d/editor", "/poster/site/seo", "/poster/embed-done"]) { assert.ok(S.pageOk(p, ["website"]), p); assert.equal(S.pageOk(p, ["poster"]), false, p); }
  assert.equal(S.pageOk("/poster/onboard", ALL), false);
  assert.ok(S.pageOk("/poster", [])); assert.ok(S.pageOk("/poster/mobile/bill/abc", ["bill"])); assert.equal(S.pageOk("/poster/mobile", ["crm"]), false);
  assert.ok(S.pageOk("/poster/mobile/books/ca", ["ca"])); assert.ok(S.pageOk("/poster/mobile/bill/abc", ["ca"])); assert.equal(S.pageOk("/poster/mobile/settings", ["ca"]), false); assert.deepEqual(S.tilesFor(["ca"]).map((t) => t.href), ["/poster/mobile/books"]);
});

test("passwords and the message", () => {
  let i = 0; const pw = S.newPassword((n) => i++ % n);
  assert.match(pw, /^[a-z]{3}[2-9]{5}$/); assert.equal(S.passwordProblem(pw, "+919728711011"), "");
  assert.equal(S.passwordProblem("abc"), "short"); assert.equal(S.passwordProblem("11111111"), "easy"); assert.equal(S.passwordProblem("12345678"), "easy"); assert.equal(S.passwordProblem("9728711011", "+919728711011"), "easy");
  for (const hi of [true, false]) { const m = S.loginMessage({ name: "Asha", business: "Test Co", phone: "+919000000001", password: "abc23456", url: "https://x/login?staff=1", hi }); for (const w of ["Asha", "Test Co", "9000000001", "abc23456", "https://x/login?staff=1"]) assert.ok(m.includes(w), w); }
  assert.notEqual(S.staffEmail("a"), S.staffEmail("b"));
});
