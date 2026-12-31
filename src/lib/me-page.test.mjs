import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { kycView, mobileText } from "./me-page.ts";

test("mobile numbers read the same however they were kept", () => {
  for (const x of ["7410995599", "+917410995599", "91 74109 95599", "074109-95599"]) assert.equal(mobileText(x), "+91 74109 95599", x);
  for (const x of ["", "12345", "abc"]) assert.equal(mobileText(x), "", x);
});
test("KYC: each state has its own word, and a refusal shows its reason", () => {
  assert.equal(kycView({ status: "approved", panMasked: "ABCxxxx4F" }).subEn, "PAN ABCxxxx4F");
  assert.equal(kycView({ status: "none" }).tone, "wait"); assert.equal(kycView({ status: "pending" }).hi, "जाँच में");
  assert.equal(kycView({ status: "rejected", rejectReason: " Photo not clear " }).subHi, "Photo not clear"); assert.match(kycView({ status: "rejected" }).subEn, /why/);
});
test("Me is about the person only: none of the app's own screens come back to it", () => {
  const s = fs.readFileSync(new URL("../app/poster/settings/page.tsx", import.meta.url), "utf8");
  for (const h of ["/poster/setup", "/poster/connect", "/poster/automations", "/poster/library", "/poster/history", "/poster/share", "/poster/guide", "/poster/products", "/poster/manager", "/dashboard"]) assert.ok(!s.includes(`"${h}`), h);
  for (const h of ["/poster/business/kyc", "/poster/account/password", "/poster/account/delete", "/poster/plan", "/privacy"]) assert.ok(s.includes(h), h);
});
test("what left Me is still one tap from Home or its own menu", () => {
  const home = fs.readFileSync(new URL("../app/poster/page.tsx", import.meta.url), "utf8"), box = fs.readFileSync(new URL("../components/poster/home-connections.tsx", import.meta.url), "utf8");
  const help = fs.readFileSync(new URL("../app/poster/guide/page.tsx", import.meta.url), "utf8"), menu = fs.readFileSync(new URL("../components/poster/top-menu.tsx", import.meta.url), "utf8");
  for (const h of ["/poster/videos/mine", "/poster/library"]) assert.ok(home.includes(h), h);   // past posters are inside All my work since 31 Dec 2026
  for (const h of ["SetupRow", "/poster/connect", "/poster/automations", "/poster/guide"]) assert.ok(box.includes(h), h);
  assert.ok(help.includes("SupportLine") && help.includes("InstallAppButton")); assert.ok(menu.includes("/poster/share"));
});
