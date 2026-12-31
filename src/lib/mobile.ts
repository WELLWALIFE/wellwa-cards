// Shubhora Mobile Shop — the shared, pure part (owner, 23 Nov 2026 — plan https://claude.ai/artifact/Ji6XdzU2WzSU8eHGgmjEyd).
// For an accessory + repair shop first (most small-town shops), and for a shop that sells phones too: an item is either counted
// (accessories, parts: qty) or serial-tracked (phones: one row per IMEI). Phase 1: items, IMEI units, purchases, fast bills,
// payments and udhaar, day close. Tested in mobile.test.mjs.
//
// Units: money in PAISE, GST in BASIS POINTS (18% = 1800). Retail prices are tax-INCLUSIVE (MRP style): the tax is worked out
// from inside the price, per line, so a bill of ₹299 is ₹299 for the customer. A shop without GST registration bills without tax.
import type { Payment } from "@/lib/jewellery";
import { fill, greeting, tOf, type LangCode } from "@/lib/langs";

export type ItemKind = "accessory" | "phone" | "part" | "service";
export const ITEM_KINDS: { key: ItemKind; en: string; hi: string }[] = [
  { key: "accessory", en: "Accessory", hi: "एक्सेसरी" },
  { key: "phone", en: "Phone (IMEI)", hi: "फ़ोन (IMEI)" },
  { key: "part", en: "Spare part", hi: "स्पेयर पार्ट" },
  { key: "service", en: "Service", hi: "सर्विस" },
];
/** Common categories with their HSN (all 18% today — the shop can change the rate per item). */
export const CATEGORIES: { key: string; en: string; hi: string; hsn: string; kind: ItemKind }[] = [
  { key: "cover", en: "Cover / case", hi: "कवर", hsn: "3926", kind: "accessory" },
  { key: "glass", en: "Tempered glass", hi: "टेम्पर्ड ग्लास", hsn: "7007", kind: "accessory" },
  { key: "charger", en: "Charger / adapter", hi: "चार्जर", hsn: "8504", kind: "accessory" },
  { key: "cable", en: "Cable", hi: "केबल", hsn: "8544", kind: "accessory" },
  { key: "earphone", en: "Earphone / earbuds", hi: "ईयरफ़ोन / बड्स", hsn: "8518", kind: "accessory" },
  { key: "powerbank", en: "Power bank", hi: "पावर बैंक", hsn: "8507", kind: "accessory" },
  { key: "memory", en: "Memory card / pendrive", hi: "मेमोरी कार्ड", hsn: "8523", kind: "accessory" },
  { key: "watch", en: "Smartwatch", hi: "स्मार्टवॉच", hsn: "8517", kind: "accessory" },
  { key: "speaker", en: "Speaker", hi: "स्पीकर", hsn: "8518", kind: "accessory" },
  { key: "phone", en: "Mobile phone", hi: "मोबाइल फ़ोन", hsn: "8517", kind: "phone" },
  { key: "display", en: "Display / folder", hi: "डिस्प्ले", hsn: "8517", kind: "part" },
  { key: "battery", en: "Battery", hi: "बैटरी", hsn: "8507", kind: "part" },
  { key: "part", en: "Other part", hi: "अन्य पार्ट", hsn: "8517", kind: "part" },
  { key: "appliance", en: "Small appliance", hi: "छोटा उपकरण", hsn: "8516", kind: "accessory" },
  { key: "other", en: "Other", hi: "अन्य", hsn: "", kind: "accessory" },
];

export const MS_RIGHTS = [
  { key: "bill", en: "Make bills and estimates", hi: "बिल और estimate बनाना" },
  { key: "stock", en: "Add items, stock and purchases", hi: "item, स्टॉक और ख़रीद चढ़ाना" },
  { key: "repair", en: "Take and work on repair jobs", hi: "रिपेयर job लेना और उन पर काम करना" },
  { key: "discount", en: "Give a discount above the counter limit", hi: "counter limit से ज़्यादा छूट देना" },
  { key: "cancel", en: "Cancel a bill", hi: "बिल रद्द करना" },
  { key: "cost", en: "See cost and profit", hi: "लागत और मुनाफ़ा देखना" },
  { key: "reports", en: "See all bills, day close and money", hi: "सारे बिल, डे क्लोज़ और पैसे देखना" },
  { key: "setup", en: "Change settings", hi: "Settings बदलना" },
  { key: "expense", en: "Write shop expenses", hi: "दुकान के ख़र्चे लिखना" },
  { key: "books", en: "The CA's work: see all accounts, ask, lock a month", hi: "CA का काम: पूरा हिसाब देखना, सवाल पूछना, महीना lock करना" },
] as const;
export type MsRight = (typeof MS_RIGHTS)[number]["key"];
export const MS_ALL_RIGHTS: MsRight[] = MS_RIGHTS.map((r) => r.key);
/** What a manager has when nobody ticked anything: all but the CA's own work. */
export const MS_MANAGER_RIGHTS: MsRight[] = MS_ALL_RIGHTS.filter((r) => r !== "books");

export type MsSetup = {
  shopName: string; address: string; phone: string;
  /** The business's logo on the bill (owner, 23 Dec 2026). `logo` is the picture of the account's card, read when the settings are
   *  opened — never typed here and never stored; `showLogo` is the owner's switch (on unless turned off). No logo = the bill as before. */
  logo: string; showLogo: boolean;
  /** Udhaar limit for one customer, in paise (0 = no limit): the bill screen warns when a customer already owes this much. */
  creditLimit: number;
  /** GST: off for an unregistered shop (a plain bill, no tax lines). */
  gstOn: boolean; gstin: string; stateCode: string;
  billPrefix: string; estimatePrefix: string;
  /** Printed bill: 58 mm or 80 mm thermal roll, or A5 / A4 paper. */
  paper: "58" | "80" | "a5" | "a4";
  /** The design of a bill on A5 / A4 paper and on the customer's link (a thermal roll always prints the plain slip). */
  billStyle: BillStyle;
  /** The most discount a counter login may give without the "discount" right, in basis points of the bill. */
  counterDiscountBp: number;
  terms: string; upi: string;
  /** Repair: job number prefix, warranty given on a repair (days, printed on its bill), and the terms on the job slip. */
  jobPrefix: string; repairWarrantyDays: number; repairTerms: string;
  /** Udhaar: remind the customer on WhatsApp by itself every this many days (0 = only when you tap Remind). */
  remindDays: number;
  /** Udhaar: the hour (IST, 6–22) the owner gets the day's collection list ("आज किससे लेना है") as a push; 0 = no push (lib/udhaar.ts). */
  collectHour: number;
  /** Online payment on a bill's link: the customer may pay a part of what is due (Razorpay's partial payment); off = the whole balance only. */
  payPart: boolean;
  /** Loyalty points: points for every ₹100 of a bill, what one point is worth (paise) when used, and the fewest that can be used. */
  points: MsPoints;
  /** Combo offers: these items bought together get this much off, by themselves on the bill. */
  combos: MsCombo[];
  /** Branches besides the main shop (the main shop is store ""). */
  stores: MsStore[];
  staff: Record<string, MsStaff>;
};
export type BillStyle = "classic" | "tax" | "modern" | "letter";
export const BILL_STYLES: { key: BillStyle; en: string; hi: string; noteEn: string; noteHi: string }[] = [
  { key: "classic", en: "Simple", hi: "सादा", noteEn: "Everything in one column, like a counter slip.", noteHi: "सब कुछ एक column में, counter की पर्ची जैसा।" },
  { key: "tax", en: "GST table", hi: "GST टेबल", noteEn: "Ruled boxes, black and white — the format a CA likes.", noteHi: "लाइनों वाले डिब्बे, black & white — CA को पसंद आने वाला format।" },
  { key: "modern", en: "Modern", hi: "Modern", noteEn: "A dark band on top with your shop name, clean rows.", noteHi: "ऊपर गहरी पट्टी में दुकान का नाम, साफ़ लाइनें।" },
  { key: "letter", en: "Letterhead", hi: "Letterhead", noteEn: "Shop name big in the middle, like a printed letterhead.", noteHi: "दुकान का नाम बीच में बड़ा, छपे letterhead जैसा।" },
];
/** `auto`: at billing, a customer's usable points are put on the bill by themselves (the counter can still change the number). */
export type MsPoints = { on: boolean; per100: number; worth: number; min: number; auto: boolean };
export type MsCombo = { id: string; name: string; items: string[]; off: number };
export type MsStore = { id: string; name: string; address: string; phone: string };
/** A staff login's rights, its branch, its commission (basis points of its sale, and of the repair charge on jobs it repaired) and its monthly sale target (paise). */
export type MsStaff = { title: string; rights: MsRight[]; store: string; commissionBp: number; repairBp: number; target: number };
/** Items read from a CSV file (owner, 24 Dec 2026 — the Odoo comparison: a shop with 300 items had to type each). The first row
 *  names the columns, in any order: Name (or Item), Price, MRP, Cost, Stock (or Qty), Barcode, Brand, GST, HSN, Low stock. A row
 *  with no name is skipped; a name twice in the file is taken once; at most 500 rows. Money in rupees in the file, paise here. */
