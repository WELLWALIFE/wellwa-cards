// Run: node --test src/lib/people-parts.test.mjs
// One Staff page (src/lib/people-parts.ts): the other parts it links to, what ?add= opens, who is only on the register. Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./people-parts.ts");

test("peopleParts: attendance and the register always; the Orders parts only with Orders", () => {
  assert.deepEqual(m.peopleParts({}).map((p) => p.key), ["pay", "register"]);
  assert.deepEqual(m.peopleParts({ orders: true }).map((p) => p.key), ["pay", "register", "orders", "karigars"]);
  for (const p of m.peopleParts({ orders: true })) { assert.ok(p.href.startsWith("/poster/")); assert.ok(p.en && p.hi && p.noteEn && p.noteHi); }
  assert.equal(m.peopleParts({})[0].href, m.PAY_PAGE);
});

test("addStart: a designation, one tick, a module the shop lacks, nothing", () => {
  assert.deepEqual(m.addStart("ca", {}).tasks, ["ca"]);
  assert.equal(m.addStart("CA", {}).designation, "CA");
  assert.deepEqual(m.addStart("work", {}), { designation: "", tasks: ["work"] });
  assert.deepEqual(m.addStart("crm", {}), { designation: "", tasks: ["crm"] });
  assert.deepEqual(m.addStart("orders", { orders: true }).tasks, ["orders"]);
  assert.deepEqual(m.addStart("orders", {}).tasks, []);
  assert.equal(m.addStart("", {}), null);
  assert.equal(m.addStart(null, {}), null);
  assert.equal(m.addStart("nonsense", {}), null);
});

test("onlyOnRegister: only register people who are in no other list and not shown already", () => {
  const row = (o) => ({ key: o.phone || "none-1", name: "A", phone: "", post: "", manager: false, login: false, crm: false, register: false, ...o });
  const members = [
    row({ name: "Register only", phone: "9000000001", register: true, post: "Driver" }),
    row({ name: "Also in the manager", phone: "9000000002", register: true, manager: true }),
    row({ name: "Has a login", phone: "9000000003", register: true, login: true }),
    row({ name: "Switched-off login", phone: "9000000004", register: true }),
    row({ name: "No number", register: true }),
    row({ name: "Manager only", phone: "9000000005", manager: true }),
  ];
  const got = m.onlyOnRegister(members, ["+919000000004", "98"]);
  assert.deepEqual(got.map((x) => x.name), ["Register only", "No number"]);
  assert.deepEqual(got[0], { key: "9000000001", name: "Register only", phone: "9000000001", post: "Driver" });
  assert.equal(got[1].phone, "");
});

test("onePlaceNote: the people lists of More tools point to the one place; other tools get no line", () => {
  assert.equal(m.onePlaceNote("staff").href, m.STAFF_PAGE);
  for (const k of ["leave", "salary", "shift"]) { const n = m.onePlaceNote(k); assert.equal(n.href, m.PAY_PAGE); assert.ok(n.en && n.hi && n.linkEn && n.linkHi); }
  for (const k of ["ticket", "timesheet", "job", "", "doc"]) assert.equal(m.onePlaceNote(k), null);
});
