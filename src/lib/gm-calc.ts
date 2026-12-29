// AI Manager as the general manager (owner, 24 Dec 2026: "sab kuch dekhe, na keval report de balki better kaise kar sakte hain soche …
// sabse zyada product kaun sa bik raha hai, kyon bik raha hai, kam kyon bik raha hai, uski sale kaise badha sakte hain"). The pure
// part: each day's figures from the books, the product check, the lead check, the pace against a goal, what it proposes, and the words
// for all of it. Every reason it gives is a fact counted here from the account's own records; where the records hold no reason it says
// so and guesses nothing. No AI call and no table is read in this file (reading and writing: src/lib/gm-server.ts). Rupees everywhere
// (the tables keep paise). Safe on the client.
import { addDays, prevMonth, weekdayOf } from "@/lib/ai-manager-calc";
import { istDay, type Watch } from "@/lib/ai-manager-biz-calc";
import { OWN, cleanOwn, type Own } from "@/lib/gm-own-calc";

/* ---------------- what it reads ---------------- */
/** A line of a bill (itemId, price, discount, cost) or of a CRM sale (product_id, rate_paise). Money in paise. */
export type GmLine = { itemId?: string; product_id?: string | null; name?: string; qty?: number; price?: number; rate_paise?: number; discount?: number; cost?: number };
export type GmBill = { id: string; kind: string; customer_name: string; customer_phone: string; lines: GmLine[] | null; total_paise: number; profit_paise: number; created_at: string };
export type GmSale = { id: string; items: GmLine[] | null; amount_paise: number; sold_at: string; lead: { name: string; phone: string } | null };
export type GmLead = { id: string; source: string | null; src?: string | null; ad_title?: string | null; status: string; created_at: string; tags?: string[] | null };
/** Goods only (a service has no stock). left = pieces in hand; cost = what one cost, in rupees. */
export type GmItem = { id: string; name: string; left: number; low: number; cost: number; created_at?: string | null };
export type GmAd = { name: string; status: string; effective_status?: string | null; ended_at?: string | null; end_time?: string | null; spend_paise?: number; results?: number };
export type GmUnpaid = { balance_paise: number; created_at: string };
export type GmRaw = { bills: GmBill[]; sales: GmSale[]; leads: GmLead[]; items: GmItem[]; ads: GmAd[]; unpaid: GmUnpaid[]; /** website visits: the last 7 days and the 7 before */ visits: { a: number; b: number } | null };
export const NO_RAW: GmRaw = { bills: [], sales: [], leads: [], items: [], ads: [], unpaid: [], visits: null };

const rs = (paise: unknown) => Math.round((Number(paise) || 0) / 100);
const r2 = (n: number) => Math.round(n * 100) / 100;
const pos = (n: number) => Math.max(0, n);
const last10 = (v: string | null | undefined) => String(v ?? "").replace(/\D/g, "").slice(-10);
const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const num = (v: unknown) => Number(v) || 0;
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
/** Days from a to b (b later = positive). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/* ---------------- where a lead came from ---------------- */
/** One name for a lead's source: an ad first (WhatsApp tells us the ad), then the saved source; a form's finer origin when it has one. */
export function sourceKey(l: Pick<GmLead, "source" | "src" | "ad_title" | "tags">): string {
  if (str(l.ad_title).trim() || (Array.isArray(l.tags) ? l.tags : []).some((t) => typeof t === "string" && t.startsWith("ad:"))) return "ad";
  const s = str(l.source).trim().toLowerCase(), src = str(l.src).trim().toLowerCase();
  return (!s || s === "form" ? src || "form" : s).slice(0, 40);
}
const SRC: Record<string, [string, string]> = {
  ad: ["Ads", "विज्ञापन"], whatsapp: ["WhatsApp", "WhatsApp"], form: ["Form / added by hand", "फ़ॉर्म / हाथ से जोड़ी"], "website-contact": ["Website", "वेबसाइट"], poster: ["Poster", "पोस्टर"],
  indiamart: ["IndiaMART", "IndiaMART"], justdial: ["JustDial", "JustDial"], tradeindia: ["TradeIndia", "TradeIndia"], "facebook lead form": ["Facebook lead form", "Facebook lead form"], "google-check": ["Google check", "Google जाँच"],
};
/** The business's own doors: there is no outside connection to check when fewer come through them. */
const OWN_DOORS = new Set(["form", "whatsapp", "poster", "website-contact", "google-check"]);
/** Other ways to get leads that the CRM can connect (CRM → Lead sources). */
const MORE_DOORS = ["ad", "indiamart", "justdial"];
export const sourceName = (key: string, hi: boolean) => { const l = SRC[key]; return l ? l[hi ? 1 : 0] : key; };

/* ---------------- every line sold ---------------- */
type Sold = { day: string; bill: string; buyer: string; who: string; phone: string; key: string; name: string; qty: number; rupees: number; cost: number; back: boolean };
/** Every line sold or returned. A business that keeps its sales only in the CRM: the goods are counted there (with bills, a CRM sale is
 *  usually the same sale again, so it is left out). An item is known by its id, else by its name. */
export function soldLines(raw: Pick<GmRaw, "bills" | "sales">): Sold[] {
  const out: Sold[] = [];
  const push = (ls: GmLine[] | null, day: string, bill: string, who: string, phone: string, back: boolean) => {
    const buyer = last10(phone) || who.trim().toLowerCase() || `b:${bill}`;
    for (const l of Array.isArray(ls) ? ls : []) {
      const name = str(l?.name).trim(); if (!name) continue;
      const qty = Number(l.qty) > 0 ? Number(l.qty) : 1, id = l.itemId || l.product_id || "", price = Number(l.price ?? l.rate_paise) || 0;
      out.push({ day, bill, buyer, who: who.trim(), phone, key: id ? `i:${id}` : `n:${name.toLowerCase()}`, name, qty, rupees: pos(qty * price - (Number(l.discount) || 0)) / 100, cost: (qty * (Number(l.cost) || 0)) / 100, back });
    }
  };
  const bills = raw.bills.filter((b) => b.kind === "sale" || b.kind === "return");
  for (const b of bills) push(b.lines, istDay(b.created_at), b.id, b.customer_name ?? "", b.customer_phone ?? "", b.kind === "return");
  if (!bills.some((b) => b.kind === "sale")) for (const s of raw.sales) push(s.items, istDay(s.sold_at), s.id, s.lead?.name ?? "", s.lead?.phone ?? "", false);
  return out;
}

/* ---------------- the daily record ---------------- */
export type Books = { sale: number; orders: number; profit: number; leads: number; by: Record<string, number> };
/** Each day from..to (a day with nothing is there too, as zeros): sale is bills less returns, orders the bills made, leads the new ones by source. */
export function booksByDay(raw: Pick<GmRaw, "bills" | "sales" | "leads">, from: string, to: string): Record<string, Books> {
  const out: Record<string, Books> = {};
  for (let d = from, i = 0; d <= to && i < 500; d = addDays(d, 1), i += 1) out[d] = { sale: 0, orders: 0, profit: 0, leads: 0, by: {} };
  const billed = raw.bills.some((b) => b.kind === "sale");
  for (const b of raw.bills) {
    const x = out[istDay(b.created_at)]; if (!x) continue;
    if (b.kind === "sale") { x.sale += rs(b.total_paise); x.orders += 1; x.profit += rs(b.profit_paise); }
    else if (b.kind === "return") { x.sale -= rs(b.total_paise); x.profit -= rs(b.profit_paise); }
  }
  if (!billed) for (const s of raw.sales) { const x = out[istDay(s.sold_at)]; if (x) { x.sale += rs(s.amount_paise); x.orders += 1; } }
  for (const l of raw.leads) { const x = out[istDay(l.created_at)]; if (!x) continue; x.leads += 1; const k = sourceKey(l); x.by[k] = (x.by[k] ?? 0) + 1; }
  return out;
}

