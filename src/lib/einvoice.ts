// E-invoice straight from a bill — the pure part (owner, 29 Dec 2026). An e-invoice is a bill registered with the government's Invoice
// Registration Portal (IRP): the portal answers with an IRN (a 64-character number), an acknowledgement and a signed QR code that the
// bill must carry. The JSON itself (schema 1.1) is the same one the bulk-upload file holds, so it is made in lib/gst-files.ts (irnFile);
// here are the rules around it: who must make one, what is checked before sending, how the portal's answer is read, and until when an
// IRN may be cancelled. Sending is in lib/gst-provider.ts (einvProvider) and lib/einvoice-server.ts. Tested in einvoice.test.mjs.
//
// Read on the official pages, 28–29 Dec 2026: einvoice1.gst.gov.in (schema 1.1, FAQ), einv-apisandbox.nic.in (API 1.03 / auth 1.04),
// CGST rule 48(4) and notification 10/2023-Central Tax (the ₹5 crore limit from 1 Aug 2023).
import { canJoinMove, irnFile, irnMissing, type Gov, type GovDoc, type GovNum, type Miss, type Seller } from "@/lib/gst-files";
import { taxOf, type Say } from "@/lib/gst";

/* ---------------- the rule ---------------- */

/** Aggregate turnover above this in any year since 2017-18 = e-invoice is a must (paise). */
export const EINV_LIMIT = 5_00_00_000_00;
export const EINV_RULE: Say = {
  en: "An e-invoice is a must for a business whose yearly sale was above ₹5 crore in any year since 2017-18, for every bill to a customer with a GSTIN. A smaller business may also make them, after enabling itself once on einvoice1.gst.gov.in.",
  hi: "जिस कारोबार की सालाना बिक्री 2017-18 से किसी भी साल ₹5 करोड़ से ऊपर रही, उसे GSTIN वाले हर ग्राहक के बिल का e-invoice बनाना ज़रूरी है। छोटा कारोबार भी बना सकता है, einvoice1.gst.gov.in पर एक बार ख़ुद को enable करके।",
};
/** An IRN may be cancelled on the portal within this many hours of its acknowledgement; after that only a credit note undoes the bill. */
export const IRN_CANCEL_HOURS = 24;
/** The portal's own reasons for a cancellation: code, English, Hindi. */
export const IRN_CANCEL_REASONS: [string, string, string][] = [["1", "Duplicate", "दो बार बन गया"], ["2", "Data entry mistake", "भरने में ग़लती"], ["3", "Order cancelled", "Order रद्द हुआ"], ["4", "Others", "कुछ और"]];

/* ---------------- before sending ---------------- */

/** Everything that must be right before the JSON goes to the portal, in plain words: what the file needs (lib/gst-files.ts), and what the
 *  portal checks on top. stop = cannot be put right on the page. */
export function irnChecks(d: GovDoc, s: Seller, g: Gov, num?: Pick<GovNum, "irn"> | null): Miss[] {
  const out = irnMissing(d, s, g);
  if (num?.irn) out.unshift({ key: "has", stop: true, en: "This bill already has an IRN. Cancel it first if it is wrong.", hi: "इस बिल का IRN पहले से बना है। ग़लत हो तो पहले उसे रद्द करें।" });
  if (d.kind === "bill" && d.to.gstin && d.to.gstin === d.gstin) out.push({ key: "self", stop: true, en: "The customer's GSTIN is your own.", hi: "ग्राहक का GSTIN आपका अपना ही है।" });
  if (d.total <= 0) out.push({ key: "zero", stop: true, en: "The bill's total is zero.", hi: "बिल का जोड़ शून्य है।" });
  return out;
}
/** Exactly one of each key, stops first: the list the page shows. */
export const sayMissing = (list: Miss[], hi: boolean) => list.map((m) => (hi ? m.hi : m.en));

/** The body of the "generate IRN" call: the one object of the bulk file. withMove adds the transport, and the portal then makes the
 *  e-way bill in the same step (only where lib/gst-files.ts allows it). */
export function irnPayload(d: GovDoc, s: Seller, g: Gov, withMove = false): Record<string, unknown> {
  return (irnFile(d, s, g, withMove && canJoinMove(d, g)).json as Record<string, unknown>[])[0];
}

/** The portal's own arithmetic, worked out again here before sending (its tolerance is ±1 rupee on each; ours is to the paisa).
 *  Empty = the totals agree. */
