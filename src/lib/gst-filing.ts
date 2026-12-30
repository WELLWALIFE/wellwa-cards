// GSTR-1 and GSTR-3B of a month the way the GST system takes them — the pure part (owner, 28 Dec 2026: the returns themselves are to be
// filed from the app through a third party; docs/business-360.md, part 2). The figures are the ones of the GST page (lib/gst.ts); here
// they get the shape of the return, a list of what stops filing, and are held against what the portal shows before anybody says yes.
// Nothing is sent from here: that is lib/gst-filing-server.ts, and only the signed-in owner can start it. Tested in gst-filing.test.mjs.
//
// Where the format comes from, read 28 Dec 2026 (gst.gov.in and developer.gst.gov.in do not let a program read them):
//  · which sale goes into which table: the portal's GSTR-1 manual (tutorial.gst.gov.in, "Creation of Outward Supplies Return in GSTR-1")
//  · a file made by another program may be uploaded on the portal, at most 5 MB: the portal's Returns Offline Tool manual
//  · names and sizes of the fields: the "Save GSTR1 v4.1" and "Save GSTR3B" sheets published by a GST Suvidha Provider
//    (developer.sandbox.co.in), and an open program that writes the same file (india-compliance)
//  · from July 2025 the portal fills 3.1 of GSTR-3B from GSTR-1 and locks it, from November 2025 also 3.2: GSTN's notices (mahagst.gov.in)
// Not made here: exports, sales to SEZ units, sales through online marketplaces, advances, corrections of an earlier month, cess.
//
// Money in paise; the return is in rupees with two decimals.
import { inRange, istDate } from "@/lib/jewellery-reports";
import type { BillRow } from "@/lib/mobile";
import { cleanGstin, gstinLooksWrong, monthRange, noAmt, noTax, okGstin, oneOr, taxOf, type Amt, type Gst3b, type Heads, type Say } from "@/lib/gst";
import { UNITS, cleanGov, docOfBill, service } from "@/lib/gst-files";

export type ReturnKind = "gstr1" | "gstr3b";
/** One thing to put right (stop) or to look at, with the page or the tab where that is done. */
export type Fix = Say & { key: string; href?: string; tab?: "buy" | "match" };
/** The figures of one table of the return. */
export type Sec = Amt & { count: number };
export type SecKey = "B2B" | "B2CL" | "B2CS" | "CDNR" | "CDNUR" | "NIL" | "HSN" | "DOC_ISSUE";
export const SEC_NAME: Record<SecKey, Say & { no: string }> = {
  B2B: { no: "4A", en: "Bills to customers with a GSTIN", hi: "GSTIN वाले ग्राहकों के बिल" },
  B2CL: { no: "5", en: "Bills above ₹1 lakh to another state, customer without a GSTIN", hi: "दूसरे राज्य के ₹1 लाख से ऊपर के बिल, ग्राहक बिना GSTIN" },
  B2CS: { no: "7", en: "All other sales, one total for each rate", hi: "बाक़ी सारी बिक्री, हर rate का एक जोड़" },
  NIL: { no: "8", en: "Sales at 0%", hi: "0% वाली बिक्री" },
  CDNR: { no: "9B", en: "Goods back from customers with a GSTIN (credit notes)", hi: "GSTIN वाले ग्राहकों से वापसी (credit note)" },
  CDNUR: { no: "9B", en: "Goods back from the big bills of table 5", hi: "Table 5 के बड़े बिलों की वापसी" },
  HSN: { no: "12", en: "Summary by HSN code", hi: "HSN code के हिसाब से सार" },
  DOC_ISSUE: { no: "13", en: "Bill numbers used in the month", hi: "महीने में लगे बिल नंबर" },
};
export const SEC_KEYS = Object.keys(SEC_NAME) as SecKey[];

/** Table 5: a bill above this, to another state, to a customer without a GSTIN (periods from August 2024). */
export const LARGE = 1_00_000_00;
/** The portal takes no bigger file. */
export const MAX_FILE = 5 * 1024 * 1024;
/** The rates in the format's own list, and 40%, which came later. */
const RATES = [0, 10, 25, 100, 150, 300, 500, 750, 1200, 1800, 2800, 4000];

const rs = (p: number) => (Math.round(p) || 0) / 100;
const paiseOf = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) || 0 : 0; };
const dmy = (day: string) => day.split("-").reverse().join("-");
export const periodOf = (month: string) => `${month.slice(5)}${month.slice(0, 4)}`;
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
/** CGST and SGST go as two equal halves, the way the portal works them out: at most one paisa more than the bill has. */
const half = (gst: number) => (Math.sign(gst) * Math.round(Math.abs(gst) / 2)) || 0;
const split = (gst: number, inter: boolean): Heads => (inter ? { igst: gst, cgst: 0, sgst: 0 } : { igst: 0, cgst: half(gst), sgst: half(gst) });
const cells = (h: Heads, inter: boolean): Record<string, number> => (inter ? { iamt: rs(h.igst), csamt: 0 } : { camt: rs(h.cgst), samt: rs(h.sgst), csamt: 0 });
const add = (to: Amt, a: Amt, sign = 1) => { to.taxable += sign * a.taxable; to.igst += sign * a.igst; to.cgst += sign * a.cgst; to.sgst += sign * a.sgst; };
const newSec = (): Sec => ({ ...noAmt(), count: 0 });
const few = (list: string[], n = 4) => `${list.slice(0, n).join(", ")}${list.length > n ? " …" : ""}`;

/* ---------------- GSTIN and the person who signs ---------------- */

export const okHsn = (h: string) => (service(h) ? /^\d{4,6}$/.test(h) : /^(\d{4}|\d{6}|\d{8})$/.test(h));
/** At most 16 letters, digits, "/" and "-", and not only zeros (rule 46 and the format). */
export const okNumber = (code: string) => /^(?=.{1,16}$)[A-Za-z0-9/-]*[A-Za-z1-9][A-Za-z0-9/-]*$/.test(code);
/** Letters 3 to 12 of a GSTIN are the PAN; the PAN's fourth letter says who it is. A company signs with a digital signature, not with an
 *  OTP: CGST rule 26(1), first proviso (cbic-gst.gov.in). */
export const isCompany = (gstin: string) => gstin[5] === "C";
/** One person's own GSTIN: the PAN of the one who signs is the one inside it. */
export const ownPan = (gstin: string) => (okGstin(gstin) && gstin[5] === "P" ? gstin.slice(2, 12) : "");
export const cleanPan = (v: unknown) => { const p = String(v ?? "").toUpperCase().replace(/[^0-9A-Z]/g, ""); return /^[A-Z]{5}\d{4}[A-Z]$/.test(p) ? p : ""; };

