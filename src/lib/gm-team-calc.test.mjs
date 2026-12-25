// Run: node --test src/lib/gm-team-calc.test.mjs
// The AI Manager and the team: one list out of the app's lists, more work than hands, chats nobody answered, both complaint registers.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./gm-team-calc.ts");

const NOW = Date.UTC(2026, 11, 25, 6, 0), HOUR = 3600_000, DAY = 24 * HOUR;
const ago = (ms) => new Date(NOW - ms).toISOString();
const NONE = { now: NOW, people: null, agents: null, register: null, tasks: null, chats: null, tickets: null };

test("nothing read: nothing said", () => {
  assert.deepEqual(C.teamOf(NONE), { members: [], lists: 0, gaps: 0, load: [], demand: null, chats: null, complaints: null });
  assert.deepEqual(C.teamFactsOf(C.teamOf(NONE)), {});
});

test("one list: matched on the last ten digits; who is missing where; no number stands alone", () => {
  const t = C.teamOf({ ...NONE, people: [{ id: "p1", name: "Asha", phone: "+919876500001" }, { id: "p2", name: "Bina", phone: "+919876500002" }],
    agents: [{ name: "Asha K", phone: "9876500001", tasks: ["bills"] }, { name: "Chetan", phone: "98765 00003", tasks: ["bills"] }, { name: "Helper", phone: "", tasks: null }],
    register: [{ person: "Asha Kumari", phone: "+919876500001" }, { person: "Dev", phone: "+919876500004" }] });
  const m = Object.fromEntries(t.members.map((x) => [x.name, x]));
  assert.equal(t.members.length, 5); assert.equal(t.lists, 3);
  assert.deepEqual([m.Asha.manager, m.Asha.login, m.Asha.register, m.Asha.gap], [true, true, true, null]);
  assert.match(m.Bina.gap.en, /not on the staff register/);
  assert.match(m.Dev.gap.en, /not in the AI Manager/);
  assert.match(m.Chetan.gap.en, /in no staff list/);
  assert.match(m.Helper.gap.en, /No mobile number/);
  assert.equal(t.gaps, 4);
  assert.ok(t.members[t.members.length - 1].name === "Asha");    // the ones with a gap come first
  // A list that was not read proves nothing about who is missing from it.
  assert.equal(C.teamOf({ ...NONE, people: [{ id: "p2", name: "Bina", phone: "+919876500002" }] }).gaps, 0);
});

test("work and hands: too little to say; keeping up; one overloaded; short of hands", () => {
  const people = [{ id: "a", name: "Asha", phone: "1" }, { id: "b", name: "Bina", phone: "2" }];
  const task = (person_id, status, lateBy = 0) => ({ person_id, status, due_at: lateBy ? ago(lateBy) : null, done_at: null, created_at: ago(5 * DAY), kind: "task" });
  const many = (n, f) => Array.from({ length: n }, f);
  let t = C.teamOf({ ...NONE, people, tasks: many(4, () => task("a", "done")) });
  assert.match(t.demand.en, /Only 4 pieces of work.*too little to say/);
  t = C.teamOf({ ...NONE, people, tasks: [...many(8, () => task("a", "done")), ...many(6, () => task("b", "done")), task("b", "missed")] });
  assert.deepEqual([t.demand.level, t.demand.hire], ["ok", false]);
  assert.match(t.demand.en, /15 pieces of work in 30 days, 1 late \(7%\)/);
  t = C.teamOf({ ...NONE, people, tasks: [...many(10, () => task("a", "done")), ...many(3, () => task("b", "missed")), ...many(3, () => task("b", "done"))] });
  assert.equal(t.demand.level, "watch");
  assert.match(t.demand.en, /^Bina is overloaded while others are not/);
  assert.deepEqual(t.load[0], { id: "b", name: "Bina", given: 6, done: 3, late: 3, open: 0, heavy: true });
  t = C.teamOf({ ...NONE, people, tasks: [...many(3, () => task("a", "open", DAY)), ...many(3, () => task("a", "done")), ...many(4, () => task("b", "missed")), ...many(2, () => task("b", "done"))] });
  assert.deepEqual([t.demand.level, t.demand.hire], ["act", true]);
  assert.match(t.demand.en, /7 of 12 pieces of work ran late in 30 days \(58%\), and 2 of 2 people are overloaded/);
  // Nothing was marked done at all: that is a team that does not answer, not a team that is too small.
  t = C.teamOf({ ...NONE, people, tasks: [...many(6, () => task("a", "missed")), ...many(6, () => task("b", "open", DAY))] });
  assert.deepEqual([t.demand.level, t.demand.hire], ["act", false]);
  assert.match(t.demand.en, /not one was marked done.*not answering me/);
  // An old open task counts as open now, not as this month's work.
  t = C.teamOf({ ...NONE, people, tasks: [{ ...task("a", "open"), created_at: ago(90 * DAY) }] });
  assert.deepEqual([t.load[0].given, t.load[0].open], [0, 1]);
});

