// For the tests of the books only: a made-up shop that writes papers the way the app does, day by day, from a number (the same number
// gives the same shop). Every name and number is invented. Used by books.test.mjs and the tests beside it; no page reads this file.
export const rnd = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const uid = (n, k = 0) => `00000000-0000-4000-8${String(k).padStart(3, "0")}-${String(n).padStart(12, "0")}`;
const add = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
export const OWN = "07";

/** M = lib/mobile.ts, G = lib/gst.ts */
export function makeShop({ M, G }, seed, { from = "2025-12-10", to = "2027-05-20", begin = "2026-04-01", entity = "prop", busy = 1 } = {}) {
  const r = rnd(seed), one = (a) => a[Math.floor(r() * a.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1)), yes = (p) => r() < p;
  const gstin = (first14) => first14 + G.gstinEnd(first14);
  const SELLERS = [
    { name: "TEST Wholesale", phone: "9000000001", gstin: gstin("07TESTA0002B1Z") }, { name: "Test wholesale (Karol Bagh)", phone: "", gstin: gstin("07TESTA0002B1Z") },
    { name: "TEST Far Traders", phone: "9000000002", gstin: gstin("27TESTB0004D1Z") }, { name: "TEST Small Seller", phone: "9000000003", gstin: "" }, { name: "TEST Bazaar", phone: "", gstin: "" },
  ];
  const BUYERS = [
    { name: "", phone: "", gstin: "", state: "" }, { name: "TEST Asha", phone: "9100000001", gstin: "", state: "" }, { name: "Asha ji", phone: "9100000001", gstin: "", state: "" },
    { name: "TEST Bharat Stores", phone: "9100000002", gstin: gstin("07TESTC0005E1Z"), state: "07" }, { name: "TEST Far Buyer", phone: "9100000003", gstin: gstin("27TESTD0006F1Z"), state: "27" }, { name: "TEST Chandan", phone: "", gstin: "", state: "" },
  ];
  const goods = [
    ...["Cover", "Glass", "Charger", "Cable", "Earphone"].map((name, i) => ({ id: uid(i + 1), name, kind: "part", serial: false, qty: int(0, 30), cost_paise: int(20, 900) * 100, price: 0, bp: one([1800, 1800, 1200, 500, 0]) })),
    ...["Phone A", "Phone B"].map((name, i) => ({ id: uid(i + 20), name, kind: "phone", serial: true, qty: 0, cost_paise: int(6000, 20000) * 100, price: 0, bp: 1800 })),
    { id: uid(40), name: "Fitting", kind: "service", serial: false, qty: 0, cost_paise: 0, price: 0, bp: 1800 },
  ];
  for (const g of goods) g.price = g.kind === "service" ? 25000 : Math.round((g.cost_paise * (1.25 + r())) / 100) * 100 - (yes(0.3) ? 1 : 0);
  const shelf = new Map(goods.map((g) => [g.id, g.qty])), units = [], bills = [], purchases = [], papers = [], expenses = [], jobs = [], slips = [], moves = [];
  const first = new Map(goods.map((g) => [g.id, g.qty]));
  let n = 100; const id = (k) => uid(++n, k);
  const own = (item, day, q, bill) => moves.push({ item, day, n: q, bill });
  const newUnit = (g, cost, purchase) => { const u = { id: id(5), item_id: g.id, status: "in_stock", cost_paise: cost, purchase_id: purchase, bill_id: null, imei: String(350000000000000 + n) }; units.push(u); return u; };
  for (const g of goods.filter((x) => x.serial)) for (let i = 0; i < 2; i++) { newUnit(g, g.cost_paise, null); first.set(g.id, (first.get(g.id) ?? 0) + 1); }
  let day = from, k = 0; const now = () => new Date(Date.parse(`${day}T00:05:00+05:30`) + k++ * 180_000).toISOString();
  const totals = (b) => M.billTotals(M.billInputOf(b), { gstOn: b.gst_on, stateCode: OWN });
  const settle = (b) => { const t = totals(b); b.total_paise = t.total; b.gst_paise = t.gst; b.profit_paise = t.profit; b.balance_paise = Math.max(0, t.total - b.payments.reduce((a, p) => a + p.paise, 0)); if (b.status !== "cancelled") b.status = b.balance_paise > 0 ? "open" : "paid"; return b; };
  const mode = () => one(["cash", "cash", "upi", "card", "bank", "cheque"]);
  const line = (g, qty, o = {}) => ({ itemId: g.id, name: g.name, hsn: "8517", qty, price: g.price, discount: yes(0.15) ? Math.round(g.price * qty * 0.05) : 0, gstBp: g.bp, imei: "", unitId: "", warrantyMonths: 0, cost: g.cost_paise, ...o });
  /** goods for a bill or a challan, off the shelf */
  const take = (count) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const g = one(goods); if (out.some((l) => l.itemId === g.id)) continue;
      if (g.kind === "service") out.push(line(g, 1));
      else if (g.serial) { const u = units.find((x) => x.item_id === g.id && x.status === "in_stock"); if (u) { u.status = "sold"; out.push(line(g, 1, { imei: u.imei, unitId: u.id, cost: u.cost_paise })); } }
      else { const q = Math.min(shelf.get(g.id), int(1, 3)); if (q > 0) { shelf.set(g.id, shelf.get(g.id) - q); out.push(line(g, q)); } }
    }
    if (!out.length || yes(0.05)) out.push({ ...line(goods[7], 1), itemId: "", name: "Written by hand", cost: yes(0.5) ? 4000 : 0 });
    return out;
  };
  const putBack = (lines, only) => lines.forEach((l) => { if (!l.itemId || (only && !only(l))) return; const g = goods.find((x) => x.id === l.itemId); if (g.kind === "service") return; if (l.unitId) units.find((u) => u.id === l.unitId).status = "in_stock"; else shelf.set(g.id, shelf.get(g.id) + l.qty); });
  const sold = (b, sign = -1) => b.lines.forEach((l) => { const g = goods.find((x) => x.id === l.itemId); if (g && g.kind !== "service") own(g.id, G_day(b.created_at), sign * l.qty, b.id); });
  const G_day = (iso) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
  const newBill = (who, lines, o = {}) => ({ id: id(1), owner_id: "o", kind: "sale", number: n, fin_year: "", code: `MB/${n}`, status: "open", customer_name: who.name, customer_phone: who.phone, customer_gstin: who.gstin, customer_state: who.state, lines, payments: [], discount_paise: 0, total_paise: 0, gst_on: !yes(0.08), created_at: now(), ref_bill_id: null, store: "", notes: "", ...o });

  const buy = () => {
    const s = one(SELLERS), at = now(), pid = id(2), lines = [];
    for (let i = int(1, 3); i > 0; i--) { const g = one(goods.filter((x) => x.kind !== "service" && !lines.some((l) => l.itemId === x.id))); const cost = Math.max(100, Math.round((g.cost_paise * (0.8 + r() * 0.4)) / 100) * 100), qty = g.serial ? int(1, 2) : int(2, 20); lines.push({ itemId: g.id, name: g.name, qty, cost, imeis: [] }); }
    const inter = G.interOf(s.gstin, OWN) === true, kind = one(["tax", "tax", "tax", "none", null]), rcm = kind === "tax" && yes(0.1), sum = lines.reduce((a, l) => a + l.qty * l.cost, 0);
    const gst = kind ? G.draftGst({ ...G.newTax(), kind, inter, rcm, with: rcm ? false : yes(0.6) }, lines.map((l) => ({ name: l.name, hsn: "8517", bp: goods.find((g) => g.id === l.itemId).bp, amount: l.qty * l.cost })), inter) : null;
    if (gst?.rows.length && yes(0.15)) gst.rows[0].credit = false;
    const total = G.billTotalOf(sum, gst), bill_date = yes(0.4) && day > add(from, 5) ? add(day, -int(0, 4)) : null;
    const p = { id: pid, supplier_name: s.name, supplier_phone: s.phone, supplier_gstin: s.gstin, bill_no: `S/${n}`, bill_date, created_at: at, total_paise: total, paid_paise: one([0, total, Math.round(total / 3)]), notes: yes(0.2) ? "Box 3" : "", gst, lines };
    purchases.push(p);
    for (const l of lines) { const g = goods.find((x) => x.id === l.itemId); if (g.serial) for (let i = 0; i < l.qty; i++) newUnit(g, l.cost, pid); else shelf.set(g.id, shelf.get(g.id) + l.qty); g.cost_paise = l.cost; own(g.id, bill_date ?? day, l.qty); }
  };
  const paySeller = () => {
    const p = one(purchases.filter((x) => x.paid_paise < x.total_paise && !x.notes.startsWith("Old"))); if (!p) return;
    const due = p.total_paise - p.paid_paise, paise = yes(0.5) ? due : Math.max(1, Math.round(due * r())), at = now();
    p.paid_paise += paise;
    if (yes(0.5)) p.notes = [p.notes, `Paid ₹${Math.round(paise / 100)} on ${day} (TEST)`].filter(Boolean).join(" · ").slice(-300);
    else papers.push(paper("voucher", { party_name: p.supplier_name, party_phone: p.supplier_phone, party_gstin: p.supplier_gstin, total_paise: paise, purchase_id: p.id, created_at: at, meta: { mode: mode(), ref: "" } }));
  };
  const paper = (kind, o) => ({ id: id(3), owner_id: "o", kind, code: `${kind.slice(0, 2).toUpperCase()}/${n}`, status: "open", party_name: "", party_phone: "", party_gstin: "", party_state: "", lines: [], discount_paise: 0, total_paise: 0, gst_paise: 0, gst_on: true, meta: {}, notes: "", from_id: null, from_bill: null, bill_id: null, purchase_id: null, expense_id: null, created_at: "", ...o });
  const sendBack = () => {
    const p = one(purchases.filter((x) => !x.notes.startsWith("Old"))); if (!p) return;
    const lines = p.lines.flatMap((l) => { const g = goods.find((x) => x.id === l.itemId); if (g.serial) { const u = units.find((x) => x.purchase_id === p.id && x.item_id === g.id && x.status === "in_stock"); if (!u) return []; u.status = "returned"; return [{ ...line(g, 1), price: l.cost, discount: 0, cost: l.cost, unitId: u.id }]; } const q = Math.min(1, shelf.get(g.id)); if (!q) return []; shelf.set(g.id, shelf.get(g.id) - q); return [{ ...line(g, q), price: l.cost, discount: 0, cost: l.cost }]; }).slice(0, 3);
    if (!lines.length) return;
    const total = lines.reduce((a, l) => a + l.qty * l.cost, 0), adjusted = Math.min(total, p.total_paise - p.paid_paise), inter = G.interOf(p.supplier_gstin, OWN) === true;
    const gst = p.gst?.kind === "tax" && yes(0.8) ? G.draftGst({ ...G.newTax(), kind: "tax", inter, rcm: p.gst.rcm, with: p.gst.with }, lines.map((l) => ({ name: l.name, hsn: "8517", bp: goods.find((g) => g.id === l.itemId).bp, amount: l.qty * l.cost })), inter) : null;
    p.paid_paise += adjusted; papers.push(paper("debit", { party_name: p.supplier_name, party_phone: p.supplier_phone, party_gstin: yes(0.5) ? p.supplier_gstin : "", lines, total_paise: total, purchase_id: p.id, created_at: now(), meta: { adjusted, ...(gst ? { gst } : {}) } }));
    for (const l of lines) own(l.itemId, day, -l.qty);
  };
  const sell = () => {
    const who = one(BUYERS), b = newBill(who, take(int(1, 3)));
    b.discount_paise = yes(0.2) ? Math.min(int(1, 50) * 100, totals(b).total) : 0; let left = totals(b).total; const pay = (m, paise, ref = "", at = b.created_at) => { const x = Math.min(left, paise); if (x > 0) { b.payments.push({ mode: m, paise: x, ref, at }); left -= x; } return Math.max(0, x); };
    for (const a of papers.filter((p) => p.kind === "receipt" && p.party_phone && p.party_phone === who.phone && p.status === "open")) { const free = a.total_paise - a.meta.uses.reduce((s, u) => s + u.paise, 0), x = pay(a.meta.mode, free, `Advance ${a.code}`, a.created_at); if (x) { a.meta.uses.push({ bill: b.id, paise: x }); if (x === free) a.status = "done"; } }
    const how = r();
    if (how < 0.06 && left > 100) { const x = pay("other", Math.round(left * 0.4), "Exchange Old phone"); const g = goods[5], pid = id(2); purchases.push({ id: pid, supplier_name: who.name || "Customer", supplier_phone: who.phone, supplier_gstin: "", bill_no: b.code, bill_date: null, created_at: b.created_at, total_paise: x, paid_paise: x, notes: `Old phone taken in exchange on bill ${b.code}`, gst: null, lines: [{ itemId: g.id, name: g.name, qty: 1, cost: x, imeis: [] }] }); newUnit(g, x, pid); own(g.id, day, 1); }
    else if (how < 0.12) pay("other", 2000, "Points 20");
    else if (how < 0.2) { pay("cash", Math.round(left * 0.2)); pay("other", left, "EMI Test Finance"); }
    else if (how < 0.26) pay("other", left, "Razorpay plink_TEST pay_TEST");
    if (yes(0.75)) { if (yes(0.2)) pay(mode(), Math.round(left / 2)); pay(mode(), left); } else if (yes(0.5)) pay(mode(), Math.round(left * r()));
    bills.push(settle(b)); sold(b);
  };
  const collect = () => { const b = one(bills.filter((x) => x.kind === "sale" && x.status === "open")); if (!b) return; b.payments.push({ mode: mode(), paise: yes(0.6) ? b.balance_paise : Math.max(1, Math.round(b.balance_paise * r())), ref: "", at: now() }); settle(b); };
  const back = () => {
    const b = one(bills.filter((x) => x.kind === "sale" && x.status !== "cancelled" && !x.job && !x.challan)); if (!b) return;
    const did = M.returnedQty(b, bills.filter((x) => x.ref_bill_id === b.id)), want = b.lines.map((l, i) => (yes(0.6) ? Math.min(1, l.qty - (did[i] ?? 0)) : 0)); if (!want.some((q) => q > 0)) return;
    const lines = M.returnLines(b, did, want); if (!lines) return;
    const c = newBill({ name: b.customer_name, phone: b.customer_phone, gstin: b.customer_gstin, state: b.customer_state }, lines, { kind: "return", gst_on: b.gst_on, ref_bill_id: b.id }); c.code = `CN/${n}`;
    const t = totals(c).total, adjust = Math.min(t, b.balance_paise), refund = t - adjust;
    if (refund) c.payments.push({ mode: mode(), paise: refund, ref: "", at: c.created_at });
    if (adjust) { b.payments.push({ mode: "other", paise: adjust, ref: `Return ${c.code}`, at: c.created_at }); settle(b); }
    settle(c); bills.push(c); putBack(lines); sold(c, 1);
  };
  const cancel = () => {
    const b = one(bills.filter((x) => x.kind === "sale" && x.status !== "cancelled" && !x.job && !x.challan && !bills.some((y) => y.ref_bill_id === x.id))); if (!b) return;
    b.status = "cancelled"; putBack(b.lines); for (let i = moves.length - 1; i >= 0; i--) if (moves[i].bill === b.id) moves.splice(i, 1);
    for (const a of papers) if (a.kind === "receipt" && a.meta.uses?.some((u) => u.bill === b.id)) { a.meta.uses = a.meta.uses.filter((u) => u.bill !== b.id); a.status = "open"; }
  };
  const spend = () => {
    const e = { id: id(4), owner_id: "o", day: yes(0.2) ? add(day, -int(0, 3)) : day, category: one(["rent", "power", "tea", "transport", "phone", "outside", "shop", "ads", "other"]), amount_paise: int(50, 5000) * 100 + (yes(0.1) ? 50 : 0), mode: one(["cash", "upi", "card", "bank"]), note: "", store: "", created_at: now() };
    expenses.push(e); if (yes(0.2)) papers.push(paper("voucher", { party_name: "TEST Painter", total_paise: e.amount_paise, expense_id: e.id, created_at: e.created_at, meta: { mode: e.mode === "bank" && yes(0.5) ? "cheque" : e.mode } }));
  };
  const advance = () => { const who = one(BUYERS.filter((b) => b.phone)); papers.push(paper("receipt", { party_name: who.name, party_phone: who.phone, party_gstin: who.gstin, total_paise: int(5, 60) * 10000, created_at: now(), meta: { mode: mode(), advance: true, uses: [] } })); };
  const challan = () => {
    const open = papers.filter((p) => p.kind === "challan" && p.status === "open");
    if (open.length && yes(0.5)) {
      const c = one(open), lines = c.lines.map(({ back: b, ...l }) => ({ ...l, qty: l.qty - (b ?? 0) })).filter((l) => l.qty > 0); if (!lines.length) { c.status = "done"; return; }
      const b = newBill(BUYERS[1], lines, { challan: true }); if (yes(0.7)) b.payments.push({ mode: mode(), paise: totals(b).total, ref: "", at: b.created_at }); bills.push(settle(b)); sold(b); c.status = "done"; c.bill_id = b.id; return;
    }
    const lines = take(2).filter((l) => l.itemId && l.itemId !== uid(40)); if (!lines.length) return;
    if (yes(0.4) && !lines[0].unitId && lines[0].qty > 1) { lines[0].back = 1; shelf.set(lines[0].itemId, shelf.get(lines[0].itemId) + 1); }
    papers.push(paper("challan", { party_name: "TEST Asha", party_phone: "9100000001", lines, created_at: now() }));
  };
  const job = () => {
    const open = jobs.filter((j) => !j.bill_id && j.status !== "cancelled");
    if (open.length && yes(0.5)) {
      const j = one(open);
      if (yes(0.15)) { j.status = "cancelled"; j.payments = []; j.parts.forEach((p) => shelf.set(p.itemId, shelf.get(p.itemId) + p.qty)); j.parts = []; return; }
      const lines = [...j.parts.map((p) => ({ ...line(goods.find((g) => g.id === p.itemId), p.qty), price: p.price, discount: 0, cost: p.cost })), { ...line(goods[7], 1), itemId: "", name: "Repair", hsn: "9987", price: int(200, 900) * 100, discount: 0, cost: 0 }];
      const b = newBill(BUYERS[2], lines, { job: true, customer_name: j.customer_name, customer_phone: j.customer_phone, customer_gstin: "", customer_state: "" }); let left = totals(b).total;
      for (const p of j.payments) { const x = Math.min(left, p.paise); if (x > 0) b.payments.push({ ...p, paise: x }); left -= x; }
      if (left > 0 && yes(0.8)) b.payments.push({ mode: mode(), paise: left, ref: "", at: now() });
      j.bill_id = b.id; j.status = "delivered"; bills.push(settle(b)); sold(b); return;
    }
    const parts = yes(0.6) ? goods.filter((g) => g.kind === "part" && shelf.get(g.id) > 0).slice(0, 1).map((g) => { shelf.set(g.id, shelf.get(g.id) - 1); return { itemId: g.id, name: g.name, qty: 1, price: g.price, cost: g.cost_paise }; }) : [];
    const at = now(); jobs.push({ id: id(6), code: `JOB/${n}`, status: "received", customer_name: "TEST Asha", customer_phone: "9100000001", parts, labour_paise: 0, payments: yes(0.6) ? [{ mode: mode(), paise: 10000, ref: "", at: now() }] : [], bill_id: null, created_at: at });
  };
  const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const salary = () => {
    const m = add(day, -10); for (const person of ["TEST Dinesh", "TEST Esha"]) {
      const data = { basic: int(80, 150) * 10000, allow: yes(0.4) ? 50000 : 0, overtime: 0, cut: yes(0.3) ? 30000 : 0, advance: yes(0.3) ? 100000 : 0, pf: yes(0.3) ? 60000 : 0, mode: one(["cash", "upi", "bank"]) };
      const s = { id: id(7), kind: "salary", title: `${NAMES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`, person, phone: "", day: null, status: "due", data, created_at: now() }; slips.push(s);
      if (yes(0.75)) { const e = { id: id(4), owner_id: "o", day, category: "salary", amount_paise: Math.max(0, data.basic + data.allow - data.cut - data.advance - data.pf), mode: "cash", note: `Salary ${person}`, store: "", created_at: now() }; expenses.push(e); s.status = "paid"; s.day = yes(0.3) ? add(day, -1) : day; data.expenseId = e.id; }
    }
  };
  for (; day <= to; day = add(day, 1)) {
    k = 0; if (day.endsWith("-05")) salary();
    for (const [p, f] of [[0.18, buy], [0.12, paySeller], [0.03, sendBack], [0.75, sell], [0.35, sell], [0.2, collect], [0.06, back], [0.02, cancel], [0.25, spend], [0.05, advance], [0.05, challan], [0.12, job]]) if (yes(Math.min(1, p * busy))) f();
  }
  for (const g of goods) g.qty = shelf.get(g.id);
  const V = (o) => ({ id: id(8), code: `V/${n}`, who: "", about: "", ref: "", ca: false, cancelled: false, created_by_name: "TEST", src: "hand", created_at: `${o.day}T09:00:00.000Z`, ...o });
  const accounts = [
    { id: "b1", kind: "bank", name: "TEST Bank 1", opening: 10000000, data: {}, active: true }, { id: "b2", kind: "bank", name: "TEST Bank 2", opening: 0, data: {}, active: true },
    { id: "l1", kind: "loan", name: "TEST Loan", opening: -20000000, data: { lender: "TEST Loan", day: "2025-06-10", principal: 30000000, bp: 1200, emi: 1500000, first: "2025-07-10", from: "bank:b1", auto: true, secured: true }, active: true },
    { id: "l2", kind: "loan", name: "TEST Van loan", opening: null, data: { lender: "TEST Van loan", day: "2026-08-15", principal: 50000000, bp: 950, emi: 1600000, first: "2026-09-15", from: "bank:b1", into: "bank:b2", auto: true, secured: true }, active: true },
    { id: "a1", kind: "asset", name: "Shop furniture", opening: 5400000, data: { cls: "furniture", cost: 8000000, bought: "2024-05-01", way: "it", bp: 1000, life: 10 }, active: true },
    { id: "a2", kind: "asset", name: "Van", opening: null, data: { cls: "car", cost: 60000000, bought: "2026-11-20", way: "it", bp: 1500, life: 8, from: "bank:b2" }, active: true },
    { id: "a3", kind: "asset", name: "Computer", opening: null, data: { cls: "computer", cost: 4000000, bought: "2026-06-02", way: "wdv", bp: 6316, life: 3, from: "suppliers", vendor: "TEST Computers", gst: { igst: 0, cgst: 360000, sgst: 360000 }, sold: "2027-04-20", got: 1500000, into: "cash" }, active: true },
    ...(entity === "firm" || entity === "llp" ? [{ id: "p1", kind: "partner", name: "TEST Partner One", opening: -30000000, data: { share: 6000 }, active: true }, { id: "p2", kind: "partner", name: "TEST Partner Two", opening: -20000000, data: { share: 4000 }, active: true }] : []),
  ];
  const vouchers = [
    V({ kind: "contra", day: "2026-05-02", lines: [{ acc: "bank:b1", p: 2000000 }, { acc: "cash", p: -2000000 }] }), V({ kind: "payment", day: "2026-07-07", lines: [{ acc: "drawings", p: 1500000 }, { acc: "cash", p: -1500000 }] }),
    V({ kind: "payment", day: "2026-12-04", who: "TEST Dinesh", lines: [{ acc: "staff_adv", party: "n:test dinesh", name: "TEST Dinesh", p: 200000 }, { acc: "cash", p: -200000 }] }),
    V({ kind: "receipt", day: "2027-04-08", lines: [{ acc: "bank:b1", p: 4000000 }, { acc: entity === "company" ? "share_capital" : "capital", p: -4000000 }] }),
    V({ kind: "journal", day: "2027-03-31", ca: true, lines: [{ acc: "audit_fee", p: 1500000 }, { acc: "audit_pay", p: -1500000 }] }), V({ kind: "payment", day: "2026-09-09", cancelled: true, lines: [{ acc: "rent", p: 999 }, { acc: "cash", p: -999 }] }),
  ];
  const opening = [{ acc: "cash", p: 5000000 }, { acc: "customers", party: "t:9100000009", name: "TEST Old Customer", p: 120000 }, { acc: "suppliers", party: "t:9000000009", name: "TEST Old Supplier", p: -450000 }, { acc: "staff_adv", party: "n:test esha", name: "TEST Esha", p: 150000 }];
  const setup = { begin, entity, modes: { card: "b2" }, main: "b1", unknown: "cash" };
  const facts = { setup, stateCode: OWN, today: to, bills, purchases, papers, expenses, jobs, slips, items: goods.map((g) => ({ id: g.id, kind: g.kind })), accounts, vouchers, opening, moved: {}, gstOpening: { igst: 12345, cgst: 6000, sgst: 6000 } };
  const stock = { bills, purchases, papers, goods, units, openJobs: jobs.filter((j) => !j.bill_id) };
  /** pieces of each item that belonged to the shop in the evening of a day, from what happened */
  const truth = (d) => { const m = new Map(first); for (const x of moves) if (x.day <= d) m.set(x.item, (m.get(x.item) ?? 0) + x.n); return m; };
  return { facts, stock, truth, goods, units, days: { from, to, begin } };
}

