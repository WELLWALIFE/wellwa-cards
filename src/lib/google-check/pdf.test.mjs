// Run: node --test src/lib/google-check/pdf.test.mjs
// The report PDF prints the kept report: names escaped, the partner as the contact when there is one, sections only when they have
// something to show.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../..", import.meta.url).pathname } });
const { reportPdfHtml } = await jiti.import("./pdf.ts");

const base = {
  place: { id: "p1", name: "Gupta <Sweets>", address: "MG Road, Jaipur", rating: 4.1, reviews: 1234, category: "Sweet shop", website: "", phone: "", photos: 3, hoursSet: true, open: true, mapsUrl: "", status: "" },
  city: "Jaipur", ranks: [], rankChecked: false, site: { performance: 0, seo: 0, checked: false }, rivals: [], score: 48,
  breakdown: [{ label: "Rating", got: 14, max: 20 }], fixes: [{ title: "No website", why: "Customers check it.", plan: "website" }], at: "", v: 2,
};
const opts = { site: "https://shubhora.com", date: new Date("2026-12-06T06:00:00Z"), from: null, supportWa: "919999999999" };

test("escapes names and prints the score, issues and Shubhora's number", () => {
  const h = reportPdfHtml(base, opts);
  assert.ok(h.includes("Gupta &lt;Sweets&gt;") && !h.includes("Gupta <Sweets>"));
  assert.ok(h.includes("<b>48</b>"));
  assert.ok(h.includes("1,234"));
  assert.ok(h.includes("No website") && !h.includes("Fixed by"));
  assert.ok(h.includes("wa.me/919999999999"));
  assert.ok(h.includes("6 December 2026"));
  assert.ok(h.includes("shubhora.com/signup") && h.includes(encodeURIComponent("/poster/onboard?gc=p1")));
  assert.ok(h.includes("High") && h.includes("Add a website to the profile"));
  assert.ok(h.includes("Your 30-day plan") && h.includes("Summary"));
});

test("no local list, no profile: those sections are left out", () => {
  const h = reportPdfHtml(base, opts);
  assert.ok(!h.includes("Who is ahead of you"));
  assert.ok(!h.includes("Profile completion"));
});

test("the partner who sent the visitor is the contact", () => {
  const h = reportPdfHtml({ ...base, local: { rank: null, total: 20, ahead: [{ id: "a", name: "Kanha", address: "", rating: 4.2, reviews: 3410 }] } }, { ...opts, from: { name: "Ravi", wa: "919811111111", join: "ravi_9" } });
  assert.ok(h.includes("shubhora.com/join/ravi_9?gc=p1"));
  assert.ok(!h.includes("Prepared for"));
  assert.ok(reportPdfHtml(base, { ...opts, forName: "Rakesh <ji>" }).includes("Prepared for <b>Rakesh &lt;ji&gt;</b>"));
  assert.ok(h.includes("Talk to Ravi on WhatsApp") && h.includes("wa.me/919811111111"));
  assert.ok(h.includes("Who is ahead of you") && h.includes("3,410") && h.includes("20+"));
});
