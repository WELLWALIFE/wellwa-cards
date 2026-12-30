// E-way bill and e-invoice as files — the pure part (owner, 28 Dec 2026; docs/business-360.md, part 2). A bill, a credit note or a
// challan becomes the JSON file that the government site takes in its own bulk upload; what is missing is asked first. The app sends
// nothing there: the owner uploads the file, writes the number received back, and the bill or challan prints it.
//
// Formats read on the official pages, 28 Dec 2026:
//  · e-way bill: docs.ewaybillgst.gov.in, bulk generation, EWB_Attributes_new.xlsx, version 1.0.0621
//  · e-invoice: einvoice1.gst.gov.in, bulk generation tools, EINVOICE_SCHEMA.xlsx (schema 1.1), and the rules on einv-apisandbox.nic.in
// A challan carries no tax rate in the e-way file (that sheet: "tax rate should be zero"), and is never a sale. Money in paise; the
// files are in rupees. Tested in gst.test.mjs.
import { istDate } from "@/lib/jewellery-reports";
import { billInputOf, billTotals, type BillRow, type MsSetup } from "@/lib/mobile";
import { paperTotals, type PaperRow, type Purpose } from "@/lib/papers";
import { halves, okGstin, taxOf, type Amt, type Say } from "@/lib/gst";

/* ---------------- what is kept with a bill (ms_bills.gov) or a challan (ms_papers.meta.gov) ---------------- */

export type Place = { name: string; addr1: string; addr2: string; place: string; pin: string; state: string };
export type Seller = { legal: string; addr1: string; addr2: string; place: string; pin: string };
/** mode 1 road, 2 rail, 3 air (by ship: on the site itself) · km typed as text · big = over-dimensional cargo */
export type Move = { mode: "1" | "2" | "3"; km: string; transId: string; transName: string; docNo: string; docDay: string; vehicle: string; big: boolean };
/** What the government site gave. qr = the text of the signed QR code of an e-invoice. */
export type GovNum = { ewb: string; ewbTill: string; irn: string; ack: string; ackAt: string; qr: string };
export type Gov = { to: Place; ship: Place | null; move: Move; /** by line */ items: { hsn: string; unit: string }[]; num: GovNum };

const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const caps = (v: unknown, n: number) => String(v ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, n);
export const UNITS: [string, string, string][] = [["NOS", "Numbers", "नग"], ["PCS", "Pieces", "पीस"], ["KGS", "Kilograms", "किलो"], ["GMS", "Grams", "ग्राम"], ["LTR", "Litres", "लीटर"], ["MTR", "Metres", "मीटर"], ["BOX", "Boxes", "डिब्बे"], ["BAG", "Bags", "बोरी / थैला"],
  ["PAC", "Packs", "पैकेट"], ["SET", "Sets", "सेट"], ["PRS", "Pairs", "जोड़ी"], ["DOZ", "Dozens", "दर्जन"], ["BTL", "Bottles", "बोतल"], ["CTN", "Cartons", "Carton"], ["BDL", "Bundles", "बंडल"], ["ROL", "Rolls", "रोल"], ["QTL", "Quintals", "क्विंटल"], ["TON", "Tonnes", "टन"], ["SQF", "Square feet", "वर्ग फुट"], ["SQM", "Square metres", "वर्ग मीटर"], ["TBS", "Tablets", "गोली"], ["UNT", "Units", "यूनिट"], ["OTH", "Other", "कुछ और"]];

