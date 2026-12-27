// The way back from Google / Facebook, and what migration 0141 must keep.  node --test src/lib/oauth-back.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
globalThis.__db = [{ full_name: "<b>Ram</b>", username: "ram" }];
registerHooks({
  resolve(s, c, next) {
    if (s === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (s === "@/lib/poster-server") return { url: "data:text/javascript,export const restAsService=async()=>({ok:true,data:globalThis.__db})", shortCircuit: true };
    return next(s, c);
  },
});
const O = await import("./oauth-back.ts");
const h = (s) => createHash("sha256").update(s).digest("hex");
const req = (q, cookie = "") => new Request(`https://x.test/api/google/callback?${q}`, { headers: cookie ? { cookie } : {} });

test("the browser that asked goes on; another one is asked whose account it is", async () => {
  assert.equal(await O.askWhose(req("code=c&state=S.1", `a=b; sh_oa=${h("S.1")}; z=1`), "u", "Google"), null);
  assert.equal(await O.askWhose(req("code=c&state=S.1&ok=1"), "u", "Google"), null);
  assert.equal(await O.askWhose(req("error=denied&state=S.1"), "u", "Google"), null);
  for (const c of ["", `sh_oa=${h("S.2")}`, "sh_oa=x", `xsh_oa=${h("S.1")}`]) {
    const r = await O.askWhose(req("code=c&state=S.1", c), "u", "Google"); assert.equal(r?.status, 200, c);
    const t = await r.text(); assert.match(t, /&#60;b&#62;Ram/); assert.doesNotMatch(t, /<b>Ram/); assert.match(t, /@ram/); assert.match(t, /ok=1/); assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  }
});
test("0141 keeps every column of the older guard", () => {
  const cols = (f) => fs.readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), "utf8").match(/cols text\[\] := array\[([\s\S]*?)\]/)[1].match(/\w+/g);
  const now = cols("0141_owner_guards.sql"); for (const c of cols("0134_security.sql")) assert.ok(now.includes(c), c);
  for (const c of ["package_note", "status_trial_until", "username", "referral_code", "franchise_joined_at"]) assert.ok(now.includes(c), c);
});
