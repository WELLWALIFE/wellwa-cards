// E-way bill straight from a bill — the pure part (owner, 29 Dec 2026). The JSON of the e-way bill itself is the one of the bulk file
// (lib/gst-files.ts, ewbFile); here are the rules around it: when one is needed, how long it is good for, the bodies of the three calls
// (make, change the vehicle, cancel) and how the two government systems' answers are read. Sending is in lib/gst-provider.ts
// (einvProvider) and lib/einvoice-server.ts. Tested in einvoice.test.mjs.
//
// Read on the official pages, 28–29 Dec 2026: CGST rule 138 (₹50,000, validity by distance), docs.ewaybillgst.gov.in (API 1.03),
// einv-apisandbox.nic.in (e-way bill by IRN, eiewb 1.03).
import { ewbFile, ewbMissing, service, type Gov, type GovDoc, type GovNum, type Miss, type Seller } from "@/lib/gst-files";
import type { Say } from "@/lib/gst";

/* ---------------- the rule ---------------- */

/** Goods worth more than this (the bill's total, tax in) need an e-way bill on the road (paise). */
export const EWB_LIMIT = 50_000_00;
export const EWB_RULE: Say = {
  en: "Goods worth more than ₹50,000 on one bill (tax included) need an e-way bill before they travel. Below that it is up to you; some states set another limit for goods that stay inside the state — ask your CA.",
  hi: "एक बिल पर ₹50,000 से ज़्यादा का माल (tax मिलाकर) रास्ते पर जाने से पहले e-way bill माँगता है। उससे कम पर आपकी मर्ज़ी; कुछ राज्यों में राज्य के अंदर के माल की सीमा अलग है — CA से पूछें।",
};
/** A regular vehicle gets one day for every 200 km begun; an over-dimensional load one day for every 20 km (rule 138(10)). */
export const ewbDays = (km: number, big: boolean) => Math.max(1, Math.ceil(Math.max(0, km) / (big ? 20 : 200)));
/** An e-way bill may be cancelled within this many hours of being made, and only if the goods have not been checked on the way. */
export const EWB_CANCEL_HOURS = 24;
/** The site's own reasons for cancelling: code, English, Hindi. */
export const EWB_CANCEL_REASONS: [string, string, string][] = [["1", "Duplicate", "दो बार बन गया"], ["2", "Order cancelled", "Order रद्द हुआ"], ["3", "Data entry mistake", "भरने में ग़लती"], ["4", "Others", "कुछ और"]];
/** Why the vehicle is changed: code, English, Hindi. "First time" = the number was not known when the bill was made (part A only). */
export const VEHICLE_REASONS: [string, string, string][] = [["1", "Breakdown", "गाड़ी ख़राब हुई"], ["2", "Transhipment", "दूसरी गाड़ी में माल बदला"], ["3", "Others", "कुछ और"], ["4", "First time", "पहली बार (नंबर अब पता चला)"]];

/** Does this bill need an e-way bill? value = what the rule looks at. */
export function ewbNeeded(d: GovDoc, g: Gov): { needed: boolean; goods: boolean; value: number; say: Say } {
  const goods = d.kind !== "note" && d.lines.some((l, i) => !service(g.items[i]?.hsn || l.hsn)), value = d.total;
  if (!goods) return { needed: false, goods, value, say: { en: "No goods travel on this bill, so no e-way bill is needed.", hi: "इस बिल पर कोई माल रास्ते पर नहीं जाता, इसलिए e-way bill की ज़रूरत नहीं।" } };
  if (value > EWB_LIMIT) return { needed: true, goods, value, say: { en: `Above ₹50,000: an e-way bill is needed before the goods travel.`, hi: `₹50,000 से ऊपर: माल जाने से पहले e-way bill ज़रूरी है।` } };
  return { needed: false, goods, value, say: { en: "₹50,000 or below: an e-way bill is not a must. You may still make one.", hi: "₹50,000 या उससे कम: e-way bill ज़रूरी नहीं। चाहें तो फिर भी बना सकते हैं।" } };
}

/* ---------------- before sending ---------------- */

