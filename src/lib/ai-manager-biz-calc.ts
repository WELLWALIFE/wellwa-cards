// AI Manager: what the business's own books say (owner, 24 Dec 2026: "pura data usek paas hota hai, crm sale purchase all, unka review
// karke report banana aur task dena"). Pure functions: the figures of a day / week / month from Shubhora's bills, purchases, stock,
// expenses and CRM, the work that follows from them, and the check that an answer holds no invented figure. Reading the tables is in
// src/lib/ai-manager-biz.ts. Rupees everywhere (the tables keep paise). Safe on the client.
import { addDays, prevMonth } from "@/lib/ai-manager-calc";

type Line = { name?: string; qty?: number };
export type BizRaw = {
  bills: { id: string; kind: string; code: string; customer_name: string; customer_phone: string; lines: Line[]; total_paise: number; balance_paise: number; profit_paise: number; due_date: string | null; created_at: string }[];
  /** unpaid sale bills of any date */
  unpaid: { id: string; code: string; customer_name: string; customer_phone: string; balance_paise: number; due_date: string | null; created_at: string }[];
  purchases: { id: string; supplier_name: string; total_paise: number; paid_paise: number; bill_date: string | null; created_at: string; status: string; lines: Line[] }[];
  items: { id: string; name: string; brand: string; model: string; variant: string; kind: string; qty: number; low_qty: number; serial: boolean }[];
  units: { item_id: string }[];
  /** batches with pieces on the shelf and an expiry (migration 0147); none where the table is not there yet */
  batches?: { item_id: string; batch_no: string; expiry_date: string | null; qty: number }[];
  expenses: { day: string; category: string; amount_paise: number; note: string }[];
  leads: { id: string; name: string; phone: string; status: string; created_at: string; next_follow_up: string | null }[];
  todos: { title: string; due_at: string; lead: { name: string } | null }[];
  sales: { id: string; items: Line[]; amount_paise: number; paid_paise: number; sold_at: string; lead: { name: string; phone: string } | null }[];
  quotes: { number: string; total_paise: number; created_at: string; lead: { name: string } | null }[];
};
export const NO_BIZ: BizRaw = { bills: [], unpaid: [], purchases: [], items: [], units: [], batches: [], expenses: [], leads: [], todos: [], sales: [], quotes: [] };

const rs = (paise: number) => Math.round((Number(paise) || 0) / 100);
export const istDay = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const last10 = (v: string | null | undefined) => String(v ?? "").replace(/\D/g, "").slice(-10);
export const itemName = (x: { name: string; brand: string; model: string; variant: string }) => [x.name || [x.brand, x.model].filter(Boolean).join(" "), x.variant].filter(Boolean).join(" ").trim();
/** What is in stock now: serial goods are counted by their pieces, the rest by the number kept on the item. */
export const inStock = (raw: BizRaw) => raw.items.filter((i) => i.kind !== "service").map((i) => ({ id: i.id, name: itemName(i), left: i.serial ? raw.units.filter((u) => u.item_id === i.id).length : Number(i.qty) || 0, low: Number(i.low_qty) || 0 }));
/** Batches that have expired, and those that expire within 30 days of `day`, each with its item's name (lib/mobile.ts has the buckets;
 *  this is the manager's short list). */
export function expiring(raw: BizRaw, day: string): { expired: { name: string; batch: string; expiry: string; left: number }[]; soon: { name: string; batch: string; expiry: string; left: number }[] } {
  const at = Date.parse(`${day}T00:00:00Z`), out = { expired: [] as { name: string; batch: string; expiry: string; left: number }[], soon: [] as { name: string; batch: string; expiry: string; left: number }[] };
  for (const b of [...(raw.batches ?? [])].sort((x, y) => ((x.expiry_date ?? "") < (y.expiry_date ?? "") ? -1 : 1))) {
    if (!(Number(b.qty) > 0) || !b.expiry_date) continue;
    const days = Math.round((Date.parse(`${b.expiry_date}T00:00:00Z`) - at) / 86_400_000), it = raw.items.find((i) => i.id === b.item_id);
    const row = { name: it ? itemName(it) : "—", batch: b.batch_no, expiry: b.expiry_date, left: Number(b.qty) || 0 };
    if (days < 0) out.expired.push(row); else if (days <= 30) out.soon.push(row);
  }
  return out;
}