export type CsvItem = { name: string; brand: string; price_paise: number; mrp_paise: number; cost_paise: number; barcode: string; qty: number; gst_bp?: number; hsn: string; low_qty: number };
export function itemsFromCsv(text: string): { items: CsvItem[]; error: string } {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  const src = text.replace(/^\ufeff/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === "," || c === ";" || c === "\t") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && src[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  if (rows.length < 2) return { items: [], error: "The file needs a first row of column names and at least one item." };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const at = { name: col("name", "item", "product"), price: col("price", "selling", "rate"), mrp: col("mrp"), cost: col("cost", "purchase"), qty: col("stock", "qty", "quantity"), barcode: col("barcode", "code"), brand: col("brand"), gst: col("gst"), hsn: col("hsn"), low: col("low") };
  if (at.name < 0) return { items: [], error: 'The first row must have a column called "Name".' };
  const paise = (v: string | undefined) => { const n = Math.round(Number(String(v ?? "").replace(/[^0-9.]/g, "")) * 100); return Number.isFinite(n) && n > 0 && n < 1e11 ? n : 0; };
  const whole = (v: string | undefined, max: number) => { const n = Math.round(Number(String(v ?? "").replace(/[^0-9.]/g, ""))); return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0; };
  const seen = new Set<string>(); const items: CsvItem[] = [];
  for (const r of rows.slice(1)) {
    const name = (r[at.name] ?? "").replace(/\s+/g, " ").trim().slice(0, 100); if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const gst = at.gst >= 0 && String(r[at.gst] ?? "").trim() !== "" ? Math.min(2800, Math.round(Number(String(r[at.gst]).replace(/[^0-9.]/g, "")) * 100) || 0) : undefined;
    items.push({ name, brand: (r[at.brand] ?? "").trim().slice(0, 40), price_paise: paise(r[at.price]), mrp_paise: paise(r[at.mrp]), cost_paise: paise(r[at.cost]), barcode: (r[at.barcode] ?? "").trim().slice(0, 40), qty: whole(r[at.qty], 1_000_000), ...(gst !== undefined ? { gst_bp: gst } : {}), hsn: (r[at.hsn] ?? "").replace(/\D/g, "").slice(0, 8), low_qty: whole(r[at.low], 100000) });
    if (items.length >= 500) break;
  }
  return items.length ? { items, error: "" } : { items: [], error: "No item with a name was found in the file." };
}
/** Low-stock items as lines of an order to a supplier (owner, 24 Dec 2026 — the Odoo comparison). The number suggested fills the
 *  shelf to twice the item's "low stock at" mark; with no mark set, 1 — the owner changes it before sending. */
export function lowToOrder<T extends { id: string; active: boolean; kind: string; low_qty: number; stock: number }>(items: T[]): { item: T; qty: number }[] {
  return items.filter((i) => i.active && i.kind !== "service" && (i.low_qty > 0 ? i.stock <= i.low_qty : i.stock <= 0))
    .map((item) => ({ item, qty: Math.max(1, item.low_qty * 2 - Math.max(0, item.stock)) }));
}
/** Slow stock: goods on the shelf of which none was sold in the period — money sitting still. `sold` = names sold in the period. */
export function slowStock<T extends { name: string; kind: string; active: boolean; stock: number; cost_paise: number }>(items: T[], title: (i: T) => string, sold: string[]): T[] {
  const went = new Set(sold.map((n) => n.trim().toLowerCase()));
  return items.filter((i) => i.active && i.kind !== "service" && i.stock > 0 && !went.has(title(i).trim().toLowerCase()) && !went.has(i.name.trim().toLowerCase()))
    .sort((a, b) => b.stock * b.cost_paise - a.stock * a.cost_paise);
}
/** Is this customer over the shop's udhaar limit? `owed` is what they owe already, `adding` what this bill leaves unpaid. */
export const overLimit = (limit: number, owed: number, adding = 0): boolean => limit > 0 && owed + Math.max(0, adding) > limit;
/** Bills kept aside at the counter while the next customer is served (owner, 24 Dec 2026 — the Odoo comparison). Kept on this
 *  phone only; at most 10, the oldest dropped. Each is whatever the bill screen needs to put the bill back. */
export type HeldBill<T = unknown> = { id: string; at: number; label: string; data: T };
export function holdBill<T>(held: HeldBill<T>[], data: T, label: string, now: number): HeldBill<T>[] {
  return [{ id: `h${now.toString(36)}`, at: now, label: label.trim().slice(0, 40) || "—", data }, ...held].slice(0, 10);
}
export function readHeld<T>(raw: string | null): HeldBill<T>[] {
  try { const v = JSON.parse(raw ?? "[]"); return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && typeof x.at === "number" && x.data).slice(0, 10) : []; } catch { return []; }
}
/** The bills on screen as rows for a CSV file (amounts in rupees, as numbers). */
export function billsCsvRows(bills: Pick<BillRow, "code" | "created_at" | "kind" | "status" | "customer_name" | "customer_phone" | "total_paise" | "balance_paise">[]): (string | number)[][] {
  const day = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10);
  return [["Date", "Bill no", "Type", "Customer", "Mobile", "Total", "Received", "Balance", "Status"],
    ...bills.map((b) => [day(b.created_at), b.code, b.kind, b.customer_name ?? "", (b.customer_phone ?? "").replace(/^\+91/, ""), b.total_paise / 100, (b.total_paise - Math.max(0, b.balance_paise)) / 100, Math.max(0, b.balance_paise) / 100, b.status])];
}
/** Udhaar by how old it is (owner, 23 Dec 2026 — the Odoo comparison): money still to come in on bills up to 30 days old,
 *  31–60 days, and older. The older the udhaar, the harder it is to get back. */
