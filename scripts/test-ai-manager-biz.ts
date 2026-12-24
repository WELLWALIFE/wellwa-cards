// npx tsx scripts/test-ai-manager-biz.ts — the figures from the books, the work found in them, and the check on an answer's figures.
import { nextStep, niceNumber, setupState } from "../src/lib/ai-manager-setup";
import { NO_BIZ, bizFigures, cleanWatch, findWork, foundInTurn, inStock, istDay, period, planFound, strangeFigures, type BizRaw, type Found } from "../src/lib/ai-manager-biz-calc";
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail += 1; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` — got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };
const day = "2026-12-24", now = Date.parse("2026-12-24T12:00:00+05:30");
const bill = (id: string, at: string, rupees: number, x: Partial<BizRaw["bills"][number]> = {}) => ({ id, kind: "sale", code: `B/${id}`, customer_name: "Sharma", customer_phone: "+919800000001", lines: [{ name: "Aura Plus", qty: 1 }], total_paise: rupees * 100, balance_paise: 0, profit_paise: rupees * 20, due_date: null, created_at: at, ...x });
const raw: BizRaw = { ...NO_BIZ,
  bills: [bill("1", "2026-12-24T09:00:00+05:30", 125000), bill("2", "2026-12-02T09:00:00+05:30", 90000, { lines: [{ name: "Aura 5", qty: 2 }] }), bill("3", "2026-12-03T09:00:00+05:30", 45000, { kind: "return", lines: [{ name: "Aura 5", qty: 1 }] }), bill("4", "2026-12-01T00:10:00+05:30", 1000), bill("5", "2026-11-30T23:50:00+05:30", 7000)],
  unpaid: [{ id: "2", code: "B/2", customer_name: "Verma", customer_phone: "+919800000002", balance_paise: 2000000, due_date: "2026-12-10", created_at: "2026-12-02T09:00:00+05:30" }, { id: "9", code: "B/9", customer_name: "Naya", customer_phone: "", balance_paise: 50000, due_date: null, created_at: "2026-12-22T09:00:00+05:30" }],
  purchases: [{ id: "p", supplier_name: "Water Co", total_paise: 30000000, paid_paise: 10000000, bill_date: "2026-12-05", created_at: "2026-12-06T09:00:00Z", status: "received", lines: [] }, { id: "q", supplier_name: "Water Co", total_paise: 500, paid_paise: 0, bill_date: null, created_at: "2026-12-06T09:00:00Z", status: "ordered", lines: [{ name: "Filter", qty: 10 }] }],
  items: [{ id: "i1", name: "Aura Plus", brand: "", model: "", variant: "", kind: "accessory", qty: 0, low_qty: 2, serial: true }, { id: "i2", name: "", brand: "Well", model: "Filter", variant: "", kind: "part", qty: 40, low_qty: 5, serial: false }, { id: "i3", name: "Visit", brand: "", model: "", variant: "", kind: "service", qty: 0, low_qty: 9, serial: false }],
  units: [{ item_id: "i1" }, { item_id: "i1" }],
  expenses: [{ day: "2026-12-04", category: "rent", amount_paise: 2500000, note: "" }, { day: "2026-11-04", category: "rent", amount_paise: 99, note: "" }],
  leads: [{ id: "a", name: "Asha", phone: "+911", status: "new", created_at: "2026-12-23T09:00:00+05:30", next_follow_up: null }, { id: "b", name: "Fresh", phone: "+912", status: "new", created_at: "2026-12-24T11:30:00+05:30", next_follow_up: null }, { id: "c", name: "Old", phone: "+913", status: "new", created_at: "2026-11-05T09:00:00+05:30", next_follow_up: null }, { id: "d", name: "Late", phone: "+914", status: "contacted", created_at: "2026-12-01T09:00:00+05:30", next_follow_up: "2026-12-20T09:00:00+05:30" }, { id: "e", name: "Won", phone: "+915", status: "won", created_at: "2026-12-01T09:00:00+05:30", next_follow_up: "2026-12-20T09:00:00+05:30" }],
  sales: [{ id: "s1", items: [{ name: "Aura Plus", qty: 1 }], amount_paise: 12500000, paid_paise: 0, sold_at: "2026-12-24T10:00:00+05:30", lead: { name: "Sharma", phone: "9800000001" } }],
};
eq("India's day, just after midnight", [istDay("2026-12-01T00:10:00+05:30"), istDay("2026-11-30T23:50:00+05:30")], ["2026-12-01", "2026-11-30"]);
const m = period(raw, "2026-12-01", day);
eq("month: bills, sale less the return", [m.bills, m.sale, m.returned], [3, 171000, 45000]);
eq("month: goods, returns taken off, CRM copy not added", m.items, [{ name: "Aura Plus", qty: 2 }, { name: "Aura 5", qty: 1 }]);
eq("month: CRM sales apart", [m.crm_sales, m.crm_sale_amount], [1, 125000]);
eq("month: purchases received only, expenses", [m.purchases, m.purchase_amount, m.expenses, m.expense_by], [1, 300000, 25000, { rent: 25000 }]);
eq("CRM alone: goods come from the CRM", period({ ...NO_BIZ, sales: raw.sales }, day, day).items, [{ name: "Aura Plus", qty: 1 }]);
eq("stock: serial goods by pieces, no service", inStock(raw), [{ id: "i1", name: "Aura Plus", left: 2, low: 2 }, { id: "i2", name: "Well Filter", left: 40, low: 5 }]);
const f = bizFigures(raw, day, now);
eq("owed by customers / to suppliers", [f.customers_owe.total, f.customers_owe.list[0].customer, f.we_owe_suppliers.total], [20500, "Verma", 200000]);
eq("low stock", f.stock_low, [{ name: "Aura Plus", left: 2 }]);
eq("leads: not touched, late", [f.leads.not_contacted_names, f.leads.follow_up_late_names], [["Asha"], ["Late"]]);
eq("last month", [f.last_month.bills, f.last_month.sale], [1, 7000]);
const all = { leads: true, stock: true, payments: true, sales: true }, kinds = ["sales", "dispatch", "service"];
eq("work found, one sale once", findWork(raw, all, day, now, kinds).map((x) => x.ref), [`leads:${day}`, `followup:${day}`, "low:i1:2026-12", "pay:2:2026-12", `deliver:9800000001:${day}`, `install:9800000001:${day}`]);
eq("nothing switched on → nothing", findWork(raw, {}, day, now, kinds), []);
eq("no delivery or service team → no such work", findWork(raw, { sales: true }, day, now, ["sales"]), []);
eq("an old sale brings no work", findWork(raw, { sales: true }, "2026-12-26", now + 2 * 86400_000, kinds), []);
eq("its own stock list too", findWork(NO_BIZ, { stock: true }, day, now, kinds, [{ id: "z", name: "Plate", left: 1 }]).map((x) => x.ref), ["low:z:2026-12"]);
eq("nothing in the books → nothing", findWork(NO_BIZ, all, day, now, kinds), []);
// Which of it goes out now: what was given is left out, the kinds take turns, and a day has a limit for the business and for a person.
const F = (ref: string, to = ["purchase"]): Found => ({ ref, to, title: ref, details: "", hours: 24 });
const many = [F("leads:d", ["sales"]), F("low:a:m"), F("low:b:m"), F("low:c:m"), F("low:d:m"), F("pay:1:m", ["accounts"]), F("pay:2:m", ["accounts"]), F("deliver:x", ["dispatch"]), F("odd:1")];
eq("found work: the kinds take turns, low stock after the rest", foundInTurn(many, []).map((x) => x.ref), ["leads:d", "deliver:x", "pay:1:m", "low:a:m", "odd:1", "pay:2:m", "low:b:m", "low:c:m", "low:d:m"]);
eq("found work: what was given is left out, and nothing comes twice", foundInTurn([...many, F("low:a:m")], ["low:a:m", "leads:d", "pay:1:m"]).map((x) => x.ref), ["deliver:x", "pay:2:m", "low:b:m", "odd:1", "low:c:m", "low:d:m"]);
const desk: Record<string, string> = { sales: "S", purchase: "P", accounts: "A", dispatch: "D" };
const pickOne = (f: Found, full: (id: string) => boolean) => { const id = desk[f.to[0]]; return id && !full(id) ? { id } : null; };
eq("found work: a person's share for the day", planFound(foundInTurn(many, []), { all: 0, by: {} }, pickOne, { day: 20, person: 2 }).map((x) => `${x.work.ref}>${x.to.id}`), ["leads:d>S", "deliver:x>D", "pay:1:m>A", "low:a:m>P", "odd:1>P", "pay:2:m>A"]);
eq("found work: the day's limit for the business counts what went out earlier today", planFound(foundInTurn(many, []), { all: 17, by: { S: 2 } }, pickOne, { day: 20, person: 2 }).map((x) => x.work.ref), ["deliver:x", "pay:1:m", "low:a:m"]);
eq("found work: the day is full → nothing", planFound(foundInTurn(many, []), { all: 20, by: {} }, pickOne), []);
eq("found work: thirty low items do not hold back a payment, and one person gets six", planFound(foundInTurn([...Array.from({ length: 30 }, (_, i) => F(`low:${i}:m`)), F("pay:9:m", ["accounts"])], []), { all: 0, by: {} }, pickOne).map((x) => x.work.ref), ["pay:9:m", "low:0:m", "low:1:m", "low:2:m", "low:3:m", "low:4:m", "low:5:m"]);
eq("found work: nobody for it → that piece waits, the next is tried", planFound([F("x:1", ["nobody"]), F("pay:1:m", ["accounts"])], { all: 0, by: {} }, pickOne).map((x) => x.work.ref), ["pay:1:m"]);
eq("switches: only true counts", cleanWatch({ leads: true, stock: "yes", x: 1, line: "business" }), { leads: true, stock: false, payments: false, sales: false, line: "business" });
eq("switches: junk", cleanWatch(null), { leads: false, stock: false, payments: false, sales: false });
eq("answer: figures from the data pass", strangeFigures("इस महीने ₹1,71,000 की बिक्री, 3 bill", JSON.stringify(f)), []);
eq("answer: an invented figure is caught", strangeFigures("बिक्री ₹1,72,000 और १,७१,००० हुई", JSON.stringify(f)), ["172000"]);
const base = { owner_phone: "", enabled: false, depts: 0, people: [], ownNumber: true };
eq("setup: starts with the number", [setupState(base).length, nextStep(setupState(base))], [6, "line"]);
eq("setup: before the database step, four steps", setupState({ ...base, ownNumber: false }).map((x) => x.key), ["you", "teams", "people", "on"]);
const well = { line_phone: "+919728411011", owner_phone: "+918607447888", enabled: false, depts: 8, ownNumber: true, people: [{ phone: "+918889879846", active: true }, { phone: "+919728411011", active: true }] };
eq("setup: a person with the AI Manager's number is not finished", nextStep(setupState(well)), "people");
eq("setup: their number changed → what to look after is next", nextStep(setupState({ ...well, people: [{ phone: "+918889879846", active: true }] })), "watch");
eq("setup: all but the switch", nextStep(setupState({ ...well, people: [{ phone: "+918889879846", active: true }], watch: { set: true } })), "on");
eq("setup: business number chosen", setupState({ ...base, watch: { line: "business" } })[0].done, true);
eq("number to read", [niceNumber("+919728411011"), niceNumber(""), niceNumber("+14155550100")], ["97284 11011", "", "+14155550100"]);
console.log(fail ? `${fail} FAILED` : "ALL PASS"); process.exit(fail ? 1 : 0);