/* ---------------- GSTR-1 ---------------- */

/** Every number given out in the month, cancelled bills too (table 13). */
export type NumberRow = { kind: "sale" | "return"; number: number; code: string; fin_year: string; cancelled: boolean };
export type R1In = {
  month: string; today: string; gstOn: boolean; gstin: string; stateCode: string; bills: BillRow[]; numbers: NumberRow[];
  /** what was typed for an e-way bill or e-invoice (HSN and unit by line), by bill id */ gov?: Record<string, unknown>;
  /** the HSN code an item has now, by item id: for bills made before it was filled in */ hsn?: Record<string, string>;
  /** the bills that goods came back from, by bill id */ from?: Record<string, { total: number }>;
  /** bills with a live e-invoice made from the app (ms_bills.einv, migration 0149), by bill id */ einv?: Record<string, true>;
};
export type R1 = {
  month: string; gstin: string; /** nothing was sold and nothing came back */ nil: boolean; json: Record<string, unknown>; secs: Partial<Record<SecKey, Sec>>;
  /** what the portal will put into GSTR-3B from this: 3.1(a), 3.1(c), 3.2 */ tax: Amt; zero: number; far: { pos: string; taxable: number; igst: number }[];
  stops: Fix[]; looks: Fix[];
  /** the bills the portal fills into GSTR-1 by itself (they have an e-invoice), by their numbers */
  auto: string[];
};

/** What must be right before any return: the settings and the month. */
function baseStops(x: { month: string; today: string; gstOn: boolean; gstin: string; stateCode: string }): Fix[] {
  const out: Fix[] = [], set = "/poster/mobile/settings";
  if (!x.gstOn || !okGstin(x.gstin) || !x.stateCode) out.push({ key: "settings", href: set, en: "Turn GST on and write your GSTIN and state in the settings.", hi: "Settings में GST चालू करें, अपना GSTIN और राज्य लिखें।" });
  else if (x.gstin.slice(0, 2) !== x.stateCode) out.push({ key: "state", href: set, en: "The state in your settings is not the state of your GSTIN.", hi: "Settings में लिखा राज्य आपके GSTIN वाले राज्य से अलग है।" });
  if (x.month >= x.today.slice(0, 7)) out.push({ key: "month", en: "This month is not over yet. A return is filed after the month ends.", hi: "यह महीना अभी चल रहा है। Return महीना ख़त्म होने के बाद भरी जाती है।" });
  return out;
}

/** Table 13: numbers that follow each other, one row for each prefix. A number that was never used counts as cancelled. */
export type DocRow = { num: number; from: string; to: string; totnum: number; cancel: number; net_issue: number };
export function docRows(numbers: NumberRow[]): { /** 1 bills, 5 credit notes */ doc_num: number; docs: DocRow[]; unused: number }[] {
  const out: { doc_num: number; docs: DocRow[]; unused: number }[] = [];
  for (const [kind, doc_num] of [["sale", 1], ["return", 5]] as const) {
    const mine = numbers.filter((n) => n.kind === kind).sort((a, b) => a.fin_year.localeCompare(b.fin_year) || a.number - b.number), docs: DocRow[] = [];
    const head = (n: NumberRow) => n.code.slice(0, n.code.length - String(n.number).length);
    let unused = 0;
    for (let i = 0; i < mine.length; ) {
      let j = i; while (j + 1 < mine.length && head(mine[j + 1]) === head(mine[i]) && mine[j + 1].fin_year === mine[i].fin_year) j += 1;
      const run = mine.slice(i, j + 1), totnum = run[run.length - 1].number - run[0].number + 1, gone = totnum - run.length, cancel = gone + run.filter((n) => n.cancelled).length;
      docs.push({ num: docs.length + 1, from: run[0].code, to: run[run.length - 1].code, totnum, cancel, net_issue: totnum - cancel }); unused += gone; i = j + 1;
    }
    if (docs.length) out.push({ doc_num, docs, unused });
  }
  return out;
}

