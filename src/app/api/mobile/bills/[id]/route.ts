// One bill: GET it; PATCH to take a payment, cancel (with a reason — its stock comes back), send on WhatsApp, or turn an estimate
// into a bill, or ask the customer for a review (only when the counter taps it). A bill is never deleted.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { cleanPayment, paidAlready, paidBefore } from "@/lib/jewellery";
import { BILL_COLS, billTotals, buyerState, returnLines, returnedQty, type BillRow } from "@/lib/mobile";
import { askForReview, prefsOf } from "@/lib/customer-send";
import { advanceOnBill, billCancelled, openAdvances, receiptOf } from "@/lib/papers-server";
import { advanceLeft } from "@/lib/papers";
import { notSavedNow, stopLocked } from "@/lib/books-lock-server";
import { putOldPhoneBack, takeOldPhone } from "@/lib/mobile-exchange";
import { closedMonths } from "@/lib/gst-filing-server";
import { notePayment } from "@/lib/payment-note";
import { billNumbers } from "@/lib/gst-server";
import { istDate } from "@/lib/jewellery-reports";
import { billById, billLink, createBill, hideBillCost, moveStock, msCtx, msDenied, msHas, sendBill, sendReminders, shopOf, trueLines, withTotals } from "@/lib/mobile-server";

type Ctx = { params: Promise<{ id: string }> };
const returnsOf = async (ownerId: string, billId: string) => (await restAsService<BillRow[]>(`ms_bills?owner_id=eq.${ownerId}&kind=eq.return&ref_bill_id=eq.${billId}&status=neq.cancelled&select=${BILL_COLS}&limit=100`)).data ?? [];