export function dueAgeing(bills: { balance_paise: number; created_at: string }[], now: number): { d30: number; d60: number; older: number } {
  const out = { d30: 0, d60: 0, older: 0 };
  for (const b of bills) {
    const left = Math.max(0, Number(b.balance_paise) || 0); if (!left) continue;
    const days = Math.floor((now - Date.parse(b.created_at)) / 86_400_000);
    if (days <= 30) out.d30 += left; else if (days <= 60) out.d60 += left; else out.older += left;
  }
  return out;
}
/** A picture address safe to print on a bill: https, short, nothing that breaks out of src="", and never Shubhora's own brand art. */
export const billLogo = (u: unknown): string => {
  const s = String(u ?? "").trim();
  return /^https:\/\/[^\s"'<>\\]{4,490}$/.test(s) && !/\/art\/brand\/shubhora-/i.test(s) ? s : "";
};
/** The logo of a card for the bill: only the logo the owner set for the website. The card's photo is never used — it may be a
 *  person's face, and a bill with no logo must print as it always did (owner's brief, 23 Dec 2026). */
export const cardLogo = (data: unknown): string => {
  const d = (data && typeof data === "object" ? data : {}) as { site?: unknown };
  const site = (d.site && typeof d.site === "object" ? d.site : {}) as { logoUrl?: unknown };
  return billLogo(site.logoUrl);
};
/** What the account already knows about the business (its card): used to fill the EMPTY boxes of the shop settings. */
export type AccountFacts = { phone: string; address: string; gstin: string; upi: string };
/** The settings form with its empty boxes filled from the account (owner, 23 Dec 2026: "settings jo dobara poochhti hain"). A box the
 *  owner has typed in is never touched; GST is not switched on by this; nothing is saved until the owner presses Save. */
export function fillSetup(setup: MsSetup, acc: Partial<AccountFacts> | null | undefined): { setup: MsSetup; filled: (keyof AccountFacts)[] } {
  const filled: (keyof AccountFacts)[] = []; const next = { ...setup };
  for (const k of ["phone", "address", "gstin", "upi"] as const) {
    const have = String(setup[k] ?? "").trim(); const got = String(acc?.[k] ?? "").trim();
    if (have || !got) continue;
    if (k === "gstin" && !/^[0-9A-Z]{15}$/i.test(got)) continue;
    next[k] = k === "gstin" ? got.toUpperCase() : k === "address" ? got.slice(0, 300) : got.slice(0, k === "phone" ? 30 : 330);
    filled.push(k);
  }
  return { setup: next, filled };
}
export const DEFAULT_MS_SETUP: MsSetup = {
  shopName: "", address: "", phone: "", logo: "", showLogo: true, creditLimit: 0, gstOn: false, gstin: "", stateCode: "", billPrefix: "MB", estimatePrefix: "ME", paper: "80", billStyle: "classic",
  counterDiscountBp: 500, terms: "No return on accessories once opened. Warranty as per the brand.", upi: "",
  jobPrefix: "MJ", repairWarrantyDays: 30, repairTerms: "Data is the customer's responsibility — please take a backup. Collect the phone within 30 days of the ready message. Warranty is on the part changed only, not on water or physical damage.",
  remindDays: 0, collectHour: 0, payPart: false, points: { on: false, per100: 1, worth: 100, min: 50, auto: false }, combos: [], stores: [],
  staff: {},
};

const int = (v: unknown, min: number, max: number, d: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/* ---------------- units and part quantities (migration 0158) ---------------- */
/** What an item is counted in: the government's unit code (the same list as lib/gst-files.ts UNITS), "" = pieces, as every item was.
 *  [code, short word on the bill, Hindi word]. */
export const ITEM_UNITS: [string, string, string][] = [["KGS", "kg", "किलो"], ["GMS", "g", "ग्राम"], ["LTR", "L", "लीटर"], ["MTR", "m", "मीटर"], ["SQF", "sq ft", "वर्ग फुट"], ["SQM", "sq m", "वर्ग मीटर"], ["QTL", "quintal", "क्विंटल"], ["TON", "ton", "टन"],
  ["BOX", "box", "डिब्बा"], ["PAC", "pack", "पैकेट"], ["DOZ", "dozen", "दर्जन"], ["PRS", "pair", "जोड़ी"], ["SET", "set", "सेट"], ["BTL", "bottle", "बोतल"], ["BAG", "bag", "बोरी"], ["ROL", "roll", "रोल"], ["BDL", "bundle", "बंडल"], ["CTN", "carton", "carton"]];
/** Sold in parts (1.5 kg, 2.25 m): weight, volume, length, area. Everything else is whole. */
const LOOSE = new Set(["KGS", "GMS", "LTR", "MTR", "SQF", "SQM", "QTL", "TON"]);
export const isLoose = (unit: unknown): boolean => typeof unit === "string" && LOOSE.has(unit);
export const cleanUnit = (v: unknown): string => { const u = String(v ?? "").toUpperCase(); return ITEM_UNITS.some(([k]) => k === u) ? u : ""; };
/** Three decimals, without the dust of floating point (0.1 + 0.2). */
export const q3 = (n: number): number => Math.round((Number(n) || 0) * 1000) / 1000;
/** A typed quantity as the item allows it: parts for a loose unit, whole otherwise. */
export const qtyFor = (unit: unknown, n: unknown): number => (isLoose(unit) ? q3(Number(n)) : Math.round(Number(n)));
/** "kg", "m", "box" … "" for pieces. */
export const unitWord = (unit: unknown, hi = false): string => { const u = ITEM_UNITS.find(([k]) => k === unit); return u ? (hi ? u[2] : u[1]) : ""; };
/** "1.5 kg", "3 box", "2" (pieces). */
export const qtyText = (qty: number, unit?: unknown, hi = false): string => { const w = unitWord(unit, hi); return `${q3(qty)}${w ? ` ${w}` : ""}`; };

export function cleanMsSetup(v: unknown): MsSetup {
  const s = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const staff: MsSetup["staff"] = {};
  if (s.staff && typeof s.staff === "object") {
    for (const [id, st] of Object.entries(s.staff as Record<string, unknown>).slice(0, 100)) {
      const x = (st ?? {}) as Record<string, unknown>;
      if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
      staff[id] = { title: txt(x.title, 30) || "Staff", rights: (Array.isArray(x.rights) ? x.rights : []).filter((r): r is MsRight => MS_ALL_RIGHTS.includes(r as MsRight)),
        store: storeId(x.store), commissionBp: int(x.commissionBp, 0, 5000, 0), repairBp: int(x.repairBp, 0, 10000, 0), target: int(x.target, 0, 1e12, 0) };
    }
  }
  const stores: MsStore[] = [];
  for (const st of (Array.isArray(s.stores) ? s.stores : []).slice(0, 20)) {
    const x = (st ?? {}) as Record<string, unknown>;
    const id = storeId(x.id), name = txt(x.name, 40);
    if (id && name && !stores.some((o) => o.id === id)) stores.push({ id, name, address: String(x.address ?? "").slice(0, 200), phone: txt(x.phone, 30) });
  }
  for (const k of Object.keys(staff)) if (staff[k].store && !stores.some((o) => o.id === staff[k].store)) staff[k].store = "";
  const pt = (s.points && typeof s.points === "object" ? s.points : {}) as Record<string, unknown>;
  const combos: MsCombo[] = [];
  for (const cb of (Array.isArray(s.combos) ? s.combos : []).slice(0, 30)) {
    const x = (cb ?? {}) as Record<string, unknown>;
    const items = [...new Set((Array.isArray(x.items) ? x.items : []).map(String).filter((i) => /^[0-9a-f-]{36}$/i.test(i)))].slice(0, 6);
    const id = storeId(x.id) || `c${combos.length + 1}`;
    const off = int(x.off, 0, 1e9, 0);
    if (items.length >= 2 && off > 0) combos.push({ id, name: txt(x.name, 50) || "Combo", items, off });
  }
  const gstin = txt(s.gstin, 15).toUpperCase();
  return {
    shopName: txt(s.shopName, 80), address: String(s.address ?? "").slice(0, 300), phone: txt(s.phone, 30),
    logo: "", showLogo: s.showLogo !== false, creditLimit: int(s.creditLimit, 0, 1e11, 0),
    // Tax lines only with a GSTIN typed: an unregistered shop must not charge GST.
    gstOn: s.gstOn === true && gstin.length === 15, gstin,
    // A whole GSTIN names its state: after a corrected GSTIN the old state's code stayed, and with it the wrong split of the tax (27 Dec 2026).
    stateCode: /^\d{2}[0-9A-Z]{13}$/.test(gstin) ? gstin.slice(0, 2) : /^\d{2}$/.test(String(s.stateCode ?? "")) ? String(s.stateCode) : /^\d{2}/.test(gstin) ? gstin.slice(0, 2) : "",
    billPrefix: String(s.billPrefix ?? "").replace(/[^A-Za-z0-9/-]/g, "").slice(0, 8) || "MB",
    estimatePrefix: String(s.estimatePrefix ?? "").replace(/[^A-Za-z0-9/-]/g, "").slice(0, 8) || "ME",
    paper: s.paper === "58" || s.paper === "a5" || s.paper === "a4" ? s.paper : "80",
    billStyle: s.billStyle === "tax" || s.billStyle === "modern" || s.billStyle === "letter" ? s.billStyle : "classic",
    counterDiscountBp: int(s.counterDiscountBp, 0, 10000, 500),
    terms: String(s.terms ?? DEFAULT_MS_SETUP.terms).slice(0, 400), upi: txt(s.upi, 80),
    jobPrefix: String(s.jobPrefix ?? "").replace(/[^A-Za-z0-9/-]/g, "").slice(0, 8) || "MJ",
    repairWarrantyDays: int(s.repairWarrantyDays, 0, 730, 30), repairTerms: String(s.repairTerms ?? DEFAULT_MS_SETUP.repairTerms).slice(0, 500),
    remindDays: int(s.remindDays, 0, 60, 0),
    collectHour: (() => { const h = int(s.collectHour, 0, 22, 0); return h >= 6 ? h : 0; })(), payPart: s.payPart === true,
    points: { on: pt.on === true, per100: int(pt.per100, 1, 100, 1), worth: int(pt.worth, 1, 10000, 100), min: int(pt.min, 0, 100000, 50), auto: pt.auto === true },
    combos, stores, staff,
  };
}
/** A branch / combo id: short letters and digits. "" = the main shop. */
const storeId = (v: unknown) => String(v ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 20);
/** The name of a place: the main shop ("") or a branch. */
export const storeName = (setup: Pick<MsSetup, "shopName" | "stores">, id: string, hi = false) => (id ? setup.stores.find((s) => s.id === id)?.name ?? (hi ? "ब्रांच" : "Branch") : setup.shopName || (hi ? "मेन दुकान" : "Main shop"));

/* ---------------- items and units ---------------- */

export type ItemRow = {
  id: string; owner_id: string; kind: ItemKind; name: string; brand: string; model: string; variant: string; category: string;
  hsn: string; gst_bp: number; price_paise: number; mrp_paise: number; cost_paise: number; barcode: string;
  /** the wholesale price (migration 0160); 0 or missing = none */ price2_paise?: number;
  qty: number; low_qty: number; fits: string[]; serial: boolean; warranty_months: number; active: boolean; created_at: string; updated_at: string;
  /** counted item kept batch by batch, each with its expiry (migration 0147; medicines, food, cosmetics). `qty` stays the whole stock. */
  track_batch: boolean;
  /** what it is counted in (migration 0158): a code of ITEM_UNITS, "" or missing = pieces */
  unit?: string;
};
export const ITEM_COLS = "id,owner_id,kind,name,brand,model,variant,category,hsn,gst_bp,price_paise,mrp_paise,cost_paise,barcode,qty,low_qty,fits,serial,warranty_months,active,created_at,updated_at";
/** The same with the batch switch — read with a fall-back to ITEM_COLS where migration 0147 has not run (lib/mobile-server.ts readItems). */
export const ITEM_COLS_BATCH = `${ITEM_COLS},track_batch`;
/** And with the unit, where migration 0158 has run. */
export const ITEM_COLS_UNIT = `${ITEM_COLS_BATCH},unit`;
/** With the wholesale price (migration 0160). */
export const ITEM_COLS_MORE = `${ITEM_COLS_UNIT},price2_paise`;
/** Why a count was corrected: [key, English, Hindi]. */
export const STOCK_REASONS: [string, string, string][] = [["count", "Counted again", "दोबारा गिना"], ["damage", "Damaged / broken", "टूटा / ख़राब"], ["lost", "Lost / stolen", "खो गया / चोरी"], ["own", "Used in the shop / at home", "दुकान / घर में लगा"], ["expired", "Expired", "Expiry निकल गई"], ["other", "Other", "और कुछ"]];
export const stockReason = (v: unknown): string => STOCK_REASONS.find(([k]) => k === v)?.[0] ?? "";
export const stockReasonWord = (k: string, hi = false): string => { const r = STOCK_REASONS.find(([x]) => x === k); return r ? (hi ? r[2] : r[1]) : ""; };
/** The price a line starts with: the wholesale one when that is asked for and the item has one. */
export const priceFor = (i: { price_paise: number; price2_paise?: number }, wholesale: boolean): number => (wholesale && (i.price2_paise ?? 0) > 0 ? (i.price2_paise as number) : i.price_paise);
export type UnitStatus = "in_stock" | "sold" | "returned" | "demo";
export type UnitRow = { id: string; owner_id: string; item_id: string; imei1: string; imei2: string; serial_no: string; status: UnitStatus; cost_paise: number; purchase_id: string | null; bill_id: string | null; sold_at: string | null; created_at: string; store: string };
export const UNIT_COLS = "id,owner_id,item_id,imei1,imei2,serial_no,status,cost_paise,purchase_id,bill_id,sold_at,created_at,store";

/** A scanned or typed code, as stored: capitals and digits only. */
export const cleanCode = (v: unknown, n = 40) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, n);
/** An IMEI is 15 digits with a Luhn check digit. "" is not valid. */
export function validImei(v: string): boolean {
  if (!/^\d{15}$/.test(v)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) { let d = Number(v[i]); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; }
  return sum % 10 === 0;
}
/** Phone models an accessory fits, as typed ("Redmi 13, redmi note 13 pro") → clean, de-duplicated tags. */
export function cleanFits(v: unknown): string[] {
  const list = Array.isArray(v) ? v : String(v ?? "").split(/[,\n]/);
  const out: string[] = [];
  for (const x of list) { const t = txt(x, 40); if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t); }
  return out.slice(0, 40);
}

