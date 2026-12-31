// The printed paper (A4, black and white): proforma, order, challan, purchase order, goods received note, debit note, receipt and
// payment voucher. The same sheet for the owner's screen and the link sent to the other side. The goods' cost to us is never drawn.
import { inr, inWords } from "@/lib/jewellery";
import { batchLabel, type MsSetup } from "@/lib/mobile";
import { PURPOSES, paperDef, paperTotals, type PaperRow } from "@/lib/papers";
import { GovNumbers } from "@/components/mobile/gov-print";
import { stateName } from "@/components/mobile/receipt";
import { govPrint } from "@/lib/gst-files";

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank transfer", cheque: "Cheque", other: "Other" };
export const COPIES = ["Original for consignee", "Duplicate for transporter", "Triplicate for consigner"];

/** rates: false hides every price (many send goods without them). packing: the same goods as a packing slip. copies: a challan's three. */
export function PaperSheet({ paper: p, setup: base, shop, rates = true, packing = false, copies = 1 }: { paper: PaperRow; setup: MsSetup; shop: string; rates?: boolean; packing?: boolean; copies?: 1 | 3 }) {
  return <div className="ms-doc ms-paper mx-auto w-full bg-white text-black" style={{ maxWidth: "210mm" }}>{/* the app gives every element its pale border colour; paper needs black lines */}<style>{".ms-paper *{border-color:#000}"}</style>{Array.from({ length: copies }, (_, i) => <One key={i} p={p} base={base} shop={shop} rates={rates && !packing} packing={packing} label={copies > 1 ? COPIES[i] : ""} last={i === copies - 1} />)}</div>;
}