type Item = { num: number; itm_det: Record<string, number> };
export function gstr1Of(x: R1In): R1 {
  const { gstin, stateCode } = x, range = monthRange(x.month), secs: Partial<Record<SecKey, Sec>> = {}, tax = noAmt(), farBy = new Map<string, { pos: string; taxable: number; igst: number }>();
  const stops = baseStops(x), looks: Fix[] = [], sec = (k: SecKey) => (secs[k] ??= newSec());
  const group = <T,>(m: Map<string, T[]>, k: string, v: T) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  const b2b = new Map<string, unknown[]>(), b2cl = new Map<string, unknown[]>(), cdnr = new Map<string, unknown[]>(), cdnur: unknown[] = [];
  const small = new Map<string, { inter: boolean; pos: string; bp: number; taxable: number; gst: number }>(), zero = new Map<string, number>();
  const hsn = new Map<string, { b2b: boolean; code: string; uqc: string; bp: number; qty: number; taxable: number; gst: number; inter: number }>();
  const noHsn = new Map<string, { bill: string; item: string; n: number }>(), long: string[] = [], sums: { id: string; code: string }[] = [], badTo: { id: string; code: string }[] = [], own: { id: string; code: string }[] = [], hint: string[] = [], other: string[] = [], rates = new Set<number>(), irn: string[] = [];
  let live = 0, off = 0, offValue = 0;

  for (const b of x.bills) {
    if (b.status === "cancelled" || (b.kind !== "sale" && b.kind !== "return") || !inRange(istDate(b.created_at), range)) continue;
    const back = b.kind === "return", sign = back ? -1 : 1;
    if (!b.gst_on) { off += 1; offValue += sign * b.total_paise; continue; }
    live += 1;
    const d = docOfBill(b, { gstin, stateCode }), to = cleanGstin(b.customer_gstin), at = { id: b.id, code: b.code }, pos = d.inter ? b.customer_state : stateCode;
    if (d.total !== b.total_paise || taxOf(d.sum) !== b.gst_paise) sums.push(at);
    if (!okNumber(b.code)) long.push(b.code);
    if (to && !okGstin(to)) badTo.push(at); else if (to && to === gstin) own.push(at);
    else if (to) { if (gstinLooksWrong(to)) hint.push(b.code); if (taxOf(d.sum) && (to.slice(0, 2) !== stateCode) !== d.inter) other.push(b.code); }

    // One row for each rate; what was sold at 0% goes into table 8 only.
    const by = new Map<number, { taxable: number; gst: number }>(), src = b.ref_bill_id ? cleanGov(x.gov?.[b.ref_bill_id]) : null, gov = cleanGov(x.gov?.[b.id]);
    // An e-invoiced bill (its IRN typed in, or made from the app): the portal fills it into GSTR-1 by itself, so it is marked.
    if ((gov.num.irn || x.einv?.[b.id]) && !back) irn.push(b.code);
    d.lines.forEach((l, i) => {
      const gst = taxOf(l), line = b.lines[i], kept = gov.items[i] ?? { hsn: "", unit: "" }, was = back && src ? src.items[line.ref ?? -1] : undefined;
      if (!RATES.includes(l.bp)) rates.add(l.bp);
      if (l.bp > 0) { const r = by.get(l.bp) ?? { taxable: 0, gst: 0 }; r.taxable += l.taxable; r.gst += gst; by.set(l.bp, r); }
      else if (l.taxable) { const k = `${d.inter ? "INTR" : "INTRA"}${to ? "B2B" : "B2C"}`; zero.set(k, (zero.get(k) ?? 0) + sign * l.taxable); }
      const code = [kept.hsn, was?.hsn, l.hsn, (x.hsn?.[line.itemId] ?? "").replace(/\D/g, "")].find((h) => h && okHsn(h)) ?? "";
      if (!code) { const n = noHsn.get(l.name); if (n) n.n += 1; else noHsn.set(l.name, { bill: b.id, item: line.itemId, n: 1 }); return; }
      const uqc = service(code) ? "NA" : kept.unit || was?.unit || (line.unit && UNITS.some(([u]) => u === line.unit) ? line.unit : "") || "NOS", k = [to ? 1 : 0, code, uqc, l.bp].join("|");
      const h = hsn.get(k) ?? { b2b: !!to, code, uqc, bp: l.bp, qty: 0, taxable: 0, gst: 0, inter: 0 };
      h.qty += service(code) ? 0 : sign * l.qty; h.taxable += sign * l.taxable; h.gst += sign * gst; if (d.inter) h.inter += sign * gst; hsn.set(k, h);
    });
    const rows = [...by].sort((a, z) => a[0] - z[0]).map(([bp, r]) => ({ bp, taxable: r.taxable, gst: r.gst, ...split(r.gst, d.inter) }));
    const all = rows.reduce((a, r) => { add(a, r); return a; }, noAmt());
    if (!rows.length) continue;
    add(tax, all, sign);
    const itms = (list = rows): Item[] => list.map((r, i) => ({ num: i + 1, itm_det: { rt: r.bp / 100, txval: rs(r.taxable), ...cells(r, d.inter) } }));
    const count = (k: SecKey) => { const s = sec(k); s.count += 1; add(s, all); };
    // Goods back from a bill of table 5 are listed one by one; from any other customer without a GSTIN they come off table 7.
    const large = !to && d.inter && Math.max(d.total, back ? x.from?.[b.ref_bill_id ?? ""]?.total ?? 0 : 0) > LARGE;
    if (!to && d.inter) { const f = farBy.get(pos) ?? { pos, taxable: 0, igst: 0 }; f.taxable += sign * all.taxable; f.igst += sign * all.igst; farBy.set(pos, f); }
    if (to && !back) { group(b2b, to, { inum: b.code, idt: dmy(d.day), val: rs(d.total), pos, rchrg: "N", inv_typ: "R", itms: itms() }); count("B2B"); }
    else if (to) { group(cdnr, to, { ntty: "C", nt_num: b.code, nt_dt: dmy(d.day), val: rs(d.total), pos, rchrg: "N", inv_typ: "R", itms: itms() }); count("CDNR"); }
    else if (large && !back) { group(b2cl, pos, { inum: b.code, idt: dmy(d.day), val: rs(d.total), itms: itms() }); count("B2CL"); }
    else if (large) { cdnur.push({ typ: "B2CL", ntty: "C", nt_num: b.code, nt_dt: dmy(d.day), val: rs(d.total), pos, itms: itms() }); count("CDNUR"); }
    else for (const r of rows) { const k = [pos, r.bp].join("|"), s = small.get(k) ?? { inter: d.inter, pos, bp: r.bp, taxable: 0, gst: 0 }; s.taxable += sign * r.taxable; s.gst += sign * r.gst; small.set(k, s); }
  }

  const shops = [...small.values()].filter((s) => s.taxable || s.gst).sort((a, b) => a.pos.localeCompare(b.pos) || a.bp - b.bp);
  for (const s of shops) { const h = sec("B2CS"); h.count += 1; add(h, { taxable: s.taxable, ...split(s.gst, s.inter) }); }
  const nil = [...zero].filter(([, v]) => v), zeroSum = nil.reduce((a, [, v]) => a + v, 0);
  if (nil.length) { const s = sec("NIL"); s.count = nil.length; s.taxable = zeroSum; }
  const goods = [...hsn.values()].filter((h) => h.taxable || h.gst || h.qty).sort((a, b) => a.code.localeCompare(b.code) || a.bp - b.bp);
  const hsnRows = (forB2b: boolean) => goods.filter((h) => h.b2b === forB2b).map((h, i) => {
    const s = split(h.gst - h.inter, false), t = sec("HSN"); t.count += 1; add(t, { taxable: h.taxable, igst: h.inter, cgst: s.cgst, sgst: s.sgst });
    return { num: i + 1, hsn_sc: h.code, uqc: h.uqc, qty: Math.round(h.qty * 100) / 100, rt: h.bp / 100, txval: rs(h.taxable), iamt: rs(h.inter), camt: rs(s.cgst), samt: rs(s.sgst), csamt: 0 };
  });
  const hsnB2b = hsnRows(true), hsnB2c = hsnRows(false), docs = docRows(x.numbers);
  if (live && docs.length) { const s = sec("DOC_ISSUE"); s.count = docs.reduce((a, d) => a + d.docs.reduce((n, r) => n + r.totnum, 0), 0); }

  const fix = (key: string, list: { id: string; code: string }[], en: string, hi: string) => { if (list.length) stops.push({ key, href: `/poster/mobile/bill/${list[0].id}`, en: `${few(list.map((b) => b.code))}: ${en}`, hi: `${few(list.map((b) => b.code))}: ${hi}` }); };
  if (long.length) stops.push({ key: "number", href: "/poster/mobile/settings", en: `The portal takes a bill number of at most 16 letters, digits, - and /. These do not fit: ${few(long)}. Make the prefix shorter in Settings for the next bills, and let your CA file this month.`, hi: `Portal पर बिल नंबर ज़्यादा से ज़्यादा 16 अक्षर, अंक, - और / का होता है। ये नहीं चलेंगे: ${few(long)}। अगले बिलों के लिए Settings में prefix छोटा करें, और यह महीना अपने CA से भरवाएँ।` });
  fix("gstin", badTo, "the customer's GSTIN is not whole. Cancel the bill and make it again with the right one.", "ग्राहक का GSTIN पूरा नहीं है। बिल रद्द करके सही GSTIN के साथ दोबारा बनाएँ।");
  fix("own", own, "your own GSTIN is written as the customer's.", "ग्राहक की जगह आपका अपना GSTIN लिखा है।");
  fix("sums", sums, "the total or the GST kept with this bill is not what its lines add up to. Cancel it and make it again.", "इस बिल का जोड़ या GST इसकी lines से मेल नहीं खाता। इसे रद्द करके दोबारा बनाएँ।");
  for (const [name, n] of [...noHsn].slice(0, 20)) stops.push({ key: "hsn", href: n.item ? "/poster/mobile/items" : `/poster/mobile/gst/file?bill=${n.bill}`, en: `${name || "Item"}: HSN code is missing (${n.n} ${n.n === 1 ? "bill" : "bills"}). ${n.item ? "Write it on the item." : "Write it on the bill's e-way / e-invoice page."}`, hi: `${name || "Item"}: HSN code नहीं है (${n.n} बिल)। ${n.item ? "Item पर लिखें।" : "बिल के e-way / e-invoice वाले page पर लिखें।"}` });
  if (noHsn.size > 20) stops.push({ key: "hsn", href: "/poster/mobile/items", en: `${noHsn.size - 20} more items have no HSN code.`, hi: `${noHsn.size - 20} और items का HSN code नहीं है।` });
  if (!live && off) stops.push({ key: "off", href: "/poster/mobile/bills", en: oneOr(off, "The only bill of this month was made with GST off, so this is not a month without sales. Ask your CA.", `All ${off} bills of this month were made with GST off, so this is not a month without sales. Ask your CA.`), hi: oneOr(off, "इस महीने का इकलौता बिल GST बंद रखकर बना है, इसलिए यह बिना बिक्री वाला महीना नहीं है। अपने CA से पूछें।", `इस महीने के सभी ${off} बिल GST बंद रखकर बने हैं, इसलिए यह बिना बिक्री वाला महीना नहीं है। अपने CA से पूछें।`) });
  else if (off) looks.push({ key: "off", href: "/poster/mobile/bills", en: `${off} ${oneOr(off, "bill", "bills")} (₹${Math.round(offValue / 100).toLocaleString("en-IN")}) ${oneOr(off, "was made with GST off. It does", "were made with GST off. They do")} not go into the return.`, hi: `${off} बिल (₹${Math.round(offValue / 100).toLocaleString("en-IN")}) GST बंद रखकर ${oneOr(off, "बना है। वह return में नहीं जाएगा।", "बने हैं। वे return में नहीं जाएँगे।")}` });
  if (hint.length) looks.push({ key: "hint", en: `The customer's GSTIN looks wrong on ${few(hint)}. Check it: the portal refuses a wrong one.`, hi: `${few(hint)} पर ग्राहक का GSTIN ग़लत लगता है। देख लें, portal ग़लत GSTIN नहीं लेता।` });
  if (other.length) looks.push({ key: "side", en: `On ${few(other)} the GST (IGST, or CGST + SGST) does not fit the state of the customer's GSTIN. That is right only if the goods went to another state than the GSTIN's, or for a room, a meal, a salon, a gym or a treatment.`, hi: `${few(other)} पर लगा GST (IGST, या CGST + SGST) ग्राहक के GSTIN वाले राज्य से मेल नहीं खाता। यह तभी सही है जब माल उस राज्य में न गया हो, या बिल कमरे, खाने, salon, gym या इलाज का हो।` });
  if (rates.size) looks.push({ key: "rate", en: `A GST rate that the return may not know: ${[...rates].map((r) => `${r / 100}%`).join(", ")}.`, hi: `यह GST rate शायद return में न चले: ${[...rates].map((r) => `${r / 100}%`).join(", ")}।` });
  if (zeroSum) looks.push({ key: "zero", en: "Goods at 0% are all sent as “nil rated”. If some are exempt or outside GST, your CA has to move them.", hi: "0% वाला सारा सामान “nil rated” में जाता है। कुछ exempt या GST से बाहर हो, तो CA को बदलना होगा।" });
  if (goods.some((h) => h.uqc === "NOS")) looks.push({ key: "unit", en: "Quantities go as numbers (NOS) unless you chose another unit on the bill's e-way / e-invoice page.", hi: "मात्रा “नग” (NOS) में जाती है, जब तक आपने बिल के e-way / e-invoice page पर दूसरी unit न चुनी हो।" });
  if (goods.some((h) => h.taxable < 0 || h.qty < 0) || shops.some((s) => s.taxable < 0)) looks.push({ key: "minus", en: "More of some goods came back than was sold, so a line is in minus. If the portal refuses it, your CA enters it there.", hi: "कुछ सामान बिका कम और वापस ज़्यादा आया, इसलिए एक line minus में है। Portal न ले, तो CA उसे वहीं भर देंगे।" });
  if (irn.length) looks.push({ key: "irn", en: oneOr(irn.length, "1 bill has an e-invoice. The government site puts it into GSTR-1 by itself; sending it again takes the e-invoice mark off it there. Ask your CA.", `${irn.length} bills have an e-invoice. The government site puts those into GSTR-1 by itself; sending them again takes the e-invoice mark off them there. Ask your CA.`), hi: oneOr(irn.length, "1 बिल का e-invoice बना है। सरकारी site उसे GSTR-1 में ख़ुद डालती है; दोबारा भेजने पर वहाँ से e-invoice का निशान हट जाता है। अपने CA से पूछें।", `${irn.length} बिलों का e-invoice बना है। सरकारी site उन्हें GSTR-1 में ख़ुद डालती है; दोबारा भेजने पर वहाँ से e-invoice का निशान हट जाता है। अपने CA से पूछें।`) });
  const unused = docs.reduce((a, d) => a + d.unused, 0);
  if (unused) looks.push({ key: "unused", en: oneOr(unused, "1 bill number in between was never used. It is counted as cancelled.", `${unused} bill numbers in between were never used. They are counted as cancelled.`), hi: oneOr(unused, "बीच का 1 बिल नंबर कभी लगा ही नहीं। वह रद्द गिना गया है।", `बीच के ${unused} बिल नंबर कभी लगे ही नहीं। वे रद्द गिने गए हैं।`) });

  const lists = <T,>(m: Map<string, T[]>, key: string, list: string) => [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => ({ [key]: k, [list]: v }));
  const json: Record<string, unknown> = {
    gstin, fp: periodOf(x.month), ...(b2b.size ? { b2b: lists(b2b, "ctin", "inv") } : {}), ...(b2cl.size ? { b2cl: lists(b2cl, "pos", "inv") } : {}),
    ...(shops.length ? { b2cs: shops.map((s) => ({ sply_ty: s.inter ? "INTER" : "INTRA", typ: "OE", pos: s.pos, rt: s.bp / 100, txval: rs(s.taxable), ...cells(split(s.gst, s.inter), s.inter) })) } : {}),
    ...(cdnr.size ? { cdnr: lists(cdnr, "ctin", "nt") } : {}), ...(cdnur.length ? { cdnur } : {}), ...(nil.length ? { nil: { inv: nil.sort((a, b) => a[0].localeCompare(b[0])).map(([sply_ty, v]) => ({ sply_ty, nil_amt: rs(v), expt_amt: 0, ngsup_amt: 0 })) } } : {}),
    ...(goods.length ? { hsn: { ...(hsnB2b.length ? { hsn_b2b: hsnB2b } : {}), ...(hsnB2c.length ? { hsn_b2c: hsnB2c } : {}) } } : {}),
    ...(live && docs.length ? { doc_issue: { doc_det: docs.map(({ doc_num, docs: d }) => ({ doc_num, docs: d })) } } : {}),
  };
  return { month: x.month, gstin, nil: !live, json, secs, tax, zero: zeroSum, far: [...farBy.values()].filter((f) => f.taxable || f.igst).sort((a, b) => a.pos.localeCompare(b.pos)), stops, looks, auto: irn };
}
/** The file for the GST portal (Returns Dashboard, PREPARE OFFLINE). It is only uploaded there; filing is a step of its own. */
export function gstr1File(r: R1): { name: string; text: string; tooBig: boolean } {
  const text = JSON.stringify(r.json); return { name: `GSTR1-${r.gstin}-${periodOf(r.month)}.json`, text, tooBig: new TextEncoder().encode(text).length > MAX_FILE };
}