export function cleanItemFields(b: Record<string, unknown>) {
  const kind: ItemKind = ITEM_KINDS.some((k) => k.key === b.kind) ? (b.kind as ItemKind) : "accessory";
  const cat = CATEGORIES.find((c) => c.key === b.category);
  const serial = kind === "phone" ? b.serial !== false : b.serial === true;
  // A phone is one IMEI at a time and a service has no stock: neither has a unit.
  const unit = serial || kind === "service" ? "" : cleanUnit(b.unit);
  return {
    kind, name: txt(b.name, 100), brand: txt(b.brand, 40), model: txt(b.model, 60), variant: txt(b.variant, 60), category: cat?.key ?? "other",
    hsn: txt(b.hsn, 8).replace(/\D/g, "") || cat?.hsn || "", gst_bp: int(b.gst_bp, 0, 2800, 1800),
    price_paise: int(b.price_paise, 0, 1e11, 0), price2_paise: int(b.price2_paise, 0, 1e11, 0), mrp_paise: int(b.mrp_paise, 0, 1e11, 0), cost_paise: int(b.cost_paise, 0, 1e11, 0),
    barcode: cleanCode(b.barcode), low_qty: isLoose(unit) ? Math.min(100000, Math.max(0, q3(Number(b.low_qty)))) : int(b.low_qty, 0, 100000, 0), fits: cleanFits(b.fits), serial, unit,
    warranty_months: int(b.warranty_months, 0, 120, 0),
    // Only a counted thing has batches: a phone is one IMEI at a time, a service has no stock.
    // Batches are counted in whole pieces: an item sold in parts keeps none.
    track_batch: !serial && kind !== "service" && !isLoose(unit) && b.track_batch === true,
  };
}

/** The item's name as the bill and the lists print it. */
export const itemTitle = (i: Pick<ItemRow, "name" | "brand" | "model" | "variant">) => [i.brand, i.name || i.model, i.name && i.model && !i.name.toLowerCase().includes(i.model.toLowerCase()) ? i.model : "", i.variant].filter(Boolean).join(" ");