export type Period = { bills: number; sale: number; returned: number; profit: number; items: { name: string; qty: number }[]; crm_sales: number; crm_sale_amount: number; purchases: number; purchase_amount: number; expenses: number; expense_by: Record<string, number>; new_leads: number };
export function period(raw: BizRaw, from: string, to: string): Period {
  const inside = (d: string) => d >= from && d <= to;
  const bills = raw.bills.filter((b) => inside(istDay(b.created_at))), sold = bills.filter((b) => b.kind === "sale"), back = bills.filter((b) => b.kind === "return");
  const crm = raw.sales.filter((s) => inside(istDay(s.sold_at)));
  const bought = raw.purchases.filter((p) => p.status === "received" && inside(p.bill_date || istDay(p.created_at)));
  const spent = raw.expenses.filter((e) => inside(e.day));
  const count = new Map<string, number>(), by: Record<string, number> = {};
  const add = (ls: Line[] | null, sign: number) => { for (const l of Array.isArray(ls) ? ls : []) if (l?.name) count.set(l.name, (count.get(l.name) ?? 0) + sign * (Number(l.qty) || 1)); };
  for (const b of sold) add(b.lines, 1);
  for (const b of back) add(b.lines, -1);
  // A shop that keeps its sales only in the CRM: the goods are counted there. With bills, a CRM sale is usually the same sale again.
  if (!sold.length) for (const s of crm) add(s.items, 1);
  for (const e of spent) by[e.category || "other"] = (by[e.category || "other"] ?? 0) + rs(e.amount_paise);
  const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
  return { bills: sold.length, sale: sum(sold, (b) => rs(b.total_paise)) - sum(back, (b) => rs(b.total_paise)), returned: sum(back, (b) => rs(b.total_paise)), profit: sum(sold, (b) => rs(b.profit_paise)) - sum(back, (b) => rs(b.profit_paise)),
    items: [...count].filter(([, n]) => n > 0).map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty).slice(0, 25),
    crm_sales: crm.length, crm_sale_amount: sum(crm, (s) => rs(s.amount_paise)), purchases: bought.length, purchase_amount: sum(bought, (p) => rs(p.total_paise)),
    expenses: sum(spent, (e) => rs(e.amount_paise)), expense_by: by, new_leads: raw.leads.filter((l) => inside(istDay(l.created_at))).length };
}

/** New leads nobody has touched (two hours to fourteen days old) and calls past their time. */
export function leadState(raw: BizRaw, now: number) {
  const fresh = raw.leads.filter((l) => l.status === "new" && now - new Date(l.created_at).getTime() > 2 * 3600_000 && now - new Date(l.created_at).getTime() < 14 * 86_400_000);
  const late = raw.leads.filter((l) => !["converted", "won", "lost"].includes(l.status) && l.next_follow_up && new Date(l.next_follow_up).getTime() < now);
  return { fresh, late, todos: raw.todos };
}

export function bizFigures(raw: BizRaw, day: string, now: number) {
  const month = day.slice(0, 7), last = prevMonth(month), lead = leadState(raw, now), stock = inStock(raw);
  const owed = raw.unpaid.map((b) => ({ customer: b.customer_name || b.customer_phone || b.code, bill: b.code, amount: rs(b.balance_paise), due: b.due_date, since: istDay(b.created_at) })).sort((a, b) => b.amount - a.amount);
  const toPay = raw.purchases.filter((p) => p.status === "received" && p.total_paise > p.paid_paise).map((p) => ({ supplier: p.supplier_name || "—", amount: rs(p.total_paise - p.paid_paise), since: p.bill_date || istDay(p.created_at) })).sort((a, b) => b.amount - a.amount);
  const total = (xs: { amount: number }[]) => xs.reduce((a, x) => a + x.amount, 0);
  return {
    today: period(raw, day, day), yesterday: period(raw, addDays(day, -1), addDays(day, -1)), last_7_days: period(raw, addDays(day, -6), day),
    this_month: period(raw, `${month}-01`, day), last_month: period(raw, `${last}-01`, `${last}-31`),
    customers_owe: { total: total(owed), bills: owed.length, list: owed.slice(0, 15) }, we_owe_suppliers: { total: total(toPay), list: toPay.slice(0, 15) },
    ordered_not_received: raw.purchases.filter((p) => p.status === "ordered").slice(0, 10).map((p) => ({ supplier: p.supplier_name, amount: rs(p.total_paise), items: (p.lines ?? []).map((l) => `${l.name ?? ""} × ${l.qty ?? 1}`).slice(0, 5) })),
    stock: stock.slice(0, 80).map(({ name, left, low }) => ({ name, left, low })), stock_low: stock.filter((x) => x.low > 0 && x.left <= x.low).map(({ name, left }) => ({ name, left })),
    stock_expiring: expiring(raw, day),
    leads: { not_contacted: lead.fresh.length, not_contacted_names: lead.fresh.slice(0, 10).map((l) => l.name || l.phone), follow_up_late: lead.late.length, follow_up_late_names: lead.late.slice(0, 10).map((l) => l.name || l.phone), calls_late: raw.todos.length },
    quotes_waiting: raw.quotes.slice(0, 10).map((q) => ({ number: q.number, customer: q.lead?.name ?? "", amount: rs(q.total_paise), since: istDay(q.created_at) })),
  };
}
export type BizFigures = ReturnType<typeof bizFigures>;
export const hasBooks = (raw: BizRaw) => raw.bills.length + raw.unpaid.length + raw.purchases.length + raw.items.length + raw.expenses.length + raw.sales.length > 0;