/* ---------------- GSTR-3B ---------------- */

export type R3b = { month: string; gstin: string; nil: boolean; json: Record<string, unknown>; stops: Fix[]; looks: Fix[] };
const head4 = (h: Heads) => ({ iamt: rs(h.igst), camt: rs(h.cgst), samt: rs(h.sgst), csamt: 0 });
const amt5 = (a: Amt) => ({ txval: rs(a.taxable), ...head4(a) });
/** The sales come from GSTR-1 (the portal fills them in from there and does not let them be changed), the rest from the GST page. */
export function gstr3bOf(x: { month: string; today: string; gstOn: boolean; gstin: string; stateCode: string; sum: Gst3b; r1: Pick<R1, "nil" | "tax" | "zero" | "far">; /** this month's 2B file was brought */ file: boolean }): R3b {
  const c = x.sum.credit, stops = baseStops(x), looks: Fix[] = [], books = x.sum.basis === "books", O = noTax();
  const idle = x.r1.nil && !x.sum.sales.off.count, still = !c.missing && !c.noGstin && ![c.rcm.taxable, c.none.inter, c.none.intra].some(Boolean) && [c.rcm, c.a3, c.a5, c.back, c.b1, c.b2, c.d2].every((h) => !h.igst && !h.cgst && !h.sgst), nil = idle && still;
  if (x.r1.nil && x.sum.sales.off.count) stops.push({ key: "off", href: "/poster/mobile/bills", en: "All bills of this month were made with GST off. Ask your CA what goes into the return.", hi: "इस महीने के सारे बिल GST बंद रखकर बने हैं। Return में क्या जाएगा, यह CA से पूछें।" });
  if (!nil && !x.file) stops.push({ key: "2b", tab: "match", en: "Bring this month's GSTR-2B file first. The portal gives the credit from it.", hi: "पहले इस महीने की GSTR-2B file लाएँ। Portal उसी से credit देता है।" });
  if (c.missing) (books ? stops : looks).push({ key: "missing", tab: "buy", en: oneOr(c.missing, "1 purchase has no GST details yet.", `${c.missing} purchases have no GST details yet.`), hi: `${c.missing} ख़रीद में GST की जानकारी बाकी है।` });
  if (c.noGstin) (books ? stops : looks).push({ key: "nogstin", tab: "buy", en: oneOr(c.noGstin, "1 purchase has GST but no supplier GSTIN. Its credit is not taken.", `${c.noGstin} purchases have GST but no supplier GSTIN. Their credit is not taken.`), hi: `${c.noGstin} ख़रीद में GST है पर सप्लायर का GSTIN नहीं। ${oneOr(c.noGstin, "उसका", "उनका")} credit नहीं लिया जाता।` });
  if ([c.b1, c.b2].some((h) => h.igst < 0 || h.cgst < 0 || h.sgst < 0)) stops.push({ key: "back", en: "Table 4(B) comes out in minus (goods without credit were sent back). Let your CA file this month.", hi: "Table 4(B) minus में आ रही है (बिना credit वाला सामान वापस गया)। यह महीना अपने CA से भरवाएँ।" });
  if (books && x.file) looks.push({ key: "books", en: "The credit is taken from your purchases, not from the GSTR-2B file. Ask your CA before you take more than the file shows.", hi: "Credit आपकी ख़रीद से लिया है, GSTR-2B file से नहीं। File से ज़्यादा credit लेने से पहले CA से पूछें।" });
  if (x.sum.minus < 0) looks.push({ key: "minus", en: "More came back than was sold, so the sales are in minus. Ask your CA before you file.", hi: "बिक्री से ज़्यादा वापसी हुई, इसलिए बिक्री minus में है। भरने से पहले CA से पूछें।" });
  const net = { igst: c.a3.igst + c.a5.igst - c.b1.igst - c.b2.igst, cgst: c.a3.cgst + c.a5.cgst - c.b1.cgst - c.b2.cgst, sgst: c.a3.sgst + c.a5.sgst - c.b1.sgst - c.b2.sgst };
  const json = {
    gstin: x.gstin, ret_period: periodOf(x.month),
    sup_details: { osup_det: amt5(x.r1.tax), osup_zero: { txval: 0, iamt: 0, csamt: 0 }, osup_nil_exmp: { txval: rs(x.r1.zero) }, isup_rev: amt5(c.rcm), osup_nongst: { txval: 0 } },
    inter_sup: { unreg_details: x.r1.far.map((f) => ({ pos: f.pos, txval: rs(f.taxable), iamt: rs(f.igst) })), comp_details: [], uin_details: [] },
    itc_elg: { itc_avl: [{ ty: "IMPG", ...head4(O) }, { ty: "IMPS", ...head4(O) }, { ty: "ISRC", ...head4(c.a3) }, { ty: "ISD", ...head4(O) }, { ty: "OTH", ...head4(c.a5) }], itc_rev: [{ ty: "RUL", ...head4(c.b1) }, { ty: "OTH", ...head4(c.b2) }], itc_net: head4(net), itc_inelg: [{ ty: "RUL", ...head4(O) }, { ty: "OTH", ...head4(c.d2) }] },
    inward_sup: { isup_details: [{ ty: "GST", inter: rs(Math.max(0, c.none.inter)), intra: rs(Math.max(0, c.none.intra)) }, { ty: "NONGST", inter: 0, intra: 0 }] },
  };
  return { month: x.month, gstin: x.gstin, nil, json, stops, looks };
}