/** Does the item answer a search? Words match the name, brand, model, variant, barcode and the phones it fits. */
export function itemMatches(i: Pick<ItemRow, "name" | "brand" | "model" | "variant" | "barcode" | "fits" | "category">, q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [i.name, i.brand, i.model, i.variant, i.barcode, i.category, ...(i.fits ?? [])].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/* ---------------- the bill ---------------- */

export type BillLine = {
  itemId: string; name: string; hsn: string; qty: number;
  /** price of one, tax included, in paise */
  price: number; discount: number; gstBp: number;
  imei: string; unitId: string; warrantyMonths: number;
  /** what one cost the shop (kept on the line for profit; never shown to the customer) */
  cost: number;
  /** on a return (credit note): which line of the original bill this is */
  ref?: number;
  /** the batch these pieces come from (an item that tracks batches, migration 0147): its row, its number and its expiry (yyyy-mm-dd),
   *  printed on the bill. Absent on every line of an item without batches — nothing of theirs changes. */
  batchId?: string; batchNo?: string; expiry?: string;
  /** the item's unit (migration 0158), only when it has one: then `qty` may be a part ("1.5") and `price` is of one unit */
  unit?: string;
};
export type LineAmounts = { gross: number; net: number; taxable: number; gst: number };
/** One line: qty × price − discount is what the customer pays; the tax sits inside it when GST is on. */
export function lineAmounts(l: Pick<BillLine, "qty" | "price" | "discount" | "gstBp">, gstOn: boolean): LineAmounts {
  const gross = Math.round(l.qty * l.price);   // 1.5 kg at 3,333 paise: whole paise
  const net = Math.max(0, gross - Math.max(0, l.discount));
  const taxable = gstOn && l.gstBp > 0 ? Math.round((net * 10000) / (10000 + l.gstBp)) : net;
  return { gross, net, taxable, gst: net - taxable };
}
export type BillInput = { lines: BillLine[]; payments: Payment[]; discountPaise: number; customerState: string };
export type BillTotals = {
  lines: LineAmounts[]; gross: number; lineDiscount: number; billDiscount: number; taxable: number; cgst: number; sgst: number; igst: number; gst: number;
  roundOff: number; total: number; paid: number; balance: number; cost: number; profit: number; qty: number;
};
/** The state a bill's GST goes by (place of supply): the one chosen on the bill, else the one a whole GSTIN names ("" = the shop's own).
 *  The new-bill screen had no state at all, so a buyer of another state was billed CGST + SGST in place of IGST (28 Dec 2026).
 *  The GSTIN only proposes it: a room, a meal, a salon, a gym or a treatment is taxed in the shop's own state whoever pays. */
export const buyerState = (gstin: unknown, state: unknown): string => {
  const g = String(gstin ?? "").trim().toUpperCase(), s = String(state ?? "");
  return /^\d{2}$/.test(s) ? s : /^\d{2}[0-9A-Z]{13}$/.test(g) ? g.slice(0, 2) : "";
};
/** The state box after the GSTIN box was typed in: a whole GSTIN fills it, and a GSTIN taken away takes along what it had filled. */
export const stateAfterGstin = (was: { gstin: string; state: string }, gstin: string): string =>
  buyerState(gstin, "") || (was.state && was.state === buyerState(was.gstin, "") ? "" : was.state);
/** The whole bill. A bill-level discount is spread over the lines by their share, so each keeps its own tax rate. */
export function billTotals(b: BillInput, setup: Pick<MsSetup, "gstOn" | "stateCode">): BillTotals {
  const first = b.lines.map((l) => lineAmounts(l, false));
  const sumNet = first.reduce((a, x) => a + x.net, 0);
  const billDiscount = Math.min(Math.max(0, Math.round(b.discountPaise)), sumNet);
  let left = billDiscount;
  const lines = b.lines.map((l, i) => {
    const share = i === b.lines.length - 1 ? left : sumNet ? Math.round((billDiscount * first[i].net) / sumNet) : 0;
    left -= share;
    return lineAmounts({ ...l, discount: Math.max(0, l.discount) + share }, setup.gstOn);
  });
  const taxable = lines.reduce((a, x) => a + x.taxable, 0), gst = lines.reduce((a, x) => a + x.gst, 0);
  const before = taxable + gst;
  const total = Math.round(before / 100) * 100;
  const inter = setup.gstOn && !!setup.stateCode && !!b.customerState && b.customerState !== setup.stateCode;
  const cgst = inter ? 0 : Math.floor(gst / 2);
  const paid = b.payments.reduce((a, p) => a + Math.max(0, Math.round(p.paise)), 0);
  const cost = b.lines.reduce((a, l) => a + Math.round(l.qty * (l.cost || 0)), 0);
  return {
    lines, gross: first.reduce((a, x) => a + x.gross, 0), lineDiscount: b.lines.reduce((a, l) => a + Math.max(0, l.discount), 0), billDiscount,
    taxable, cgst, sgst: inter ? 0 : gst - cgst, igst: inter ? gst : 0, gst, roundOff: total - before, total, paid, balance: total - paid,
    cost, profit: taxable - cost, qty: q3(b.lines.reduce((a, l) => a + l.qty, 0)),
  };
}

export function cleanLine(v: unknown): BillLine {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    itemId: /^[0-9a-f-]{36}$/i.test(String(x.itemId ?? "")) ? String(x.itemId) : "", name: txt(x.name, 120), hsn: txt(x.hsn, 8),
    qty: isLoose(x.unit) ? (Number(x.qty) > 0 ? Math.min(99999, Math.max(0.001, q3(Number(x.qty)))) : 1) : int(x.qty, 1, 9999, 1), price: int(x.price, 0, 1e11, 0), discount: int(x.discount, 0, 1e11, 0), gstBp: int(x.gstBp, 0, 2800, 1800),
    imei: cleanCode(x.imei, 20), unitId: /^[0-9a-f-]{36}$/i.test(String(x.unitId ?? "")) ? String(x.unitId) : "",
    warrantyMonths: int(x.warrantyMonths, 0, 120, 0), cost: int(x.cost, 0, 1e11, 0),
    // A batch only when it is named: a line without one stays exactly the line it was.
    ...(/^[0-9a-f-]{36}$/i.test(String(x.batchId ?? "")) ? { batchId: String(x.batchId) } : {}),
    ...(txt(x.batchNo, 40) ? { batchNo: txt(x.batchNo, 40) } : {}),
    ...(isDay(x.expiry) ? { expiry: String(x.expiry) } : {}),
    ...(cleanUnit(x.unit) ? { unit: cleanUnit(x.unit) } : {}),
  };
}

export type BillKind = "sale" | "estimate" | "return";
/** What stands on top of the printed bill. */
export const billTitle = (b: { kind: BillKind; gst_on: boolean }) => (b.kind === "estimate" ? "Estimate" : b.kind === "return" ? (b.gst_on ? "Credit Note" : "Return") : b.gst_on ? "Tax Invoice" : "Bill");
export type BillStatus = "open" | "paid" | "cancelled" | "converted";
export type BillRow = {
  id: string; owner_id: string; kind: BillKind; number: number; fin_year: string; code: string; status: BillStatus;
  customer_name: string; customer_phone: string; customer_gstin: string; customer_state: string;
  lines: BillLine[]; payments: Payment[]; discount_paise: number; total_paise: number; gst_paise: number; balance_paise: number; profit_paise: number;
  gst_on: boolean; notes: string; due_date: string | null; token: string; client_id: string | null; ref_bill_id: string | null;
  created_by: string | null; created_by_name: string; cancel_reason: string; created_at: string; updated_at: string;
  /** the branch it was made in ("" = main shop), and when the customer was last reminded of its udhaar */
  store: string; reminded_at: string | null;
};
export const BILL_COLS = "id,owner_id,kind,number,fin_year,code,status,customer_name,customer_phone,customer_gstin,customer_state,lines,payments,discount_paise,total_paise,gst_paise,balance_paise,profit_paise,gst_on,notes,due_date,token,client_id,ref_bill_id,created_by,created_by_name,cancel_reason,created_at,updated_at,store,reminded_at";
export const billInputOf = (b: Pick<BillRow, "lines" | "payments" | "discount_paise" | "customer_state">): BillInput => ({ lines: b.lines ?? [], payments: b.payments ?? [], discountPaise: b.discount_paise ?? 0, customerState: b.customer_state ?? "" });

/** The bill without what the customer must not see (cost, profit) — for the public bill link. */
export function publicBill<T extends Pick<BillRow, "lines" | "profit_paise">>(b: T): T {
  return { ...b, profit_paise: 0, lines: (b.lines ?? []).map((l) => ({ ...l, cost: 0 })) };
}