/* ---------------- the product check ---------------- */
/** A fact, or a thing to do, by its key; the words are in sayWhy / sayTodo. */
export type Why = { k: string; name?: string; phone?: string; n?: number; from?: number; to?: number; pct?: number };
export type ItemLine = { key: string; name: string; units: number; was: number; rupees: number; wasRupees: number; pct: number | null; share: number; left: number | null; daysLeft: number | null; why: Why[]; todo: Why[] };
export type ProductCheck = {
  /** rupees sold in the last 30 days, and in the 30 before */
  total: number; wasTotal: number;
  top: ItemLine[]; rising: ItemLine[]; falling: ItemLine[]; runout: ItemLine[];
  dead: { key: string; name: string; left: number; value: number }[]; deadCount: number; deadValue: number;
  pairs: { a: string; b: string; n: number }[];
  /** units of every item in the last 30 days (to measure later what a step changed; not stored with the rest) */
  units: Record<string, number>;
};
/** The last 30 days against the 30 before, item by item: what sells and why, what fell and why, what to do about it. outDays = on how
 *  many of the last 30 days the daily record saw the item at zero stock. */
export function productCheck(raw: Pick<GmRaw, "bills" | "sales" | "items">, day: string, outDays: Record<string, number> = {}): ProductCheck {
  const a0 = addDays(day, -29), b0 = addDays(day, -59);
  type Buyer = { units: number; who: string; phone: string };
  type Acc = { key: string; name: string; units: number[]; sold: number[]; back: number[]; rupees: number[]; gross: number[]; cost: number[]; buyers: Map<string, Buyer>[] };
  const accs = new Map<string, Acc>(), inBill = new Map<string, Set<string>>();
  for (const s of soldLines(raw)) {
    if (s.day < b0 || s.day > day) continue;
    const i = s.day >= a0 ? 0 : 1;
    let a = accs.get(s.key);
    if (!a) { a = { key: s.key, name: s.name, units: [0, 0], sold: [0, 0], back: [0, 0], rupees: [0, 0], gross: [0, 0], cost: [0, 0], buyers: [new Map(), new Map()] }; accs.set(s.key, a); }
    if (s.back) { a.back[i] += s.qty; a.units[i] -= s.qty; a.rupees[i] -= s.rupees; a.cost[i] -= s.cost; continue; }
    a.sold[i] += s.qty; a.units[i] += s.qty; a.rupees[i] += s.rupees; a.gross[i] += s.rupees; a.cost[i] += s.cost;
    const who = a.buyers[i].get(s.buyer) ?? { units: 0, who: s.who, phone: s.phone };
    who.units += s.qty; a.buyers[i].set(s.buyer, who);
    inBill.set(s.bill, (inBill.get(s.bill) ?? new Set<string>()).add(s.key));
  }
  // What is bought in the same bill, three times or more.
  const together = new Map<string, number>();
  for (const keys of inBill.values()) {
    const ks = [...keys].sort(); if (ks.length < 2 || ks.length > 8) continue;
    for (let x = 0; x < ks.length; x += 1) for (let y = x + 1; y < ks.length; y += 1) together.set(`${ks[x]}\n${ks[y]}`, (together.get(`${ks[x]}\n${ks[y]}`) ?? 0) + 1);
  }
  const paired = [...together].filter(([, n]) => n >= 3).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, n]) => { const [ka, kb] = k.split("\n"); return { ka, kb, a: accs.get(ka)?.name ?? "", b: accs.get(kb)?.name ?? "", n }; });
  const pairOf = (key: string) => { const p = paired.find((x) => x.ka === key || x.kb === key); return p ? (p.ka === key ? p.b : p.a) : ""; };

  const byId = new Map(raw.items.map((i) => [`i:${i.id}`, i])), byName = new Map(raw.items.map((i) => [`n:${i.name.toLowerCase()}`, i]));
  const all = [...accs.values()];
  const total = Math.round(all.reduce((s, a) => s + pos(a.rupees[0]), 0)), wasTotal = Math.round(all.reduce((s, a) => s + pos(a.rupees[1]), 0));

  const rows = all.map((a) => {
    const units = r2(pos(a.units[0])), was = r2(pos(a.units[1])), rupees = Math.round(pos(a.rupees[0])), wasRupees = Math.round(pos(a.rupees[1]));
    const item = byId.get(a.key) ?? byName.get(a.key) ?? null, left = item ? item.left : null;
    const price = a.sold[0] > 0 ? a.gross[0] / a.sold[0] : 0, wasPrice = a.sold[1] > 0 ? a.gross[1] / a.sold[1] : 0;
    const now = a.buyers[0], before = a.buyers[1], pair = pairOf(a.key);
    const pct = was >= 3 ? Math.round(((units - was) / was) * 100) : null, share = total > 0 ? Math.round((rupees / total) * 100) : 0;
    // Why it sells.
    const up: Why[] = [];
    if (share >= 10) up.push({ k: "share", pct: share });
    if (pct !== null && pct >= 20) up.push({ k: "up", pct }); else if (was === 0 && units >= 3) up.push({ k: "new" });
    if (now.size >= 5) up.push({ k: "buyers", n: now.size }); else if (now.size > 0 && now.size <= 2 && units >= 5) up.push({ k: "few_buyers", n: now.size });
    const again = [...now.keys()].filter((b) => !b.startsWith("b:") && before.has(b)).length;
    if (again >= 2) up.push({ k: "repeat", n: again });
    if (wasPrice > 0 && price > 0 && price <= wasPrice * 0.95) up.push({ k: "price_down", from: Math.round(wasPrice), to: Math.round(price) });
    if (a.cost[0] > 0 && rupees > 0) up.push({ k: "margin", pct: Math.round(((rupees - a.cost[0]) / rupees) * 100) });
    if (pair) up.push({ k: "pair", name: pair });
    // Why it fell, the strongest fact first, and what follows from each.
    const down: Why[] = [], todo: Why[] = [], add = (w: Why) => { if (!todo.some((t) => t.k === w.k)) todo.push(w); };
    if (left !== null && left <= 0) { down.push({ k: "out" }); add({ k: "restock" }); }
    else if ((outDays[a.key] ?? 0) >= 3) { down.push({ k: "out_days", n: outDays[a.key] }); add({ k: "restock" }); }
    if (wasPrice > 0 && price >= wasPrice * 1.05) { down.push({ k: "price_up", from: Math.round(wasPrice), to: Math.round(price) }); add({ k: "price_check" }); }
    const big = [...before].filter(([b]) => !b.startsWith("b:")).sort((x, y) => y[1].units - x[1].units)[0];
    if (big && big[1].units >= 2 && big[1].units >= a.sold[1] * 0.4 && !now.has(big[0])) {
      const who = big[1].who || big[1].phone;
      down.push({ k: "buyer_gone", name: who, n: r2(big[1].units) }); add({ k: "call_buyer", name: who, phone: big[1].phone });
    }
    if (before.size >= 3 && now.size <= before.size * 0.6) { down.push({ k: "fewer_buyers", from: before.size, to: now.size }); add({ k: "promote" }); }
    if (a.back[0] >= 2 && a.back[0] >= a.sold[0] * 0.15) { down.push({ k: "returns", n: r2(a.back[0]) }); add({ k: "ask_returns" }); }
    // No fact of its own: either everything sells less (said so), or the records hold no reason (said so too).
    if (!down.length) down.push(wasTotal > 0 && total <= wasTotal * 0.75 ? { k: "all_down", pct: Math.round(((total - wasTotal) / wasTotal) * 100) } : { k: "unknown" });
    if (!todo.length) add({ k: "promote" });
    if (pair) add({ k: "combo", name: pair });
    const line: ItemLine = { key: a.key, name: a.name, units, was, rupees, wasRupees, pct, share, left, daysLeft: left !== null && units > 0 ? Math.floor(pos(left) / (units / 30)) : null, why: [], todo: [] };
    return { line, up, down, todo };
  });
  const top = rows.filter((r) => r.line.units > 0).sort((x, y) => y.line.rupees - x.line.rupees || y.line.units - x.line.units).slice(0, 5).map((r) => ({ ...r.line, why: r.up }));
  const rising = rows.filter((r) => (r.line.pct !== null && r.line.pct >= 40 && r.line.units >= 5) || (r.line.was === 0 && r.line.units >= 5))
    .sort((x, y) => (y.line.rupees - y.line.wasRupees) - (x.line.rupees - x.line.wasRupees)).slice(0, 5).map((r) => ({ ...r.line, why: r.up }));
  const falling = rows.filter((r) => r.line.was >= 5 && r.line.units <= r.line.was * 0.6)
    .sort((x, y) => (y.line.wasRupees - y.line.rupees) - (x.line.wasRupees - x.line.rupees)).slice(0, 5).map((r) => ({ ...r.line, why: r.down, todo: r.todo }));
  const runout = rows.filter((r) => r.line.units >= 3 && r.line.left !== null && (r.line.left <= 0 || (r.line.daysLeft !== null && r.line.daysLeft <= 10)))
    .sort((x, y) => y.line.rupees - x.line.rupees).slice(0, 5).map((r) => ({ ...r.line, todo: [{ k: "restock" }] }));
  // In stock, a month old or more, and not one sold in 60 days (only for a business that bills here at all).
  const old = addDays(day, -30);
  const unsold = total + wasTotal > 0 ? raw.items.filter((i) => i.left > 0 && (!i.created_at || istDay(i.created_at) <= old) && !accs.has(`i:${i.id}`) && !accs.has(`n:${i.name.toLowerCase()}`))
    .map((i) => ({ key: `i:${i.id}`, name: i.name, left: i.left, value: Math.round(i.left * i.cost) })).sort((x, y) => y.value - x.value || y.left - x.left) : [];
  return { total, wasTotal, top, rising, falling, runout, dead: unsold.slice(0, 8), deadCount: unsold.length, deadValue: unsold.reduce((s, x) => s + x.value, 0),
    pairs: paired.map(({ a, b, n }) => ({ a, b, n })), units: Object.fromEntries(rows.filter((r) => r.line.units > 0).map((r) => [r.line.key, r.line.units])) };
}