/* ---------------- work the AI Manager finds by itself ---------------- */
export type Watch = { leads?: boolean; stock?: boolean; payments?: boolean; sales?: boolean; line?: string; set?: boolean };
/** Only what the owner switched on; anything else that arrives is dropped. */
export function cleanWatch(v: unknown): Watch {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { leads: o.leads === true, stock: o.stock === true, payments: o.payments === true, sales: o.sales === true, ...(o.line === "business" ? { line: "business" } : {}), ...(o.set === true ? { set: true } : {}) };
}
/** to: kinds of department, the first one that has somebody gets it. */
export type Found = { ref: string; to: string[]; title: string; details: string; hours: number };
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const some = (xs: string[], n = 5) => xs.slice(0, n).join(", ") + (xs.length > n ? ` और ${xs.length - n}` : "");
const goods = (ls: Line[] | null) => (Array.isArray(ls) ? ls : []).filter((l) => l?.name).map((l) => `${l.name}${Number(l.qty) > 1 ? ` × ${l.qty}` : ""}`).slice(0, 4).join(", ");
/** ref names the thing and its day or month, so the same work is never given twice. `kinds` = the kinds of department the business has. */
export function findWork(raw: BizRaw, watch: Watch, day: string, now: number, kinds: string[], low: { id: string; name: string; left: number }[] = []): Found[] {
  const out: Found[] = [], month = day.slice(0, 7), lead = leadState(raw, now);
  if (watch.leads) {
    if (lead.fresh.length) out.push({ ref: `leads:${day}`, to: ["sales", "support"], title: `${lead.fresh.length} नई lead से बात करें`, details: `${some(lead.fresh.map((l) => l.name || l.phone))}\nबात करके CRM में लिख दें।`, hours: 8 });
    const late = lead.late.length + lead.todos.length;
    if (late) out.push({ ref: `followup:${day}`, to: ["sales", "support"], title: `${late} follow-up देर से हैं, आज पूरे करें`, details: some([...lead.late.map((l) => l.name || l.phone), ...lead.todos.map((t) => t.lead?.name || t.title)].filter(Boolean)), hours: 8 });
  }
  if (watch.stock) for (const x of [...inStock(raw).filter((i) => i.low > 0 && i.left <= i.low), ...low])
    out.push({ ref: `low:${x.id}:${month}`, to: ["purchase", "stores"], title: `${x.name} कम है (${x.left} बचे): supplier से rate पूछें`, details: "Rate और कितने दिन में आएगा, यहीं लिख दें। Order मालिक की हाँ के बाद ही करें।", hours: 24 });
  if (watch.payments) {
    const due = raw.unpaid.filter((b) => (b.due_date ?? addDays(istDay(b.created_at), 7)) < day);
    for (const b of due.sort((a, z) => z.balance_paise - a.balance_paise).slice(0, 5)) out.push({ ref: `pay:${b.id}:${month}`, to: ["collections", "accounts", "sales"], title: `${b.customer_name || b.customer_phone || "ग्राहक"} से ${rupees(rs(b.balance_paise))} लेने हैं`, details: `Bill ${b.code}${b.customer_phone ? ` · ${b.customer_phone}` : ""}\nबात करके बताएँ कब तक आएँगे।`, hours: 24 });
  }
  if (watch.sales) {
    // A bill and a CRM entry of the same customer on the same day are one sale. Only sales of the last day and a half: switching this on never brings up old ones.
    const seen = new Set<string>(), recent = (iso: string) => now - new Date(iso).getTime() < 36 * 3600_000;
    const sold = [...raw.bills.filter((b) => b.kind === "sale" && recent(b.created_at)).map((b) => ({ id: b.id, name: b.customer_name, phone: b.customer_phone, what: goods(b.lines), at: b.created_at })),
      ...raw.sales.filter((s) => recent(s.sold_at)).map((s) => ({ id: s.id, name: s.lead?.name ?? "", phone: s.lead?.phone ?? "", what: goods(s.items), at: s.sold_at }))];
    for (const s of sold) {
      const key = `${last10(s.phone) || s.id}:${istDay(s.at)}`; if (seen.has(key)) continue; seen.add(key);
      const who = s.name || s.phone || "ग्राहक", more = [s.what, s.phone].filter(Boolean).join(" · ");
      if (kinds.some((k) => ["dispatch", "stores"].includes(k))) out.push({ ref: `deliver:${key}`, to: ["dispatch", "stores"], title: `Delivery: ${who}${s.what ? ` — ${s.what}` : ""}`.slice(0, 200), details: `${more}\nStock देखकर delivery की तारीख़ बताएँ।`.trim(), hours: 24 });
      if (kinds.includes("service")) out.push({ ref: `install:${key}`, to: ["support", "sales", "service"], title: `Installation का शहर और पता पूछें: ${who}`.slice(0, 200), details: `${more}\nपूछकर यहीं लिखें: "installation, नाम, number, शहर, पता"। काम उस शहर के technician को अपने आप चला जाएगा।`.trim(), hours: 24 });
    }
  }
  return out;
}