/** The WhatsApp text a customer gets with their bill. `lang`: `true` = Hindi, `false` = English (as before), or a language code of
 *  src/lib/langs.ts (29 Dec 2026): then the words of that language, built from the small dictionary. */
export function billMessage(b: Pick<BillRow, "kind" | "code" | "customer_name" | "total_paise" | "balance_paise">, shop: string, link: string, lang: boolean | LangCode = true, extra = ""): string {
  const rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  if (typeof lang === "string" && lang !== "hi" && lang !== "en") {
    const w = tOf(lang), hello = greeting(lang, b.customer_name);
    if (b.kind === "return") return [hello, `${shop}: ${w.returnWord} ${b.code} — ${rs(b.total_paise)}`, `${w.seeBill}: ${link}`].join("\n");
    if (b.kind === "estimate") return [hello, `${shop}: ${w.estimate} ${b.code} — ${rs(b.total_paise)}`, `${w.seeBill}: ${link}`].join("\n");
    const due = b.balance_paise > 0 ? `${w.balanceDue}: ${rs(b.balance_paise)}` : w.fullyPaid;
    return [hello, fill(w.thanksShopping, { shop }), `${w.bill} ${b.code}: ${rs(b.total_paise)}`, due, extra, `${w.seeBill}: ${link}`].filter(Boolean).join("\n");
  }
  const hi = lang === true || lang === "hi";
  const name = b.customer_name?.trim() ? (hi ? `${b.customer_name.trim()} जी` : b.customer_name.trim()) : "";
  if (b.kind === "return") return hi ? [`नमस्ते ${name} 🙏`, `${shop}: वापसी ${b.code} — ${rs(b.total_paise)}`, `देखें: ${link}`].join("\n") : [`Hello ${name} 🙏`, `${shop}: return ${b.code} — ${rs(b.total_paise)}`, `See it: ${link}`].join("\n");
  if (b.kind === "estimate") return hi ? [`नमस्ते ${name} 🙏`, `${shop} से आपका estimate ${b.code}: ${rs(b.total_paise)}`, `देखें: ${link}`].join("\n") : [`Hello ${name} 🙏`, `Your estimate ${b.code} from ${shop}: ${rs(b.total_paise)}`, `See it: ${link}`].join("\n");
  const due = b.balance_paise > 0 ? (hi ? `बाकी: ${rs(b.balance_paise)}` : `Balance due: ${rs(b.balance_paise)}`) : (hi ? "पूरा भुगतान मिल गया ✅" : "Fully paid ✅");
  return (hi ? [`नमस्ते ${name} 🙏`, `${shop} से खरीदारी के लिए धन्यवाद।`, `बिल ${b.code}: ${rs(b.total_paise)}`, due, extra, `बिल / वारंटी देखें: ${link}`]
    : [`Hello ${name} 🙏`, `Thank you for shopping at ${shop}.`, `Bill ${b.code}: ${rs(b.total_paise)}`, due, extra, `Bill / warranty: ${link}`]).filter(Boolean).join("\n");
}

/* ---------------- returns (credit notes) ---------------- */

/** A line in a bill's payments that is not money: goods that came back (cleared udhaar), an old phone taken in exchange, points, or the tax (TDS) the customer kept back. */
export const isReturnAdjust = (p: Pick<Payment, "ref">) => /^(Return|Exchange|Points|TDS) /.test(p.ref || "");
/** How many of each line of a bill have already come back. */
export function returnedQty(bill: Pick<BillRow, "lines">, returns: Pick<BillRow, "lines" | "status">[]): number[] {
  const out = (bill.lines ?? []).map(() => 0);
  for (const r of returns) if (r.status !== "cancelled") for (const l of r.lines ?? []) if (typeof l.ref === "number" && l.ref >= 0 && l.ref < out.length) out[l.ref] += l.qty;
  return out;
}
/**
 * The lines of a return: `want[i]` pieces of line i come back, at what the customer really paid for them (the line's own
 * discount and its share of the bill discount taken off, piece by piece). Null when nothing valid is asked.
 */
export function returnLines(bill: Pick<BillRow, "lines" | "payments" | "discount_paise" | "customer_state" | "gst_on">, already: number[], want: number[]): BillLine[] | null {
  const t = billTotals(billInputOf(bill), { gstOn: bill.gst_on, stateCode: "" });
  const out: BillLine[] = [];
  (bill.lines ?? []).forEach((l, i) => {
    const q = qtyFor(l.unit, Number(want[i]) || 0);   // parts only where the line has a loose unit
    if (q <= 0) return;
    if (q > q3(l.qty - (already[i] ?? 0))) { out.push({ ...l, qty: -1 }); return; }
    const paid = Math.round((t.lines[i].net * q) / l.qty);   // what these pieces cost the customer
    out.push({ ...l, qty: q, discount: Math.max(0, Math.round(q * l.price) - paid), ref: i });
  });
  if (!out.length || out.some((l) => l.qty < 0)) return null;
  return out;
}

/* ---------------- purchases ---------------- */

/** The batch the goods of one purchase line came in as (an item that tracks batches): number, dates and the printed MRP (paise). */
export type PurchaseBatch = { batch_no: string; mfg_date: string; expiry_date: string; mrp: number };
export type PurchaseLine = { itemId: string; name: string; qty: number; cost: number; imeis: string[]; batch?: PurchaseBatch; unit?: string };
export function cleanPurchaseLine(v: unknown): PurchaseLine | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const itemId = /^[0-9a-f-]{36}$/i.test(String(x.itemId ?? "")) ? String(x.itemId) : "";
  if (!itemId) return null;
  const imeis = [...new Set((Array.isArray(x.imeis) ? x.imeis : []).map((i) => cleanCode(i, 20)).filter(Boolean))].slice(0, 500);
  const qty = imeis.length || (isLoose(x.unit) ? Math.min(100000, Math.max(0, q3(Number(x.qty)))) : int(x.qty, 0, 100000, 0));
  if (!qty) return null;
  const batch = cleanPurchaseBatch(x.batch);
  return { itemId, name: txt(x.name, 120), qty, cost: int(x.cost, 0, 1e11, 0), imeis, ...(batch ? { batch } : {}), ...(cleanUnit(x.unit) ? { unit: cleanUnit(x.unit) } : {}) };
}
/** A batch typed on a purchase line; null when nothing of it was typed (the line has no batch). */
export function cleanPurchaseBatch(v: unknown): PurchaseBatch | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const b = { batch_no: txt(x.batch_no, 40), mfg_date: isDay(x.mfg_date) ? String(x.mfg_date) : "", expiry_date: isDay(x.expiry_date) ? String(x.expiry_date) : "", mrp: int(x.mrp, 0, 1e11, 0) };
  return b.batch_no || b.mfg_date || b.expiry_date || b.mrp ? b : null;
}

/* ---------------- batches and expiry (migration 0147) ---------------- */

/** One batch of a counted item: what is on the shelf of it now, when it expires, what one cost. */
export type BatchRow = { id: string; owner_id: string; item_id: string; batch_no: string; mfg_date: string | null; expiry_date: string | null; qty: number; cost: number; mrp: number; purchase_id: string | null; note: string; created_at: string };
export const BATCH_COLS = "id,owner_id,item_id,batch_no,mfg_date,expiry_date,qty,cost,mrp,purchase_id,note,created_at";
const isDay = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
/** A batch typed by hand (opening stock, or the Items screen): number, dates, pieces, cost and MRP in paise. */
export function cleanBatchFields(b: Record<string, unknown>) {
  return { batch_no: txt(b.batch_no, 40), mfg_date: isDay(b.mfg_date) ? String(b.mfg_date) : null, expiry_date: isDay(b.expiry_date) ? String(b.expiry_date) : null, qty: int(b.qty, 0, 1_000_000, 0), cost: int(b.cost, 0, 1e11, 0), mrp: int(b.mrp, 0, 1e11, 0) };
}
/** Whole days from `today` (yyyy-mm-dd) to the expiry: 0 = today, below 0 = expired, null = no expiry written. */
export const daysToExpiry = (expiry: string | null | undefined, today: string): number | null => (isDay(expiry) ? Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null);
/** "Exp 03/2027" the way a strip prints it. */
export const expiryWord = (expiry: string | null | undefined): string => (isDay(expiry) ? `Exp ${expiry!.slice(5, 7)}/${expiry!.slice(0, 4)}` : "");
/** What a bill line says of its batch, under the item's name: "Batch B123 · Exp 03/2027". */
export const batchLabel = (l: Pick<BillLine, "batchNo" | "expiry">): string => [l.batchNo ? `Batch ${l.batchNo}` : "", expiryWord(l.expiry)].filter(Boolean).join(" · ");

