// Run: node --test src/lib/ai-manager-jobs.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./ai-manager-calc.ts");

const P = (id, cities, active = true) => ({ id, cities, active });
test("a city written in different ways is one city", () => {
  for (const x of ["Gurgaon", "gurugram ", "GURUGRAM City", "गुरुग्राम"]) assert.equal(C.cityKey(x), "gurgaon");
  assert.equal(C.cityKey("जयपुर"), C.cityKey("Jaipur"));
  assert.equal(C.cityKey("Sikar"), "sikar");
  assert.equal(C.cityKey(""), "");
});
test("a list of cities, each once", () => {
  assert.deepEqual(C.citiesOf("Jaipur, Ajmer / Kota\njaipur; "), ["Jaipur", "Ajmer", "Kota"]);
  assert.deepEqual(C.citiesOf(undefined), []);
});
test("the job goes to the city's technician; the one with fewer open jobs; never a paused one or another city's", () => {
  const people = [P("a", "Jaipur, Ajmer"), P("b", "जयपुर"), P("c", "Delhi"), P("d", "Kota", false), P("e", "")];
  assert.equal(C.pickTech(people, "Jaipur", []).id, "a");
  assert.equal(C.pickTech(people, "Vaishali Nagar, Jaipur", [{ person_id: "a", status: "open", city: "Ajmer" }]).id, "b");
  assert.equal(C.pickTech(people, "Jaipur", [{ person_id: "a", status: "done", city: "Ajmer" }, { person_id: "a", status: "open" }]).id, "a");
  assert.equal(C.pickTech(people, "Kota", []), null);
  assert.equal(C.pickTech(people, "", []), null);
  assert.equal(C.pickTech(people, "Nagpur", []), null);
});
test("a job with no time is due tomorrow 7 pm India", () => {
  assert.equal(C.jobDue(Date.parse("2026-12-24T10:00:00+05:30")), "2026-12-25T13:30:00.000Z");
  assert.equal(C.jobDue(Date.parse("2026-12-31T23:30:00+05:30")), "2027-01-01T13:30:00.000Z");
});
test("the same job said twice in a day is one job", () => {
  const now = Date.parse("2026-12-24T12:00:00Z"), t = { kind: "install", city: "जयपुर", customer: "Ramesh", customer_phone: "+919800000000", title: "Installation", created_at: "2026-12-24T09:00:00Z" };
  const j = { kind: "install", city: "Jaipur", customer: "Ramesh ji", customer_phone: "+919800000000", title: "x" };
  assert.equal(C.sameJob([t], j, now), true);
  assert.equal(C.sameJob([t], { ...j, kind: "service" }, now), false);
  assert.equal(C.sameJob([t], { ...j, customer_phone: "+919800000001" }, now), false);
  assert.equal(C.sameJob([{ ...t, created_at: "2026-12-22T09:00:00Z" }], j, now), false);
  assert.equal(C.sameJob([{ ...t, city: "" }], j, now), false);
});
