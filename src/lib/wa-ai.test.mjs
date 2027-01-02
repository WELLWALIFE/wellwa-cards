import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const path = (s) => fileURLToPath(new URL(s, import.meta.url));
const jiti = createJiti(import.meta.url, { alias: {
  "@": path("../"), "server-only": path("../../node_modules/next/dist/compiled/server-only/empty.js"),
} });
const { buildSystem } = jiti("./wa-ai.ts");
const card = { username: "demo", name: "Demo", company: "Demo", kb: "shubhora", pages: [], links: [] };
const guide = "NEW WEBSITE ENQUIRIES ON WHATSAPP";
const prompt = (data = card, platform, brand, channel = "whatsapp") =>
  buildSystem(data, undefined, platform, brand, channel);

test("Website enquiries distinguish form time and delivery, with the supplied registration URL intact", () => {
  const url = "https://shubhora.com/join/sample?leg=L";
  const system = prompt({ ...card, botFiles: [{ label: "Registration link", kind: "link", url }] });
  assert.ok(system.includes(guide));
  assert.match(system, /5–10 मिनट/);
  assert.match(system, /24 to 48 hours/);
  assert.match(system, /after plan payment/);
  assert.ok(system.includes("Registration link: " + url));
  assert.match(system, /Skip registration if already signed up/);
});

test("Default site is available without a referral and admin overrides remain authoritative", () => {
  const system = prompt(card, { shubhora: { knowledge: "CUSTOM DELIVERY", faq: "CUSTOM FAQ" } });
  assert.match(system, /If none is supplied use https:\/\/shubhora\.com/);
  assert.match(system, /CUSTOM DELIVERY/);
  assert.match(system, /CUSTOM FAQ/);
  assert.doesNotMatch(system, /5–10 मिनट|24 to 48 hours/);
});

test("The new instructions stay out of other channels, dual businesses and white-label training", () => {
  for (const system of [
    prompt(card, undefined, undefined, "phone"), prompt(card, undefined, undefined, "card"),
    prompt({ ...card, kb: "both" }), prompt({ ...card, kb: undefined }),
    prompt(card, undefined, { brand_knowledge: "Other company only" }),
  ]) assert.equal(system.includes(guide), false);
});
