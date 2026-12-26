import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const P = await createJiti(import.meta.url).import("./manager-place.ts");

test("a screen opens under the popup only when the manager did not do the work itself", () => {
  const website = { href: "/poster/website/edit" };
  assert.equal(P.underHref({ kind: "text", link: website, open: true }), website.href);
  assert.equal(P.underHref({ kind: "text", link: website }), "");                                    // an answer with a link stays an answer
  assert.equal(P.underHref({ kind: "cards", rows: [], notes: [{ link: website }] }), website.href);  // it tried and could not
  assert.equal(P.underHref({ kind: "cards", rows: [{}], notes: [{ link: website }] }), "");          // a card waits for a yes: nothing moves
  assert.equal(P.underHref({ kind: "cards", rows: [], notes: [{ link: website }, { link: website }] }), "");
  assert.equal(P.underHref({ kind: "cards", rows: [], notes: [{ link: { href: "/poster/plan" } }] }), "");
  assert.equal(P.underHref({ kind: "text", link: { href: "https://x.com" }, open: true }), "");
  assert.equal(P.underHref({ kind: "ask" }), "");
});
test("the bare address is the talk screen; every older address goes to the screen that now holds it", () => {
  assert.equal(P.managerPlace({}), "");
  assert.equal(P.managerPlace({ from: "home" }), "");
  assert.equal(P.managerPlace({ tab: "nothing" }), "");
  assert.equal(P.managerPlace({ tab: "work" }), "/poster/manager/desk?tab=work");
  assert.equal(P.managerPlace({ tab: ["people", "x"] }), "/poster/manager/desk?tab=people");
  assert.equal(P.managerPlace({ tab: "today" }), "/poster/manager/desk");
  assert.equal(P.managerPlace({ tab: "settings" }), "/poster/manager/setup");
});
test("a reminder's notification keeps its reminder and the answer pressed on it", () => {
  assert.equal(P.managerPlace({ ring: "a1-b2" }), "/poster/manager/desk?ring=a1-b2");
  assert.equal(P.managerPlace({ ring: "a1", do: "done", tab: "work" }), "/poster/manager/desk?ring=a1&do=done");
  assert.equal(P.managerPlace({ ring: "a&b=c" }), "/poster/manager/desk?ring=a%26b%3Dc");
});
test("the desk's parts", () => {
  assert.equal(P.deskTab("money"), "money"); assert.equal(P.deskTab("settings"), "today"); assert.equal(P.deskTab(null), "today");
});
test("what waits for the owner", () => {
  assert.equal(P.needsCount({}), 0);
  assert.equal(P.needsCount({ leaves: [{ status: "pending" }, { status: "approved" }], tasks: [{ status: "open", city: "Pune", person_id: null }, { status: "open", city: "Agra", person_id: null }, { status: "done", city: "X", person_id: null }],
    people: [{ active: true, phone: "+91971" }], settings: { line_phone: "+91971" } }), 3);
  assert.equal(P.needsCount({ people: [{ active: false, phone: "+91971" }], settings: { line_phone: "+91971" } }), 0);
});