test("chats: only a customer whose last message is theirs, for over two hours; the team's own numbers are not customers", () => {
  const msg = (phone, direction, h) => ({ phone, direction, sent_at: ago(h * HOUR) });
  let t = C.teamOf({ ...NONE, people: [{ id: "a", name: "Asha", phone: "+919876500001" }], chats: [msg("+919811100001", "in", 30), msg("+919811100002", "in", 5), msg("+919811100002", "out", 4), msg("+919811100003", "in", 1), msg("+919876500001", "in", 50), msg("+919811100004", "out", 9), msg("+919811100004", "in", 3)] });
  assert.deepEqual([t.chats.level, t.chats.waiting, t.chats.oldestHours], ["act", 2, 30]);
  assert.match(t.chats.en, /2 customers have written and got no answer at all.*waited 30 hours/);
  t = C.teamOf({ ...NONE, chats: [msg("+919811100002", "in", 5), msg("+919811100002", "out", 4)] });
  assert.match(t.chats.en, /1 customer chat in 7 days; none is waiting/);
  assert.equal(C.teamOf({ ...NONE, chats: [] }).chats, null);
});

test("complaints: both registers, each only when it was read", () => {
  const c = (kind, status) => ({ person_id: null, status, due_at: null, done_at: null, created_at: ago(DAY), kind });
  assert.equal(C.teamOf({ ...NONE, tickets: 2, tasks: [c("complaint", "open"), c("complaint", "done"), c("task", "open")] }).complaints.en, "Open complaints: 2 in the complaints register, 1 given to the team as work.");
  assert.equal(C.teamOf({ ...NONE, tickets: 3 }).complaints.en, "Open complaints: 3 in the complaints register.");
  assert.equal(C.teamOf({ ...NONE, tickets: 0, tasks: [] }).complaints.en, "No complaint is open.");
});

test("closing a gap: the list a person can be added to with one tap; never without a number or a name", () => {
  const t = C.teamOf({ ...NONE, people: [{ id: "p1", name: "Ravi", phone: "+919000000001", role: "Sales" }, { id: "p2", name: "Mona", phone: "9000000002" }],
    agents: [{ name: "Login Only", phone: "9000000004", tasks: [] }, { name: "Helper", phone: "9000000005", tasks: null }],
    register: [{ person: "Mona", phone: "9000000002", title: "Accounts" }, { person: "Asha", phone: "90000 00003", title: "Technician" }, { person: "No Number", phone: "" }, { person: "A", phone: "9000000006" }] });
  const m = Object.fromEntries(t.members.map((x) => [x.name, x]));
  assert.deepEqual([m.Ravi.fix, m.Ravi.post], ["register", "Sales"]);            // in the manager, not on the register
  assert.deepEqual([m.Asha.fix, m.Asha.post], ["manager", "Technician"]);        // on the register, not in the manager
  assert.deepEqual([m.Mona.fix, m.Mona.gap, m.Mona.post], [null, null, "Accounts"]);
  assert.equal(m["Login Only"].fix, "manager");                                  // a login in no staff list
  assert.deepEqual([m.Helper.fix, m.Helper.gap], [null, null]);                  // a CRM helper without a login is no gap
  assert.equal(m["No Number"].fix, null);                                        // cannot be matched, so cannot be added
  assert.equal(m.A.fix, null);                                                   // a one-letter name is not sent to the other list
  // the register was not read: nobody is offered for it
  const u = C.teamOf({ ...NONE, people: [{ id: "p1", name: "Ravi", phone: "9000000001" }], agents: [], register: null });
  assert.equal(u.members[0].fix, null);
});