/* ---------------- our figures and the portal's ---------------- */

/** One line of the comparison. soft = only told: it does not stop filing. A side that has nothing there is null. */
export type Same = Say & { no: string; ours: Sec | null; portal: Sec | null; ok: boolean; soft?: boolean };
/** Up to one rupee on an amount is the same figure. */
const NEAR = 100;
const near = (a: Amt, b: Amt) => [a.taxable - b.taxable, a.igst - b.igst, a.cgst - b.cgst, a.sgst - b.sgst].every((x) => Math.abs(x) <= NEAR);
const plus = (a: Sec): Sec => ({ count: a.count, taxable: Math.abs(a.taxable), igst: Math.abs(a.igst), cgst: Math.abs(a.cgst), sgst: Math.abs(a.sgst) });
const empty = (s: Sec) => !s.count && !s.taxable && !taxOf(s) && !s.igst && !s.cgst;
const allOk = (rows: Same[]) => rows.every((r) => r.ok || r.soft);

/** GSTR-1: table by table. A table on the portal that did not come from here (exports, corrections …) stops it: filing would file that too. */
export function compare1(secs: R1["secs"], summary: unknown): { rows: Same[]; ok: boolean } {
  const got = new Map<string, Sec>(), odd: string[] = [], list = arr(obj(summary).sec_sum);
  for (const s of list) {
    const nm = String(s.sec_nm ?? ""), key = nm.startsWith("HSN") ? "HSN" : nm, t = got.get(key) ?? newSec();
    t.count += Math.round(Number(key === "DOC_ISSUE" ? s.ttl_doc_issued : s.ttl_rec) || 0);
    add(t, { taxable: paiseOf(key === "NIL" ? s.ttl_nilsup_amt : s.ttl_tax), igst: paiseOf(s.ttl_igst), cgst: paiseOf(s.ttl_cgst), sgst: paiseOf(s.ttl_sgst) });
    if (key === "NIL" && (paiseOf(s.ttl_expt_amt) || paiseOf(s.ttl_ngsup_amt))) odd.push("NIL (exempt / non-GST)");
    else if (!(key in SEC_NAME) && key !== "TTL_LIAB" && [s.ttl_rec, s.ttl_tax, s.ttl_val, s.ttl_igst, s.ttl_cgst, s.ttl_sgst, s.ttl_cess].some((v) => Number(v))) odd.push(nm || "?");
    got.set(key, t);
  }
  const rows: Same[] = [];
  for (const k of SEC_KEYS) {
    const a = plus(secs[k] ?? newSec()), b = plus(got.get(k) ?? newSec()); if (empty(a) && empty(b)) continue;
    const listed = k === "B2B" || k === "B2CL" || k === "CDNR" || k === "CDNUR", soft = k === "HSN" || k === "DOC_ISSUE";
    rows.push({ ...SEC_NAME[k], ours: empty(a) ? null : a, portal: empty(b) ? null : b, ok: k === "DOC_ISSUE" ? a.count === b.count : near(a, b) && (!listed || a.count === b.count), ...(soft ? { soft } : {}) });
  }
  for (const nm of [...new Set(odd)]) rows.push({ no: "", en: `On the portal, not from this app: ${nm}`, hi: `Portal पर है, इस app से नहीं गया: ${nm}`, ours: null, portal: plus(got.get(nm) ?? newSec()), ok: false });
  return { rows, ok: list.length > 0 && allOk(rows) };
}