/* ---------------- the lead check ---------------- */
export type LeadSource = { key: string; a: number; b: number; m: number; all: number; won: number };
export type LeadCheck = { /** the last 7 days, the 7 before */ a: number; b: number; pct: number | null; /** the last 30 days, the 30 before */ month: number; wasMonth: number; sources: LeadSource[]; stopped: string[]; untouched: number; why: Why[]; /** what follows from each reason */ todo: Why[] };
const adLive = (x: GmAd, now: number) => str(x.effective_status || x.status).toUpperCase() === "ACTIVE" && !x.ended_at && (!x.end_time || Date.parse(x.end_time) > now);
const adEnded = (x: GmAd, now: number) => (x.ended_at ? istDay(x.ended_at) : x.end_time && Date.parse(x.end_time) <= now ? istDay(x.end_time) : "");
/** New leads of this week against last week, source by source; when they fell by a third or more, what the records show beside it and
 *  what follows from each: the ad that ended runs again, the portal that went quiet is checked, and a door not in use yet is named. */
export function leadCheck(raw: Pick<GmRaw, "leads" | "ads" | "visits">, day: string, now: number): LeadCheck {
  const a0 = addDays(day, -6), b0 = addDays(day, -13), m0 = addDays(day, -29), w0 = addDays(day, -59);
  const by = new Map<string, LeadSource>();
  let a = 0, b = 0, month = 0, wasMonth = 0, untouched = 0;
  for (const l of raw.leads) {
    const age = now - new Date(l.created_at).getTime();
    if (l.status === "new" && age > 2 * 3600_000 && age < 14 * 86_400_000) untouched += 1;
    const d = istDay(l.created_at); if (d < w0 || d > day) continue;
    const key = sourceKey(l), s = by.get(key) ?? { key, a: 0, b: 0, m: 0, all: 0, won: 0 };
    s.all += 1; if (l.status === "converted" || l.status === "won") s.won += 1;
    if (d >= a0) { a += 1; s.a += 1; } else if (d >= b0) { b += 1; s.b += 1; }
    if (d >= m0) { month += 1; s.m += 1; } else wasMonth += 1;
    by.set(key, s);
  }
  const sources = [...by.values()].sort((x, y) => y.m - x.m || y.all - x.all), pct = b >= 6 ? Math.round(((a - b) / b) * 100) : null;
  const why: Why[] = [], todo: Why[] = [];
  if (pct !== null && pct <= -30) {
    const worst = [...sources].sort((x, y) => (y.b - y.a) - (x.b - x.a))[0], down = worst && worst.b - worst.a >= 2 ? worst : null;
    if (down) why.push({ k: "src_down", name: down.key, from: down.b, to: down.a });
    const ended = raw.ads.find((x) => { const e = adEnded(x, now); return !!e && e >= addDays(day, -10) && e <= day; });
    if (ended) { why.push({ k: "ad_ended", name: ended.name }); todo.push({ k: "ad_again", name: ended.name }); }
    else if ((by.get("ad")?.b ?? 0) > 0 && !raw.ads.some((x) => adLive(x, now))) { why.push({ k: "no_ads" }); todo.push({ k: "ad_start" }); }
    else if (down?.key === "ad") todo.push({ k: "ad_check" });
    if (down && down.key !== "ad" && !OWN_DOORS.has(down.key)) todo.push({ k: "check_src", name: down.key });
    if (raw.visits && raw.visits.b >= 20 && raw.visits.a <= raw.visits.b * 0.7) { why.push({ k: "visits_down", from: raw.visits.b, to: raw.visits.a }); todo.push({ k: "share_site" }); }
    if (!why.length) why.push({ k: "unknown" });
    const more = MORE_DOORS.filter((k) => !by.has(k) && !(k === "ad" && todo.some((t) => t.k.startsWith("ad_")))).slice(0, 2);
    if (todo.length < 3 && more.length) todo.push({ k: "add_src", name: more.join(",") });
  }
  return { a, b, pct, month, wasMonth, sources: sources.slice(0, 12), stopped: sources.filter((s) => s.b >= 3 && s.a === 0).map((s) => s.key), untouched, why, todo };
}

/* ---------------- money ---------------- */
export type MoneyCheck = { /** customers owe, and how much of it for more than 30 days */ owed: number; oldOwed: number; oldBills: number; /** this month's sale so far, and last month's up to the same date */ mtd: number; lastMtd: number };
export function moneyCheck(raw: Pick<GmRaw, "unpaid">, books: Record<string, Books>, day: string): MoneyCheck {
  const old = raw.unpaid.filter((u) => istDay(u.created_at) < addDays(day, -30)), month = day.slice(0, 7), last = prevMonth(month);
  const sum = (from: string, to: string) => Object.entries(books).reduce((s, [d, x]) => (d >= from && d <= to ? s + num(x?.sale) : s), 0);
  return { owed: raw.unpaid.reduce((s, u) => s + rs(u.balance_paise), 0), oldOwed: old.reduce((s, u) => s + rs(u.balance_paise), 0), oldBills: old.length, mtd: sum(`${month}-01`, day), lastMtd: sum(`${last}-01`, `${last}-${day.slice(8)}`) };
}