/** The batches of one item in the order a bill takes them: FIRST EXPIRY FIRST OUT — the one that expires soonest first, a batch
 *  with no expiry after every dated one, the oldest first among equals. An expired batch is never taken by itself (it is sold only
 *  when the counter picks it on purpose); an empty batch is not in the list. */
export function fefoOrder<T extends Pick<BatchRow, "qty" | "expiry_date" | "created_at">>(batches: T[], today: string): T[] {
  return batches.filter((b) => b.qty > 0 && (daysToExpiry(b.expiry_date, today) ?? 0) >= 0)
    .sort((a, b) => (a.expiry_date ?? "9999") < (b.expiry_date ?? "9999") ? -1 : (a.expiry_date ?? "9999") > (b.expiry_date ?? "9999") ? 1 : a.created_at < b.created_at ? -1 : 1);
}
export type BatchPick = { batchId: string; batchNo: string; expiry: string; qty: number };
/** `qty` pieces from the batches, FEFO. More than the batches hold → the rest comes with no batch (the bill still saves, as a count
 *  below zero does today). */
export function pickBatches<T extends Pick<BatchRow, "id" | "batch_no" | "qty" | "expiry_date" | "created_at">>(batches: T[], qty: number, today: string): { picks: BatchPick[]; left: number } {
  const picks: BatchPick[] = []; let left = Math.max(0, Math.round(qty));
  for (const b of fefoOrder(batches, today)) { if (left <= 0) break; const n = Math.min(left, b.qty); picks.push({ batchId: b.id, batchNo: b.batch_no, expiry: b.expiry_date ?? "", qty: n }); left -= n; }
  return { picks, left };
}
/** One line of a bill becomes one line per batch it is taken from; the line's discount is shared by the pieces, to the paisa. */
export function splitByBatches(line: BillLine, picks: BatchPick[], left: number): BillLine[] {
  const parts = [...picks.map((p) => ({ ...p, batch: true })), ...(left > 0 ? [{ batchId: "", batchNo: "", expiry: "", qty: left, batch: false }] : [])];
  if (!parts.length) return [line];
  const total = parts.reduce((a, p) => a + p.qty, 0), disc = Math.max(0, line.discount); let given = 0;
  return parts.map((p, i) => {
    const share = i === parts.length - 1 ? disc - given : Math.round((disc * p.qty) / total); given += share;
    const { batchId, batchNo, expiry, ...rest } = line; void batchId; void batchNo; void expiry;
    return { ...rest, qty: p.qty, discount: share, ...(p.batch ? { batchId: p.batchId, ...(p.batchNo ? { batchNo: p.batchNo } : {}), ...(p.expiry ? { expiry: p.expiry } : {}) } : {}) };
  });
}
/** The expiring list: batches with pieces on the shelf, by how soon they expire. `expired` = the day has passed; the others = within
 *  30 / 60 / 90 days of today (each batch in one bucket only). Batches without an expiry are not in it. Soonest first in each. */
export type ExpiryBuckets<T> = { expired: T[]; d30: T[]; d60: T[]; d90: T[] };
export function expiryBuckets<T extends Pick<BatchRow, "qty" | "expiry_date">>(batches: T[], today: string): ExpiryBuckets<T> {
  const out: ExpiryBuckets<T> = { expired: [], d30: [], d60: [], d90: [] };
  for (const b of [...batches].sort((a, b) => ((a.expiry_date ?? "") < (b.expiry_date ?? "") ? -1 : 1))) {
    if (b.qty <= 0) continue;
    const d = daysToExpiry(b.expiry_date, today); if (d === null) continue;
    if (d < 0) out.expired.push(b); else if (d <= 30) out.d30.push(b); else if (d <= 60) out.d60.push(b); else if (d <= 90) out.d90.push(b);
  }
  return out;
}
/** How many batches expire within 30 days and how many have expired — the one line on Home and in the AI Manager's report. */
export const expiryCounts = <T extends Pick<BatchRow, "qty" | "expiry_date">>(batches: T[], today: string): { expired: number; soon: number } => { const b = expiryBuckets(batches, today); return { expired: b.expired.length, soon: b.d30.length }; };

/* ---------------- day close ---------------- */

export type DayClose = { bills: number; sale: number; gst: number; profit: number; money: Record<Payment["mode"], number>; moneyTotal: number; udhaarGiven: number; qty: number };
const istDate = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);
/** One India day: sale bills made that day (not cancelled), and money received that day on any live bill. */
export function dayClose(bills: BillRow[], day: string): DayClose {
  const out: DayClose = { bills: 0, sale: 0, gst: 0, profit: 0, money: { cash: 0, upi: 0, card: 0, bank: 0, cheque: 0, other: 0 }, moneyTotal: 0, udhaarGiven: 0, qty: 0 };
  for (const b of bills) {
    if (b.status === "cancelled") continue;
    if (b.kind === "return") {
      // Goods that came back today come off today's sale; the money given back comes off the drawer.
      if (istDate(b.created_at) !== day) continue;
      out.sale -= b.total_paise; out.gst -= b.gst_paise; out.profit -= b.profit_paise || 0; out.qty -= (b.lines ?? []).reduce((a, l) => a + l.qty, 0);
      for (const p of b.payments ?? []) if (p.paise > 0) { out.money[p.mode] = (out.money[p.mode] ?? 0) - p.paise; out.moneyTotal -= p.paise; }
      continue;
    }
    if (b.kind !== "sale") continue;
    if (istDate(b.created_at) === day) {
      out.bills += 1; out.sale += b.total_paise; out.gst += b.gst_paise; out.profit += b.profit_paise || 0; out.udhaarGiven += Math.max(0, b.balance_paise);
      out.qty += (b.lines ?? []).reduce((a, l) => a + l.qty, 0);
    }
    for (const p of b.payments ?? []) if (p.at && istDate(p.at) === day && p.paise > 0 && !isReturnAdjust(p)) { out.money[p.mode] = (out.money[p.mode] ?? 0) + p.paise; out.moneyTotal += p.paise; }
  }
  return out;
}

/* ---------------- UPI: a QR / link that pays the shop ---------------- */

/** A UPI ID looks like name@bank. */
export const validUpi = (v: string) => /^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,30}$/.test(v.trim());
/** The UPI pay link (any UPI app opens it; the QR carries the same text). Amount in paise; 0 = the customer types it. */
export function upiLink(upi: string, name: string, paise: number, note = ""): string {
  const am = paise > 0 ? `&am=${(paise / 100).toFixed(2)}` : "";
  const tn = note ? `&tn=${encodeURIComponent(note.slice(0, 40))}` : "";
  return `upi://pay?pa=${encodeURIComponent(upi.trim())}&pn=${encodeURIComponent((name || "Shop").slice(0, 40))}${am}&cu=INR${tn}`;
}

/* ---------------- udhaar reminders ---------------- */

