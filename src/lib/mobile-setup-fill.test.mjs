import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts");

test("shop settings: empty boxes take what the account has, a typed box is never touched, GST is not switched on", () => {
  const acc = { phone: "9876543210", address: "12 MG Road, Indore", gstin: "23abcde1234f1z5", upi: "shop@okaxis" };
  const a = M.fillSetup(M.DEFAULT_MS_SETUP, acc);
  assert.deepEqual(a.filled, ["phone", "address", "gstin", "upi"]);
  assert.equal(a.setup.gstin, "23ABCDE1234F1Z5"); assert.equal(a.setup.gstOn, false); assert.equal(a.setup.upi, "shop@okaxis");
  const mine = { ...M.DEFAULT_MS_SETUP, phone: "0731-222333", upi: "mine@ybl" };
  const b = M.fillSetup(mine, acc);
  assert.equal(b.setup.phone, "0731-222333"); assert.equal(b.setup.upi, "mine@ybl"); assert.deepEqual(b.filled, ["address", "gstin"]);
  assert.deepEqual(M.fillSetup(mine, null).filled, []); assert.deepEqual(M.fillSetup(mine, { gstin: "bad" }).filled, []);
  assert.equal(M.DEFAULT_MS_SETUP.phone, "");   // the default itself is not changed
});
test("the logo on a bill: only a safe https picture, never stored with the settings, on unless the owner turns it off", () => {
  assert.equal(M.billLogo("https://cdn.example.com/a/logo.png"), "https://cdn.example.com/a/logo.png");
  for (const bad of ["http://x.com/a.png", "javascript:alert(1)", 'https://x.com/a.png" onerror="x', "", null, "https://shubhora.com/art/brand/shubhora-logo.png"]) assert.equal(M.billLogo(bad), "", String(bad));
  const c = M.cleanMsSetup({ logo: "https://evil.example/x.png", shopName: "A" });
  assert.equal(c.logo, ""); assert.equal(c.showLogo, true); assert.equal(M.cleanMsSetup({ showLogo: false }).showLogo, false);
});
test("a card with a photo but no logo: the bill gets no picture", () => {
  assert.equal(M.cardLogo({ avatarUrl: "https://cdn.example.com/face.jpg" }), "");
  assert.equal(M.cardLogo({ avatarUrl: "https://cdn.example.com/face.jpg", site: {} }), "");
  assert.equal(M.cardLogo({ avatarUrl: "https://cdn.example.com/face.jpg", site: { logoUrl: "https://cdn.example.com/logo.png" } }), "https://cdn.example.com/logo.png");
  assert.equal(M.cardLogo({ site: { logoUrl: "https://shubhora.com/art/brand/shubhora-mark.png" } }), ""); assert.equal(M.cardLogo(null), "");
});