const read = (v: unknown): Sec => { const o = obj(v); return { count: 0, taxable: paiseOf(o.txval), igst: paiseOf(o.iamt), cgst: paiseOf(o.camt), sgst: paiseOf(o.samt) }; };
const ofTy = (list: unknown, ty: string) => read(arr(list).find((r) => r.ty === ty));
const T3: Record<string, Say & { no: string }> = {
  a: { no: "3.1(a)", en: "Sales with GST", hi: "GST वाली बिक्री" }, b: { no: "3.1(b)", en: "Exports and SEZ", hi: "Export और SEZ" }, c: { no: "3.1(c)", en: "Sales at 0% or free of GST", hi: "0% या बिना GST वाली बिक्री" }, d: { no: "3.1(d)", en: "Reverse charge", hi: "Reverse charge" }, e: { no: "3.1(e)", en: "Sales outside GST", hi: "GST से बाहर की बिक्री" }, far: { no: "3.2", en: "Other states, customers without a GSTIN", hi: "दूसरे राज्य, बिना GSTIN वाले ग्राहक" },
  a3: { no: "4(A)(3)", en: "Credit of reverse charge", hi: "Reverse charge का credit" }, a5: { no: "4(A)(5)", en: "Credit on purchases", hi: "ख़रीद का credit" }, b1: { no: "4(B)(1)", en: "Less: no credit by law", hi: "घटाएँ: जिस पर क़ानून credit नहीं देता" }, b2: { no: "4(B)(2)", en: "Less: kept back for now", hi: "घटाएँ: अभी रोका हुआ" }, net: { no: "4(C)", en: "Credit of this month", hi: "इस महीने का credit" },
};
const row3 = (k: string, ours: Sec, portal: Sec, soft = false): Same => ({ ...T3[k], ours: empty(ours) ? null : ours, portal: empty(portal) ? null : portal, ok: near(ours, portal), ...(soft ? { soft } : {}) });
const posSum = (list: unknown) => { const by = new Map<string, Sec>(); for (const r of arr(list)) { const pos = String(r.pos ?? "").padStart(2, "0"), v = read(r); if (!/^\d{2}$/.test(pos) || pos === "00") continue; const s = by.get(pos) ?? newSec(); add(s, v); by.set(pos, s); } return by; };
const total = (m: Map<string, Sec>) => [...m.values()].reduce((a, s) => { add(a, s); return a; }, newSec());