function One({ p, base, shop, rates, packing, label, last }: { p: PaperRow; base: MsSetup; shop: string; rates: boolean; packing: boolean; label: string; last: boolean }) {
  const branch = p.store ? base.stores.find((s) => s.id === p.store) : undefined;
  const s = branch ? { ...base, address: branch.address || base.address, phone: branch.phone || base.phone } : base;
  const def = paperDef(p.kind), m = p.meta ?? {}, name = (base.shopName || shop) + (branch ? ` — ${branch.name}` : ""), grn = p.kind === "grn", gst = p.gst_on && rates && !grn && !def.money;
  const c = "border border-black px-1.5 py-1", r = `${c} whitespace-nowrap text-right`;
  const row = (k: string, v?: string) => (v ? <p>{k}: <b>{v}</b></p> : null);
  const party = <>
    <p className="opacity-70">{p.kind === "receipt" ? "Received from" : p.kind === "voucher" ? "Paid to" : def.side === "supplier" ? "Supplier" : p.kind === "challan" ? "Consignee (goods to)" : "Customer"}</p>
    <p className="font-bold">{p.party_name || p.party_phone || "—"}</p>
    {p.party_address && <p className="whitespace-pre-line">{p.party_address}</p>}
    {p.party_name && p.party_phone && <p>Mobile: {p.party_phone}</p>}
    {p.party_gstin && <p>GSTIN: {p.party_gstin}</p>}
  </>;
  const t = def.money ? null : paperTotals(p, s.stateCode), pos = p.party_state || s.stateCode;
  const back = p.kind === "challan" && p.lines.some((l) => (l.back ?? 0) > 0);
  const sign = (who: string) => <div><p className="mt-10 border-t border-black pt-0.5">{who}</p></div>;
  return (
    <article style={{ padding: "8mm", fontSize: 12, lineHeight: 1.4, fontFamily: "Arial, sans-serif", ...(last ? {} : { breakAfter: "page" }) }}>
      {label && <p className="text-right italic">{label}</p>}
      <header className="border border-black">
        <p className="border-b border-black py-1 text-center font-bold uppercase tracking-wide" style={{ fontSize: 14 }}>{packing ? "Packing Slip" : def.title}</p>
        <div className="grid grid-cols-2">
          <div className="border-r border-black p-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own logo, any host; must print */}
            {s.logo && <img src={s.logo} alt="" style={{ maxHeight: "16mm", maxWidth: "40mm", objectFit: "contain", display: "block", marginBottom: 3 }} />}
            <h2 className="font-bold leading-tight" style={{ fontSize: 17 }}>{name}</h2>
            {s.address && <p className="whitespace-pre-line">{s.address}</p>}
            {s.phone && <p>Phone: {s.phone}</p>}
            {p.gst_on && s.gstin && <p><b>GSTIN: {s.gstin}</b></p>}
          </div>
          <div className="p-2">
            {row("No", p.code)}{row("Date", day(p.created_at))}
            {p.kind === "challan" && row("Reason", PURPOSES.find((x) => x.key === m.purpose)?.print)}
            {gst && def.side === "customer" && pos && row("Place of supply", stateName(pos))}
            {row(p.kind === "proforma" ? "Valid till" : "Deliver by", m.day ? day(m.day) : "")}
            {row("Your order no", [m.their_no, m.their_date ? day(m.their_date) : ""].filter(Boolean).join(", "))}
            {!def.money && row("Reference", m.about)}
            {row("Vehicle", m.vehicle)}{row("Transporter", m.transporter)}{row("LR / docket no", m.lr)}
          </div>
        </div>
        <div className={`border-t border-black ${p.ship_to ? "grid grid-cols-2" : ""}`}>
          <div className="p-2">{party}</div>
          {p.ship_to && <div className="border-l border-black p-2"><p className="opacity-70">Ship to</p><p className="whitespace-pre-line">{p.ship_to}</p></div>}
        </div>
      </header>
      {p.status === "cancelled" && <p className="mt-2 border-2 border-black py-0.5 text-center font-bold">CANCELLED</p>}
      {p.kind === "challan" && !packing && <GovNumbers num={govPrint(m.gov)} />}

      {def.money ? (
        <section className="mt-3 space-y-2 border border-black p-3" style={{ fontSize: 13 }}>
          <p>Amount: <b style={{ fontSize: 20 }}>{inr(p.total_paise, p.total_paise % 100 !== 0)}</b></p>
          <p>In words: <i>{inWords(p.total_paise)}</i></p>
          <p>{p.kind === "receipt" ? "Received by" : "Paid by"}: <b>{MODE[m.mode ?? "cash"]}</b>{m.ref ? ` · Ref: ${m.ref}` : ""}</p>
          {m.about && <p>For: <b>{m.about}</b></p>}
          {m.mode === "cheque" && p.kind === "receipt" && <p className="opacity-70">Subject to the cheque being cleared.</p>}
        </section>
      ) : t && <>
        <table className="mt-2 w-full border-collapse">
          <thead><tr>
            <th className={`${c} text-left`} style={{ width: 24 }}>#</th><th className={`${c} text-left`}>Item</th>{(gst || p.kind === "challan") && <th className={`${c} text-left`}>HSN</th>}
            {grn ? <><th className={r}>Ordered</th><th className={r}>Came</th><th className={r}>Short</th><th className={r}>Broken</th></> : <th className={r}>Qty</th>}
            {back && <th className={r}>Came back</th>}
            {rates && !grn && <th className={r}>Rate</th>}{gst && <><th className={r}>Taxable</th><th className={r}>GST</th></>}{rates && !grn && <th className={r}>Amount</th>}
          </tr></thead>
          <tbody>{p.lines.map((l, i) => (
            <tr key={i} className="align-top">
              <td className={c}>{i + 1}</td>
              <td className={c}>{l.name}{l.imei && <span className="block opacity-80">IMEI {l.imei}</span>}{batchLabel(l) && <span className="block opacity-80">{batchLabel(l)}</span>}{rates && !grn && l.discount > 0 && <span className="block opacity-80">Discount − {inr(l.discount)}</span>}</td>
              {(gst || p.kind === "challan") && <td className={c}>{l.hsn || "—"}</td>}
              {grn ? <><td className={r}>{l.ordered ?? "—"}</td><td className={r}>{l.qty}</td><td className={r}>{l.ordered === undefined ? "—" : Math.max(0, l.ordered - l.qty)}</td><td className={r}>{l.broken || "—"}</td></> : <td className={r}>{l.qty}</td>}
              {back && <td className={r}>{l.back || "—"}</td>}
              {rates && !grn && <td className={r}>{inr(l.price, l.price % 100 !== 0)}</td>}
              {gst && <><td className={r}>{inr(t.lines[i]?.taxable ?? 0, true)}</td><td className={r}>{inr(t.lines[i]?.gst ?? 0, true)}<span className="block opacity-70">{l.gstBp / 100}%</span></td></>}
              {rates && !grn && <td className={`${r} font-semibold`}>{inr(Math.max(0, l.qty * l.price - Math.max(0, l.discount)), (l.qty * l.price - l.discount) % 100 !== 0)}</td>}
            </tr>))}</tbody>
        </table>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div>
            <p>Total pieces: <b>{t.qty}</b></p>
            {rates && !grn && <p><span className="opacity-70">In words:</span> <i>{inWords(t.total)}</i></p>}
            {gst && <p className="opacity-70" style={{ fontSize: 11 }}>Rates include GST; the tax is shown from inside the price.</p>}
          </div>
          {rates && !grn && <div className="border border-black p-2 print:break-inside-avoid">
            {t.billDiscount > 0 && <p className="flex justify-between"><span>Discount</span><span>− {inr(t.billDiscount)}</span></p>}
            {gst && <><p className="flex justify-between"><span>Taxable value</span><span>{inr(t.taxable, true)}</span></p>
              {t.igst > 0 ? <p className="flex justify-between"><span>IGST</span><span>{inr(t.igst, true)}</span></p> : <><p className="flex justify-between"><span>CGST</span><span>{inr(t.cgst, true)}</span></p><p className="flex justify-between"><span>SGST</span><span>{inr(t.sgst, true)}</span></p></>}</>}
            {t.roundOff !== 0 && <p className="flex justify-between"><span>Round off</span><span>{t.roundOff > 0 ? "+ " : "− "}{inr(Math.abs(t.roundOff), true)}</span></p>}
            <p className="mt-1 flex justify-between border-t-2 border-black pt-1 font-bold" style={{ fontSize: 15 }}><span>{p.kind === "challan" ? "Value of goods" : "Total"}</span><span>{inr(t.total)}</span></p>
          </div>}
        </div>
      </>}
      {p.notes && <p className="mt-2">Note: {p.notes}</p>}
      {(m.terms || (p.kind === "proforma" && s.terms)) && <div className="mt-2"><p className="font-bold">Terms</p><p className="whitespace-pre-line opacity-80">{m.terms || s.terms}</p></div>}
      {p.kind === "proforma" && <p className="mt-2 font-semibold">This is a proforma invoice, not a tax invoice.{s.upi ? ` To pay by UPI: ${s.upi}` : ""}</p>}
      {p.kind === "challan" && <p className="mt-2 font-semibold">This is a delivery challan, not a tax invoice.</p>}
      <div className="mt-3 grid grid-cols-2 gap-10 print:break-inside-avoid">
        {p.kind === "challan" || packing ? sign("Goods received in good order: name, sign, date") : p.kind === "voucher" ? sign("Receiver's signature") : grn ? sign("Checked by") : <div />}
        <div className="text-right"><p>For <b>{name}</b></p>{sign("Authorised signatory")}</div>
      </div>
      <p className="mt-3 text-center opacity-60" style={{ fontSize: 9 }}>Made with Shubhora · shubhora.com</p>
    </article>
  );
}
