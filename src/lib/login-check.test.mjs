// Run: node --test src/lib/login-check.test.mjs
// "Please log in" although the browser holds a login: a new key and once more, or the word that the login is over, never a loop.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { moduleCache: false, fsCache: false });
let said = 0;
globalThis.window = { dispatchEvent: (e) => { if (e.type === "shubhora:logged-out") said++; } };
const fresh = async () => { said = 0; return (await jiti.import("./login-check.ts")).newKey; };
const MIN = 60_000;
const auth = (answer) => { const a = { n: 0, ended: [], refreshSession: async () => { a.n++; if (answer instanceof Error) throw answer; return answer; }, signOut: async (o) => { a.ended.push(o.scope); } }; return a; };
const ok = (key) => ({ data: { session: { access_token: key } }, error: null }), no = (status) => ({ data: { session: null }, error: { status } });

test("a key that ran out is replaced once for all requests that failed together", async () => {
  const newKey = await fresh(), a = auth(ok("new"));
  assert.deepEqual(await Promise.all([newKey(a, "old", 1e9), newKey(a, "old", 1e9), newKey(a, "old", 1e9 + 5)]), ["new", "new", "new"]);
  assert.equal(a.n, 1); assert.equal(said, 0); assert.deepEqual(a.ended, []);
});
test("a login ended on another phone is said once, and only this browser's dead key is thrown away", async () => {
  const newKey = await fresh(), a = auth(no(400));
  assert.deepEqual(await Promise.all([newKey(a, "old", 2e9), newKey(a, "old", 2e9)]), ["", ""]);
  assert.equal(await newKey(a, "old", 2e9 + MIN), ""); assert.equal(a.n, 1); assert.equal(said, 1); assert.deepEqual(a.ended, ["local"]);
});
test("no network, a limit and a fault at the auth server do not log anybody out", async () => {
  for (const x of [no(0), no(429), no(500), no(409), no(undefined), new Error("no network")]) {
    const newKey = await fresh(), a = auth(x); assert.equal(await newKey(a, "old", 3e9), ""); assert.equal(said, 0); assert.deepEqual(a.ended, []);
  }
});
test("a staff login that has no right to something is not asked about again and again", async () => {
  const newKey = await fresh(), a = auth(ok("new"));
  assert.equal(await newKey(a, "old", 4e9), "new");
  for (let i = 1; i < 10; i++) assert.equal(await newKey(a, "new", 4e9 + i * MIN), "");
  assert.equal(a.n, 1); assert.equal(await newKey(a, "new", 4e9 + 11 * MIN), ""); assert.equal(a.n, 2); assert.equal(said, 0);
});
test("without a login there is nothing to ask", async () => { const newKey = await fresh(); assert.equal(await newKey(undefined, "", 5e9), ""); });

test("a wrong password is never sent a second time; every way the server says 'log in' is known", async () => {
  const { asksForLogin } = await jiti.import("./login-check.ts");
  for (const no of ["The password is not correct.", "The current password is not correct.", "Enter your password to change your login mobile number.", "unauthorized", "off", "bad signature", "stale request", "Please log in to the admin panel.", undefined, null, 5, ""]) assert.equal(asksForLogin(no), false, String(no));
  // the words of every route: a 401 that speaks of logging in must be one of the known ones
  const seen = new Set(), dir = new URL("../app/api/", import.meta.url).pathname;
  for (const f of fs.readdirSync(dir, { recursive: true }).filter((x) => x.endsWith("route.ts")))
    for (const m of fs.readFileSync(dir + f, "utf8").matchAll(/error: ?"([^"]+)"[^}\n]*\}, ?\{ ?status: ?401/g)) if (/log ?in|sign(ed)? in|login needed/i.test(m[1]) && !/password|admin panel/i.test(m[1])) seen.add(m[1]);
  assert.ok(seen.size >= 4, [...seen].join(" | ")); for (const words of seen) assert.equal(asksForLogin(words), true, words);
});