/** Before GSTR-3B is sent: what the portal has filled in by itself. The locked tables (3.1 from GSTR-1, 3.2) must be ours to the rupee, and
 *  then the portal's own figures go in. The credit it shows from GSTR-2B is only told. r1 = the day GSTR-1 was filed ("" = not yet). */
export function lock3b(json: Record<string, unknown>, auto: unknown): { json: Record<string, unknown>; rows: Same[]; ok: boolean; r1: string } {
  const pop = obj(obj(auto).r3bautopop ?? auto), lia = obj(pop.liabitc), sup = obj(lia.sup_details), inter = obj(lia.inter_sup), itc = obj(lia.elgitc), sub = (o: Record<string, unknown>, k: string) => obj(o[k]).subtotal;
  const mine = obj(json.sup_details), credit = obj(json.itc_elg), day = String(pop.r1fildt ?? "").trim();
  const a = sub(sup, "osup_3_1a"), c = sub(sup, "osup_3_1c"), far = arr(sub(inter, "osup_unreg_3_2")), ours = posSum(obj(json.inter_sup).unreg_details), theirs = posSum(far);
  const rows = [row3("a", read(mine.osup_det), read(a)), row3("b", newSec(), read(sub(sup, "osup_3_1b"))), row3("c", read(mine.osup_nil_exmp), read(c)), row3("e", newSec(), read(sub(sup, "osup_3_1e")))];
  const far3 = row3("far", total(ours), total(theirs)); far3.ok = [...new Set([...ours.keys(), ...theirs.keys()])].every((p) => near(ours.get(p) ?? newSec(), theirs.get(p) ?? newSec()));
  rows.push(far3, row3("d", read(mine.isup_rev), read(sub(sup, "isup_3_1d")), true), row3("a5", ofTy(credit.itc_avl, "OTH"), read(sub(itc, "itc4a5")), true));
  const A = read(a), sd = { ...mine, osup_det: amt5(A), osup_nil_exmp: { txval: rs(read(c).taxable) } };
  const list = rows.filter((r) => r.ours || r.portal);
  return { json: { ...json, sup_details: sd, inter_sup: { ...obj(json.inter_sup), unreg_details: [...theirs].filter(([, s]) => s.taxable || s.igst).sort((p, q) => p[0].localeCompare(q[0])).map(([pos, s]) => ({ pos, txval: rs(s.taxable), iamt: rs(s.igst) })) } }, rows: list, ok: allOk(list), r1: day && day !== "NA" ? day : "" };
}
/** After GSTR-3B is sent: read back, table by table. */
export function compare3b(sent: Record<string, unknown>, back: unknown): { rows: Same[]; ok: boolean } {
  const s = obj(sent.sup_details), p = obj(obj(back).sup_details), i = obj(sent.itc_elg), j = obj(obj(back).itc_elg);
  const rows = [row3("a", read(s.osup_det), read(p.osup_det)), row3("b", newSec(), read(p.osup_zero)), row3("c", read(s.osup_nil_exmp), read(p.osup_nil_exmp)), row3("d", read(s.isup_rev), read(p.isup_rev)), row3("e", newSec(), read(p.osup_nongst)), row3("far", total(posSum(obj(sent.inter_sup).unreg_details)), total(posSum(obj(obj(back).inter_sup).unreg_details))),
    row3("a3", ofTy(i.itc_avl, "ISRC"), ofTy(j.itc_avl, "ISRC")), row3("a5", ofTy(i.itc_avl, "OTH"), ofTy(j.itc_avl, "OTH")), row3("b1", ofTy(i.itc_rev, "RUL"), ofTy(j.itc_rev, "RUL")), row3("b2", ofTy(i.itc_rev, "OTH"), ofTy(j.itc_rev, "OTH")), row3("net", read(i.itc_net), read(j.itc_net))];
  const list = rows.filter((r) => r.ours || r.portal);
  return { rows: list, ok: !!Object.keys(p).length && allOk(list) };
}

/** What the portal says is to be paid on a GSTR-3B: tax, interest and late fee, and how much of it is still open. Paying (challan, and
 *  "make payment / post credit to ledger") is done by the owner on the GST portal; the app only reads it. */
export type Due3b = { tax: Heads; interest: number; fee: number; /** neither paid in money nor by credit yet */ open: number };
export function due3b(back: unknown): Due3b {
  const pay = obj(obj(back).tx_pmt), up = (v: unknown) => Math.max(0, paiseOf(v));
  type Line = { tax: Heads; cess: number; interest: number; fee: number };
  const lines = (list: unknown) => arr(list).reduce<Line>((a, r) => {
    for (const h of ["igst", "cgst", "sgst", "cess"] as const) { const v = obj(r[h]); if (h === "cess") a.cess += up(v.tx); else a.tax[h] += up(v.tx); a.interest += up(v.intr); a.fee += up(v.fee); }
    return a;
  }, { tax: noTax(), cess: 0, interest: 0, fee: 0 });
  const all = (x: Line) => taxOf(x.tax) + x.cess + x.interest + x.fee, left = lines(pay.tx_py);
  let due = lines(pay.net_tax_pay);
  // No word about paying there yet, or only zeros while the return itself has tax: then that tax is open. Zeros are believed only when
  // minus tax of an earlier month was set against it.
  if (!taxOf(due.tax) && !all(left) && !all(lines(pay.adjnegliab))) { const s = obj(obj(back).sup_details); due = { ...due, tax: ["osup_det", "osup_zero", "isup_rev"].map((k) => read(s[k])).reduce<Heads>((t, r) => ({ igst: t.igst + r.igst, cgst: t.cgst + r.cgst, sgst: t.sgst + r.sgst }), noTax()) }; }
  // What was paid in money and by credit. The portal pays in whole rupees, so a few rupees between the two are not an open tax.
  const paid = [...arr(pay.pdcash), obj(pay.pditc)].flatMap((r) => Object.entries(r)).reduce((n, [k, v]) => (k === "liab_ldg_id" || k === "trans_typ" ? n : n + up(v)), 0), gap = all(due) - paid;
  return { tax: due.tax, interest: due.interest, fee: due.fee, open: Math.max(all(left), gap > 500 ? gap : 0) };
}
/** Its tax is paid on the portal: from then on the portal takes no other figures for this GSTR-3B. */
export const isPaid = (d: Due3b | null | undefined) => !!d && !d.open && taxOf(d.tax) + d.interest + d.fee > 0;