export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  const bill = await billById(c.scope.ownerId, id);
  if (!bill || (!msHas(c.access, "reports") && bill.created_by !== c.scope.userId)) return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  const returns = bill.kind === "sale" ? await returnsOf(c.scope.ownerId, bill.id) : [];
  const from = bill.ref_bill_id ? await billById(c.scope.ownerId, bill.ref_bill_id) : null;
  // "After the bill, the next thing" (launch plan F3): may this bill ask for a review, and which customer in Customers is it.
  const ten = String(bill.customer_phone ?? "").replace(/\D/g, "").slice(-10);
  const sold = bill.kind === "sale" && bill.status !== "cancelled" && ten.length === 10;
  const [prefs, lead] = sold ? await Promise.all([
    prefsOf(c.scope.ownerId).catch(() => null),
    restAsService<{ id: string }[]>(`leads?owner_id=eq.${c.scope.ownerId}&phone=ilike.*${ten}&select=id&order=created_at.desc&limit=1`).then((r) => (Array.isArray(r.data) ? r.data[0]?.id ?? null : null)).catch(() => null),
  ]) : [null, null];
  // Money this customer gave in advance that is on no bill yet.
  const advance = bill.kind === "sale" && bill.status === "open" && bill.customer_phone ? (await openAdvances(c.scope.ownerId, bill.customer_phone)).reduce((a, p) => a + advanceLeft(p), 0) : 0;
  // The e-way bill / e-invoice numbers written back for this bill (/poster/mobile/gst/file).
  const gov = bill.kind === "estimate" ? null : await billNumbers(c.scope.ownerId, bill.id);
  return NextResponse.json({ gov, advance, review: !!prefs?.review_ask, lead, returned: returnedQty(bill, returns), returns: returns.map((r) => ({ id: r.id, code: r.code, total_paise: r.total_paise })), from: from ? { id: from.id, code: from.code } : null,
    bill: hideBillCost(bill, c.access), setup: c.setup, access: c.access, shop: await shopOf(c.scope.ownerId, c.setup), link: billLink(bill) });
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { id } = await params;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c;
  const bill = await billById(scope.ownerId, id);
  if (!bill || (!msHas(access, "reports") && bill.created_by !== scope.userId)) return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  const save = async (patch: Partial<BillRow>) => {
    const next = { ...bill, ...patch } as BillRow;
    // A saved bill keeps the tax choice it was made with.
    const r = await restAsService<BillRow[]>(`ms_bills?id=eq.${bill.id}&owner_id=eq.${scope.ownerId}&select=${BILL_COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, ...withTotals(next, bill.gst_on, setup.stateCode), updated_at: new Date().toISOString() }) });
    return Array.isArray(r.data) ? r.data[0] ?? null : null;
  };
  const out = (x: BillRow | null) => (x ? NextResponse.json({ bill: hideBillCost(x, access) }) : NextResponse.json({ error: "Could not save." }, { status: 500 }));
  switch (b.action) {
    case "pay": {
      if (bill.kind !== "sale" || bill.status === "cancelled") return NextResponse.json({ error: "Payments go on an open bill." }, { status: 400 });
      const p = cleanPayment(b.payment);
      if (!p) return NextResponse.json({ error: "Type the amount." }, { status: 400 });
      const was = paidBefore(bill.payments, p), said = was && was.paise !== p.paise ? paidAlready(was.paise) : null;
      if (was) return said ? NextResponse.json({ error: said.en, hi: said.hi }, { status: 409 }) : out(bill);
      if (p.paise > bill.balance_paise) return NextResponse.json({ error: `Only ₹${Math.round(bill.balance_paise / 100).toLocaleString("en-IN")} is due.` }, { status: 400 });
      const at = new Date().toISOString(), paid = await save({ payments: [...(bill.payments ?? []), { ...p, at }] });
      // Payment sound (lib/payment-note.ts): the owner's phones hear of money a staff login took; the owner's own tap only writes it down.
      if (paid) await notePayment({ ownerId: scope.ownerId, source: "bill_counter", paise: p.paise, payer: bill.customer_name || bill.customer_phone, ref: `bill:${bill.id}:${p.key || at}`, mode: p.mode, href: `/poster/mobile/bill/${bill.id}`, byName: access.name, at, push: scope.userId !== scope.ownerId, note: bill.code });
      return out(paid);
    }
    case "cancel": {
      if (!msHas(access, "cancel")) return msDenied("cancel bills");
      if (bill.status === "cancelled") return NextResponse.json({ error: "Already cancelled." }, { status: 400 });
      if (bill.kind === "return") return NextResponse.json({ error: "A return is not cancelled. If it was a mistake, make a new bill for those items." }, { status: 400 });
      if (bill.kind === "sale" && (await returnsOf(scope.ownerId, bill.id)).length) return NextResponse.json({ error: "Items of this bill were already returned, so it cannot be cancelled. Return the rest instead." }, { status: 400 });
      const reason = String(b.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
      if (!reason) return NextResponse.json({ error: "Write why it is cancelled." }, { status: 400 });
      if (bill.kind === "sale") {
        // Its month's GSTR-1 is filed: this bill is in it. Goods that come back go into the return of the month they come back in.
        const closed = await closedMonths(scope.ownerId);
        if (!closed) return NextResponse.json({ error: "Could not save. Try again.", hi: "Save नहीं हुआ। दोबारा कोशिश करें।" }, { status: 502 });
        const jobOf = async () => (await restAsService<{ id: string; payments: BillRow["payments"] | null }[]>(`ms_jobs?owner_id=eq.${scope.ownerId}&bill_id=eq.${bill.id}&select=id,payments&limit=1`)).data?.[0];
        if (closed.gstr1.includes(istDate(bill.created_at).slice(0, 7))) {
          const job = await jobOf();
          return NextResponse.json(job ? { error: "GSTR-1 of that month is filed, so this bill can no longer be cancelled. Ask your CA how to put it right.", hi: "उस महीने की GSTR-1 भरी जा चुकी है, इसलिए यह बिल अब रद्द नहीं हो सकता। इसे कैसे ठीक करें, अपने CA से पूछें।" }
            : { error: "GSTR-1 of that month is filed, so this bill can no longer be cancelled. Use “Return items” instead: it goes into this month's GSTR-1.", hi: "उस महीने की GSTR-1 भरी जा चुकी है, इसलिए यह बिल अब रद्द नहीं हो सकता। इसकी जगह “सामान वापसी” करें: वह इस महीने की GSTR-1 में जाएगी।" }, { status: 409 });
        }
        // Its month is locked in the books (docs/ca-books.md), or that of money on it that came before it (a line of the bank): goods that
        // come back count in the month they come back in. An advance stays in the books without the bill, on its receipt or its repair job.
        const day = istDate(bill.created_at), early = (bill.payments ?? []).filter((p) => p.at && istDate(p.at) < day && !/^Advance /.test(p.ref ?? "")), job = early.length ? await jobOf() : undefined;
        const at = [{ day }, ...early.filter((p) => !job?.payments?.some((q) => q.at === p.at && q.mode === p.mode)).map((p) => ({ day: istDate(p.at) }))], stop = await stopLocked(scope.ownerId, at);
        if (stop) return stop.status === 409 && !(await jobOf()) ? (await stopLocked(scope.ownerId, at, { en: "Use “Return items” instead: it counts in this month.", hi: "इसकी जगह “सामान वापसी” करें: वह इस महीने में गिनी जाएगी।" })) ?? stop : stop;
      }
      // An old phone taken in exchange on it goes back to the customer: out of stock, its purchase cancelled (lib/mobile-exchange.ts).
      const old = await takeOldPhone(scope.ownerId, bill, access.name);
      if (old.k === "busy") return notSavedNow();
      if (old.k === "stop") return NextResponse.json({ error: old.say.en, hi: old.say.hi }, { status: 409 });
      const next = await save({ status: "cancelled", cancel_reason: `${reason} — ${access.name}` });
      if (!next && old.k === "taken") await putOldPhoneBack(scope.ownerId, old);
      // Made from challans: they open again and their goods stay out, so the stock is not touched here.
      if (next && bill.kind === "sale" && !(await billCancelled(scope.ownerId, bill))) {
        // A repair bill: its parts stay on the job (they left the stock there), and the job opens again as "ready".
        const job = (await restAsService<{ id: string; events: unknown[] | null }[]>(`ms_jobs?owner_id=eq.${scope.ownerId}&bill_id=eq.${bill.id}&select=id,events&limit=1`)).data?.[0];
        if (job) await restAsService(`ms_jobs?id=eq.${job.id}&owner_id=eq.${scope.ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "ready", bill_id: null, delivered_at: null, updated_at: new Date().toISOString(), events: [...(job.events ?? []), { at: new Date().toISOString(), by: access.name, text: `Bill ${bill.code} cancelled — job open again` }] }) });
        else await moveStock(scope.ownerId, bill, 1).catch(() => undefined);
      }
      return next && old.k === "taken" ? NextResponse.json({ bill: hideBillCost(next, access), note: old.say }) : out(next);
    }
    case "return": {
      // Goods come back: a credit note for those pieces at what was really paid. It first clears this bill's udhaar; the rest
      // is given back in cash / UPI. Stock goes back in. The original bill is not changed (only a payment line is added).
      if (!msHas(access, "cancel")) return msDenied("take returns");
      if (bill.kind !== "sale" || bill.status === "cancelled") return NextResponse.json({ error: "Returns are taken on a live bill." }, { status: 400 });
      const job = (await restAsService<{ id: string }[]>(`ms_jobs?owner_id=eq.${scope.ownerId}&bill_id=eq.${bill.id}&select=id&limit=1`)).data?.[0];
      if (job) return NextResponse.json({ error: "This is a repair bill. Cancel the bill instead — the job opens again." }, { status: 400 });
      const want = Array.isArray(b.qty) ? b.qty.map((x) => Number(x) || 0) : [];   // returnLines rounds each to what its line allows
      const lines = returnLines(bill, returnedQty(bill, await returnsOf(scope.ownerId, bill.id)), want);
      if (!lines) return NextResponse.json({ error: "Type how many pieces came back (not more than were sold)." }, { status: 400 });
      const total = billTotals({ lines, payments: [], discountPaise: 0, customerState: bill.customer_state }, { gstOn: bill.gst_on, stateCode: setup.stateCode }).total;
      const adjust = Math.min(total, Math.max(0, bill.balance_paise)), refund = total - adjust;
      const mode = (["cash", "upi", "card", "bank"] as const).find((m) => m === b.mode) ?? "cash";
      const now = new Date().toISOString();
      const note = String(b.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 150);
      const cn = await createBill(scope, { ...setup, gstOn: bill.gst_on }, "return", { customer_name: bill.customer_name, customer_phone: bill.customer_phone, customer_gstin: bill.customer_gstin, customer_state: bill.customer_state, lines,
        payments: refund > 0 ? [{ mode, paise: refund, ref: "Refund", at: now }] : [], discount_paise: 0, notes: [`Return against ${bill.code}`, note].filter(Boolean).join(" · "), due_date: null, client_id: null, ref_bill_id: bill.id, store: bill.store || "", created_by: scope.userId, created_by_name: access.name });
      if (!cn) return NextResponse.json({ error: "Could not save the return." }, { status: 500 });
      if (adjust > 0) await save({ payments: [...(bill.payments ?? []), { mode: "other", paise: adjust, ref: `Return ${cn.code}`, at: now }] });
      return NextResponse.json({ bill: hideBillCost(cn, access), refund, adjust });
    }
    case "advance": {
      const r = await advanceOnBill(scope.ownerId, setup, bill);
      return r.paise ? out(r.bill) : NextResponse.json({ error: "No advance of this customer is waiting." }, { status: 400 });
    }
    case "receipt": {
      const p = await receiptOf(scope, access, setup, bill, String(b.at ?? "").slice(0, 40));
      return p ? NextResponse.json({ paper: p.id }) : NextResponse.json({ error: "No receipt for this payment." }, { status: 400 });
    }
    case "send":
      return NextResponse.json(await sendBill(scope, setup, bill));
    case "review": {
      // Asked by a tap on the saved bill, never by itself. askForReview keeps its own checks: the owner's "ask for reviews"
      // switch, the plan, the linked WhatsApp; without a linked number the owner gets the message ready to send.
      if (bill.kind !== "sale" || bill.status === "cancelled") return NextResponse.json({ error: "A review is asked on a live bill." }, { status: 400 });
      if (!bill.customer_phone) return NextResponse.json({ error: "No customer number on this bill." }, { status: 400 });
      if (!(await prefsOf(scope.ownerId)).review_ask) return NextResponse.json({ error: "Asking for reviews is switched off in your settings." }, { status: 400 });
      await askForReview(scope.ownerId, { name: bill.customer_name ?? "", phone: bill.customer_phone }, `mbill:${bill.id}`);
      return NextResponse.json({ asked: true });
    }
    case "remind": {
      // The customer's udhaar on WhatsApp now: one message with every bill they owe on.
      if (bill.kind !== "sale" || bill.status !== "open" || bill.balance_paise <= 0) return NextResponse.json({ error: "Nothing is due on this bill." }, { status: 400 });
      if (!bill.customer_phone) return NextResponse.json({ error: "No customer number on this bill." }, { status: 400 });
      const r = await sendReminders(scope, setup, { ids: [bill.id], minDays: 0, max: 1 });
      return NextResponse.json(r.sent ? { sent: true } : { sent: false, link: r.manual[0]?.link ?? "", error: "The shop's WhatsApp is not linked — send it with the button." });
    }
    case "convert": {
      if (bill.kind !== "estimate" || bill.status !== "open") return NextResponse.json({ error: "Only an open estimate becomes a bill." }, { status: 400 });
      if (!msHas(access, "bill")) return msDenied("make bills");
      const tl = await trueLines(scope.ownerId, bill.lines ?? [], "sale", setup.stores.length ? bill.store || "" : null);
      if ("error" in tl) return NextResponse.json({ error: tl.error }, { status: 400 });
      const sale = await createBill(scope, setup, "sale", { customer_name: bill.customer_name, customer_phone: bill.customer_phone, customer_gstin: bill.customer_gstin, customer_state: buyerState(bill.customer_gstin, bill.customer_state), lines: tl.lines, payments: [], discount_paise: bill.discount_paise, notes: bill.notes, due_date: null, client_id: null, store: bill.store || "", created_by: scope.userId, created_by_name: access.name });
      if (!sale) return NextResponse.json({ error: "Could not make the bill." }, { status: 500 });
      await save({ status: "converted" });
      return NextResponse.json({ bill: hideBillCost(sale, access) });
    }
    default:
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
}