export function sumsWrong(p: Record<string, unknown>): string[] {
  const v = p.ValDtls as Record<string, number>, items = (p.ItemList as Record<string, number>[]) ?? [], out: string[] = [];
  const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol + 1e-9, r2 = (n: number) => Math.round(n * 100) / 100;
  const sum = (k: string) => r2(items.reduce((a, i) => a + (Number(i[k]) || 0), 0));
  if (!near(sum("AssAmt"), v.AssVal)) out.push(`AssVal ${v.AssVal} ≠ items ${sum("AssAmt")}`);
  for (const [k, vk] of [["IgstAmt", "IgstVal"], ["CgstAmt", "CgstVal"], ["SgstAmt", "SgstVal"]] as const) if (!near(sum(k), v[vk])) out.push(`${vk} ${v[vk]} ≠ items ${sum(k)}`);
  const total = r2(v.AssVal + v.CgstVal + v.SgstVal + v.IgstVal - (v.Discount ?? 0) + (v.RndOffAmt ?? 0));
  if (!near(total, v.TotInvVal)) out.push(`TotInvVal ${v.TotInvVal} ≠ ${total}`);
  for (const i of items) {
    if (!near(r2(i.UnitPrice * i.Qty), i.TotAmt, 1)) out.push(`${i.SlNo}: TotAmt ${i.TotAmt} ≠ ${r2(i.UnitPrice * i.Qty)}`);
    if (!near(r2(i.AssAmt + i.IgstAmt + i.CgstAmt + i.SgstAmt), i.TotItemVal)) out.push(`${i.SlNo}: TotItemVal ${i.TotItemVal}`);
    if (!near(r2((i.AssAmt * i.GstRt) / 100), r2(i.IgstAmt + i.CgstAmt + i.SgstAmt), 1)) out.push(`${i.SlNo}: GST ${r2(i.IgstAmt + i.CgstAmt + i.SgstAmt)} ≠ ${i.GstRt}% of ${i.AssAmt}`);
  }
  return out;
}

/* ---------------- the portal's answer ---------------- */

/** What the portal gives back for a new IRN. Times are ISO (the portal writes India time without a zone). */
export type IrnBack = { irn: string; ackNo: string; ackDt: string; qr: string; signed: string; ewbNo: string; ewbDt: string; ewbValidTill: string };
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
/** "2026-12-29 10:30:00" or "29/12/2026 10:30:00 AM" (both are seen) in India time → ISO. "" when it cannot be read. */
export function nicTime(v: unknown): string {
  const s = str(v); if (!s) return "";
  let m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+05:30`).toISOString();
  m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?(AM|PM))?)?/i.exec(s);
  if (!m) return "";
  let h = Number(m[4] ?? 0); if (m[7]?.toUpperCase() === "PM" && h < 12) h += 12; if (m[7]?.toUpperCase() === "AM" && h === 12) h = 0;
  const d = new Date(`${m[3]}-${m[2]}-${m[1]}T${String(h).padStart(2, "0")}:${m[5] ?? "00"}:${m[6] ?? "00"}+05:30`);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}
/** null = this is not an answer with an IRN in it. */
export function readIrnBack(raw: unknown): IrnBack | null {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}, irn = str(o.Irn).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(irn)) return null;
  return { irn, ackNo: str(o.AckNo).replace(/\D/g, ""), ackDt: nicTime(o.AckDt), qr: str(o.SignedQRCode), signed: str(o.SignedInvoice), ewbNo: str(o.EwbNo).replace(/\D/g, ""), ewbDt: nicTime(o.EwbDt), ewbValidTill: nicTime(o.EwbValidTill) };
}
/** An ISO moment as the India day YYYY-MM-DD. */
export const istDayOf = (iso: string) => (iso ? new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10) : "");
/** The numbers the bill prints (ms_bills.gov.num), from the answer. */
export function numOfIrn(b: IrnBack, had: GovNum): GovNum {
  return { ...had, irn: b.irn, ack: b.ackNo, ackAt: istDayOf(b.ackDt), qr: b.qr.length <= 3000 ? b.qr : "", ...(b.ewbNo ? { ewb: b.ewbNo, ewbTill: istDayOf(b.ewbValidTill) } : {}) };
}
/** The same bill without its e-invoice (after a cancellation); the e-way bill number stays unless it was cancelled too. */
export const numWithoutIrn = (had: GovNum, ewbToo: boolean): GovNum => ({ ...had, irn: "", ack: "", ackAt: "", qr: "", ...(ewbToo ? { ewb: "", ewbTill: "" } : {}) });

/* ---------------- cancelling ---------------- */

/** May this IRN still be cancelled? until = the last moment (ISO). */
export function mayCancelIrn(ackDt: string, now = Date.now()): { ok: boolean; until: string; left: Say } {
  const at = Date.parse(ackDt), until = Number.isNaN(at) ? now : at + IRN_CANCEL_HOURS * 3600_000, ms = until - now, h = Math.floor(ms / 3600_000), m = Math.max(0, Math.floor((ms % 3600_000) / 60_000));
  const ok = !Number.isNaN(at) && ms > 0;
  return { ok, until: new Date(until).toISOString(), left: ok ? { en: `${h} h ${m} min left to cancel`, hi: `रद्द करने के लिए ${h} घंटे ${m} मिनट बाक़ी` } : { en: "The 24 hours to cancel are over. To undo this bill, make a credit note.", hi: "रद्द करने के 24 घंटे बीत गए। इस बिल को पलटना हो तो credit note बनाएँ।" } };
}
export const okCancelReason = (v: unknown) => IRN_CANCEL_REASONS.some(([c]) => c === v);
/** The body of the "cancel IRN" call. */
export const cancelIrnPayload = (irn: string, reason: string, remark: string) => ({ Irn: irn, CnlRsn: reason, CnlRem: remark.replace(/["\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || "Cancelled" });

/** Is a plain bill (not a credit note) the kind of bill that gets an e-invoice at all? For the button on the bill page. */
export const einvFits = (d: Pick<GovDoc, "kind" | "gstOn" | "sum"> & { to: { gstin: string } }) => d.kind !== "challan" && d.gstOn && taxOf(d.sum) > 0 && /^[0-9]{2}[0-9A-Z]{13}$/.test(d.to.gstin);
