// "Make my Google Profile" — ₹499, made by Shubhora's team (src/lib/gbp-order.ts).
//   GET  → { stage: "none" | "pay" | "paid", code?, paidAt?, gmail?, prefill, amount, manager }
//   POST { gmail, address?, agree: true } → the account's own order at the list price (an open one is used again) → { code }; the app
//        then opens /pay/<code>. Once paid, settleRequest() sends it to Super Admin → Leads.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { cancelRequest, createRequest } from "@/lib/payments-server";
import { GBP_ORDER, SHUBHORA_GOOGLE_MANAGER, gbpNote, gmailOfNote, isEmail } from "@/lib/gbp-order";
import { gbpOrders, gbpPrefill } from "@/lib/gbp-order-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const [{ paid, open }, prefill] = await Promise.all([gbpOrders(me.id), gbpPrefill(me.id).catch(() => null)]);
  const stage = paid ? "paid" : open ? "pay" : "none";
  return NextResponse.json({
    stage, code: !paid && open ? open.code : null, paidAt: paid?.paid_at ?? null, gmail: gmailOfNote((paid ?? open)?.note),
    prefill, amount: GBP_ORDER.amount, manager: SHUBHORA_GOOGLE_MANAGER,
  });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`gbp-order:${me.id}`, 10, 60_000)) return NextResponse.json({ error: "Too many tries. Please wait a minute." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { gmail?: string; address?: string; agree?: boolean };
  const gmail = String(b.gmail ?? "").trim().toLowerCase();
  if (!isEmail(gmail)) return NextResponse.json({ error: "Type the Gmail the profile should be made on." }, { status: 400 });
  if (b.agree !== true) return NextResponse.json({ error: "Please tick that Google's verification is yours to do." }, { status: 400 });
  const { paid, open } = await gbpOrders(me.id);
  if (paid) return NextResponse.json({ already: true }, { status: 409 });
  const note = gbpNote(gmail, String(b.address ?? "").slice(0, 160));
  if (open && open.note === note) return NextResponse.json({ ok: true, code: open.code });
  if (open) await cancelRequest(open.id);
  const made = await createRequest({ ownerId: me.id, createdBy: me.id, createdRole: "self", kind: "custom", amountPaise: GBP_ORDER.amount, title: GBP_ORDER.title, note, expiresInDays: 7 });
  if (!made.ok) return NextResponse.json({ error: made.error }, { status: 400 });
  return NextResponse.json({ ok: true, code: made.request.code });
}
