"use client";
// "Who is this mobile?" under the mobile box of a new bill or order: once a full mobile is typed, the shop's own records are
// asked (GET /api/jewellery/customer) and the name, the last bill and the money still due show here. `onFound` lets the screen
// fill its empty boxes. Nothing is saved by it.
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/poster-client";
import { inr } from "@/lib/jewellery";
import { lookupPhone, type CustomerSeen } from "@/lib/jewellery-customer";

export function CustomerLookup({ phone, q, hi, onFound }: { phone: string; /** the workspace query ("as=…" or "") */ q: string; hi: boolean; onFound: (c: CustomerSeen) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const full = lookupPhone(phone);
  const [seen, setSeen] = useState<{ phone: string; c: CustomerSeen | null } | null>(null);
  const found = useRef(onFound);
  useEffect(() => { found.current = onFound; });
  useEffect(() => {
    if (!full) return;
    let live = true;
    // A short wait, so a number still being typed (or corrected) is asked once.
    const t = setTimeout(async () => {
      const p = new URLSearchParams(q); p.set("phone", full);
      const r = await api<{ customer: CustomerSeen | null }>(`/api/jewellery/customer?${p}`, { fresh: true });
      if (!live || !r.ok) return;
      setSeen({ phone: full, c: r.data.customer ?? null });
      if (r.data.customer) found.current(r.data.customer);
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [full, q]);
  const c = seen && seen.phone === full ? seen.c : null;
  if (!full || !seen || seen.phone !== full) return null;
  if (!c) return <p className="text-[11px] text-muted">{T("New customer: this mobile is not in your bills yet.", "नया ग्राहक: यह मोबाइल अभी आपके बिलों में नहीं है।")}</p>;
  const parts = [
    c.bills ? T(`${c.bills} ${c.bills === 1 ? "bill" : "bills"}`, `${c.bills} बिल`) : "",
    c.lastBill ? T(`last ${c.lastBill.code} on ${c.lastBill.day} (${inr(c.lastBill.paise)})`, `पिछला ${c.lastBill.code}, ${c.lastBill.day} (${inr(c.lastBill.paise)})`) : "",
    c.gstin ? `GSTIN ${c.gstin}${c.state ? ` (${T("state", "state")} ${c.state})` : ""}` : "",
    c.ordersOpen ? T(`${c.ordersOpen} open ${c.ordersOpen === 1 ? "order" : "orders"}: ${c.orderCodes.join(", ")}`, `${c.ordersOpen} ऑर्डर चालू: ${c.orderCodes.join(", ")}`) : "",
    c.schemesActive ? T(`gold scheme running: ${c.schemesActive}`, `गोल्ड स्कीम चालू: ${c.schemesActive}`) : "",
    c.girviOpen ? T(`girvi open: ${c.girviOpen}`, `गिरवी चालू: ${c.girviOpen}`) : "",
  ].filter(Boolean);
  return (
    <div className="space-y-0.5 text-[11px]">
      <p className="text-muted"><b className="text-ink">{T("Old customer", "पुराना ग्राहक")}{c.name ? `: ${c.name}` : ""}</b>{parts.length ? ` · ${parts.join(" · ")}` : ""}</p>
      {c.due.paise > 0 && <p className="font-semibold text-danger">{T(`Udhaar still due: ${inr(c.due.paise)} on ${c.due.count} ${c.due.count === 1 ? "bill" : "bills"} (${c.due.codes.join(", ")}${c.due.count > c.due.codes.length ? "…" : ""})`, `पुराना उधार बाकी: ${inr(c.due.paise)}, ${c.due.count} बिल पर (${c.due.codes.join(", ")}${c.due.count > c.due.codes.length ? "…" : ""})`)}</p>}
    </div>
  );
}