export function ewbChecks(d: GovDoc, s: Seller, g: Gov, num?: Pick<GovNum, "ewb"> | null): Miss[] {
  const out = ewbMissing(d, s, g);
  if (num?.ewb) out.unshift({ key: "has", stop: true, en: "This bill already has an e-way bill. Cancel it first if it is wrong, or change its vehicle.", hi: "इस बिल का e-way bill पहले से बना है। ग़लत हो तो पहले उसे रद्द करें, या उसकी गाड़ी बदलें।" });
  if (d.kind === "challan") out.push({ key: "challan", stop: true, en: "A challan's e-way bill is made by file: this page sends only bills.", hi: "चालान का e-way bill file से बनता है: यहाँ से सिर्फ़ बिल भेजे जाते हैं।" });
  return out;
}

/** The body of "generate e-way bill" on the e-way bill system: the one object of the bulk file. */
export function ewbPayload(d: GovDoc, s: Seller, g: Gov): Record<string, unknown> {
  return ((ewbFile(d, s, g).json as { billLists: Record<string, unknown>[] }).billLists)[0];
}
const dmy = (day: string) => day.split("-").reverse().join("/");
const say = (v: string, n: number) => v.replace(/["\\]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
/** The body of "generate e-way bill by IRN" on the e-invoice system: the transport only, the goods are known from the IRN. */
export function ewbByIrnPayload(irn: string, g: Gov): Record<string, unknown> {
  const m = g.move, partA = m.mode === "1" && !m.vehicle;
  return { Irn: irn, Distance: Number(m.km), ...(m.transId ? { TransId: m.transId } : {}), ...(m.transName.length >= 3 ? { TransName: say(m.transName, 100) } : {}), ...(m.docNo ? { TransDocNo: m.docNo } : {}), ...(m.docDay ? { TransDocDt: dmy(m.docDay) } : {}),
    ...(partA ? {} : { TransMode: m.mode, VehType: m.mode === "1" && m.big ? "O" : "R", ...(m.mode === "1" ? { VehNo: m.vehicle } : {}) }) };
}

export type VehicleChange = { vehicle: string; fromPlace: string; fromState: string; reason: string; remark: string; mode: "1" | "2" | "3" | "4"; docNo: string; docDay: string; big: boolean };
export const cleanVehicle = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
/** What the change still needs, in plain words. */
export function vehicleMissing(x: VehicleChange): Miss[] {
  const out: Miss[] = [];
  if (x.mode === "1" && !/^[A-Z]{2}[0-9A-Z]{3,13}$/.test(x.vehicle)) out.push({ key: "vehicle", en: "Vehicle number (as on the RC, e.g. RJ14AB1234)", hi: "गाड़ी का नंबर (RC जैसा, जैसे RJ14AB1234)" });
  if (x.mode !== "1" && !x.docNo) out.push({ key: "docNo", en: "Railway receipt / airway bill / bill of lading number", hi: "Railway receipt / airway bill / bill of lading का नंबर" });
  if (!x.fromPlace.trim()) out.push({ key: "fromPlace", en: "The place the goods leave from now", hi: "माल अब जहाँ से चलेगा, वह जगह" });
  if (!/^\d{2}$/.test(x.fromState)) out.push({ key: "fromState", en: "Its state", hi: "उसका राज्य" });
  if (!VEHICLE_REASONS.some(([c]) => c === x.reason)) out.push({ key: "reason", en: "Why the vehicle changes", hi: "गाड़ी क्यों बदल रही है" });
  if (x.reason === "3" && !x.remark.trim()) out.push({ key: "remark", en: "A few words on why", hi: "क्यों, दो शब्दों में" });
  return out;
}
/** The body of "update vehicle" (VEHEWB). */
export function vehiclePayload(ewbNo: string, x: VehicleChange): Record<string, unknown> {
  return { ewbNo: Number(ewbNo), vehicleNo: x.mode === "1" ? x.vehicle : "", fromPlace: say(x.fromPlace, 50), fromState: Number(x.fromState), reasonCode: x.reason, reasonRem: say(x.remark, 50) || VEHICLE_REASONS.find(([c]) => c === x.reason)?.[1] || "Others",
    transDocNo: x.mode === "1" ? "" : say(x.docNo, 15), transDocDate: x.mode === "1" || !x.docDay ? "" : dmy(x.docDay), transMode: x.mode, vehicleType: x.mode === "1" && x.big ? "O" : "R" };
}
export const okEwbCancelReason = (v: unknown) => EWB_CANCEL_REASONS.some(([c]) => c === v);
/** The body of "cancel e-way bill" (CANEWB; the same on both systems). */
export const cancelEwbPayload = (ewbNo: string, reason: string, remark: string) => ({ ewbNo: Number(ewbNo), cancelRsnCode: Number(reason), cancelRmrk: say(remark, 50) || "Cancelled" });

/* ---------------- the systems' answers ---------------- */

export type EwbBack = { ewbNo: string; ewbDt: string; validUpto: string; alert: string };
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
/** "29/12/2026 10:30:00 AM", "2026-12-29 10:30:00" or "30/12/2026 11:59:00 PM" (India time) → ISO; "" when unreadable. */
export function ewbTime(v: unknown): string {
  const s = str(v); if (!s) return "";
  let m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+05:30`).toISOString();
  m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?(AM|PM))?)?/i.exec(s);
  if (!m) return "";
  let h = Number(m[4] ?? 0); if (m[7]?.toUpperCase() === "PM" && h < 12) h += 12; if (m[7]?.toUpperCase() === "AM" && h === 12) h = 0;
  const d = new Date(`${m[3]}-${m[2]}-${m[1]}T${String(h).padStart(2, "0")}:${m[5] ?? "00"}:${m[6] ?? "00"}+05:30`);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}
/** From the e-way bill system (ewayBillNo, ewayBillDate, validUpto) or the e-invoice system (EwbNo, EwbDt, EwbValidTill). null = no number. */
export function readEwbBack(raw: unknown): EwbBack | null {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}, ewbNo = str(o.ewayBillNo ?? o.EwbNo ?? o.ewbNo).replace(/\D/g, "");
  if (ewbNo.length !== 12) return null;
  return { ewbNo, ewbDt: ewbTime(o.ewayBillDate ?? o.EwbDt), validUpto: ewbTime(o.validUpto ?? o.EwbValidTill), alert: str(o.alert ?? o.Remarks).slice(0, 300) };
}
/** After a vehicle change the system gives the new "valid upto" (vehUpdDate, validUpto). */
export const readVehicleBack = (raw: unknown): { at: string; validUpto: string } => { const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}; return { at: ewbTime(o.vehUpdDate) || new Date().toISOString(), validUpto: ewbTime(o.validUpto) }; };

const istDayOf = (iso: string) => (iso ? new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10) : "");
/** The numbers the bill prints (ms_bills.gov.num), from the answer. */
export const numOfEwb = (b: EwbBack, had: GovNum): GovNum => ({ ...had, ewb: b.ewbNo, ewbTill: istDayOf(b.validUpto) });
export const numWithoutEwb = (had: GovNum): GovNum => ({ ...had, ewb: "", ewbTill: "" });

/** Is it still good for the road? */
export const ewbValid = (validUpto: string, now = Date.now()) => { const t = Date.parse(validUpto); return !Number.isNaN(t) && t > now; };
export function mayCancelEwb(ewbDt: string, now = Date.now()): { ok: boolean; until: string; left: Say } {
  const at = Date.parse(ewbDt), until = Number.isNaN(at) ? now : at + EWB_CANCEL_HOURS * 3600_000, ms = until - now, h = Math.floor(ms / 3600_000), m = Math.max(0, Math.floor((ms % 3600_000) / 60_000));
  const ok = !Number.isNaN(at) && ms > 0;
  return { ok, until: new Date(until).toISOString(), left: ok ? { en: `${h} h ${m} min left to cancel`, hi: `रद्द करने के लिए ${h} घंटे ${m} मिनट बाक़ी` } : { en: "The 24 hours to cancel are over. The receiver may still reject it on the e-way bill site within 72 hours.", hi: "रद्द करने के 24 घंटे बीत गए। पाने वाला 72 घंटे के अंदर e-way bill site पर इसे reject कर सकता है।" } };
}