/* ---------------- where a return stands ---------------- */

/** sending: given to the GST system, not taken in yet · refused: it found mistakes · ready: the portal shows the same figures · differs:
 *  it does not · filing: the OTP is on its way (the lock) · unsure: no clear answer came, so the portal is asked before anything else ·
 *  filed: done, and closed for good. */
export type ReturnState = "new" | "sending" | "refused" | "ready" | "differs" | "filing" | "unsure" | "filed";
/** Figures may be sent (again) from these. Never while filing, when the end of a filing is not known, or after it. */
export const CAN_SEND: ReturnState[] = ["new", "sending", "refused", "ready", "differs"];

/* ---------------- what the GST system answers, in plain words ---------------- */

const SAY: [RegExp, Say][] = [
  [/^AUTH002$/, { en: "API access is off on the GST portal, or this service is not chosen there. On the portal: My Profile, Manage API Access, switch it on, choose the service and the time, and confirm. Then ask for the OTP again.", hi: "GST portal पर API access बंद है, या वहाँ यह service चुनी नहीं है। Portal पर: My Profile, Manage API Access में जाकर चालू करें, service और समय चुनें, confirm करें। फिर दोबारा OTP माँगें।" }],
  [/^AUTH4032$/, { en: "The GST portal does not know this user name for your GSTIN. Write it exactly as you use it to log in there.", hi: "GST portal पर आपके GSTIN के साथ यह user name नहीं मिला। वही लिखें जिससे आप वहाँ login करते हैं।" }],
  [/^(AUTH403|AUTH4033|AUTH4037|AUTH4042|SESSION)$/, { en: "The connection with the GST portal has ended. Connect again with an OTP.", hi: "GST portal से जुड़ाव ख़त्म हो गया। OTP से दोबारा जोड़ें।" }],
  [/^AUTH003$/, { en: "The GST portal says this GSTIN is not active. Ask your CA.", hi: "GST portal के हिसाब से यह GSTIN चालू नहीं है। अपने CA से पूछें।" }],
  [/^OTP0010$/, { en: "This PAN is not of an authorised signatory of your GSTIN. Write the PAN of the person who signs your returns.", hi: "यह PAN आपके GSTIN के authorised signatory का नहीं है। जो return पर हस्ताक्षर करते हैं, उनका PAN लिखें।" }],
  [/^(AUTH117|RET00009|RT_FIL_02)$/, { en: "This return is already filed on the GST portal.", hi: "यह return GST portal पर पहले ही भरी जा चुकी है।" }],
  [/^(RET00014|RT_FIL_10)$/, { en: "The GST portal does not have this return ready to be filed yet.", hi: "GST portal पर यह return अभी भरने के लिए तैयार नहीं है।" }],
  [/^RET192409$/, { en: "An earlier month's GSTR-3B is not filed. That one comes first.", hi: "पिछले किसी महीने की GSTR-3B नहीं भरी है। पहले वह भरनी होगी।" }],
  [/^RT-R3BQ1004$/, { en: "GSTR-1 of this month must be filed first.", hi: "पहले इस महीने की GSTR-1 भरनी होगी।" }],
  [/^RT-3BAS1070$/, { en: "The tax of this return is not fully paid on the GST portal.", hi: "इस return का पूरा tax GST portal पर अभी नहीं भरा गया।" }],
  [/^(RET191113|RET191106)$/, { en: "A GSTIN in the bills is wrong or not active.", hi: "बिलों में कोई GSTIN ग़लत है या चालू नहीं है।" }],
  [/^RET191350$/, { en: "An HSN code is wrong or too short. Bigger businesses have to write more digits; ask your CA.", hi: "कोई HSN code ग़लत है या छोटा है। बड़े कारोबार को ज़्यादा अंक लिखने होते हैं; अपने CA से पूछें।" }],
  [/^(RET191353|RET191355)$/, { en: "A unit or a quantity was not accepted.", hi: "कोई unit या मात्रा नहीं मानी गई।" }],
  [/^RET191175$/, { en: "A GST rate was not accepted.", hi: "कोई GST rate नहीं माना गया।" }],
  [/^(RET191114|RET191115|RET191179)$/, { en: "The date or the state of a bill was not accepted.", hi: "किसी बिल की तारीख़ या राज्य नहीं माना गया।" }],
  [/^TEC4001$/, { en: "The GST portal is not answering now. Try again after some time.", hi: "GST portal अभी जवाब नहीं दे रहा। थोड़ी देर बाद कोशिश करें।" }],
  [/^BUSY$/, { en: "Too many connections of this GSTIN are open at the GST portal. Try again after some hours.", hi: "GST portal पर इस GSTIN के बहुत सारे जुड़ाव खुले हैं। कुछ घंटे बाद कोशिश करें।" }],
  [/^LIMIT$/, { en: "Too many tries just now. Wait a minute.", hi: "अभी बहुत बार कोशिश हुई। एक मिनट रुकें।" }],
];
/** The message of the GST system is shown after ours, cut short and without anything that looks like a number of a person. */
export function errorSay(code: string, message = ""): Say {
  const own = SAY.find(([re]) => re.test(code))?.[1], raw = message.replace(/\s+/g, " ").replace(/\b\d{6,}\b/g, "…").trim().slice(0, 200), tail = /^(SESSION|BUSY|LIMIT)$/.test(code) ? "" : raw ? ` (${code ? `${code}: ` : ""}${raw})` : code ? ` (${code})` : "";
  return own ? { en: own.en + tail, hi: own.hi + tail } : { en: `The GST system did not accept it.${tail}`, hi: `GST system ने इसे नहीं माना।${tail}` };
}