const cleanPlace = (v: unknown): Place => { const x = obj(v); return { name: txt(x.name, 100), addr1: txt(x.addr1, 100), addr2: txt(x.addr2, 100), place: txt(x.place, 50), pin: String(x.pin ?? "").replace(/\D/g, "").slice(0, 6), state: /^\d{2}$/.test(String(x.state ?? "")) ? String(x.state) : "" }; };
export const cleanSeller = (v: unknown): Seller => { const x = obj(v), p = cleanPlace(v); return { legal: txt(x.legal, 100), addr1: p.addr1, addr2: p.addr2, place: p.place, pin: p.pin }; };
export function cleanGov(v: unknown): Gov {
  const x = obj(v), m = obj(x.move), n = obj(x.num);
  return {
    to: cleanPlace(x.to), ship: x.ship && typeof x.ship === "object" ? cleanPlace(x.ship) : null,
    move: { mode: m.mode === "2" || m.mode === "3" ? m.mode : "1", km: String(m.km ?? "").replace(/\D/g, "").slice(0, 4), transId: caps(m.transId, 15), transName: txt(m.transName, 100), docNo: txt(m.docNo, 15).replace(/[^A-Za-z0-9/.-]/g, ""), docDay: isDay(m.docDay) ? m.docDay : "", vehicle: caps(m.vehicle, 15), big: m.big === true },
    items: (Array.isArray(x.items) ? x.items : []).slice(0, 1000).map((i) => { const y = obj(i), u = caps(y.unit, 3); return { hsn: String(y.hsn ?? "").replace(/\D/g, "").slice(0, 8), unit: UNITS.some(([k]) => k === u) ? u : "" }; }),
    num: { ewb: String(n.ewb ?? "").replace(/\D/g, "").slice(0, 12), ewbTill: isDay(n.ewbTill) ? n.ewbTill : "", irn: String(n.irn ?? "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 64), ack: String(n.ack ?? "").replace(/\D/g, "").slice(0, 20), ackAt: isDay(n.ackAt) ? n.ackAt : "", qr: String(n.qr ?? "").replace(/[^A-Za-z0-9._=+/-]/g, "").slice(0, 3000) },
  };
}
/** What the bill, the challan and the customer's link print. Null when no number has come yet. */
export function govPrint(v: unknown): GovNum | null { const n = cleanGov(v).num; return n.ewb || n.irn ? n : null; }
/** A number typed short or long is told, never quietly kept. */
export function numWrong(n: GovNum): Say | null {
  if (n.ewb && n.ewb.length !== 12) return { en: "An e-way bill number has 12 digits.", hi: "E-way bill का नंबर 12 अंकों का होता है।" };
  if (n.irn && n.irn.length !== 64) return { en: "An IRN has 64 letters and digits. Copy it whole.", hi: "IRN में 64 अक्षर और अंक होते हैं। पूरा copy करें।" };
  // A signed QR text is three parts with dots between them; more than 2900 characters does not fit in one QR code.
  if (n.qr && (n.qr.split(".").length !== 3 || n.qr.length > 2900)) return { en: "The QR text is not whole. Copy it again from the site's file, or leave it empty.", hi: "QR का text पूरा नहीं है। Site की file से दोबारा copy करें, या ख़ाली छोड़ दें।" };
  return null;
}

/* ---------------- the document, one shape for all three ---------------- */

export type GovLine = Amt & { name: string; hsn: string; qty: number; bp: number; /** the item's own unit code (migration 0158), when it has one */ unit?: string };
export type GovDoc = {
  kind: "bill" | "note" | "challan"; code: string; day: string; gstin: string; own: string; gstOn: boolean; inter: boolean; purpose?: Purpose;
  to: { name: string; gstin: string; /** place of supply */ state: string; address: string; ship: string };
  lines: GovLine[]; sum: Amt; round: number; total: number; ref?: { code: string; day: string };
  /** transport already written on the challan */ move?: { transporter: string; vehicle: string; lr: string };
};
type Own = Pick<MsSetup, "gstin" | "stateCode">;
type Sums = { lines: { taxable: number; gst: number }[]; taxable: number; igst: number; cgst: number; sgst: number; roundOff: number; total: number };
function linesOf(ls: { name: string; hsn: string; qty: number; gstBp: number; unit?: string }[], t: Sums, inter: boolean): GovLine[] {
  const half = halves(t.lines.map((x) => x.gst));
  return ls.map((l, i) => ({ name: l.name, hsn: l.hsn.replace(/\D/g, ""), qty: l.qty, bp: l.gstBp, ...(l.unit && UNITS.some(([k]) => k === l.unit) ? { unit: l.unit } : {}), taxable: t.lines[i].taxable, ...(inter ? { igst: t.lines[i].gst, cgst: 0, sgst: 0 } : { igst: 0, ...half[i] }) }));
}
const far = (state: string, own: string) => !!state && !!own && state !== own;
export function docOfBill(b: BillRow, s: Own, ref?: { code: string; day: string }): GovDoc {
  const t = billTotals(billInputOf(b), { gstOn: b.gst_on, stateCode: s.stateCode }), inter = b.gst_on && far(b.customer_state, s.stateCode);
  return { kind: b.kind === "return" ? "note" : "bill", code: b.code, day: istDate(b.created_at), gstin: s.gstin, own: s.stateCode, gstOn: b.gst_on, inter, to: { name: b.customer_name, gstin: b.customer_gstin, state: b.customer_state, address: "", ship: "" },
    lines: linesOf(b.lines ?? [], t, inter), sum: { taxable: t.taxable, igst: t.igst, cgst: t.cgst, sgst: t.sgst }, round: t.roundOff, total: t.total, ...(ref ? { ref } : {}) };
}
export function docOfPaper(p: PaperRow, s: Own): GovDoc {
  const t = paperTotals(p, s.stateCode), inter = p.gst_on && far(p.party_state, s.stateCode);
  return { kind: "challan", code: p.code, day: istDate(p.created_at), gstin: s.gstin, own: s.stateCode, gstOn: p.gst_on, inter, purpose: p.meta.purpose, to: { name: p.party_name, gstin: p.party_gstin, state: p.party_state, address: p.party_address, ship: p.ship_to },
    lines: linesOf(p.lines ?? [], t, inter), sum: { taxable: t.taxable, igst: t.igst, cgst: t.cgst, sgst: t.sgst }, round: t.roundOff, total: t.total, move: { transporter: p.meta.transporter ?? "", vehicle: p.meta.vehicle ?? "", lr: p.meta.lr ?? "" } };
}
/** The form as it opens: what was saved, else what the bill, the challan or an earlier paper of the same customer already says. */
export function startGov(d: GovDoc, saved: unknown, before?: unknown): Gov {
  const g = cleanGov(saved), old = before ? cleanGov(before).to : null, has = !!saved;
  // A customer with a GSTIN sits in that GSTIN's state; without one, in the state written on the bill, else in ours.
  const state = okGstin(d.to.gstin) ? d.to.gstin.slice(0, 2) : g.to.state || d.to.state || d.own;
  const to: Place = has ? { ...g.to, name: g.to.name || d.to.name, state } : { name: d.to.name, addr1: d.to.address || old?.addr1 || "", addr2: d.to.address ? "" : old?.addr2 ?? "", place: old?.place ?? "", pin: old?.pin ?? "", state };
  const move = has ? g.move : { ...g.move, vehicle: caps(d.move?.vehicle, 15), transName: txt(d.move?.transporter, 100), docNo: txt(d.move?.lr, 15).replace(/[^A-Za-z0-9/.-]/g, "") };
  return { ...g, to, move, ship: has ? g.ship : d.to.ship ? { name: d.to.name, addr1: txt(d.to.ship, 100), addr2: "", place: "", pin: "", state } : null, items: d.lines.map((l, i) => { const hsn = g.items[i]?.hsn || l.hsn; return { hsn, unit: g.items[i]?.unit || (service(hsn) ? "" : l.unit || "NOS") }; }) };
}

/* ---------------- what is missing ---------------- */

/** stop = cannot be put right on this page */
export type Miss = Say & { key: string; stop?: boolean };
/** HSN codes of services begin with 99. */
export const service = (hsn: string) => /^99/.test(hsn);
/** The e-way site takes only English letters, digits and a few signs. */
export const plain = (s: string, n: number) => s.replace(/[^A-Za-z0-9@#\-/,&. ]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const hasText = (s: string, min = 1) => plain(s, 200).replace(/[^A-Za-z0-9]/g, "").length >= min;
const okPin = (p: string) => /^[1-9]\d{5}$/.test(p);
const ENG: Say = { en: " in English letters", hi: " अंग्रेज़ी अक्षरों में" };

function sellerMiss(d: GovDoc, s: Seller): Miss[] {
  const out: Miss[] = [], need = (ok: boolean, key: string, en: string, hi: string) => { if (!ok) out.push({ key, en, hi }); };
  if (!okGstin(d.gstin)) out.push({ key: "own", stop: true, en: "Your GSTIN is not in the settings of Bills & accounts.", hi: "बिल और हिसाब की settings में आपका GSTIN नहीं है।" });
  need(hasText(s.legal, 3), "seller.legal", `Your name as on the GST certificate,${ENG.en}`, `GST certificate वाला आपका नाम,${ENG.hi}`);
  need(hasText(s.addr1), "seller.addr1", `Your address,${ENG.en}`, `आपका पता,${ENG.hi}`);
  need(hasText(s.place, 3), "seller.place", "Your town or city", "आपका शहर या क़स्बा"); need(okPin(s.pin), "seller.pin", "Your PIN code", "आपका PIN code");
  return out;
}
function placeMiss(p: Place, key: "to" | "ship"): Miss[] {
  const who: Say = key === "to" ? { en: "Customer's", hi: "ग्राहक का" } : { en: "Delivery place's", hi: "माल पहुँचने की जगह का" }, out: Miss[] = [];
  if (key === "to" && !hasText(p.name, 3)) out.push({ key: "to.name", en: `Customer's name,${ENG.en}`, hi: `ग्राहक का नाम,${ENG.hi}` });
  if (!hasText(p.addr1)) out.push({ key: `${key}.addr1`, en: `${who.en} address,${ENG.en}`, hi: `${who.hi} पता,${ENG.hi}` });
  if (!hasText(p.place, 3)) out.push({ key: `${key}.place`, en: `${who.en} town or city`, hi: `${who.hi} शहर या क़स्बा` });
  if (!okPin(p.pin)) out.push({ key: `${key}.pin`, en: `${who.en} PIN code`, hi: `${who.hi} PIN code` });
  if (!p.state) out.push({ key: `${key}.state`, en: `${who.en} state`, hi: `${who.hi} राज्य` });
  return out;
}
function itemMiss(d: GovDoc, g: Gov): Miss[] {
  return d.lines.flatMap((l, i): Miss[] => {
    const hsn = g.items[i]?.hsn || l.hsn, ok = service(hsn) ? /^\d{4,6}$/.test(hsn) : /^(\d{4}|\d{6}|\d{8})$/.test(hsn);
    return [...(ok ? [] : [{ key: `items.${i}.hsn`, en: `HSN code of ${l.name} (4, 6 or 8 digits)`, hi: `${l.name} का HSN code (4, 6 या 8 अंक)` }]), ...(service(hsn) || g.items[i]?.unit ? [] : [{ key: `items.${i}.unit`, en: `Unit of ${l.name}`, hi: `${l.name} की इकाई (unit)` }])];
  });
}
const tooLong = (code: string): Miss => ({ key: "code", stop: true, en: `The number ${code} is longer than 16 characters or has another sign in it. The government site takes at most 16 (letters, digits, - and /). Make the prefix shorter in Settings for the next bills.`, hi: `नंबर ${code} 16 अक्षरों से लंबा है या उसमें कोई और निशान है। सरकारी site ज़्यादा से ज़्यादा 16 लेती है (अक्षर, अंक, - और /)। अगले बिलों के लिए Settings में prefix छोटा करें।` });
/** The tax on the bill must fit the two states, or the site refuses it. */
function stateMiss(d: GovDoc, state: string): Miss[] {
  if (d.kind === "challan" || !state || !d.own || !taxOf(d.sum) || far(state, d.own) === d.inter) return [];
  return [{ key: "state", stop: true, en: d.inter ? "This bill has IGST, but the customer is in your own state." : "This bill has CGST + SGST, but the customer is in another state. Such a bill needs IGST.", hi: d.inter ? "इस बिल पर IGST लगा है, पर ग्राहक आपके ही राज्य का है।" : "इस बिल पर CGST + SGST लगा है, पर ग्राहक दूसरे राज्य का है। ऐसे बिल पर IGST लगता है।" }];
}
function moveMiss(m: Move, day: string): Miss[] {
  const out: Miss[] = [], km = Number(m.km);
  if (!(km >= 1 && km <= 4000)) out.push({ key: "move.km", en: "Distance in km (1 to 4000)", hi: "दूरी, किलोमीटर में (1 से 4000)" });
  if (m.transId && !/^[0-9A-Z]{15}$/.test(m.transId)) out.push({ key: "move.transId", en: "Transporter's GSTIN or ID has 15 letters and digits", hi: "Transporter का GSTIN या ID 15 अक्षर और अंकों का होता है" });
  if (m.mode === "1" && !m.vehicle && !m.transId) out.push({ key: "move.vehicle", en: "Vehicle number, or the transporter's GSTIN / ID", hi: "गाड़ी का नंबर, या transporter का GSTIN / ID" });
  if (m.mode !== "1" && !m.docNo) out.push({ key: "move.docNo", en: "Railway receipt or airway bill number", hi: "Railway receipt या airway bill का नंबर" });
  if (m.mode !== "1" && !m.docDay) out.push({ key: "move.docDay", en: "Its date", hi: "उसकी तारीख़" });
  if (m.docDay && m.docDay < day) out.push({ key: "move.docDay", en: "The transport paper cannot be older than the bill", hi: "Transport का काग़ज़ बिल से पुरानी तारीख़ का नहीं हो सकता" });
  return out;
}
export function ewbMissing(d: GovDoc, s: Seller, g: Gov): Miss[] {
  const out = sellerMiss(d, s), stop = (key: string, en: string, hi: string) => out.push({ key, stop: true, en, hi });
  if (!/^[A-Za-z0-9/.-]{1,16}$/.test(d.code)) out.push(tooLong(d.code));
  if (d.kind === "note") stop("kind", "An e-way bill is made from a bill or a challan, not from a credit note.", "E-way bill, बिल या चालान से बनता है, credit note से नहीं।");
  if (d.lines.every((l, i) => service(g.items[i]?.hsn || l.hsn))) stop("goods", "There are only services here, no goods to carry.", "इसमें सिर्फ़ services हैं, ले जाने वाला माल नहीं।");
  if (d.lines.length > 250) stop("many", "The site takes at most 250 items in one e-way bill.", "Site एक e-way bill में ज़्यादा से ज़्यादा 250 items लेती है।");
  return [...out, ...stateMiss(d, g.to.state), ...placeMiss(g.to, "to"), ...(g.ship ? placeMiss(g.ship, "ship") : []), ...itemMiss(d, g), ...moveMiss(g.move, d.day)];
}
export function irnMissing(d: GovDoc, s: Seller, g: Gov): Miss[] {
  const out: Miss[] = [], stop = (key: string, en: string, hi: string) => out.push({ key, stop: true, en, hi });
  if (d.kind === "challan") stop("kind", "An e-invoice is made from a bill, not from a challan.", "E-invoice बिल से बनता है, चालान से नहीं।");
  else if (!d.gstOn || !taxOf(d.sum)) stop("nogst", "There is no GST on this bill, so there is no e-invoice for it.", "इस बिल पर GST नहीं है, इसलिए इसका e-invoice नहीं बनता।");
  if (!okGstin(d.to.gstin)) stop("b2c", "The customer has no GSTIN on this bill. The e-invoice site takes only bills to customers who have one.", "इस बिल पर ग्राहक का GSTIN नहीं है। E-invoice की site सिर्फ़ GSTIN वाले ग्राहकों के बिल लेती है।");
  if (!/^[A-Za-z1-9][A-Za-z0-9/-]{0,15}$/.test(d.code)) out.push(tooLong(d.code));
  if (d.lines.length > 1000) stop("many", "The site takes at most 1000 items in one e-invoice.", "Site एक e-invoice में ज़्यादा से ज़्यादा 1000 items लेती है।");
  return [...sellerMiss(d, s), ...out, ...placeMiss(g.to, "to"), ...itemMiss(d, g)];
}

/* ---------------- the two files ---------------- */

const rs = (p: number) => Math.round(p) / 100;
const dmy = (day: string) => day.split("-").reverse().join("/");
const fileCode = (code: string) => code.replace(/[^A-Za-z0-9]+/g, "-");
export const EWB_VERSION = "1.0.0621";
/** Why goods go on a challan, in the site's own words where it has one: 4 = job work, 8 = others (then a few words of ours). */
const CHALLAN_WHY: Record<Purpose, [number, string]> = { sale: [8, "Supply, bill later"], approval: [8, "Goods on approval"], jobwork: [4, ""], returnable: [8, "Returnable goods"], other: [8, "Other"] };

export function ewbFile(d: GovDoc, s: Seller, g: Gov): { name: string; json: unknown } {
  const ch = d.kind === "challan", m = g.move, zero = ch || !taxOf(d.sum), at = g.ship ?? g.to, [sub, why] = ch ? CHALLAN_WHY[d.purpose ?? "other"] : [1, ""];
  const partA = m.mode === "1" && !m.vehicle;   // only the transporter is known: the site gives a number, the vehicle is added there
  const main = [...d.lines].map((l, i) => ({ hsn: g.items[i]?.hsn || l.hsn, v: l.taxable })).filter((x) => !service(x.hsn)).sort((a, b) => b.v - a.v)[0];
  const bill = {
    userGstin: d.gstin, supplyType: "O", subSupplyType: sub, subSupplyDesc: why, docType: ch ? "CHL" : zero ? "BIL" : "INV", docNo: d.code, docDate: dmy(d.day), transType: g.ship ? 2 : 1,
    fromGstin: d.gstin, fromTrdName: plain(s.legal, 100), fromAddr1: plain(s.addr1, 120), fromAddr2: plain(s.addr2, 120), fromPlace: plain(s.place, 50), fromPincode: Number(s.pin), fromStateCode: Number(d.gstin.slice(0, 2)), actualFromStateCode: Number(d.gstin.slice(0, 2)),
    toGstin: okGstin(d.to.gstin) ? d.to.gstin : "URP", toTrdName: plain(g.to.name, 100), toAddr1: plain(at.addr1, 120), toAddr2: plain(at.addr2, 120), toPlace: plain(at.place, 50), toPincode: Number(at.pin), toStateCode: Number(g.to.state), actualToStateCode: Number(at.state),
    totalValue: rs(d.sum.taxable), cgstValue: ch ? 0 : rs(d.sum.cgst), sgstValue: ch ? 0 : rs(d.sum.sgst), igstValue: ch ? 0 : rs(d.sum.igst), cessValue: 0, TotNonAdvolVal: 0,
    // The document's own total, to the paisa: rounding, and on a challan the tax that has no rate here.
    OthValue: rs(d.total - d.sum.taxable - (ch ? 0 : taxOf(d.sum))), totInvValue: rs(d.total),
    ...(partA ? {} : { transMode: Number(m.mode) }), transDistance: Number(m.km), transporterName: plain(m.transName, 100), transporterId: m.transId, transDocNo: m.docNo, transDocDate: m.docDay ? dmy(m.docDay) : "", vehicleNo: m.mode === "1" ? m.vehicle : "", vehicleType: partA ? "" : m.mode === "1" && m.big ? "O" : "R",
    mainHsnCode: main?.hsn ?? "",
    itemList: d.lines.map((l, i) => ({ itemNo: i + 1, productName: plain(l.name, 100) || `Item ${i + 1}`, productDesc: "", hsnCode: g.items[i]?.hsn || l.hsn, quantity: l.qty, qtyUnit: g.items[i]?.unit || "OTH", taxableAmount: rs(l.taxable),
      sgstRate: zero || d.inter ? 0 : l.bp / 200, cgstRate: zero || d.inter ? 0 : l.bp / 200, igstRate: zero || !d.inter ? 0 : l.bp / 100, cessRate: 0, cessNonAdvol: 0 })),
  };
  return { name: `eway-${fileCode(d.code)}.json`, json: { version: EWB_VERSION, billLists: [bill] } };
}

/** The transport can go in with the e-invoice, and the e-way bill is made in the same step: only for goods on a bill that go to the
 *  customer's own address. */
export const canJoinMove = (d: GovDoc, g: Gov) => d.kind === "bill" && !g.ship && !moveMiss(g.move, d.day).length && d.lines.some((l, i) => !service(g.items[i]?.hsn || l.hsn));
export function irnFile(d: GovDoc, s: Seller, g: Gov, withMove = false): { name: string; json: unknown } {
  const say = (v: string, n: number) => v.replace(/["\\]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
  const addr = (p: { addr1: string; addr2: string; place: string; pin: string }) => ({ Addr1: say(p.addr1, 100), ...(p.addr2.trim().length >= 3 ? { Addr2: say(p.addr2, 100) } : {}), Loc: say(p.place, 50), Pin: Number(p.pin) });
  const m = g.move, partA = m.mode === "1" && !m.vehicle;
  const json = [{
    Version: "1.1", TranDtls: { TaxSch: "GST", SupTyp: "B2B", RegRev: "N", EcmGstin: null, IgstOnIntra: "N" },
    DocDtls: { Typ: d.kind === "note" ? "CRN" : "INV", No: d.code.toUpperCase(), Dt: dmy(d.day) },
    SellerDtls: { Gstin: d.gstin, LglNm: say(s.legal, 100), ...addr(s), Stcd: d.gstin.slice(0, 2) },
    BuyerDtls: { Gstin: d.to.gstin, LglNm: say(g.to.name, 100), Pos: d.to.state || d.to.gstin.slice(0, 2), ...addr(g.to), Stcd: d.to.gstin.slice(0, 2) },
    ItemList: d.lines.map((l, i) => {
      const hsn = g.items[i]?.hsn || l.hsn, unit = g.items[i]?.unit;
      return { SlNo: String(i + 1), ...(say(l.name, 300).length >= 3 ? { PrdDesc: say(l.name, 300) } : {}), IsServc: service(hsn) ? "Y" : "N", HsnCd: hsn, Qty: l.qty, ...(unit ? { Unit: unit } : {}), UnitPrice: Math.round((l.taxable / l.qty) * 10) / 1000, TotAmt: rs(l.taxable), Discount: 0, AssAmt: rs(l.taxable), GstRt: l.bp / 100,
        IgstAmt: rs(l.igst), CgstAmt: rs(l.cgst), SgstAmt: rs(l.sgst), TotItemVal: rs(l.taxable + taxOf(l)) };
    }),
    // One official page takes a round-off below zero, the other does not: a round-off down is written as a discount on the whole.
    ValDtls: { AssVal: rs(d.sum.taxable), CgstVal: rs(d.sum.cgst), SgstVal: rs(d.sum.sgst), IgstVal: rs(d.sum.igst), Discount: rs(Math.max(0, -d.round)), RndOffAmt: rs(Math.max(0, d.round)), TotInvVal: rs(d.total) },
    ...(d.kind === "note" && d.ref ? { RefDtls: { PrecDocDtls: [{ InvNo: d.ref.code.toUpperCase(), InvDt: dmy(d.ref.day) }] } } : {}),
    ...(withMove && canJoinMove(d, g) ? { EwbDtls: { Distance: Number(m.km), ...(m.transId ? { TransId: m.transId } : {}), ...(m.transName.length >= 3 ? { TransName: say(m.transName, 100) } : {}), ...(m.docNo ? { TransDocNo: m.docNo } : {}), ...(m.docDay ? { TransDocDt: dmy(m.docDay) } : {}), ...(partA ? {} : { TransMode: m.mode, VehType: m.mode === "1" && m.big ? "O" : "R", ...(m.mode === "1" ? { VehNo: m.vehicle } : {}) }) } } : {}),
  }];
  return { name: `einvoice-${fileCode(d.code)}.json`, json };
}
