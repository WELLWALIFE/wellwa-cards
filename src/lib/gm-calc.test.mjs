// Run: node --test src/lib/gm-calc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const G = await jiti.import("./gm-calc.ts");

const DAY = "2026-12-24", NOW = Date.parse(`${DAY}T18:00:00+05:30`);
const at = (d, h = 12) => `${d}T${String(h).padStart(2, "0")}:00:00+05:30`;
const back = (n) => new Date(Date.parse(`${DAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
let seq = 0;
/** A sale bill n days ago: lines = [itemId, name, qty, rupees each, cost each]. */
const bill = (n, lines, who = "", phone = "", kind = "sale") => {
  const ls = lines.map(([itemId, name, qty, price, cost = 0]) => ({ itemId, name, qty, price: price * 100, discount: 0, cost: cost * 100 }));
  const total = ls.reduce((s, l) => s + l.qty * l.price, 0), profit = ls.reduce((s, l) => s + l.qty * (l.price - l.cost), 0);
  return { id: `b${(seq += 1)}`, kind, customer_name: who, customer_phone: phone, lines: ls, total_paise: total, profit_paise: profit, created_at: at(back(n)) };
};
const item = (id, name, left, cost = 0, age = 90) => ({ id, name, left, low: 0, cost, created_at: at(back(age)) });
const lead = (n, source, more = {}) => ({ id: `l${(seq += 1)}`, source, status: "contacted", created_at: at(back(n)), tags: [], ...more });
const raw = (x) => ({ ...G.NO_RAW, ...x });

const OWN = { notes: false, stock: false, pieces: 20, price: false, pct: 5, day: 10 };   // small work without asking: all off
test("a lead's source: an ad first, a form's finer origin, else what was saved", () => {
  assert.equal(G.sourceKey({ source: "whatsapp", ad_title: "Diwali offer" }), "ad");
  assert.equal(G.sourceKey({ source: "whatsapp", tags: ["ad:diwali"] }), "ad");
  assert.equal(G.sourceKey({ source: "form", src: "website-contact" }), "website-contact");
  assert.equal(G.sourceKey({ source: "form" }), "form");
  assert.equal(G.sourceKey({ source: " IndiaMART " }), "indiamart");
  assert.equal(G.sourceKey({ source: null }), "form");
  assert.equal(G.sourceName("ad", true), "विज्ञापन");
  assert.equal(G.sourceName("justdial", true), "JustDial");
  assert.equal(G.sourceName("sulekha", true), "sulekha");
});

test("the daily record: sale is bills less returns, a quiet day is zeros, leads are split by source", () => {
  const r = raw({ bills: [bill(0, [["a", "Filter", 2, 500, 300]]), bill(0, [["a", "Filter", 1, 500, 300]], "", "", "return"), bill(2, [["b", "Pump", 1, 2000, 1500]])],
    leads: [lead(0, "whatsapp"), lead(0, "whatsapp", { ad_title: "x" }), lead(1, "form")] });
  const b = G.booksByDay(r, back(2), DAY);
  assert.deepEqual(Object.keys(b), [back(2), back(1), DAY]);
  assert.deepEqual(b[DAY], { sale: 500, orders: 1, profit: 200, leads: 2, by: { whatsapp: 1, ad: 1 } });
  assert.deepEqual(b[back(1)], { sale: 0, orders: 0, profit: 0, leads: 1, by: { form: 1 } });
  assert.equal(b[back(2)].sale, 2000);
});

test("a business with no bills is counted from its CRM sales; with bills the CRM sale is the same sale and is left out", () => {
  const sale = { id: "s1", items: [{ name: "Course", qty: 1, rate_paise: 500000 }], amount_paise: 500000, sold_at: at(DAY), lead: { name: "Asha", phone: "9811111111" } };
  assert.equal(G.booksByDay(raw({ sales: [sale] }), DAY, DAY)[DAY].sale, 5000);
  assert.equal(G.booksByDay(raw({ sales: [sale], bills: [bill(0, [["a", "Course", 1, 5000]])] }), DAY, DAY)[DAY].sale, 5000);
  const p = G.productCheck(raw({ sales: [sale] }), DAY);
  assert.equal(p.top[0].name, "Course");
  assert.equal(p.top[0].rupees, 5000);
});

test("what sells most, and the facts beside it", () => {
  const bills = [];
  for (let i = 0; i < 6; i += 1) bills.push(bill(i + 1, [["a", "RO Filter", 2, 500, 300], ["c", "Pipe", 1, 50, 20]], `C${i}`, `98000000${10 + i}`));
  for (let i = 0; i < 3; i += 1) bills.push(bill(40 + i, [["a", "RO Filter", 1, 500, 300]], `C${i}`, `98000000${10 + i}`));
  bills.push(bill(3, [["b", "Pump", 1, 2000, 1500]], "Ravi", "9800000099"));
  const p = G.productCheck(raw({ bills, items: [item("a", "RO Filter", 40, 300)] }), DAY);
  assert.equal(p.total, 6 * 1050 + 2000);
  assert.equal(p.top[0].name, "RO Filter");
  assert.equal(p.top[0].units, 12);
  assert.equal(p.top[0].was, 3);
  assert.equal(p.top[0].pct, 300);
  const k = p.top[0].why.map((w) => w.k);
  assert.ok(k.includes("share") && k.includes("up") && k.includes("buyers") && k.includes("repeat") && k.includes("margin") && k.includes("pair"), k.join());
  assert.equal(p.top[0].why.find((w) => w.k === "repeat").n, 3);
  assert.equal(p.top[0].why.find((w) => w.k === "margin").pct, 40);
  assert.equal(p.top[0].why.find((w) => w.k === "pair").name, "Pipe");
  assert.deepEqual(p.pairs, [{ a: "RO Filter", b: "Pipe", n: 6 }]);
  assert.equal(p.rising[0].name, "RO Filter");
  assert.equal(p.top[0].daysLeft, 100);
  assert.equal(p.units["i:a"], 12);
});

test("what fell, and why: out of stock, a big buyer who stopped, a price that went up, fewer buyers, returns", () => {
  const bills = [];
  // Out of stock: sold 10, now 2, none left.
  bills.push(bill(45, [["out", "Membrane", 10, 800]], "Shop A", "9811111101"), bill(5, [["out", "Membrane", 2, 800]], "Shop A", "9811111101"));
  // One big buyer took 8 of 10 before and nothing now.
  bills.push(bill(50, [["big", "Motor", 8, 900]], "Sharma Traders", "9811111102"), bill(48, [["big", "Motor", 2, 900]], "Walk in", "9811111103"), bill(6, [["big", "Motor", 2, 900]], "Walk in", "9811111103"));
  // The price went up and fewer people bought.
  for (let i = 0; i < 5; i += 1) bills.push(bill(40 + i, [["pr", "Tap", 2, 100]], `T${i}`, `98222222${10 + i}`));
  bills.push(bill(4, [["pr", "Tap", 3, 120]], "T0", "9822222210"));
  // Returns.
  bills.push(bill(55, [["rt", "Heater", 6, 3000]], "H1", "9833333301"), bill(3, [["rt", "Heater", 3, 3000]], "H1", "9833333301"), bill(2, [["rt", "Heater", 2, 3000]], "H1", "9833333301", "return"));
  const p = G.productCheck(raw({ bills, items: [item("out", "Membrane", 0, 500), item("big", "Motor", 20, 600)] }), DAY);
  const f = Object.fromEntries(p.falling.map((x) => [x.name, x]));
  assert.deepEqual(Object.keys(f).sort(), ["Heater", "Membrane", "Motor", "Tap"]);
  assert.deepEqual(f.Membrane.why[0], { k: "out" });
  assert.equal(f.Membrane.todo[0].k, "restock");
  assert.equal(f.Membrane.pct, -80);
  assert.deepEqual(f.Motor.why[0], { k: "buyer_gone", name: "Sharma Traders", n: 8 });
  assert.deepEqual(f.Motor.todo[0], { k: "call_buyer", name: "Sharma Traders", phone: "9811111102" });
  assert.deepEqual(f.Tap.why.map((w) => w.k), ["price_up", "fewer_buyers"]);
  assert.deepEqual(f.Tap.why[0], { k: "price_up", from: 100, to: 120 });
  assert.deepEqual(f.Tap.todo.map((w) => w.k), ["price_check", "promote"]);
  assert.equal(f.Heater.units, 1);
  assert.ok(f.Heater.why.some((w) => w.k === "returns" && w.n === 2));
  assert.ok(!f.Heater.why.some((w) => w.k === "all_down"), "the whole sale did not fall by a quarter");
});

test("a fall the records cannot explain says so, and a fall in everything is named", () => {
  const p = G.productCheck(raw({ bills: [bill(40, [["x", "Soap", 6, 40]]), bill(41, [["y", "Oil", 50, 100]]), bill(3, [["x", "Soap", 2, 40]]), bill(4, [["y", "Oil", 30, 100]])] }), DAY);
  const soap = p.falling.find((x) => x.name === "Soap");
  assert.deepEqual(soap.why.map((w) => w.k), ["all_down"]);
  assert.equal(soap.why[0].pct, -41);
  assert.deepEqual(soap.todo.map((w) => w.k), ["promote"]);
  const q = G.productCheck(raw({ bills: [bill(40, [["x", "Soap", 6, 40]]), bill(3, [["x", "Soap", 2, 40]]), bill(4, [["y", "Oil", 30, 100]])] }), DAY);
  assert.deepEqual(q.falling[0].why, [{ k: "unknown" }]);
  // The daily record saw it at zero stock on five days.
  const r = G.productCheck(raw({ bills: [bill(40, [["x", "Soap", 6, 40]]), bill(3, [["x", "Soap", 2, 40]]), bill(4, [["y", "Oil", 30, 100]])], items: [item("x", "Soap", 12)] }), DAY, { "i:x": 5 });
  assert.deepEqual(r.falling[0].why, [{ k: "out_days", n: 5 }]);
});

test("running out, and stock nobody bought in 60 days", () => {
  const bills = [bill(2, [["a", "Filter", 30, 500]]), bill(9, [["z", "Cover", 1, 100]])];
  const items = [item("a", "Filter", 5, 300), item("d1", "Old cable", 10, 50), item("d2", "Old case", 2, 400), item("new", "New arrival", 9, 100, 5), item("z", "Cover", 50, 40)];
  const p = G.productCheck(raw({ bills, items }), DAY);
  assert.deepEqual(p.runout.map((x) => [x.name, x.left, x.daysLeft]), [["Filter", 5, 5]]);
  assert.deepEqual(p.dead.map((x) => [x.name, x.value]), [["Old case", 800], ["Old cable", 500]]);
  assert.equal(p.deadCount, 2);
  assert.equal(p.deadValue, 1300);
  // A shop that does not bill here has no "dead stock".
  assert.equal(G.productCheck(raw({ items }), DAY).deadCount, 0);
});

test("leads: this week against last, source by source, with what stands beside a fall", () => {
  const leads = [];
  for (let i = 0; i < 8; i += 1) leads.push(lead(7 + (i % 7), "whatsapp", { ad_title: "Winter offer" }));
  for (let i = 0; i < 4; i += 1) leads.push(lead(8 + i, "indiamart", { status: "won" }));
  for (let i = 0; i < 3; i += 1) leads.push(lead(1 + i, "whatsapp"));
  leads.push(lead(0, "form", { status: "new", created_at: new Date(NOW - 5 * 3600_000).toISOString() }), lead(40, "indiamart"));
  const ads = [{ name: "Winter offer", status: "ACTIVE", effective_status: "ACTIVE", ended_at: at(back(6)) }];
  const c = G.leadCheck(raw({ leads, ads, visits: { a: 30, b: 100 } }), DAY, NOW);
  assert.equal(c.a, 4); assert.equal(c.b, 12); assert.equal(c.pct, -67);
  assert.equal(c.month, 16); assert.equal(c.wasMonth, 1);
  assert.deepEqual(c.why, [{ k: "src_down", name: "ad", from: 8, to: 0 }, { k: "ad_ended", name: "Winter offer" }, { k: "visits_down", from: 100, to: 30 }]);
  // What follows from each reason; and a door not used in two months is named (ads and IndiaMART are in use here).
  assert.deepEqual(c.todo, [{ k: "ad_again", name: "Winter offer" }, { k: "share_site" }, { k: "add_src", name: "justdial" }]);
  assert.deepEqual(c.stopped.sort(), ["ad", "indiamart"]);
  assert.equal(c.untouched, 1);
  assert.equal(c.sources.find((s) => s.key === "indiamart").won, 4);
  // Too few to compare: no percentage, no reasons.
  const few = G.leadCheck(raw({ leads: [lead(1, "whatsapp"), lead(9, "whatsapp"), lead(10, "whatsapp")] }), DAY, NOW);
  assert.equal(few.pct, null); assert.deepEqual(few.why, []); assert.deepEqual(few.todo, []);
  // Ads brought leads before and none runs now.
  const none = G.leadCheck(raw({ leads: Array.from({ length: 6 }, (_, i) => lead(7 + i, "whatsapp", { ad_title: "A" })), ads: [{ name: "A", status: "PAUSED" }] }), DAY, NOW);
  assert.deepEqual(none.why.map((w) => w.k), ["src_down", "no_ads"]);
  assert.deepEqual(none.todo, [{ k: "ad_start" }, { k: "add_src", name: "indiamart,justdial" }]);
  // An ad still runs but brings fewer: look at the ad itself.
  const weak = G.leadCheck(raw({ leads: [...Array.from({ length: 6 }, (_, i) => lead(7 + i, "whatsapp", { ad_title: "A" })), lead(1, "whatsapp", { ad_title: "A" })], ads: [{ name: "A", status: "ACTIVE", effective_status: "ACTIVE" }] }), DAY, NOW);
  assert.deepEqual(weak.todo.map((t) => t.k), ["ad_check", "add_src"]);
  // Fewer through the business's own door (WhatsApp): there is no connection to check.
  const own = G.leadCheck(raw({ leads: [...Array.from({ length: 8 }, (_, i) => lead(7 + (i % 7), "whatsapp")), lead(1, "whatsapp")] }), DAY, NOW);
  assert.deepEqual([own.why.map((w) => w.k), own.todo], [["src_down"], [{ k: "add_src", name: "ad,indiamart" }]]);
});

test("money: what is owed for over 30 days, and this month against last month to the same date", () => {
  const books = { "2026-11-01": { sale: 1000 }, "2026-11-24": { sale: 500 }, "2026-11-25": { sale: 9999 }, "2026-12-01": { sale: 700 }, "2026-12-24": { sale: 300 } };
  const m = G.moneyCheck(raw({ unpaid: [{ balance_paise: 500000, created_at: at(back(45)) }, { balance_paise: 120000, created_at: at(back(31)) }, { balance_paise: 30000, created_at: at(back(3)) }] }), books, DAY);
  assert.deepEqual(m, { owed: 6500, oldOwed: 6200, oldBills: 2, mtd: 1000, lastMtd: 1500 });
});

test("a goal: where it stands, what a day must bring, and when it is behind", () => {
  const g = { id: "g", kind: "sale", title: "", target: 310000, from_day: "2026-12-01", to_day: "2026-12-31" };
  const books = {}; for (let d = 1; d <= 24; d += 1) books[`2026-12-${String(d).padStart(2, "0")}`] = { sale: 5000, orders: 2, profit: 1000, leads: 3, by: {} };
  const p = G.goalPace(g, books, DAY);
  assert.deepEqual(p, { done: 120000, pct: 39, expected: 230000, behind: true, reached: false, over: false, early: false, daysLeft: 8, perDay: 23750, forecast: 155000 });
  assert.equal(G.goalPace({ ...g, target: 150000 }, books, DAY).behind, false);
  assert.equal(G.goalPace({ ...g, kind: "leads", target: 60 }, books, DAY).done, 72);
  assert.equal(G.goalPace({ ...g, kind: "leads", target: 60 }, books, DAY).reached, true);
  // The first two days are too early to call it behind; after the last day it is over.
  assert.equal(G.goalPace(g, {}, "2026-12-02").behind, false);
  assert.equal(G.goalPace(g, {}, "2026-12-03").behind, true);
  const late = G.goalPace(g, books, "2027-01-05");
  assert.equal(late.over, true); assert.equal(late.daysLeft, 0); assert.equal(late.perDay, 0); assert.equal(late.done, 120000);
  assert.equal(G.goalPace({ ...g, kind: "other", target: 0 }, books, DAY).done, 0);
  assert.equal(G.goalFigure("sale", 120000), "₹1,20,000");
  assert.equal(G.goalFigure("leads", 72), "72");
});

test("what the owner types for a goal and for the limits is made safe", () => {
  assert.ok("goal" in G.cleanGoal({ kind: "sale", target: "500000", from_day: "2026-12-01", to_day: "2026-12-31" }, DAY));
  assert.equal(G.cleanGoal({ kind: "sale", target: "500000", from_day: "2026-12-01", to_day: "2026-12-31" }, DAY).goal.target, 500000);
  assert.ok("error" in G.cleanGoal({ kind: "sale", target: 0, from_day: "2026-12-01", to_day: "2026-12-31" }, DAY));
  assert.ok("error" in G.cleanGoal({ kind: "sale", target: 5, from_day: "2026-12-31", to_day: "2026-12-01" }, DAY));
  assert.ok("error" in G.cleanGoal({ kind: "sale", target: 5, from_day: "2026-09-01", to_day: "2026-12-31" }, DAY));
  assert.ok("error" in G.cleanGoal({ kind: "sale", target: 5, from_day: "2026-12-01", to_day: "2028-12-31" }, DAY));
  assert.ok("error" in G.cleanGoal({ kind: "other", title: "", from_day: "2026-12-01", to_day: "2026-12-31" }, DAY));
  assert.deepEqual(G.cleanGoal({ kind: "other", title: " Two more delivery boys ", target: 9, from_day: "2026-12-01", to_day: "2027-01-31" }, DAY).goal, { kind: "other", title: "Two more delivery boys", target: 0, from_day: "2026-12-01", to_day: "2027-01-31" });
  assert.equal(G.cleanGoal({ kind: "nonsense", target: 5, from_day: "2026-12-01", to_day: "2026-12-31" }, DAY).goal.kind, "sale");
  // Anything that sends starts off: only a plain true turns it on.
  assert.deepEqual(G.cleanLimits(null), { quiet_from: 21, quiet_to: 8, brief: false, auto_team: false, care: false, mgr_name: "", speak: "less", own: OWN, voice: "she" });
  assert.deepEqual(G.cleanLimits({ quiet_from: 0, quiet_to: "6", brief: true, auto_team: true, x: 1 }), { quiet_from: 0, quiet_to: 6, brief: true, auto_team: true, care: false, mgr_name: "", speak: "less", own: OWN, voice: "she" });
  assert.deepEqual(G.cleanLimits({ quiet_from: 99, quiet_to: "", brief: "yes", auto_team: 1 }), { quiet_from: 21, quiet_to: 8, brief: false, auto_team: false, care: false, mgr_name: "", speak: "less", own: OWN, voice: "she" });
  // its name and how much it speaks (26 Dec 2026)
  assert.equal(G.cleanLimits({ mgr_name: "  मीरा  " }).mgr_name, "मीरा");
  assert.equal(G.cleanLimits({ mgr_name: "*Riya*<b>" }).mgr_name, "Riya b");
  assert.equal(G.cleanLimits({ mgr_name: "x".repeat(60) }).mgr_name.length, 24);
  assert.equal(G.cleanLimits({ mgr_name: 7 }).mgr_name, "");
  assert.equal(G.managerName(G.cleanLimits({})), "AI Manager");
  assert.equal(G.managerName(G.cleanLimits({ mgr_name: "Meera" })), "Meera");
  assert.equal(G.managerName(null), "AI Manager");
  for (const s of ["off", "less", "normal", "more"]) assert.equal(G.cleanLimits({ speak: s }).speak, s);
  assert.equal(G.cleanLimits({ speak: "loud" }).speak, "less");
  const l = G.cleanLimits({});
  assert.deepEqual([20, 21, 23, 0, 7, 8, 12].map((h) => G.isQuiet(l, h)), [false, true, true, true, true, false, false]);
  assert.equal(G.isQuiet({ ...l, quiet_from: 13, quiet_to: 15 }, 14), true);
  assert.equal(G.isQuiet({ ...l, quiet_from: 9, quiet_to: 9 }, 9), false);
});

const insight = (over = {}) => {
  const bills = [bill(45, [["out", "Membrane", 10, 800]], "Shop A", "9811111101"), bill(5, [["out", "Membrane", 4, 800]], "Shop A", "9811111101"),
    bill(50, [["big", "Motor", 8, 900]], "Sharma Traders", "9811111102"), bill(48, [["big", "Motor", 2, 900]], "Walk in", "9811111103"), bill(6, [["big", "Motor", 2, 900]], "Walk in", "9811111103")];
  const items = [item("out", "Membrane", 0, 500), item("big", "Motor", 20, 600), item("d1", "Old cable", 10, 50), item("d2", "Old case", 2, 400), item("d3", "Old glass", 1, 10)];
  const leads = [...Array.from({ length: 10 }, (_, i) => lead(7 + (i % 7), "indiamart")), lead(1, "whatsapp"), ...Array.from({ length: 3 }, () => lead(0, "form", { status: "new", created_at: new Date(NOW - 5 * 3600_000).toISOString() }))];
  const r = raw({ bills, items, leads, unpaid: [{ balance_paise: 500000, created_at: at(back(45)) }, { balance_paise: 120000, created_at: at(back(31)) }], ...over });
  return { day: DAY, products: G.productCheck(r, DAY), leads: G.leadCheck(r, DAY, NOW), money: G.moneyCheck(r, {}, DAY) };
};

test("what it proposes: the pressing first, each thing once, and nothing the owner already switched on", () => {
  const x = insight(), ps = G.propose(x, {});
  // IndiaMART went quiet: it is named inside the advice about leads, not brought a second time.
  assert.deepEqual(ps.map((p) => p.kind), ["leads_down", "item_out", "item_fall", "watch_payments", "watch_leads", "dead_stock"]);
  assert.deepEqual(ps.map((p) => p.ref), ["leads-down:2026-12-20", "runout:i:out:2026-12", "fall:i:big:2026-12", "watch-pay:2026-12", "watch-leads:2026-12", "dead:2026-12"]);
  assert.deepEqual(ps[0].data.todo, [{ k: "check_src", name: "indiamart" }, { k: "add_src", name: "ad,justdial" }]);
  assert.deepEqual([ps[0].lane, ps[0].action], ["owner", { type: "task", to: ["marketing"], hours: 48 }]);
  // Membrane ran out: one proposal, not a second one for its fall.
  assert.equal(ps.filter((p) => p.ref.includes("i:out")).length, 1);
  assert.deepEqual(ps[1].action, { type: "task", to: ["purchase", "stores"], hours: 24 });
  assert.equal(ps[1].lane, "team");
  assert.deepEqual(ps[2].action, { type: "task", to: ["sales", "support"], hours: 24 });
  assert.equal(ps[2].weight, 8 * 900);
  assert.deepEqual(ps[2].base, { metric: "item_units", key: "i:big", value: 2, day: DAY });
  assert.deepEqual(ps[3].action, { type: "watch", key: "payments" });
  // Switched on already, or the stock switch looks after that item: not proposed, and not a second time as "it fell because it ran out".
  const on = G.propose(x, { leads: true, payments: true }, ["i:out"]);
  assert.deepEqual(on.map((p) => p.ref), ["leads-down:2026-12-20", "fall:i:big:2026-12", "dead:2026-12"]);
  // A portal that went quiet while the others made up for it: its own advice.
  const steady = G.propose(insight({ leads: [...Array.from({ length: 4 }, (_, i) => lead(8 + i, "indiamart")), ...Array.from({ length: 6 }, (_, i) => lead(7 + i, "whatsapp")), ...Array.from({ length: 10 }, (_, i) => lead(1 + (i % 6), "whatsapp"))] }), {});
  assert.deepEqual(steady.filter((p) => p.area === "leads").map((p) => [p.kind, p.ref, p.data.was]), [["src_stopped", "src-stop:indiamart:2026-12", 4]]);
  assert.equal(G.sayProposal(steady.find((p) => p.kind === "src_stopped"), true).title, "IndiaMART से lead आनी बंद हो गई");
  assert.deepEqual(G.propose({ day: DAY, products: G.productCheck(G.NO_RAW, DAY), leads: G.leadCheck(G.NO_RAW, DAY, NOW), money: G.moneyCheck(G.NO_RAW, {}, DAY) }, {}), []);
});

test("the words hold the figures and never an empty one", () => {
  const ps = G.propose(insight(), {});
  for (const hi of [true, false]) for (const p of ps) {
    const s = G.sayProposal(p, hi);
    for (const t of [s.title, s.why, s.plan]) { assert.ok(t.length > 5, `${p.kind}: ${t}`); assert.ok(!/undefined|NaN|null/.test(t), `${p.kind}: ${t}`); }
  }
  const fall = ps.find((p) => p.kind === "item_fall");
  assert.equal(G.sayProposal(fall, true).title, "Motor की बिक्री 80% गिरी");
  assert.equal(G.sayProposal(fall, true).why, "पहले 30 दिन में 10, अब 2। वजह: Sharma Traders पहले 8 लेते थे, इस बार नहीं लिया।");
  assert.equal(G.sayProposal(fall, true).plan, "Sales वाले से कहूँ कि Sharma Traders से बात करे?");
  assert.deepEqual(G.taskOf(fall), { title: "Sharma Traders से बात करें: Motor इस बार नहीं लिया", details: "9811111102\nSharma Traders पहले 8 लेते थे, इस बार नहीं लिया\nपूछकर बताएँ क्यों नहीं लिया और कब लेंगे।" });
  const out = ps.find((p) => p.kind === "item_out");
  assert.equal(G.sayProposal(out, true).title, "Membrane खत्म हो गया");
  assert.equal(G.taskOf(out).title, "Membrane खत्म है: supplier से rate पूछें");
  assert.equal(G.sayProposal(ps.find((p) => p.kind === "watch_payments"), false).title, "₹6,200 on 2 bills is unpaid for over 30 days");
  assert.equal(G.sayProposal(ps.find((p) => p.kind === "dead_stock"), true).why, "लगभग ₹1,310 का माल पड़ा है। जैसे: Old case, Old cable, Old glass");
  const text = G.briefText(ps.slice(0, 2).map((p, i) => ({ n: i + 1, p })), 3);
  assert.ok(text.startsWith("🧠 *AI Manager की सलाह*\n\n*1.* इस हफ़्ते lead 60% कम आईं\nपिछले 7 दिन में 4, उससे पहले 10। IndiaMART से 10 की जगह 0 आईं।\n👉 "), text);
  assert.ok(text.includes("*2.* Membrane खत्म हो गया") && text.includes("*1 हाँ* या *1 नहीं*") && text.endsWith("और 3 सलाह screen पर हैं।"), text);
  // Fewer leads: the advice names the steps, and the same steps become the work.
  assert.equal(G.sayProposal(ps[0], true).plan, "ये काम लगा दूँ: IndiaMART का जोड़ (connection) जाँचें; lead का नया रास्ता जोड़ें, जैसे विज्ञापन, JustDial (CRM → Lead sources)?");
  assert.equal(G.sayProposal(ps[0], false).plan, "Shall I set this going: check the IndiaMART connection; add another way to get leads, such as Ads, JustDial (CRM → Lead sources)?");
  assert.deepEqual(G.taskOf(ps[0]), { title: "Lead बढ़ाएँ: IndiaMART का जोड़ (connection) जाँचें; lead का नया रास्ता जोड़ें, जैसे विज्ञापन, JustDial (CRM → Lead sources)",
    details: "पिछले 7 दिन में 4, उससे पहले 10। IndiaMART से 10 की जगह 0 आईं।\nकरना है: IndiaMART का जोड़ (connection) जाँचें; lead का नया रास्ता जोड़ें, जैसे विज्ञापन, JustDial (CRM → Lead sources)\nविज्ञापन का खर्च (budget) मालिक से पूछकर ही तय करें।" });
  // An order, a price or an offer, and ad money stay the owner's to decide: the work says so (owner, 24 Dec 2026).
  const stock = { kind: "item_fall", data: { name: "Aata", units: 2, was: 10, pct: -80, why: [{ k: "out" }], todo: [{ k: "restock" }, { k: "promote" }] } };
  assert.equal(G.sayProposal(stock, true).plan, "खरीद देखने वाले से कहूँ कि supplier से rate और आने का समय पूछे? Order आपकी हाँ के बाद ही होगा।");
  assert.deepEqual(G.taskOf(stock), { title: "Aata: supplier से rate पूछें (माल खत्म होने से बिक्री गिरी)", details: "पहले 30 दिन में 10 बिके, अब 2।\nRate और कितने दिन में आएगा, यहीं लिख दें। Order मालिक की हाँ के बाद ही करें।" });
  assert.match(G.taskOf({ kind: "item_fall", data: { name: "Tel", units: 3, was: 9, pct: -67, why: [{ k: "price_up", from: 180, to: 199 }], todo: [{ k: "price_check" }, { k: "promote" }] } }).details, /\nदाम, ऑफ़र या छूट मालिक से पूछकर ही तय करें।$/);
  assert.match(G.taskOf({ kind: "leads_down", data: { a: 2, b: 9, pct: -78, why: [{ k: "ad_ended", name: "Diwali" }], todo: [{ k: "ad_again", name: "Diwali" }] } }).details, /\nविज्ञापन का खर्च \(budget\) मालिक से पूछकर ही तय करें।$/);
  assert.doesNotMatch(G.taskOf({ kind: "leads_down", data: { a: 2, b: 9, pct: -78, why: [{ k: "visits_down", from: 9, to: 2 }], todo: [{ k: "share_site" }] } }).details, /budget/);
  assert.equal(G.sayProposal({ kind: "leads_down", data: { a: 2, b: 9, pct: -78, why: [{ k: "unknown" }] } }, true).plan, "इसे ठीक करना आपके काम में जोड़ दूँ?");
  // Every fact and every step has its own words in both languages.
  for (const k of ["share", "up", "new", "buyers", "few_buyers", "repeat", "price_down", "margin", "pair", "out", "out_days", "price_up", "buyer_gone", "fewer_buyers", "returns", "all_down", "src_down", "ad_ended", "no_ads", "visits_down", "unknown"])
    for (const hi of [true, false]) assert.ok(!/undefined|NaN/.test(G.sayWhy({ k, name: "X", n: 2, from: 5, to: 3, pct: -40 }, hi)), k);
  for (const k of ["restock", "call_buyer", "price_check", "ask_returns", "combo", "promote", "ad_again", "ad_start", "ad_check", "check_src", "share_site", "add_src"]) for (const hi of [true, false]) assert.ok(!/undefined|NaN/.test(G.sayTodo({ k, name: "X" }, hi)), k);
});

test("a business with nobody to give work to: the same work is offered for the owner's own list, and no switch is offered", () => {
  const ps = G.propose(insight(), {}, [], false);
  assert.deepEqual(ps.map((p) => p.kind), ["leads_down", "item_out", "item_fall", "dead_stock"]);
  assert.equal(G.sayProposal(ps[1], true).plan, "Supplier से rate पूछना आपके अपने काम में जोड़ दूँ?");
  assert.equal(G.sayProposal(ps[2], true).plan, "ये आपके अपने काम में जोड़ दूँ: Sharma Traders से बात करें?");
  assert.equal(G.sayProposal(ps[2], false).plan, "Shall I add this to your own work: speak to Sharma Traders?");
});

test("a goal that has not begun: all of its days are ahead, and it is not behind", () => {
  const p = G.goalPace({ id: "g", kind: "profit", title: "", target: 31000, from_day: "2027-01-01", to_day: "2027-01-31" }, {}, DAY);
  assert.deepEqual([p.early, p.over, p.behind, p.done, p.daysLeft, p.perDay], [true, false, false, 0, 31, 1000]);
});

test("a goal in one line", () => {
  const g = { id: "g", kind: "sale", title: "", target: 310000, from_day: "2026-12-01", to_day: "2026-12-31" };
  const p = { done: 120000, pct: 39, expected: 230000, behind: true, reached: false, over: false, daysLeft: 8, perDay: 23750, forecast: 155000 };
  assert.equal(G.goalLine(g, p), "🎯 बिक्री: ₹1,20,000 / ₹3,10,000 (39%) — पीछे हैं; अब रोज़ ₹23,750 चाहिए (8 दिन बाकी)");
  assert.equal(G.goalLine({ ...g, kind: "leads", title: "जनवरी की lead", target: 60 }, { ...p, done: 20, pct: 33, behind: false, perDay: 5 }), "🎯 जनवरी की lead: 20 / 60 (33%) — रोज़ 5 चाहिए (8 दिन बाकी)");
  assert.equal(G.goalLine(g, { ...p, done: 320000, pct: 103, reached: true }), "🎯 बिक्री: ₹3,20,000 / ₹3,10,000 (103%) — लक्ष्य पूरा ✅");
});

test("what a step changed is measured only when enough days have passed", () => {
  const x = insight();
  assert.equal(G.measure({ metric: "item_units", key: "i:big", value: 2, day: back(5) }, x), null);
  assert.deepEqual(G.measure({ metric: "item_units", key: "i:big", value: 5, day: back(14) }, x), { value: 2, day: DAY });
  assert.deepEqual(G.measure({ metric: "item_units", key: "i:gone", value: 5, day: back(20) }, x), { value: 0, day: DAY });
  assert.deepEqual(G.measure({ metric: "leads_week", value: 9, day: back(7) }, x), { value: 4, day: DAY });
  assert.equal(G.measure({ metric: "leads_week", value: 9, day: back(6) }, x), null);
  assert.equal(G.measure({}, x), null);
  assert.equal(G.measure(null, x), null);
});

/* ---------------- the whole sale, week against week (launch list B7) ---------------- */
const Y = back(1);                                        // the last full day
const weekOf = (r) => G.weekCheck(r, G.booksByDay(r, back(60), DAY), Y);
const NO_L = { a: 0, b: 0, untouched: 0 }, NO_M = { oldOwed: 0, oldBills: 0 };

test("the week's sale against the week before: full days only, returns taken off, the one item that carries the fall", () => {
  const r = raw({ bills: [
    bill(0, [["a", "Filter", 50, 500]]),                                                        // today: not counted, the day has only begun
    bill(1, [["a", "Filter", 2, 500]]), bill(3, [["b", "Pump", 1, 2000]]), bill(7, [["a", "Filter", 1, 500]]),          // the last 7 full days: 3,500 on 3 bills
    bill(8, [["b", "Pump", 3, 2000]]), bill(10, [["a", "Filter", 4, 500]]), bill(12, [["b", "Pump", 1, 2000]]), bill(14, [["a", "Filter", 2, 500]]),      // the 7 before: 11,000 on 4 bills
    bill(14, [["a", "Filter", 1, 500]], "", "", "return"),                                      // less one returned: 10,500
    bill(15, [["b", "Pump", 9, 2000]]),                                                         // older: not counted
  ] });
  const w = weekOf(r);
  assert.deepEqual(w, { a: 3500, b: 10500, pct: -67, ordersA: 3, ordersB: 4, item: { name: "Pump", from: 8000, to: 2000 } });
  assert.equal(G.saleFell(w), true);
  assert.equal(weekOf(raw({})).pct, null);
  assert.equal(G.saleFell(weekOf(raw({}))), false);
  assert.equal(G.saleFell(undefined), false);
});

test("a fall is never said on tiny numbers, nor under a quarter", () => {
  const few = weekOf(raw({ bills: [bill(9, [["a", "Filter", 1, 900]]), bill(10, [["a", "Filter", 1, 900]])] }));      // ₹1,800 on 2 bills, then nothing
  assert.equal(few.pct, -100); assert.equal(G.saleFell(few), false);
  const twoBig = weekOf(raw({ bills: [bill(9, [["a", "Machine", 1, 50000]]), bill(10, [["a", "Machine", 1, 50000]]), bill(2, [["a", "Machine", 1, 50000]])] }));
  assert.equal(G.saleFell(twoBig), false);                                                      // two bills a week is not a pattern
  const small = weekOf(raw({ bills: [bill(8, [["a", "Tea", 1, 300]]), bill(9, [["a", "Tea", 1, 300]]), bill(10, [["a", "Tea", 1, 300]]), bill(2, [["a", "Tea", 1, 300]])] }));
  assert.equal(small.b, 900); assert.equal(G.saleFell(small), false);                           // under ₹2,000 in the earlier week
  const mild = weekOf(raw({ bills: [bill(8, [["a", "Filter", 4, 500]]), bill(9, [["a", "Filter", 4, 500]]), bill(10, [["a", "Filter", 2, 500]]), bill(2, [["a", "Filter", 4, 500]]), bill(3, [["a", "Filter", 4, 500]])] }));
  assert.equal(mild.pct, -20); assert.equal(G.saleFell(mild), false);
  const quarter = { a: 7500, b: 10000, pct: -25, ordersA: 6, ordersB: 8, item: null };
  assert.equal(G.saleFell(quarter), true);
  assert.equal(G.saleFell({ ...quarter, a: 7600, pct: -24 }), false);
});

test("why the sale fell: only what the records hold; always three small steps", () => {
  // fewer bills, fewer enquiries, one item, enquiries waiting, old money waiting
  const w = { a: 3500, b: 10500, pct: -67, ordersA: 3, ordersB: 6, item: { name: "Pump", from: 8000, to: 2000 } };
  const f = G.saleFall(w, { a: 2, b: 8, untouched: 4 }, { oldOwed: 12000, oldBills: 3 });
  assert.deepEqual(f.why, [{ k: "bills_fewer", from: 6, to: 3 }, { k: "leads_fewer", from: 8, to: 2 }, { k: "item_down", name: "Pump", from: 8000, to: 2000 }]);
  assert.deepEqual(f.todo, [{ k: "answer_leads", n: 4 }, { k: "push_item", name: "Pump" }, { k: "call_old" }]);
  // as many bills, each one smaller; nothing else in the records
  const g = G.saleFall({ a: 6000, b: 10000, pct: -40, ordersA: 5, ordersB: 5, item: null }, NO_L, NO_M);
  assert.deepEqual(g.why, [{ k: "bill_smaller", from: 2000, to: 1200 }]);
  assert.deepEqual(g.todo, [{ k: "call_old" }, { k: "post_offer" }, { k: "see_sells" }]);
  // no bill at all this week: no "smaller bill" is made up; a few enquiries fewer is not called a reason
  const h = G.saleFall({ a: 0, b: 9000, pct: -100, ordersA: 0, ordersB: 4, item: null }, { a: 2, b: 3, untouched: 0 }, { oldOwed: 5000, oldBills: 2 });
  assert.deepEqual(h.why, [{ k: "bills_fewer", from: 4, to: 0 }]);
  assert.deepEqual(h.todo, [{ k: "call_old" }, { k: "post_offer" }, { k: "collect", n: 2, to: 5000 }]);
  for (const x of [f, g, h]) { assert.equal(x.todo.length, 3); for (const t of x.todo) assert.ok(G.STEP_LINK[t.k]?.href.startsWith("/poster"), t.k); }
});

test("the sale fell: one proposal a week, for the owner, in exact and caring words, measured again after a week", () => {
  const week = { a: 3500, b: 10500, pct: -67, ordersA: 3, ordersB: 6, item: { name: "Pump", from: 8000, to: 2000 } };
  const base = { day: DAY, products: G.productCheck(raw({}), DAY), leads: { ...G.leadCheck(raw({}), Y, NOW), a: 2, b: 8, untouched: 4 }, money: G.moneyCheck(raw({}), {}, DAY) };
  assert.equal(G.propose(base, {}).some((p) => p.kind === "sale_down"), false);                 // a check kept before this was built: no week, no proposal
  assert.equal(G.propose({ ...base, week: { ...week, a: 9000, pct: -14 } }, {}).some((p) => p.kind === "sale_down"), false);
  const ps = G.propose({ ...base, week }, {}), p = ps.find((x) => x.kind === "sale_down");
  assert.ok(p);
  assert.match(p.ref, /^sale-down:\d{4}-\d{2}-\d{2}$/);
  assert.equal(p.area, "money"); assert.equal(p.lane, "owner"); assert.deepEqual(p.action, { type: "self" });
  assert.deepEqual(p.base, { metric: "sale_week", value: 3500, day: DAY });
  assert.equal(p.weight, 7000);
  assert.equal(G.propose({ ...base, week }, {}).find((x) => x.kind === "sale_down").ref, p.ref);                      // the same week: the same ref, so it is not brought twice

  const en = G.sayProposal(p, false), hi = G.sayProposal(p, true);
  assert.equal(en.title, "Sales are down 67% this week");
  assert.equal(en.why, "₹3,500 in the last 7 days (3 bills), ₹10,500 in the 7 days before (6). What the records show: fewer bills were made: 3 instead of 6; fewer new enquiries came too: 2 instead of 8; most of the fall is Pump: ₹8,000 before, ₹2,000 now.");
  assert.match(en.plan, /Three small steps:\n1\. speak today to the 4 new enquiries nobody has answered yet\n2\. put out one poster for Pump and send it to your customers\n3\. call or WhatsApp 5 customers/);
  assert.match(en.plan, /I will look again in a week/);
  assert.deepEqual(en.links, [{ href: "/poster/crm", label: "Open enquiries" }, { href: "/poster/create", label: "Make a poster" }]);
  assert.equal(hi.title, "इस हफ़्ते बिक्री 67% कम रही");
  assert.match(hi.why, /पिछले 7 दिन में ₹3,500 \(3 bill\), उससे पहले के 7 दिन में ₹10,500 \(6 bill\)। हिसाब में ये दिखा: bill कम बने: 6 की जगह 3/);
  assert.match(hi.plan, /एक हफ़्ते बाद मैं फिर देखकर बताऊँगा/);
  // every figure in the words stands in the records' own numbers
  for (const n of (en.title + en.why + en.plan).replace(/,/g, "").match(/\d+/g)) assert.ok(["67", "3500", "3", "10500", "6", "2", "8", "8000", "2000", "4", "5", "7", "1"].includes(n), n);
  // no reason in the records: it says so, and names none
  const bare = G.sayProposal({ kind: "sale_down", data: { a: 0, b: 9000, pct: -100, ordersA: 0, ordersB: 4, why: [], todo: [{ k: "call_old" }, { k: "post_offer" }, { k: "see_sells" }] } }, false);
  assert.match(bare.why, /Why: the records show no clear reason\.$/);
  const t = G.taskOf(p);
  assert.match(t.title, /^बिक्री सँभालें \(हफ़्ते में ₹10,500 से ₹3,500\)/); assert.match(t.details, /1\. .*\n2\. .*\n3\. /);

  const later = { ...base, day: DAY, week: { ...week, a: 8200 } };
  assert.deepEqual(G.measure({ metric: "sale_week", value: 3500, day: back(7) }, later), { value: 8200, day: DAY });
  assert.equal(G.measure({ metric: "sale_week", value: 3500, day: back(6) }, later), null);
  assert.equal(G.measure({ metric: "sale_week", value: 3500, day: back(9) }, base), null);      // no week in the check: not measured
  assert.ok(G.byUrgency({ kind: "sale_down" }, { kind: "leads_down" }) < 0);
});