/* ---------------- which of the found work goes out now ---------------- */
/** A day's limit on the work it gives by itself: for the whole business, and for one person. */
export const FOUND_A_DAY = 20, FOUND_A_PERSON = 6;
const FOUND_TURN = ["leads", "followup", "deliver", "install", "pay", "low"];
/** The found work that is not given yet (given = the refs already in the database), the kinds taking turns: a long list of low stock
 *  cannot keep payments and deliveries waiting. Inside a kind the order stays (the biggest payment first). */
export function foundInTurn(found: Found[], given: Iterable<string>): Found[] {
  const had = new Set(given), kinds = new Map<string, Found[]>();
  for (const f of found) { if (had.has(f.ref)) continue; had.add(f.ref); const k = f.ref.split(":")[0]; kinds.set(k, [...(kinds.get(k) ?? []), f]); }
  const turn = [...FOUND_TURN.filter((k) => kinds.has(k)), ...[...kinds.keys()].filter((k) => !FOUND_TURN.includes(k))], out: Found[] = [];
  for (let i = 0; ; i += 1) { const row = turn.flatMap((k) => kinds.get(k)?.[i] ?? []); if (!row.length) return out; out.push(...row); }
}
/** Deals it out inside the day's limits. used = what was given today already (in all, and to each person). pick finds the person for
 *  a piece of work among those who are not full (null = nobody today: that piece waits, the next one is tried). */
export function planFound<P extends { id: string }>(inTurn: Found[], used: { all: number; by: Record<string, number> }, pick: (f: Found, full: (personId: string) => boolean) => P | null,
  caps: { day: number; person: number } = { day: FOUND_A_DAY, person: FOUND_A_PERSON }): { work: Found; to: P }[] {
  const by: Record<string, number> = { ...used.by }, out: { work: Found; to: P }[] = [];
  let room = caps.day - used.all;
  for (const f of inTurn) {
    if (room <= 0) break;
    const to = pick(f, (id) => (by[id] ?? 0) >= caps.person);
    if (!to) continue;
    by[to.id] = (by[to.id] ?? 0) + 1; room -= 1; out.push({ work: f, to });
  }
  return out;
}

/* ---------------- an answer holds only figures from the data ---------------- */
const DEV = "०१२३४५६७८९";
const figures = (s: string) => (s.replace(/[०-९]/g, (c) => String(DEV.indexOf(c))).replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)));
/** "₹241900" reads as "₹2,41,900": the Indian commas go into every rupee amount of an answer that came without them. Only the
 *  whole rupees change; paise, and an amount that already has commas, stay as written. Run AFTER strangeFigures has passed. */
export const rupeeCommas = (text: string): string => text.replace(/(₹\s?)(\d{4,})(?![\d,])/g, (_m, r: string, n: string) => `${r}${Number(n).toLocaleString("en-IN")}`);
/** The figures of 100 and above in an answer that are nowhere in the data or the question. Small counts are left to the reader. */
export function strangeFigures(answer: string, known: string): string[] {
  const have = new Set(figures(known));
  return [...new Set(figures(answer).filter((n) => Number(n) >= 100 && !have.has(n)))];
}