/* ---------------- the whole sale, week against week (launch list B7) ---------------- */
/** The last 7 full days against the 7 before: sale (bills less returns) and bills made; and the ONE item that carries at least half of
 *  the fall, when there is one. `day` = the last full day (yesterday): today has only begun. */
export type WeekCheck = { a: number; b: number; pct: number | null; ordersA: number; ordersB: number; item: { name: string; from: number; to: number } | null };
export function weekCheck(raw: Pick<GmRaw, "bills" | "sales">, books: Record<string, Books>, day: string): WeekCheck {
  const a0 = addDays(day, -6), b0 = addDays(day, -13);
  let a = 0, b = 0, ordersA = 0, ordersB = 0;
  for (const [d, x] of Object.entries(books)) { if (d > day || d < b0) continue; if (d >= a0) { a += num(x?.sale); ordersA += num(x?.orders); } else { b += num(x?.sale); ordersB += num(x?.orders); } }
  const by = new Map<string, { name: string; a: number; b: number }>();
  for (const s of soldLines(raw)) { if (s.day > day || s.day < b0) continue; const x = by.get(s.key) ?? { name: s.name, a: 0, b: 0 }, v = s.back ? -s.rupees : s.rupees; if (s.day >= a0) x.a += v; else x.b += v; by.set(s.key, x); }
  const fall = b - a, worst = [...by.values()].map((x) => ({ ...x, drop: x.b - x.a })).sort((x, y) => y.drop - x.drop)[0];
  const item = fall > 0 && by.size >= 2 && worst && worst.drop >= fall / 2 ? { name: worst.name, from: Math.round(worst.b), to: Math.round(pos(worst.a)) } : null;
  return { a: Math.round(a), b: Math.round(b), pct: b > 0 ? Math.round(((a - b) / b) * 100) : null, ordersA, ordersB, item };
}
/** A fall is said only on real numbers: the earlier week had at least this much sale and this many bills, and the sale is down by a quarter or more. */
export const SALE_FALL = { pct: -25, sale: 2000, bills: 3 };
export const saleFell = (w: WeekCheck | null | undefined): w is WeekCheck => !!w && w.pct !== null && w.pct <= SALE_FALL.pct && w.b >= SALE_FALL.sale && w.ordersB >= SALE_FALL.bills;
/** Why, only as far as the records hold it, and three small steps (each one a screen of the app, see STEP_LINK). */
export function saleFall(w: WeekCheck, L: Pick<LeadCheck, "a" | "b" | "untouched">, M: Pick<MoneyCheck, "oldOwed" | "oldBills">): { why: Why[]; todo: Why[] } {
  const why: Why[] = [], todo: Why[] = [];
  if (w.ordersA <= w.ordersB * 0.8) why.push({ k: "bills_fewer", from: w.ordersB, to: w.ordersA });
  else if (w.ordersA > 0 && w.ordersB > 0) why.push({ k: "bill_smaller", from: Math.round(w.b / w.ordersB), to: Math.round(w.a / w.ordersA) });
  const leadsDown = L.b >= 4 && L.a <= L.b * 0.75;
  if (leadsDown) why.push({ k: "leads_fewer", from: L.b, to: L.a });
  if (w.item) why.push({ k: "item_down", name: w.item.name, from: w.item.from, to: w.item.to });
  if (L.untouched > 0) todo.push({ k: "answer_leads", n: L.untouched });
  if (w.item) todo.push({ k: "push_item", name: w.item.name });
  todo.push({ k: "call_old" });
  if (leadsDown || !w.item) todo.push({ k: "post_offer" });
  if (M.oldOwed > 0 && M.oldBills > 0) todo.push({ k: "collect", n: M.oldBills, to: M.oldOwed });
  for (const k of ["post_offer", "see_sells"]) if (todo.length < 3 && !todo.some((t) => t.k === k)) todo.push({ k });
  return { why, todo: todo.slice(0, 3) };
}
/** The screen of the app where each step is done. */
export const STEP_LINK: Record<string, { href: string; en: string; hi: string }> = {
  answer_leads: { href: "/poster/crm", en: "Open enquiries", hi: "Enquiry खोलें" }, call_old: { href: "/poster/crm", en: "Open CRM", hi: "CRM खोलें" },
  push_item: { href: "/poster/create", en: "Make a poster", hi: "पोस्टर बनाएँ" }, post_offer: { href: "/poster/create", en: "Make a poster", hi: "पोस्टर बनाएँ" },
  collect: { href: "/poster/mobile/bills", en: "Open bills", hi: "बिल खोलें" }, see_sells: { href: "/poster/manager/desk", en: "What sells", hi: "क्या बिक रहा है" },
};

