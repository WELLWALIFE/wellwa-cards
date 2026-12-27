// Run: node --test src/lib/gform-calc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as G from "./gform-calc.ts";
const draft = G.cleanForm({ title: "Enquiry\n form", about: "Hello\nthere", questions: [
  { title: "Your name", role: "name", kind: "long" }, { title: "Mobile", role: "phone" }, { title: "Second number", role: "phone" },
  { title: "Which one?", kind: "one", options: ["RO", "RO", " Ionizer "] }, { title: "Only one", kind: "many", options: ["x"] }, { title: "When", kind: "date" }, { title: "" }, 7] });

test("a form made safe: one line titles, one question per role, a choice needs two options", () => {
  assert.equal(draft.title, "Enquiry form"); assert.equal(draft.about, "Hello\nthere");
  assert.deepEqual(draft.questions.map((q) => [q.kind, q.role, q.required, q.options.length]), [["short", "name", false, 0], ["short", "phone", true, 0], ["short", "", false, 0], ["one", "", false, 2], ["short", "", false, 0], ["date", "", false, 0]]);
  assert.equal(G.asksPhone(draft), true); assert.equal(G.asksPhone({ questions: [draft.questions[0]] }), false);
  assert.equal(G.cleanForm({ title: "x", questions: [] }), null); assert.equal(G.cleanForm(null), null);
  assert.equal(G.cleanForm({ title: "x", questions: Array.from({ length: 40 }, (_, i) => ({ title: `q${i}` })) }).questions.length, G.MAX_QUESTIONS);
});
test("what Google is asked for, and its ids read back in the same order", () => {
  const r = G.formRequests(draft);
  assert.equal(r.length, 7); assert.equal(r[0].updateFormInfo.updateMask, "description");
  assert.deepEqual(r[4].createItem.item.questionItem.question.choiceQuestion, { type: "RADIO", options: [{ value: "RO" }, { value: "Ionizer" }] });
  assert.deepEqual(r.slice(1).map((x) => x.createItem.location.index), [0, 1, 2, 3, 4, 5]);
  const ids = G.questionIds(draft, [{}, ...["a", "b", "c", "d", "e", "f"].map((id) => ({ createItem: { questionId: [id] } }))]);
  assert.deepEqual(ids.map((q) => q.id + q.role), ["aname", "bphone", "c", "d", "e", "f"]);
  const bare = { ...draft, about: "" };
  assert.equal(G.questionIds(bare, [{ createItem: { questionId: ["a"] } }])[0].id, "a");
});
const form = { id: "F", title: "Enquiry", link: "", edit: "", at: "", q: [{ id: "a", title: "Name", role: "name" }, { id: "b", title: "Mobile", role: "phone" }, { id: "d", title: "Which one?", role: "" }], last: "", ids: [], count: 0, sheet: "", on: true };
const ans = (id, at, o) => ({ responseId: id, lastSubmittedTime: at, answers: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { textAnswers: { answers: [].concat(v).map((value) => ({ value })) } }])) });
test("answers: oldest first, the parts of a lead apart, nothing twice", () => {
  const raw = [ans("2", "2026-12-27T10:05:00Z", { a: "Ravi", b: "98765 43210", d: ["RO", "Ionizer"] }), ans("1", "2026-12-27T10:00:00.123Z", { b: "9" }), { responseId: "3" }, null];
  const got = G.readAnswers(form, raw);
  assert.deepEqual(got.map((x) => x.id), ["1", "2"]);
  assert.deepEqual([got[1].name, got[1].phone, got[1].message, got[1].cells], ["Ravi", "98765 43210", "Which one?: RO, Ionizer", ["Ravi", "98765 43210", "RO, Ionizer"]]);
  const f2 = G.movedOn(form, got.slice(0, 1));
  assert.deepEqual([f2.last, f2.ids, f2.count], ["2026-12-27T10:00:00.123Z", ["1"], 1]);
  assert.deepEqual(G.readAnswers(f2, raw).map((x) => x.id), ["2"]);
  assert.equal(G.movedOn(form, []), form);
  assert.deepEqual(G.sheetRow(got[1]), ["2026-12-27 15:35", "Ravi", "98765 43210", "RO, Ionizer"]);
  assert.deepEqual(G.sheetHead(form, false), ["Time", "Name", "Mobile", "Which one?"]);
});
test("Google's refusals in plain words", () => {
  assert.match(G.gformError("Google Forms API has not been used in project 1 before or it is disabled · SERVICE_DISABLED", false), /not switched on/);
  assert.match(G.gformError("insufficient authentication scopes", true), /✓/); assert.match(G.gformError("reconnect", false), /run out/); assert.match(G.gformError("weird", false), /could not finish/);
});
