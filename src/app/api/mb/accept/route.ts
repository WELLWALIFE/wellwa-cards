// The customer's estimate link → "I accept": POST { id, t, name } → { url } — the estimate becomes a bill (as the shop's own "Make the bill"
// does), the shop is told, and the customer lands on the bill, where they can pay (UPI QR, or online with the shop's Razorpay).
// Public; the token in the link is the key. Asked twice, it answers with the same bill.
// The acceptance is signed (29 Dec 2026, lib/estimate-sign.ts): the name typed, the time, the IP and the browser are kept on the
// estimate (ms_bills.accepted, migration 0153) and the same line stands in the notes of the bill. Without the name: 400.
import { NextResponse } from "next/server";
import { clientIp, clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService } from "@/lib/poster-server";
import { BILL_COLS, buyerState, type BillRow } from "@/lib/mobile";
import { billLink, createBill, msSetup, shopOpen, trueLines } from "@/lib/mobile-server";
import { acceptedBy, acceptedLine, signerName } from "@/lib/estimate-sign";
import { notify } from "@/lib/notify";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (rateLimited(clientKey(request, "mb-accept"), 6, 10 * 60_000)) return NextResponse.json({ error: "Please try again in a few minutes." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { id?: unknown; t?: unknown; name?: unknown };
  const id = String(b.id ?? ""), t = String(b.t ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{16,40}$/i.test(t)) return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
  const est = (await restAsService<BillRow[]>(`ms_bills?id=eq.${id}&token=eq.${t}&kind=eq.estimate&select=${BILL_COLS}&limit=1`)).data?.[0];
  if (!est) return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
  const o = est.owner_id, mark = `est-${est.id}`;
  const had = (await restAsService<BillRow[]>(`ms_bills?owner_id=eq.${o}&client_id=eq.${mark}&select=${BILL_COLS}&limit=1`)).data?.[0];
  if (had) return NextResponse.json({ url: billLink(had) });
  if (est.status !== "open") return NextResponse.json({ error: "This estimate is closed. Please message the shop." }, { status: 409 });
  const name = signerName(b.name);
  if (!name) return NextResponse.json({ error: "Please type your name under \"I accept\".", code: "name" }, { status: 400 });
  if (!(await shopOpen(o))) return NextResponse.json({ error: "Please message the shop to confirm." }, { status: 409 });
  const setup = await msSetup(o).catch(() => null);
  if (!setup) return NextResponse.json({ error: "Could not confirm just now. Please try again." }, { status: 503 });
  const tl = await trueLines(o, est.lines ?? [], "sale", setup.stores.length ? est.store || "" : null);
  // A phone with an IMEI has to be picked by the shop itself.
  if ("error" in tl) return NextResponse.json({ error: "The shop has to check its stock for this. Please message the shop to confirm." }, { status: 409 });
  const signed = acceptedBy(name, clientIp(request), request.headers.get("user-agent"));
  const scope = { ownerId: o, role: "owner" as const, userId: o, token: "" };
  const sale = await createBill(scope, setup, "sale", { customer_name: est.customer_name, customer_phone: est.customer_phone, customer_gstin: est.customer_gstin, customer_state: buyerState(est.customer_gstin, est.customer_state),
    lines: tl.lines, payments: [], discount_paise: est.discount_paise, notes: [est.notes, acceptedLine(signed)].filter(Boolean).join(" · ").slice(0, 400), due_date: null, client_id: mark, store: est.store || "", created_by: null, created_by_name: `Customer (accepted online: ${name})`.slice(0, 60) });
  if (!sale) return NextResponse.json({ error: "Could not confirm just now. Please try again." }, { status: 500 });
  const closed = { status: "converted", updated_at: new Date().toISOString() };
  const r = await restAsService(`ms_bills?id=eq.${est.id}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...closed, accepted: signed }) });
  // Migration 0153 not run yet: the estimate is still closed, the signature stands in the bill's notes.
  if (!r.ok && /accepted|PGRST204|42703/.test(r.text)) await restAsService(`ms_bills?id=eq.${est.id}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(closed) });
  await notify(o, "new_lead", { title: `✅ Estimate accepted: ${est.customer_name || est.customer_phone || est.code}`, body: `${est.code} → bill ${sale.code} · ₹${Math.round(sale.total_paise / 100).toLocaleString("en-IN")}. ${name} accepted it on the link.`, path: `/poster/mobile/bill/${sale.id}`, ref: `accept:${est.id}`, channels: ["push"] }).catch(() => undefined);
  return NextResponse.json({ url: billLink(sale) });
}