/* ---------------- goals ---------------- */
export const GOAL_KINDS = ["sale", "profit", "orders", "leads", "other"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
export type Goal = { id: string; kind: GoalKind; title: string; target: number; from_day: string; to_day: string; done_at?: string | null };
const GOAL: Record<GoalKind, [string, string]> = { sale: ["Sale", "बिक्री"], profit: ["Profit", "मुनाफ़ा"], orders: ["Bills made", "Bill बने"], leads: ["New leads", "नई lead"], other: ["Something else", "कुछ और"] };
export const goalName = (k: GoalKind, hi: boolean) => (GOAL[k] ?? GOAL.other)[hi ? 1 : 0];
export const goalFigure = (k: GoalKind, n: number) => (k === "sale" || k === "profit" ? money(n) : String(Math.round(n)));
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
/** What the owner typed, made safe; an error line (English) when it cannot be a goal. The daily record goes back about two months, so a goal starts no earlier. */
export function cleanGoal(v: unknown, day: string): { error: string } | { goal: Omit<Goal, "id"> } {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const kind = (GOAL_KINDS as readonly string[]).includes(str(o.kind)) ? (o.kind as GoalKind) : "sale", title = str(o.title).trim().slice(0, 120), target = Math.round(num(o.target) * 100) / 100;
  const from = o.from_day, to = o.to_day;
  if (!isDay(from) || !isDay(to) || to < from) return { error: "Choose the dates: from when, and by when." };
  if (from < addDays(day, -60)) return { error: "The start can be at most two months back." };
  if (daysBetween(from, to) > 400) return { error: "A goal can run for a year at most." };
  if (kind === "other" ? title.length < 3 : !(target > 0 && target <= 1e12)) return { error: kind === "other" ? "Write what you want." : "Write how much." };
  return { goal: { kind, title, target: kind === "other" ? 0 : target, from_day: from, to_day: to } };
}
export type Pace = { done: number; pct: number; /** where it should have stood by last night */ expected: number; behind: boolean; reached: boolean; over: boolean; /** it has not begun yet */ early: boolean;
  /** days still to go, today counted (all of its days while it has not begun) */ daysLeft: number; perDay: number; forecast: number };
/** How a goal stands on this day, from the daily record. "Behind" = under 85% of where it should have stood by last night, after two full days. */
export function goalPace(g: Goal, books: Record<string, Books>, day: string): Pace {
  const total = daysBetween(g.from_day, g.to_day) + 1, over = day > g.to_day, early = day < g.from_day, upto = over ? g.to_day : day;
  const elapsed = Math.max(0, Math.min(total, daysBetween(g.from_day, upto) + 1)), full = over ? elapsed : Math.max(0, elapsed - 1);
  let done = 0;
  if (g.kind !== "other") for (const [d, b] of Object.entries(books)) if (d >= g.from_day && d <= upto) done += num(b?.[g.kind]);
  const target = num(g.target), expected = total > 0 ? Math.round((target * full) / total) : 0, daysLeft = over ? 0 : early ? Math.max(0, total) : Math.max(0, daysBetween(day, g.to_day) + 1);
  return { done: Math.round(done), pct: target > 0 ? Math.round((done / target) * 100) : 0, expected, behind: !over && full >= 2 && target > 0 && done < expected * 0.85, reached: target > 0 && done >= target, over, early, daysLeft,
    perDay: daysLeft > 0 ? Math.ceil(pos(target - done) / daysLeft) : 0, forecast: elapsed > 0 ? Math.round((done / elapsed) * total) : 0 };
}

/** A goal in one line for the owner (Hindi; it is translated as it goes out). */
export function goalLine(g: Goal, p: Pace): string {
  const fig = (n: number) => goalFigure(g.kind, n), head = `🎯 ${g.title || goalName(g.kind, true)}: ${fig(p.done)} / ${fig(g.target)} (${p.pct}%)`;
  if (p.reached) return `${head} — लक्ष्य पूरा ✅`;
  return `${head} — ${p.behind ? "पीछे हैं; अब " : ""}रोज़ ${fig(p.perDay)} चाहिए (${p.daysLeft} दिन बाकी)`;
}

/* ---------------- its limits ---------------- */
export type Limits = { /** hours (India) between which it writes nothing to the owner */ quiet_from: number; quiet_to: number; /** it writes its advice on WhatsApp (else on the screen only) */ brief: boolean; /** work for the team is given without asking first */ auto_team: boolean; /** a customer's complaint or "talk to a person" on WhatsApp goes to customer care, not to the owner (care-alert.ts) */ care: boolean;
  /** the name the owner gave it ("" = "AI Manager"): its messages, its screen and its round button use it (owner, 26 Dec 2026) */ mgr_name: string;
  /** how much it speaks to the owner about their own day: "off" nothing at all · "less" only the reminders they set themselves · "normal" also one nudge when a reminder is
   *  not answered, one morning and one evening word · "more" also a mid-day word. New sending starts at the least: "less" until the owner chooses. */ speak: Speak;
  /** small work it does by itself, inside these limits (gm-own-calc.ts); all off until the owner switches it on */ own: Own;
  /** how it speaks of itself in Hindi, and which of the phone's voices reads its answers (owner, 29 Dec 2026: "voice ladies ki hai, lekin
   *  bolta hai main kar sakta hoon"): "she" = feminine verb forms and a woman's voice, "he" = masculine. Most phones' Hindi voice is a
   *  woman's, so a new account starts as "she". */ voice: MgrVoice };
export type Speak = "off" | "less" | "normal" | "more";
export const SPEAKS: Speak[] = ["off", "less", "normal", "more"];
export type MgrVoice = "he" | "she";
export const VOICES: MgrVoice[] = ["she", "he"];
/** A name for the manager: plain letters of any script, at most 24, nothing that WhatsApp or a screen would read as markup. */
export const cleanMgrName = (v: unknown): string => (typeof v === "string" ? Array.from(v.replace(/[\u0000-\u001f\u007f<>*_`~[\]{}|\\]/g, " ").replace(/\s+/g, " ").trim()).slice(0, 24).join("").trim() : "");
/** What it is called: the owner's name for it, else "AI Manager". */
export const managerName = (l: { mgr_name?: string } | null | undefined): string => l?.mgr_name || "AI Manager";
/** Anything that sends starts off, and the owner turns it on (owner, 24 Dec 2026: new sending goes on one switch at a time, on a yes). */
export const LIMITS: Limits = { quiet_from: 21, quiet_to: 8, brief: false, auto_team: false, care: false, mgr_name: "", speak: "less", own: OWN, voice: "she" };
export function cleanLimits(v: unknown): Limits {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const hour = (x: unknown, d: number) => { const n = Math.round(Number(x)); return x !== undefined && x !== null && x !== "" && n >= 0 && n <= 23 ? n : d; };
  return { quiet_from: hour(o.quiet_from, LIMITS.quiet_from), quiet_to: hour(o.quiet_to, LIMITS.quiet_to), brief: o.brief === true, auto_team: o.auto_team === true, care: o.care === true,
    mgr_name: cleanMgrName(o.mgr_name), speak: SPEAKS.includes(o.speak as Speak) ? (o.speak as Speak) : LIMITS.speak, own: cleanOwn(o.own),
    voice: VOICES.includes(o.voice as MgrVoice) ? (o.voice as MgrVoice) : LIMITS.voice };
}
/** In the quiet hours? (from 21 to 8 runs over midnight; the same hour twice = never quiet). */
export const isQuiet = (l: Limits, hour: number) => (l.quiet_from === l.quiet_to ? false : l.quiet_from > l.quiet_to ? hour >= l.quiet_from || hour < l.quiet_to : hour >= l.quiet_from && hour < l.quiet_to);

/* ---------------- what it proposes ---------------- */
export type Action = { type: "task"; to: string[]; hours: number } | { type: "self" } | { type: "watch"; key: "leads" | "payments" };
export type Base = { metric: "item_units" | "leads_week" | "sale_week"; key?: string; value: number; day: string };
export type Proposal = { ref: string; area: "products" | "stock" | "leads" | "money"; kind: string; lane: "team" | "owner"; data: Record<string, unknown>; action: Action; weight: number; base?: Base };
export type Insight = { day: string; products: ProductCheck; leads: LeadCheck; money: MoneyCheck; /** the whole sale, week against week (absent in a check kept before 26 Dec 2026) */ week?: WeekCheck };
/** What follows from the checks, the most pressing first. ref names the thing and its week or month, so nothing is proposed twice.
 *  lowKnown = items the "stock" switch looks after (given to somebody this month, or under their own low mark). team = there is somebody to give work to: without a
 *  team the same work is offered for the owner's own list, and the switches that hand work out by themselves are not offered. */
export function propose(x: Insight, watch: Watch, lowKnown: string[] = [], team = true): Proposal[] {
  const out: Proposal[] = [], day = x.day, month = day.slice(0, 7), week = addDays(day, -weekdayOf(day));
  const L = x.leads, P = x.products, M = x.money, solo = team ? {} : { solo: true };
  // The whole sale fell by a quarter or more against the week before (never on tiny numbers): what fell, why as far as the records hold it, three small steps.
  if (saleFell(x.week)) { const W = x.week, f = saleFall(W, L, M); out.push({ ref: `sale-down:${week}`, area: "money", kind: "sale_down", lane: "owner", data: { a: W.a, b: W.b, pct: W.pct, ordersA: W.ordersA, ordersB: W.ordersB, why: f.why, todo: f.todo }, action: { type: "self" }, weight: pos(W.b - W.a), base: { metric: "sale_week", value: W.a, day } }); }
  if (L.pct !== null && L.pct <= -30) out.push({ ref: `leads-down:${week}`, area: "leads", kind: "leads_down", lane: "owner", data: { a: L.a, b: L.b, pct: L.pct, why: L.why, todo: L.todo ?? [] }, action: { type: "task", to: ["marketing"], hours: 48 }, weight: 0, base: { metric: "leads_week", value: L.a, day } });
  // A portal already named there is not brought a second time below.
  const named = new Set(L.pct !== null && L.pct <= -30 ? (L.todo ?? []).filter((t) => t.k === "check_src").map((t) => t.name) : []);
  const gone = new Set<string>();
  for (const i of P.runout.filter((r) => !lowKnown.includes(r.key)).slice(0, 3)) {
    gone.add(i.key);
    out.push({ ref: `runout:${i.key}:${month}`, area: "stock", kind: "item_out", lane: "team", data: { name: i.name, units: i.units, left: i.left, daysLeft: i.daysLeft, ...solo }, action: { type: "task", to: ["purchase", "stores"], hours: 24 }, weight: i.rupees, base: { metric: "item_units", key: i.key, value: i.units, day } });
  }
  // Fell because it ran out, and its rate is being asked already (lowKnown): nothing more to ask the owner until the stock is back.
  for (const i of P.falling.filter((f) => !gone.has(f.key) && !(f.todo[0]?.k === "restock" && lowKnown.includes(f.key))).slice(0, 3)) {
    const first = i.todo[0]?.k ?? "promote", team = first === "call_buyer" || first === "restock";
    out.push({ ref: `fall:${i.key}:${month}`, area: "products", kind: "item_fall", lane: team ? "team" : "owner", data: { name: i.name, units: i.units, was: i.was, pct: i.pct, why: i.why, todo: i.todo, ...solo },
      action: { type: "task", to: first === "call_buyer" ? ["sales", "support"] : first === "restock" ? ["purchase", "stores"] : ["marketing", "sales"], hours: first === "promote" ? 48 : 24 }, weight: pos(i.wasRupees - i.rupees), base: { metric: "item_units", key: i.key, value: i.units, day } });
  }
  for (const s of L.stopped.filter((k) => !named.has(k)).slice(0, 2)) out.push({ ref: `src-stop:${s}:${month}`, area: "leads", kind: "src_stopped", lane: "owner", data: { name: s, was: L.sources.find((y) => y.key === s)?.b ?? 0 }, action: { type: "self" }, weight: 0 });
  if (team && M.oldBills >= 2 && M.oldOwed > 0 && !watch.payments) out.push({ ref: `watch-pay:${month}`, area: "money", kind: "watch_payments", lane: "owner", data: { n: M.oldBills, amount: M.oldOwed }, action: { type: "watch", key: "payments" }, weight: M.oldOwed });
  if (team && L.untouched >= 3 && !watch.leads) out.push({ ref: `watch-leads:${month}`, area: "leads", kind: "watch_leads", lane: "owner", data: { n: L.untouched }, action: { type: "watch", key: "leads" }, weight: 0 });
  if (P.deadCount >= 3 || P.deadValue >= 5000) out.push({ ref: `dead:${month}`, area: "products", kind: "dead_stock", lane: "owner", data: { count: P.deadCount, value: P.deadValue, names: P.dead.slice(0, 5).map((d) => d.name) }, action: { type: "self" }, weight: P.deadValue });
  return out;
}
/** The order the owner sees them in: the newest day first, then the most pressing kind, then the bigger amount. */
const ORDER = ["sale_down", "leads_down", "item_out", "item_fall", "src_stopped", "watch_payments", "watch_leads", "dead_stock"];
export function byUrgency(a: { kind: string; weight?: number; created_at?: string }, b: { kind: string; weight?: number; created_at?: string }): number {
  const da = (a.created_at ?? "").slice(0, 10), db = (b.created_at ?? "").slice(0, 10), rank = (k: string) => (ORDER.indexOf(k) + ORDER.length + 1) % (ORDER.length + 1);
  if (da !== db) return da < db ? 1 : -1;
  return rank(a.kind) - rank(b.kind) || (Number(b.weight) || 0) - (Number(a.weight) || 0);
}
/** What a step changed, once enough days have passed (the same count, taken again): null while it is too early or cannot be counted. */
export function measure(base: Partial<Base> | null | undefined, x: Insight): { value: number; day: string } | null {
  if (!base || !isDay(base.day) || typeof base.value !== "number") return null;
  if (base.metric === "item_units" && base.key && daysBetween(base.day, x.day) >= 14) return { value: x.products.units[base.key] ?? 0, day: x.day };
  if (base.metric === "leads_week" && daysBetween(base.day, x.day) >= 7) return { value: x.leads.a, day: x.day };
  if (base.metric === "sale_week" && x.week && daysBetween(base.day, x.day) >= 7) return { value: x.week.a, day: x.day };
  return null;
}

/* ---------------- the words ---------------- */
export function sayWhy(w: Why, hi: boolean): string {
  const n = w.n ?? 0, pct = Math.abs(w.pct ?? 0), name = w.name ?? "";
  switch (w.k) {
    case "share": return hi ? `बिक्री का ${pct}% इसी से आता है` : `${pct}% of your sale comes from it`;
    case "up": return hi ? `पिछले 30 दिन से ${pct}% ज़्यादा बिका` : `sold ${pct}% more than in the 30 days before`;
    case "new": return hi ? "पहले नहीं बिकता था, अब बिक रहा है" : "did not sell before, sells now";
    case "buyers": return hi ? `${n} अलग ग्राहकों ने लिया` : `${n} different customers bought it`;
    case "few_buyers": return hi ? `सिर्फ़ ${n} ग्राहक लेते हैं` : `only ${n} ${n === 1 ? "customer buys" : "customers buy"} it`;
    case "repeat": return hi ? `${n} ग्राहकों ने दोबारा लिया` : `${n} customers bought it again`;
    case "price_down": return hi ? `दाम घटा: ${money(w.from ?? 0)} से ${money(w.to ?? 0)}` : `its price came down: ${money(w.from ?? 0)} to ${money(w.to ?? 0)}`;
    case "margin": return hi ? `हर ₹100 की बिक्री पर ₹${w.pct ?? 0} बचता है` : `₹${w.pct ?? 0} stays with you of every ₹100 sold`;
    case "pair": return hi ? `${name} के साथ बिकता है` : `sells together with ${name}`;
    case "out": return hi ? "माल खत्म है" : "it is out of stock";
    case "out_days": return hi ? `${n} दिन माल खत्म रहा` : `it was out of stock for ${n} days`;
    case "price_up": return hi ? `दाम बढ़ा: ${money(w.from ?? 0)} से ${money(w.to ?? 0)}` : `its price went up: ${money(w.from ?? 0)} to ${money(w.to ?? 0)}`;
    case "buyer_gone": return hi ? `${name} पहले ${n} लेते थे, इस बार नहीं लिया` : `${name} used to take ${n} and took none this time`;
    case "fewer_buyers": return hi ? `लेने वाले ग्राहक ${w.from ?? 0} से ${w.to ?? 0} रह गए` : `its buyers fell from ${w.from ?? 0} to ${w.to ?? 0}`;
    case "returns": return hi ? `${n} वापस आए` : `${n} came back as returns`;
    case "all_down": return hi ? `पूरी बिक्री ही ${pct}% कम है, सिर्फ़ यह सामान नहीं` : `the whole sale is down ${pct}%, not only this item`;
    case "src_down": return hi ? `${sourceName(name, true)} से ${w.from ?? 0} की जगह ${w.to ?? 0} आईं` : `${sourceName(name, false)} brought ${w.to ?? 0} instead of ${w.from ?? 0}`;
    case "ad_ended": return hi ? `विज्ञापन "${name}" बंद हो गया` : `the ad "${name}" ended`;
    case "no_ads": return hi ? "अभी कोई विज्ञापन नहीं चल रहा" : "no ad is running now";
    case "visits_down": return hi ? `वेबसाइट पर आने वाले ${w.from ?? 0} से ${w.to ?? 0} रह गए` : `website visits fell from ${w.from ?? 0} to ${w.to ?? 0}`;
    case "bills_fewer": return hi ? `bill कम बने: ${w.from ?? 0} की जगह ${w.to ?? 0}` : `fewer bills were made: ${w.to ?? 0} instead of ${w.from ?? 0}`;
    case "bill_smaller": return hi ? `bill लगभग उतने ही बने, पर हर bill छोटा रहा: औसत ${money(w.from ?? 0)} से ${money(w.to ?? 0)}` : `about as many bills, but each one smaller: ${money(w.from ?? 0)} on average before, ${money(w.to ?? 0)} now`;
    case "leads_fewer": return hi ? `नई enquiry भी कम आईं: ${w.from ?? 0} की जगह ${w.to ?? 0}` : `fewer new enquiries came too: ${w.to ?? 0} instead of ${w.from ?? 0}`;
    case "item_down": return hi ? `गिरावट का बड़ा हिस्सा ${name} से है: ${money(w.from ?? 0)} से ${money(w.to ?? 0)}` : `most of the fall is ${name}: ${money(w.from ?? 0)} before, ${money(w.to ?? 0)} now`;
    default: return hi ? "हिसाब में कोई साफ़ वजह नहीं दिखी" : "the records show no clear reason";
  }
}
export function sayTodo(w: Why, hi: boolean): string {
  switch (w.k) {
    case "restock": return hi ? "माल मँगवाएँ" : "get it back in stock";
    case "call_buyer": return hi ? `${w.name ?? "ग्राहक"} से बात करें` : `speak to ${w.name ?? "the customer"}`;
    case "price_check": return hi ? "दाम दोबारा देखें" : "look at the price again";
    case "ask_returns": return hi ? "वापसी की वजह पूछें" : "ask why it came back";
    case "combo": return hi ? `${w.name ?? ""} के साथ जोड़ी (combo) बनाएँ` : `make a combo with ${w.name ?? ""}`;
    case "ad_again": return hi ? `विज्ञापन "${w.name ?? ""}" दोबारा चलाएँ` : `run the ad "${w.name ?? ""}" again`;
    case "ad_start": return hi ? "एक विज्ञापन चलाएँ" : "run an ad";
    case "ad_check": return hi ? "विज्ञापन की तस्वीर या बजट बदलकर देखें" : "try a new picture or budget for the ad";
    case "check_src": return hi ? `${sourceName(w.name ?? "", true)} का जोड़ (connection) जाँचें` : `check the ${sourceName(w.name ?? "", false)} connection`;
    case "share_site": return hi ? "वेबसाइट का link और नया पोस्टर दोबारा share करें" : "share the website link and a new poster again";
    case "answer_leads": return hi ? `जिन ${w.n ?? 0} नई enquiry से अभी बात नहीं हुई, उनसे आज बात करें` : `speak today to the ${w.n ?? 0} new ${(w.n ?? 0) === 1 ? "enquiry" : "enquiries"} nobody has answered yet`;
    case "call_old": return hi ? "जो ग्राहक पहले लेते थे और इस हफ़्ते नहीं आए, उनमें से 5 को call या WhatsApp करें" : "call or WhatsApp 5 customers who used to buy and did not come this week";
    case "push_item": return hi ? `${w.name ?? ""} का एक पोस्टर निकालकर ग्राहकों को भेजें` : `put out one poster for ${w.name ?? ""} and send it to your customers`;
    case "post_offer": return hi ? "आज एक पोस्टर या ऑफ़र निकालकर ग्राहकों को भेजें" : "put out one poster or offer today and send it to your customers";
    case "collect": return hi ? `${w.n ?? 0} पुराने bill का बाकी ${money(w.to ?? 0)} माँग लें` : `ask for the ${money(w.to ?? 0)} still unpaid on ${w.n ?? 0} old ${(w.n ?? 0) === 1 ? "bill" : "bills"}`;
    case "see_sells": return hi ? "देखें कि इस महीने क्या बिक रहा है और क्या रुक गया" : "look at what is selling this month and what has stopped";
    case "add_src": { const names = (w.name ?? "").split(",").filter(Boolean).map((k) => sourceName(k, hi)).join(", "); return hi ? `lead का नया रास्ता जोड़ें, जैसे ${names} (CRM → Lead sources)` : `add another way to get leads, such as ${names} (CRM → Lead sources)`; }
    default: return hi ? "इसका पोस्टर और ऑफ़र निकालें" : "put out a poster and an offer for it";
  }
}
const whys = (v: unknown): Why[] => (Array.isArray(v) ? (v as Why[]).filter((w) => w && typeof w.k === "string") : []);
const join = (xs: string[]) => xs.join("; ");
type Said = { kind: string; data: Record<string, unknown> | null; lane?: string };
/** A proposal in words: what it saw, on what figures, and what a yes will do. */
export function sayProposal(p: Said, hi: boolean): { title: string; why: string; plan: string; /** screens of the app where the steps are done (only some kinds) */ links?: { href: string; label: string }[] } {
  const d = p.data ?? {}, name = str(d.name), why = whys(d.why), todo = whys(d.todo), pct = Math.abs(num(d.pct));
  switch (p.kind) {
    case "sale_down": {
      const steps = todo.slice(0, 3), facts = why.length ? join(why.map((w) => sayWhy(w, hi))) : sayWhy({ k: "" }, hi);
      return { title: hi ? `इस हफ़्ते बिक्री ${pct}% कम रही` : `Sales are down ${pct}% this week`,
        why: hi ? `पिछले 7 दिन में ${money(num(d.a))} (${num(d.ordersA)} bill), उससे पहले के 7 दिन में ${money(num(d.b))} (${num(d.ordersB)} bill)। ${why.length ? "हिसाब में ये दिखा" : "वजह"}: ${facts}।`
          : `${money(num(d.a))} in the last 7 days (${num(d.ordersA)} ${num(d.ordersA) === 1 ? "bill" : "bills"}), ${money(num(d.b))} in the 7 days before (${num(d.ordersB)}). ${why.length ? "What the records show" : "Why"}: ${facts}.`,
        plan: hi ? `एक हफ़्ता ऊपर-नीचे होता है, पर इसे अभी देख लेना अच्छा है। तीन छोटे कदम:\n${steps.map((w, i) => `${i + 1}. ${sayTodo(w, true)}`).join("\n")}\nये आपके अपने काम में जोड़ दूँ? एक हफ़्ते बाद मैं फिर देखकर बताऊँगा कि बिक्री कहाँ पहुँची।`
          : `One week can go up or down, but it is good to look at it now. Three small steps:\n${steps.map((w, i) => `${i + 1}. ${sayTodo(w, false)}`).join("\n")}\nShall I add these to your own work? I will look again in a week and tell you where sales stand.`,
        links: steps.map((w) => STEP_LINK[w.k]).filter(Boolean).filter((l, i, xs) => xs.findIndex((y) => y.href === l.href) === i).map((l) => ({ href: l.href, label: hi ? l.hi : l.en })) };
    }
    case "item_out": {
      const out = num(d.left) <= 0;
      return { title: hi ? (out ? `${name} खत्म हो गया` : `${name} ${num(d.daysLeft)} दिन में खत्म हो जाएगा`) : (out ? `${name} has run out` : `${name} will run out in ${num(d.daysLeft)} days`),
        why: hi ? `30 दिन में ${num(d.units)} बिके, अभी ${num(d.left)} बचे हैं।` : `${num(d.units)} sold in 30 days, ${num(d.left)} left now.`,
        plan: d.solo ? (hi ? "Supplier से rate पूछना आपके अपने काम में जोड़ दूँ?" : "Shall I add \"ask the supplier's rate\" to your own work?")
          : hi ? "खरीद देखने वाले से कहूँ कि supplier से rate और आने का समय पूछे? Order आपकी हाँ के बाद ही होगा।" : "Shall I ask the person who buys to get the supplier's rate and delivery time? The order waits for your yes." };
    }
    case "item_fall": {
      const first = todo[0];
      return { title: hi ? `${name} की बिक्री ${pct}% गिरी` : `${name} is selling ${pct}% less`,
        why: hi ? `पहले 30 दिन में ${num(d.was)}, अब ${num(d.units)}। वजह: ${join(why.map((w) => sayWhy(w, true)))}।` : `${num(d.was)} in the 30 days before, ${num(d.units)} now. Why: ${join(why.map((w) => sayWhy(w, false)))}.`,
        plan: d.solo ? (hi ? `ये आपके अपने काम में जोड़ दूँ: ${todo.map((w) => sayTodo(w, true)).join(", ")}?` : `Shall I add this to your own work: ${todo.map((w) => sayTodo(w, false)).join(", ")}?`)
          : first?.k === "call_buyer" ? (hi ? `Sales वाले से कहूँ कि ${first.name ?? "ग्राहक"} से बात करे?` : `Shall I ask sales to speak to ${first.name ?? "the customer"}?`)
          : first?.k === "restock" ? (hi ? "खरीद देखने वाले से कहूँ कि supplier से rate और आने का समय पूछे? Order आपकी हाँ के बाद ही होगा।" : "Shall I ask the person who buys to get the supplier's rate and delivery time? The order waits for your yes.")
          : (hi ? `ये काम दे दूँ: ${todo.map((w) => sayTodo(w, true)).join(", ")}?` : `Shall I give this work: ${todo.map((w) => sayTodo(w, false)).join(", ")}?`) };
    }
    case "dead_stock": {
      const names = (Array.isArray(d.names) ? d.names : []).map(str).filter(Boolean).join(", ");
      return { title: hi ? `${num(d.count)} सामान 60 दिन से नहीं बिके` : `${num(d.count)} items have not sold in 60 days`,
        why: hi ? `${num(d.value) > 0 ? `लगभग ${money(num(d.value))} का माल पड़ा है। ` : ""}जैसे: ${names}` : `${num(d.value) > 0 ? `About ${money(num(d.value))} of stock is lying. ` : ""}Such as: ${names}`,
        plan: hi ? "इन पर क्लियरेंस ऑफ़र तय करना आपके काम में जोड़ दूँ?" : "Shall I add \"decide a clearance offer on these\" to your own work?" };
    }
    case "leads_down": return { title: hi ? `इस हफ़्ते lead ${pct}% कम आईं` : `Leads are down ${pct}% this week`,
      why: hi ? `पिछले 7 दिन में ${num(d.a)}, उससे पहले ${num(d.b)}। ${join(why.map((w) => sayWhy(w, true)))}।` : `${num(d.a)} in the last 7 days, ${num(d.b)} in the 7 before. ${join(why.map((w) => sayWhy(w, false)))}.`,
      plan: todo.length ? (hi ? `ये काम लगा दूँ: ${join(todo.map((w) => sayTodo(w, true)))}?` : `Shall I set this going: ${join(todo.map((w) => sayTodo(w, false)))}?`) : (hi ? "इसे ठीक करना आपके काम में जोड़ दूँ?" : "Shall I add fixing this to your own work?") };
    case "src_stopped": return { title: hi ? `${sourceName(name, true)} से lead आनी बंद हो गई` : `Leads from ${sourceName(name, false)} have stopped`,
      why: hi ? `पिछले हफ़्ते ${num(d.was)} आई थीं, इस हफ़्ते एक भी नहीं।` : `${num(d.was)} came last week, none this week.`,
      plan: hi ? "इसका जोड़ (connection) जाँचना आपके काम में जोड़ दूँ?" : "Shall I add \"check this connection\" to your own work?" };
    case "watch_leads": return { title: hi ? `${num(d.n)} नई lead से अभी बात नहीं हुई` : `${num(d.n)} new leads have not been spoken to`,
      why: hi ? "नई lead का काम अभी अपने आप किसी को नहीं जाता।" : "Work on a new lead does not go to anybody by itself yet.",
      plan: hi ? "आगे से नई lead का काम अपने आप sales वाले को दूँ?" : "Shall I give work on new leads to sales by myself from now on?" };
    case "watch_payments": return { title: hi ? `${num(d.n)} bill का ${money(num(d.amount))} 30 दिन से ज़्यादा से बाकी है` : `${money(num(d.amount))} on ${num(d.n)} bills is unpaid for over 30 days`,
      why: hi ? "वसूली का काम अभी अपने आप किसी को नहीं जाता।" : "Collection work does not go to anybody by itself yet.",
      plan: hi ? "आगे से वसूली का काम अपने आप टीम को दूँ?" : "Shall I give collection work to the team by myself from now on?" };
    default: return { title: p.kind, why: "", plan: "" };
  }
}
/** The same proposal as a piece of work (for the person it goes to, or for the owner's own list). Written in Hindi like all work; it is translated as it goes out. */
export function taskOf(p: Said): { title: string; details: string } {
  const d = p.data ?? {}, name = str(d.name), why = whys(d.why), todo = whys(d.todo), s = sayProposal(p, true);
  const cut = (t: string, x: string) => ({ title: t.slice(0, 200), details: x.slice(0, 1000) });
  if (p.kind === "sale_down") return cut(`बिक्री सँभालें (हफ़्ते में ${money(num(d.b))} से ${money(num(d.a))}): ${todo[0] ? sayTodo(todo[0], true) : ""}`, `${s.why}\nकरना है:\n${todo.map((w, i) => `${i + 1}. ${sayTodo(w, true)}`).join("\n")}`);
  if (p.kind === "item_out") return cut(`${name} ${num(d.left) <= 0 ? "खत्म है" : `${num(d.daysLeft)} दिन में खत्म होगा`}: supplier से rate पूछें`, `30 दिन में ${num(d.units)} बिके, अभी ${num(d.left)} बचे।\nRate और कितने दिन में आएगा, यहीं लिख दें। Order मालिक की हाँ के बाद ही करें।`);
  if (p.kind === "item_fall") {
    const first = todo[0], facts = why.map((w) => sayWhy(w, true)).join("; ");
    if (first?.k === "call_buyer") return cut(`${first.name ?? "ग्राहक"} से बात करें: ${name} इस बार नहीं लिया`, `${first.phone ? `${first.phone}\n` : ""}${facts}\nपूछकर बताएँ क्यों नहीं लिया और कब लेंगे।`);
    // The person asks the rate; the order itself, a price, an offer and ad money stay the owner's to decide (owner, 24 Dec 2026).
    if (first?.k === "restock") return cut(`${name}: supplier से rate पूछें (माल खत्म होने से बिक्री गिरी)`, `पहले 30 दिन में ${num(d.was)} बिके, अब ${num(d.units)}।\nRate और कितने दिन में आएगा, यहीं लिख दें। Order मालिक की हाँ के बाद ही करें।`);
    return cut(`${name} की बिक्री बढ़ाएँ (${num(d.was)} से ${num(d.units)} रह गई)`, `वजह: ${facts}\nकरना है: ${todo.map((w) => sayTodo(w, true)).join(", ")}\nदाम, ऑफ़र या छूट मालिक से पूछकर ही तय करें।`);
  }
  if (p.kind === "leads_down" && todo.length) {
    const ads = todo.some((w) => ["ad_again", "ad_start", "ad_check"].includes(w.k) || (w.k === "add_src" && (w.name ?? "").split(",").includes("ad")));
    return cut(`Lead बढ़ाएँ: ${join(todo.slice(0, 2).map((w) => sayTodo(w, true)))}`, `${s.why}\nकरना है: ${join(todo.map((w) => sayTodo(w, true)))}${ads ? "\nविज्ञापन का खर्च (budget) मालिक से पूछकर ही तय करें।" : ""}`);
  }
  return cut(s.title, s.why);
}
/** The advice as one WhatsApp message to the owner (Hindi; it is translated as it goes out). n = the number to answer with. */
export function briefText(rows: { n: number; p: Said }[], more: number): string {
  const parts = rows.map(({ n, p }) => { const s = sayProposal(p, true); return `*${n}.* ${s.title}\n${s.why}\n👉 ${s.plan}`; });
  return `🧠 *AI Manager की सलाह*\n\n${parts.join("\n\n")}\n\nजवाब में लिखें: *${rows[0]?.n ?? 1} हाँ* या *${rows[0]?.n ?? 1} नहीं* — या AI Manager की screen पर दबाएँ।${more > 0 ? `\nऔर ${more} सलाह screen पर हैं।` : ""}`;
}
