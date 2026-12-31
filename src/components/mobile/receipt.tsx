// The printable mobile-shop bill: a 58 / 80 mm thermal slip or an A5 / A4 sheet (Settings → paper). The same component draws the
// shop's copy and the customer's link (/mb). Cost and profit are never drawn.
import { inr, inWords } from "@/lib/jewellery";
import { qtyText, batchLabel, billInputOf, billTitle, billTotals, lineAmounts, pointsEarned, validUpi, type BillRow, type MsSetup } from "@/lib/mobile";
import { tOf } from "@/lib/langs";
import { GovNumbers } from "@/components/mobile/gov-print";
import { UpiQr } from "@/components/mobile/upi-qr";
import type { GovNum } from "@/lib/gst-files";
import { paperWidth } from "@/lib/print-page";

const day = (d: string) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank", cheque: "Cheque", other: "Other" };

// A bill kept on the phone without internet has no bill number yet (number 0): it is not a tax invoice until the number comes, so
// the paper says so in both languages (the customer may read either). An estimate carries no number rule and keeps its own title.
const PROVISIONAL = "Provisional slip, bill number follows · कच्ची पर्ची, बिल नंबर बाद में आएगा";
const titleOf = (b: BillRow) => (b.number === 0 && b.kind !== "estimate" ? PROVISIONAL : billTitle(b));

const payWord = (p: { mode: string; ref: string }, ret: boolean) => /^Razorpay /.test(p.ref) ? "Paid online (Razorpay)" : ret ? `Given back · ${MODE[p.mode] ?? p.mode}` : /^Return /.test(p.ref) ? `Goods returned (${p.ref.slice(7)})` : /^Exchange /.test(p.ref) ? `Old phone taken (${p.ref.slice(9)})` : /^Points /.test(p.ref) ? `Points used (${p.ref.slice(7)})` : /^TDS /.test(p.ref) ? `TDS kept back (${p.ref.slice(4)})` : /^EMI/.test(p.ref) ? p.ref : `${MODE[p.mode] ?? p.mode}${p.ref ? ` (${p.ref})` : ""}`;

/** gov: the e-way bill / e-invoice numbers received for this bill, when there are any (lib/gst-files.ts). */
/** `lang`: the customer's language (src/lib/langs.ts) for the fixed words (Item, Total, Balance due, Thank you…); unset = English, as before. */
export function Receipt({ bill, setup: base, shop, qr = true, gov = null, lang }: { bill: BillRow; setup: MsSetup; shop: string; qr?: boolean; gov?: GovNum | null; lang?: string }) {
  // A bill made in a branch prints that branch's name, address and phone.
  const branch = bill.store ? base.stores.find((s) => s.id === bill.store) : undefined;
  const setup: MsSetup = branch ? { ...base, shopName: `${base.shopName || shop} — ${branch.name}`, address: branch.address || base.address, phone: branch.phone || base.phone } : base;
  // The owner's chosen design, on a sheet only: a 58 / 80 mm roll has no room for it.
  if (setup.billStyle !== "classic" && (setup.paper === "a5" || setup.paper === "a4")) return <Sheet bill={bill} setup={setup} shop={shop} qr={qr} look={setup.billStyle} gov={gov} lang={lang} />;
  return <Slip bill={bill} setup={setup} shop={shop} qr={qr} gov={gov} lang={lang} />;
}