export type DueBill = Pick<BillRow, "code" | "balance_paise" | "created_at"> & { link: string };
/** One WhatsApp for one customer, with every bill they still owe on (oldest first) and its link (the link has the UPI QR). */
export function remindMessage(name: string, shop: string, bills: DueBill[], upi: string, hi = true): string {
  const rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const total = bills.reduce((a, b) => a + Math.max(0, b.balance_paise), 0);
  const who = name.trim() ? (hi ? `${name.trim()} जी` : name.trim()) : "";
  const rows = bills.slice(0, 5).map((b) => `• ${b.code} (${day(b.created_at)}) — ${rs(b.balance_paise)}\n  ${b.link}`);
  if (bills.length > 5) rows.push(hi ? `…और ${bills.length - 5} बिल` : `…and ${bills.length - 5} more bills`);
  return (hi
    ? [`नमस्ते ${who} 🙏`, `${shop} पर आपका ${rs(total)} बाकी है:`, ...rows, upi ? `UPI से चुकाएँ: ${upi} (बिल के लिंक पर QR भी है)` : "", "पहले ही दे दिया हो तो ये message छोड़ दें। धन्यवाद।"]
    : [`Hello ${who} 🙏`, `${rs(total)} is due at ${shop}:`, ...rows, upi ? `Pay by UPI: ${upi} (the bill link has a QR too)` : "", "Already paid? Please ignore this. Thank you."]).filter(Boolean).join("\n");
}

/* ---------------- loyalty points ---------------- */

/** Points a bill earns: per100 for every full ₹100. */
export const pointsEarned = (totalPaise: number, p: MsPoints) => (p.on ? Math.floor(Math.max(0, totalPaise) / 10000) * p.per100 : 0);
/** How many points a payment line used ("Points 120"). */
export const pointsUsed = (pay: Pick<Payment, "ref" | "paise">, p: MsPoints) => (/^Points /.test(pay.ref || "") ? Math.max(0, Math.round(Number(pay.ref.slice(7)) || pay.paise / p.worth)) : 0);
/** A customer's points from all their bills: earned on live sales, taken back on returns, minus what was used. */
export function pointsBalance(bills: Pick<BillRow, "kind" | "status" | "total_paise" | "payments">[], p: MsPoints): { earned: number; used: number; balance: number } {
  let earned = 0, used = 0;
  for (const b of bills) {
    if (b.status === "cancelled") continue;
    if (b.kind === "sale") { earned += pointsEarned(b.total_paise, p); for (const x of b.payments ?? []) used += pointsUsed(x, p); }
    else if (b.kind === "return") earned -= pointsEarned(b.total_paise, p);
  }
  return { earned: Math.max(0, earned), used, balance: Math.max(0, earned - used) };
}
/** The points put on a bill by themselves when `points.auto` is on: as many as the customer has, never more than the bill (after what
 *  is already on it) is worth, and none when they are fewer than `min`. 0 = nothing goes on by itself. */
export function autoPoints(balance: number, roomPaise: number, p: MsPoints): number {
  if (!p.on || !p.auto || p.worth <= 0) return 0;
  const n = Math.min(Math.max(0, Math.floor(balance)), Math.floor(Math.max(0, roomPaise) / p.worth));
  return n >= Math.max(1, p.min) ? n : 0;
}

/* ---------------- combo offers ---------------- */

/** The combos a bill gets: each combo as many times as all its items are on the bill; an item counts in one combo only. */
export function comboOff(lines: Pick<BillLine, "itemId" | "qty">[], combos: MsCombo[]): { off: number; names: string[] } {
  const have = new Map<string, number>();
  for (const l of lines) if (l.itemId) have.set(l.itemId, (have.get(l.itemId) ?? 0) + Math.max(0, l.qty));
  let off = 0;
  const names: string[] = [];
  for (const c of combos) {
    if (c.items.length < 2 || c.off <= 0) continue;
    const times = Math.min(...c.items.map((i) => have.get(i) ?? 0));
    if (times <= 0) continue;
    off += times * c.off;
    names.push(times > 1 ? `${c.name} ×${times}` : c.name);
    for (const i of c.items) have.set(i, (have.get(i) ?? 0) - times);
  }
  return { off, names };
}

/* ---------------- expenses ---------------- */

export const EXPENSE_CATS: { key: string; en: string; hi: string }[] = [
  { key: "rent", en: "Rent", hi: "किराया" },
  { key: "power", en: "Electricity", hi: "बिजली" },
  { key: "salary", en: "Salary", hi: "तनख़्वाह" },
  { key: "tea", en: "Tea / snacks", hi: "चाय-नाश्ता" },
  { key: "transport", en: "Transport / courier", hi: "किराया-भाड़ा / courier" },
  { key: "phone", en: "Phone / internet", hi: "फ़ोन / इंटरनेट" },
  { key: "outside", en: "Outside repair work", hi: "बाहर से रिपेयर करवाया" },
  { key: "shop", en: "Shop upkeep", hi: "दुकान का रख-रखाव" },
  { key: "ads", en: "Advertising", hi: "प्रचार" },
  { key: "other", en: "Other", hi: "अन्य" },
];
export type ExpenseRow = { id: string; owner_id: string; day: string; category: string; amount_paise: number; mode: string; note: string; store: string; created_by: string | null; created_by_name: string; created_at: string };
export const EXPENSE_COLS = "id,owner_id,day,category,amount_paise,mode,note,store,created_by,created_by_name,created_at";
/** The month's expenses as rows for a CSV file. */
export const expensesCsvRows = (rows: ExpenseRow[]): (string | number)[][] => [["Date", "Head", "Amount", "Paid by", "Note", "Written by"], ...rows.map((e) => [e.day, expenseCat(e.category), e.amount_paise / 100, e.mode, e.note, e.created_by_name])];
export const expenseCat = (k: string, hi = false) => { const c = EXPENSE_CATS.find((x) => x.key === k) ?? EXPENSE_CATS[EXPENSE_CATS.length - 1]; return hi ? c.hi : c.en; };

/* ---------------- staff: sale, target, commission ---------------- */

export type StaffLine = { userId: string; agentId: string; name: string; bills: number; sale: number; profit: number; repairs: number; repairCharge: number; commission: number; target: number };
/**
 * Each person's work in a period: their live sale bills (minus their returns), the repair charge on jobs they repaired and gave back,
 * and the commission the owner set for them. `agents` maps a staff login (crm_agents) to its user.
 */
export function staffTotals(
  bills: Pick<BillRow, "kind" | "status" | "total_paise" | "profit_paise" | "created_by" | "created_by_name">[],
  jobs: { tech_id: string | null; labour_paise: number; status: string }[],
  agents: { id: string; agent_user_id: string | null; name: string }[],
  setup: Pick<MsSetup, "staff">, ownerId: string,
): StaffLine[] {
  const rows = new Map<string, StaffLine>();
  const row = (userId: string, name: string) => {
    let r = rows.get(userId);
    if (!r) {
      const a = agents.find((x) => x.agent_user_id === userId);
      const st = a ? setup.staff[a.id] : undefined;
      r = { userId, agentId: a?.id ?? "", name: a?.name || (userId === ownerId ? "Owner" : name || "—"), bills: 0, sale: 0, profit: 0, repairs: 0, repairCharge: 0, commission: 0, target: st?.target ?? 0 };
      rows.set(userId, r);
    }
    return r;
  };
  for (const b of bills) {
    if (b.status === "cancelled" || !b.created_by) continue;
    const r = row(b.created_by, b.created_by_name);
    if (b.kind === "sale") { r.bills += 1; r.sale += b.total_paise; r.profit += b.profit_paise || 0; }
    else if (b.kind === "return") { r.sale -= b.total_paise; r.profit -= b.profit_paise || 0; }
  }
  for (const j of jobs) {
    if (j.status !== "delivered" || !j.tech_id) continue;
    const a = agents.find((x) => x.id === j.tech_id);
    if (!a?.agent_user_id) continue;
    const r = row(a.agent_user_id, a.name);
    r.repairs += 1; r.repairCharge += Math.max(0, j.labour_paise || 0);
  }
  for (const r of rows.values()) {
    const st = r.agentId ? setup.staff[r.agentId] : undefined;
    if (st) r.commission = Math.round((Math.max(0, r.sale) * st.commissionBp) / 10000) + Math.round((r.repairCharge * st.repairBp) / 10000);
  }
  return [...rows.values()].sort((a, b) => b.sale - a.sale);
}