/** The same shop with ids a database takes, and as the rows of its tables. `facts` are what the server must find in them again. */
export function shopRows(shop, owner, setup) {
  const IDS = { b1: uid(11, 9), b2: uid(12, 9), l1: uid(13, 9), l2: uid(14, 9), a1: uid(15, 9), a2: uid(16, 9), a3: uid(17, 9), p1: uid(18, 9), p2: uid(19, 9) }, o = { owner_id: owner }, num = (c) => Number(String(c).split("/").pop()), last = (x) => x.payments.reduce((m, p) => (p.at > m ? p.at : m), x.created_at);
  let s = JSON.stringify(shop.facts); for (const [k, v] of Object.entries(IDS)) s = s.replaceAll(`"${k}"`, `"${v}"`).replaceAll(`:${k}"`, `:${v}"`);
  const f = JSON.parse(s), nos = {}, fin = (d) => (d >= "2027-04-01" ? "2027-28" : "2026-27");
  return { facts: f, rows: {
    profiles: [{ id: owner, full_name: "TEST Owner", plan: "pro", plan_expires_at: null, saas_expires_at: null }], owner_prefs: [{ ...o, crm: { mobileSetup: setup } }],
    ms_items: shop.stock.goods.map((g) => ({ ...o, id: g.id, name: g.name, kind: g.kind, serial: g.serial, qty: g.qty, cost_paise: g.cost_paise, price_paise: g.price, gst_bp: g.bp, hsn: "8517" })), ms_purchases: shop.stock.purchases.map((p) => ({ ...p, ...o, status: "received" })),
    ms_units: shop.stock.units.map((u, i) => ({ ...o, id: u.id, item_id: u.item_id, status: u.status, cost_paise: u.cost_paise, purchase_id: u.purchase_id, bill_id: u.bill_id, imei1: String(350000000000000 + i) })),
    ms_bills: f.bills.map((b) => ({ ...b, ...o, number: num(b.code), fin_year: "2026-27", updated_at: last(b), token: `t${num(b.code)}` })), ms_expenses: f.expenses.map((e) => ({ ...e, ...o })), ms_papers: f.papers.map((p) => ({ ...p, ...o, number: num(p.code), fin_year: "2026-27", token: `p${p.id.slice(-8)}${num(p.code)}` })),
    ms_jobs: f.jobs.map((j) => ({ ...j, ...o, number: num(j.code), fin_year: "2026-27", token: `j${num(j.code)}`, delivered_at: j.bill_id ? f.bills.find((b) => b.id === j.bill_id)?.created_at ?? null : null, updated_at: last(j) })), biz_records: f.slips.map((x) => ({ ...x, ...o })),
    ms_books: [{ ...o, begin_day: f.setup.begin, entity: f.setup.entity, setup: { modes: f.setup.modes, main: f.setup.main, unknown: f.setup.unknown }, opening: f.opening }], ms_gst_months: [{ ...o, month: f.setup.begin.slice(0, 7), opening: f.gstOpening }],
    ms_book_accounts: f.accounts.map((a, i) => ({ ...o, id: a.id, kind: a.kind, name: a.name, opening_paise: a.opening, data: a.data, active: a.active, created_at: new Date(Date.parse("2026-04-01T00:00:00Z") + i * 1000).toISOString() })),
    ms_book_vouchers: f.vouchers.map((v) => { const k = v.kind + fin(v.day); nos[k] = (nos[k] ?? 0) + 1; return { ...o, id: v.id, kind: v.kind, number: nos[k], fin_year: fin(v.day), code: v.code, day: v.day, lines: v.lines, who: v.who, about: v.about, ref: v.ref, src: v.src, ca: v.ca, cancelled_at: v.cancelled ? v.created_at : null, created_by_name: v.created_by_name, created_at: v.created_at }; }),
  } };
}