function Slip({ bill, setup, shop, qr, gov, lang }: { bill: BillRow; setup: MsSetup; shop: string; qr: boolean; gov: GovNum | null; lang?: string }) {
  const t = billTotals(billInputOf(bill), { gstOn: bill.gst_on, stateCode: setup.stateCode }), w = tOf(lang), own = !!lang && lang !== "en";
  const slip = setup.paper === "58" || setup.paper === "80";
  // On the screen the paper's real width (a desktop window shows a true-size preview, in the middle); on paper the page's own width
  // (lib/print-page.ts printCss sets it), so a 210 mm sheet never spills onto a second page.
  const width = paperWidth(setup.paper);
  const est = bill.kind === "estimate", ret = bill.kind === "return";
  // "3 pcs" only when everything is counted in pieces: 1.5 kg and 2 boxes do not add up to "3.5 pcs".
  const pcs = (bill.lines ?? []).some((l) => l.unit) ? `${(bill.lines ?? []).length} ${(bill.lines ?? []).length === 1 ? "item" : "items"}` : `${t.qty} pcs`;
  return (
    <article className="ms-doc mx-auto bg-white text-black" style={{ width, maxWidth: "100%", padding: slip ? "3mm" : "8mm", fontSize: slip ? (setup.paper === "58" ? 10 : 11) : 12, fontFamily: "Arial, sans-serif" }}>
      <header className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own logo, any host; must print */}
        {setup.logo && <img src={setup.logo} alt="" style={{ maxHeight: slip ? "12mm" : "18mm", maxWidth: "45%", objectFit: "contain", background: "#fff", borderRadius: 2, display: "block", margin: "0 auto 2px" }} />}
        <h1 style={{ fontSize: slip ? 15 : 20 }} className="font-bold leading-tight">{setup.shopName || shop}</h1>
        {setup.address && <p className="whitespace-pre-line">{setup.address}</p>}
        <p>{[setup.phone && `Ph: ${setup.phone}`, bill.gst_on && setup.gstin && `GSTIN: ${setup.gstin}`].filter(Boolean).join(" · ")}</p>
        <p className="mt-1 border-y border-dashed border-black py-0.5 font-bold uppercase">{titleOf(bill)}</p>
      </header>
      <div className="mt-1 flex justify-between gap-2"><span><b>{bill.code}</b></span><span>{day(bill.created_at)}</span></div>
      {(bill.customer_name || bill.customer_phone) && <p>{[bill.customer_name, bill.customer_phone, bill.customer_gstin && `GSTIN ${bill.customer_gstin}`].filter(Boolean).join(" · ")}</p>}
      {bill.status === "cancelled" && <p className="border border-black text-center font-bold">CANCELLED</p>}
      <GovNumbers num={gov} small={slip} />
      <table className="mt-1 w-full border-collapse">
        <thead><tr className="border-y border-black text-left"><th className="py-0.5">{w.item}</th><th className="pl-2 text-right">{w.qty}</th><th className="pl-2 text-right">{w.rate}</th><th className="pl-2 text-right">{own ? w.amount : "Amt"}</th></tr></thead>
        <tbody>
          {(bill.lines ?? []).map((l, i) => (
            <tr key={i} className="border-b border-dashed border-neutral-400 align-top">
              <td className="py-0.5 pr-1">{l.name}{bill.gst_on && l.hsn ? <span className="opacity-70"> · HSN {l.hsn}</span> : null}
                {l.imei && <span className="block">IMEI {l.imei}</span>}
                {batchLabel(l) && <span className="block">{batchLabel(l)}</span>}
                {l.warrantyMonths > 0 && <span className="block opacity-80">Warranty {l.warrantyMonths} months</span>}
                {l.discount > 0 && <span className="block opacity-80">Disc − {inr(l.discount)}</span>}</td>
              <td className="whitespace-nowrap pl-2 text-right">{qtyText(l.qty, l.unit)}</td><td className="whitespace-nowrap pl-2 text-right">{inr(l.price)}</td><td className="whitespace-nowrap pl-2 text-right font-semibold">{inr(lineAmounts(l, false).net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-1 space-y-0.5 print:break-inside-avoid">
        {t.billDiscount > 0 && <p className="flex justify-between"><span>{w.discount}</span><span>− {inr(t.billDiscount)}</span></p>}
        {bill.gst_on && <>
          <p className="flex justify-between"><span>Taxable</span><span>{inr(t.taxable, true)}</span></p>
          {t.igst > 0 ? <p className="flex justify-between"><span>IGST</span><span>{inr(t.igst, true)}</span></p> : <><p className="flex justify-between"><span>CGST</span><span>{inr(t.cgst, true)}</span></p><p className="flex justify-between"><span>SGST</span><span>{inr(t.sgst, true)}</span></p></>}
        </>}
        <p className="flex justify-between border-y border-black py-0.5 font-bold" style={{ fontSize: slip ? 13 : 15 }}><span>{est ? (own ? `${w.estimate} ${w.total}` : "Estimate total") : ret ? (own ? w.returnWord : "Returned") : w.total} ({pcs})</span><span>{inr(t.total)}</span></p>
        {!est && (bill.payments ?? []).map((p, i) => <p key={i} className="flex justify-between"><span>{payWord(p, ret)}</span><span>{inr(p.paise)}</span></p>)}
        {!est && !ret && t.balance > 0 && <p className="flex justify-between font-bold"><span>{w.balanceDue}</span><span>{inr(t.balance)}</span></p>}
      </div>
      {!slip && <p className="mt-1 italic">{inWords(t.total)}</p>}
      {bill.gst_on && <p className="mt-1 opacity-70">Prices include GST.</p>}
      {bill.notes && <p className="mt-1">Note: {bill.notes}</p>}
      {qr && !est && !ret && bill.status !== "cancelled" && t.balance > 0 && validUpi(setup.upi) ? <div className="mt-2"><UpiQr upi={setup.upi} name={setup.shopName || shop} paise={t.balance} note={bill.code} size={slip ? 110 : 130} /></div>
        : setup.upi && !est && !ret && <p className="mt-1">UPI: {setup.upi}</p>}
      {setup.points.on && bill.kind === "sale" && bill.status !== "cancelled" && pointsEarned(bill.total_paise, setup.points) > 0 && <p className="mt-1">⭐ Points earned: {pointsEarned(bill.total_paise, setup.points)}</p>}
      {setup.terms && <p className="mt-1 whitespace-pre-line opacity-80">{setup.terms}</p>}
      <p className="mt-2 text-center">{w.thankYou} 🙏</p>
      <p className="text-center opacity-60" style={{ fontSize: 9 }}>Made with Shubhora · shubhora.com</p>
    </article>
  );
}

/** GST state codes (first two digits of a GSTIN), for "Place of supply" on a tax invoice. */
export const STATES: Record<string, string> = {
  "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
  "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh",
  "23": "Madhya Pradesh", "24": "Gujarat", "26": "Dadra & Nagar Haveli and Daman & Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman & Nicobar", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh",
};
export const stateName = (c: string) => (STATES[c] ? `${STATES[c]} (${c})` : c);

/** The three sheet designs (A5 / A4 and the customer's link). The same facts in each, drawn differently:
 *  "tax" = a full ruled grid, black and white; "modern" = a dark band on top, light rows; "letter" = a letterhead, name in the middle.
 *  With GST on, every one carries what a tax invoice needs: both GSTINs, place of supply, HSN, the taxable value and tax of each
 *  line, a rate-wise tax table, the total in words and the signature line. */
function Sheet({ bill, setup, shop, qr, look, gov, lang }: { bill: BillRow; setup: MsSetup; shop: string; qr: boolean; look: "tax" | "modern" | "letter"; gov: GovNum | null; lang?: string }) {
  const t = billTotals(billInputOf(bill), { gstOn: bill.gst_on, stateCode: setup.stateCode }), w = tOf(lang), own = !!lang && lang !== "en";
  const gst = bill.gst_on, est = bill.kind === "estimate", ret = bill.kind === "return";
  const pcs = (bill.lines ?? []).some((l) => l.unit) ? `${(bill.lines ?? []).length} ${(bill.lines ?? []).length === 1 ? "item" : "items"}` : `${t.qty} pcs`;
  const title = titleOf(bill);
  const name = setup.shopName || shop;
  const pos = bill.customer_state || setup.stateCode;
  const grid = look === "tax";
  const ink = look === "modern" ? "#1f2a44" : "#000";
  const exact = { WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" } as const;
  const c = grid ? "border border-black px-1.5 py-1" : "px-1.5 py-1.5";
  const th = `${c} text-left font-bold`;
  const headStyle = look === "modern" ? { background: ink, color: "#fff", ...exact } : look === "letter" ? { background: "#eeeeee", ...exact } : undefined;
  const rowLine = grid ? "" : "border-b border-neutral-300";
  // Tax by rate (and HSN), as the tax table under the items.
  const byRate = new Map<string, { hsn: string; bp: number; taxable: number; gst: number }>();
  if (gst) (bill.lines ?? []).forEach((l, i) => {
    const k = `${l.hsn}|${l.gstBp}`; const x = byRate.get(k) ?? { hsn: l.hsn, bp: l.gstBp, taxable: 0, gst: 0 };
    x.taxable += t.lines[i]?.taxable ?? 0; x.gst += t.lines[i]?.gst ?? 0; byRate.set(k, x);
  });
  const inter = t.igst > 0;
  // The business's logo above its name, in each of the three sheet designs (a white plate, so it also reads on the dark header).
  // eslint-disable-next-line @next/next/no-img-element -- the owner's own logo, any host; must print
  const logo = setup.logo ? <img src={setup.logo} alt="" style={{ maxHeight: "16mm", maxWidth: "40mm", objectFit: "contain", background: "#fff", borderRadius: 2, padding: 1, display: look === "letter" ? "inline-block" : "block", marginBottom: 3 }} /> : null;
  const seller = <>
    {setup.address && <p className="whitespace-pre-line">{setup.address}</p>}
    {setup.phone && <p>Phone: {setup.phone}</p>}
    {gst && setup.gstin && <p><b>GSTIN: {setup.gstin}</b>{setup.stateCode ? ` · State: ${stateName(setup.stateCode)}` : ""}</p>}
  </>;
  const meta = <>
    <p>{est ? "Estimate" : ret ? "Note" : gst && bill.number !== 0 ? "Invoice" : "Bill"} no: <b>{bill.code}</b></p>
    <p>{w.date}: <b>{day(bill.created_at)}</b></p>
    {gst && pos && <p>Place of supply: <b>{stateName(pos)}</b></p>}
  </>;
  const buyer = (bill.customer_name || bill.customer_phone || bill.customer_gstin) ? <>
    <p className="font-bold">{ret ? "Returned by" : "Bill to"}</p>
    {bill.customer_name && <p>{bill.customer_name}</p>}
    {bill.customer_phone && <p>Mobile: {bill.customer_phone}</p>}
    {bill.customer_gstin && <p>GSTIN: {bill.customer_gstin}</p>}
  </> : null;
  return (
    <article className="ms-doc mx-auto bg-white text-black" style={{ width: paperWidth(setup.paper), maxWidth: "100%", padding: "8mm", fontSize: 12, lineHeight: 1.35, fontFamily: "Arial, sans-serif" }}>
      {look === "tax" && (
        <header className="border border-black">
          <p className="border-b border-black py-1 text-center font-bold uppercase tracking-wide">{title}</p>
          <div className="grid grid-cols-2">
            <div className="border-r border-black p-2">{logo}<h1 className="font-bold leading-tight" style={{ fontSize: 17 }}>{name}</h1>{seller}</div>
            <div className="p-2">{meta}</div>
          </div>
          {buyer && <div className="border-t border-black p-2">{buyer}</div>}
        </header>
      )}
      {look === "modern" && (
        <header>
          <div className="flex items-center justify-between gap-3 px-3 py-3" style={{ background: ink, color: "#fff", ...exact }}>
            {logo}<h1 className="font-bold leading-tight" style={{ fontSize: 20 }}>{name}</h1>
            <p className="shrink-0 font-bold uppercase tracking-widest" style={{ fontSize: 13 }}>{title}</p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3"><div>{seller}</div><div className="text-right">{meta}</div></div>
          {buyer && <div className="mt-2 border-l-4 py-1 pl-2" style={{ borderColor: ink }}>{buyer}</div>}
        </header>
      )}
      {look === "letter" && (
        <header>
          <div className="text-center">
            {logo}<h1 className="font-bold leading-tight" style={{ fontSize: 24, fontFamily: "Georgia, 'Times New Roman', serif" }}>{name}</h1>
            {seller}
          </div>
          <p className="mt-2 border-y-2 border-black py-1 text-center font-bold uppercase" style={{ letterSpacing: "0.25em" }}>{title}</p>
          <div className="mt-2 grid grid-cols-2 gap-3"><div>{buyer}</div><div className="text-right">{meta}</div></div>
        </header>
      )}
      {bill.status === "cancelled" && <p className="mt-2 border-2 border-black py-0.5 text-center font-bold">CANCELLED</p>}
      <GovNumbers num={gov} />

      <table className="mt-2 w-full border-collapse">
        <thead><tr style={headStyle} className={grid ? "" : look === "letter" ? "border-y border-black" : ""}>
          <th className={th} style={{ width: 22 }}>#</th><th className={th}>{w.item}</th>
          {gst && <th className={th}>HSN</th>}
          <th className={`${th} text-right`}>{w.qty}</th><th className={`${th} text-right`}>{w.rate}</th>
          {gst && <><th className={`${th} text-right`}>Taxable</th><th className={`${th} text-right`}>GST</th></>}
          <th className={`${th} text-right`}>{w.amount}</th>
        </tr></thead>
        <tbody>
          {(bill.lines ?? []).map((l, i) => (
            <tr key={i} className={`align-top ${rowLine}`}>
              <td className={c}>{i + 1}</td>
              <td className={c}>{l.name}
                {l.imei && <span className="block opacity-80">IMEI {l.imei}</span>}
                {batchLabel(l) && <span className="block opacity-80">{batchLabel(l)}</span>}
                {l.warrantyMonths > 0 && <span className="block opacity-80">Warranty {l.warrantyMonths} months</span>}
                {l.discount > 0 && <span className="block opacity-80">Discount − {inr(l.discount)}</span>}</td>
              {gst && <td className={c}>{l.hsn || "—"}</td>}
              <td className={`${c} whitespace-nowrap text-right`}>{qtyText(l.qty, l.unit)}</td>
              <td className={`${c} whitespace-nowrap text-right`}>{inr(l.price)}</td>
              {gst && <><td className={`${c} whitespace-nowrap text-right`}>{inr(t.lines[i]?.taxable ?? 0, true)}</td>
                <td className={`${c} whitespace-nowrap text-right`}>{inr(t.lines[i]?.gst ?? 0, true)}<span className="block opacity-70">{l.gstBp / 100}%</span></td></>}
              <td className={`${c} whitespace-nowrap text-right font-semibold`}>{inr(lineAmounts(l, false).net)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 grid grid-cols-2 gap-3 print:break-inside-avoid">
        <div className="space-y-1">
          <p><span className="opacity-70">Amount in words:</span> <i>{inWords(t.total)}</i></p>
          {!est && (bill.payments ?? []).length > 0 && <div>
            <p className="font-bold">{ret ? "Given back" : "Received"}</p>
            {(bill.payments ?? []).map((p, i) => <p key={i} className="flex justify-between gap-2"><span>{payWord(p, ret)}</span><span>{inr(p.paise)}</span></p>)}
          </div>}
          {bill.notes && <p>Note: {bill.notes}</p>}
        </div>
        <div className={grid ? "border border-black p-2" : ""}>
          {t.billDiscount > 0 && <p className="flex justify-between"><span>{w.discount}</span><span>− {inr(t.billDiscount)}</span></p>}
          {gst && <>
            <p className="flex justify-between"><span>Taxable value</span><span>{inr(t.taxable, true)}</span></p>
            {inter ? <p className="flex justify-between"><span>IGST</span><span>{inr(t.igst, true)}</span></p>
              : <><p className="flex justify-between"><span>CGST</span><span>{inr(t.cgst, true)}</span></p><p className="flex justify-between"><span>SGST</span><span>{inr(t.sgst, true)}</span></p></>}
            {t.roundOff !== 0 && <p className="flex justify-between"><span>Round off</span><span>{t.roundOff > 0 ? "+ " : "− "}{inr(Math.abs(t.roundOff), true)}</span></p>}
          </>}
          <p className="mt-1 flex justify-between px-2 py-1.5 font-bold" style={look === "modern" ? { background: ink, color: "#fff", fontSize: 15, ...exact } : { borderTop: "2px solid #000", borderBottom: "2px solid #000", fontSize: 15 }}>
            <span>{est ? (own ? `${w.estimate} ${w.total}` : "Estimate total") : ret ? (own ? w.returnWord : "Returned") : w.total} ({pcs})</span><span>{inr(t.total)}</span></p>
          {!est && !ret && t.balance > 0 && <p className="mt-1 flex justify-between font-bold"><span>{w.balanceDue}</span><span>{inr(t.balance)}</span></p>}
        </div>
      </div>

      {gst && byRate.size > 0 && (
        <table className="mt-2 w-full border-collapse" style={{ fontSize: 11 }}>
          <thead><tr style={look === "modern" ? { background: "#e8ebf2", ...exact } : undefined} className={grid ? "" : "border-y border-black"}>
            <th className={th}>HSN</th><th className={`${th} text-right`}>GST rate</th><th className={`${th} text-right`}>Taxable value</th>
            {inter ? <th className={`${th} text-right`}>IGST</th> : <><th className={`${th} text-right`}>CGST</th><th className={`${th} text-right`}>SGST</th></>}
            <th className={`${th} text-right`}>Total tax</th>
          </tr></thead>
          <tbody>{[...byRate.values()].map((x, i) => { const half = Math.floor(x.gst / 2); return (
            <tr key={i} className={rowLine}>
              <td className={c}>{x.hsn || "—"}</td><td className={`${c} text-right`}>{x.bp / 100}%</td><td className={`${c} text-right`}>{inr(x.taxable, true)}</td>
              {inter ? <td className={`${c} text-right`}>{inr(x.gst, true)}</td> : <><td className={`${c} text-right`}>{inr(half, true)}</td><td className={`${c} text-right`}>{inr(x.gst - half, true)}</td></>}
              <td className={`${c} text-right`}>{inr(x.gst, true)}</td>
            </tr>); })}</tbody>
        </table>
      )}
      {gst && <p className="mt-1 opacity-70" style={{ fontSize: 11 }}>Rates include GST; the tax is shown from inside the price.</p>}

      <div className="mt-3 grid grid-cols-2 items-end gap-3 print:break-inside-avoid">
        <div>
          {qr && !est && !ret && bill.status !== "cancelled" && t.balance > 0 && validUpi(setup.upi) ? <UpiQr upi={setup.upi} name={name} paise={t.balance} note={bill.code} size={120} />
            : setup.upi && !est && !ret && <p>UPI: {setup.upi}</p>}
          {setup.points.on && bill.kind === "sale" && bill.status !== "cancelled" && pointsEarned(bill.total_paise, setup.points) > 0 && <p className="mt-1">⭐ Points earned: {pointsEarned(bill.total_paise, setup.points)}</p>}
        </div>
        {!est && <div className="text-right"><p>For <b>{name}</b></p><p className="mt-10 border-t border-black pt-0.5">Authorised signatory</p></div>}
      </div>
      {setup.terms && <div className="mt-2"><p className="font-bold">Terms</p><p className="whitespace-pre-line opacity-80">{setup.terms}</p></div>}
      <p className="mt-3 text-center">{w.thankYou} 🙏</p>
      <p className="text-center opacity-60" style={{ fontSize: 9 }}>Made with Shubhora · shubhora.com</p>
    </article>
  );
}
