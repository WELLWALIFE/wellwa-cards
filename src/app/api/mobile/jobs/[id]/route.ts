// One repair job: GET it; PATCH to change its details, move its status, put parts on it (they leave the stock at once), take an
// advance, give the phone back (this makes the bill), or return / cancel it (its parts go back on the shelf). Never deleted.
// "update" also takes { urgent } once migration 0161 has run; "deliver" takes { customer_gstin } for a business customer's GST bill.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { locksFor, notSavedNow } from "@/lib/books-lock-server";
import { isShut } from "@/lib/books-locks";
import { cleanPayment, paidAlready, paidBefore, type Payment } from "@/lib/jewellery";
import { istDate } from "@/lib/jewellery-reports";
import { istDay, isUuid } from "@/lib/jewellery-server";
import { billTotals, buyerState } from "@/lib/mobile";
import { cleanJobFields, jobBillLines, jobOpen, jobStatus, jobTotals, type JobPart, type JobRow, type JobStatus } from "@/lib/mobile-repair";
import { createBill, itemsByIds, msCtx, msDenied, msHas, qtyAdd, shopOf, trueLines } from "@/lib/mobile-server";
import { hideJobCost, jobById, jobEvent, jobLink, partsBack, repairMoreReady, saveJob, sendJob } from "@/lib/mobile-repair-server";
import { askForReview } from "@/lib/customer-send";
import { notePayment } from "@/lib/payment-note";
import { cleanPhotoUrl } from "@/lib/jewellery-stock";
import { SUPA_URL } from "@/lib/admin-guard";
import { JOB_PHOTOS } from "@/lib/mobile-repair";

type Ctx = { params: Promise<{ id: string }> };
const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;

export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "repair") && !msHas(c.access, "reports")) return msDenied("see repair jobs");
  const job = await jobById(c.scope.ownerId, id);
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const staff = list(await restAsService<{ id: string; name: string }[]>(`crm_agents?owner_id=eq.${c.scope.ownerId}&active=is.true&select=id,name&order=created_at`));
  return NextResponse.json({ job: hideJobCost(job, c.access), setup: c.setup, access: c.access, shop: await shopOf(c.scope.ownerId, c.setup), link: jobLink(job), staff, today: istDay(), more: await repairMoreReady() });
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { id } = await params;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c;
  if (!msHas(access, "repair")) return msDenied("work on repair jobs");
  const o = scope.ownerId;
  const job = await jobById(o, id);
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const ev = (text: string) => [...(job.events ?? []), jobEvent(access.name, text)].slice(-60);
  const out = (j: JobRow | null, extra: Record<string, unknown> = {}) => (j ? NextResponse.json({ job: hideJobCost(j, access), ...extra }) : NextResponse.json({ error: "Could not save." }, { status: 500 }));
  const open = jobOpen(job.status);
  const closed = () => NextResponse.json({ error: "This job is closed." }, { status: 400 });

  switch (b.action) {
    case "send": {
      const what = b.what === "received" || b.what === "ready" ? b.what : "status";
      return NextResponse.json(await sendJob(scope, setup, job, what));
    }
    case "update": {
      if (!open) return closed();
      const f = cleanJobFields({ ...job, ...b });
      if (!f.device) return NextResponse.json({ error: "Type the phone's model." }, { status: 400 });
      const patch: Partial<JobRow> = { ...f };
      if (b.labour_paise !== undefined) patch.labour_paise = Math.max(0, Math.min(1e10, Math.round(Number(b.labour_paise) || 0)));
      if (b.tech_id !== undefined) {
        const t = isUuid(b.tech_id) ? list(await restAsService<{ id: string; name: string }[]>(`crm_agents?id=eq.${b.tech_id}&owner_id=eq.${o}&select=id,name&limit=1`))[0] : null;
        patch.tech_id = t?.id ?? null; patch.tech_name = t?.name ?? "";
      }
      if (b.urgent !== undefined && (await repairMoreReady())) { patch.urgent = b.urgent === true; if (patch.urgent !== (job.urgent === true)) patch.events = ev(patch.urgent ? "Marked urgent" : "Urgent mark removed"); }
      return out(await saveJob(o, job.id, patch));
    }
    case "status": {
      if (!open) return closed();
      const to = (["received", "repairing", "waiting", "ready"] as JobStatus[]).find((s) => s === b.to);
      if (!to) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
      // The charge typed on the screen is saved with the step, so the "ready" message carries the right amount.
      const charge = b.labour_paise !== undefined ? { labour_paise: Math.max(0, Math.min(1e10, Math.round(Number(b.labour_paise) || 0))) } : {};
      const next = await saveJob(o, job.id, { ...charge, status: to, events: ev(`${jobStatus(to).en}${typeof b.note === "string" && b.note.trim() ? ` — ${b.note.trim().slice(0, 120)}` : ""}`) });
      const sent = next && to === "ready" && b.notify === true ? await sendJob(scope, setup, next, "ready") : null;
      return out(next, { sent });
    }
    case "part_add": {
      if (!open) return closed();
      const it = isUuid(b.itemId) ? (await itemsByIds(o, [b.itemId]))[0] : null;
      if (!it || it.serial || it.kind === "service") return NextResponse.json({ error: "Pick a part or accessory from your items." }, { status: 400 });
      const qty = Math.max(1, Math.min(99, Math.round(Number(b.qty) || 1)));
      const price = b.price !== undefined ? Math.max(0, Math.min(1e10, Math.round(Number(b.price) || 0))) : it.price_paise;
      await qtyAdd(o, it.id, -qty, undefined, job.store || "");
      const name = [it.brand, it.name, it.variant].filter(Boolean).join(" ");
      const parts: JobPart[] = [...(job.parts ?? []), { itemId: it.id, name, qty, price, cost: it.cost_paise }];
      return out(await saveJob(o, job.id, { parts, events: ev(`Part used: ${name} ×${qty}`) }));
    }
    case "part_remove": {
      if (!open) return closed();
      const at = Math.round(Number(b.index));
      const p = (job.parts ?? [])[at];
      if (!p) return NextResponse.json({ error: "Part not found." }, { status: 400 });
      if (p.itemId) await qtyAdd(o, p.itemId, p.qty, undefined, job.store || "");
      return out(await saveJob(o, job.id, { parts: job.parts.filter((_, i) => i !== at), events: ev(`Part taken off: ${p.name} ×${p.qty}`) }));
    }
    case "photos": {
      // Photos of the phone and the customer's signature can be added any time (they are the shop's proof).
      const photos = [...new Set([...(job.photos ?? []), ...(Array.isArray(b.photos) ? b.photos : []).map((u) => cleanPhotoUrl(u, SUPA_URL)).filter(Boolean)])];
      const keep = Array.isArray(b.keep) ? photos.filter((u) => (b.keep as unknown[]).includes(u) || !(job.photos ?? []).includes(u)) : photos;
      const signature = b.signature !== undefined ? cleanPhotoUrl(b.signature, SUPA_URL) || job.signature : job.signature;
      if (keep.length > JOB_PHOTOS) return NextResponse.json({ error: `At most ${JOB_PHOTOS} photos on a job.` }, { status: 400 });
      const what = [keep.length !== (job.photos ?? []).length && `Photos: ${keep.length}`, signature !== job.signature && "Customer signed"].filter(Boolean).join(" · ");
      return out(await saveJob(o, job.id, { photos: keep, signature, ...(what ? { events: ev(what) } : {}) }));
    }
    case "advance": {
      if (!open) return closed();
      const p = cleanPayment(b.payment);
      if (!p) return NextResponse.json({ error: "Type the amount." }, { status: 400 });
      const was = paidBefore(job.payments, p), said = was && was.paise !== p.paise ? paidAlready(was.paise) : null;
      if (was) return said ? NextResponse.json({ error: said.en, hi: said.hi }, { status: 409 }) : out(job);
      const at = new Date().toISOString(), saved = await saveJob(o, job.id, { payments: [...(job.payments ?? []), { ...p, at }], events: ev(`Advance ${rs(p.paise)} (${p.mode})`) });
      // Payment sound (lib/payment-note.ts): a staff login's advance tells the owner's phones; the owner's own only writes it down.
      if (saved) await notePayment({ ownerId: o, source: "bill_counter", paise: p.paise, payer: job.customer_name || job.customer_phone, ref: `job:${job.id}:${p.key || at}`, mode: p.mode, href: `/poster/mobile/repair/${job.id}`, byName: access.name, at, push: scope.userId !== o, note: job.code });
      return out(saved);
    }
    case "refund": {
      if (open || job.status === "delivered") return NextResponse.json({ error: "An advance is returned only on a job that was returned or cancelled." }, { status: 400 });
      const paid = jobTotals(job).paid;
      if (!paid) return NextResponse.json({ error: "No advance on this job." }, { status: 400 });
      // Taken in a month that is locked in the books: that money stays there, and what goes back is money out today.
      const k = await locksFor(o); if (!k) return notSavedNow();
      const shut = (job.payments ?? []).some((p) => isShut(k, istDate(p.at || job.created_at)));
      return out(await saveJob(o, job.id, { payments: shut ? [...job.payments, { mode: "cash", paise: -paid, ref: "Refund", at: new Date().toISOString() }] : [], events: ev(`Advance ${rs(paid)} returned to the customer`) }));
    }
    case "return":
    case "cancel": {
      if (!open) return closed();
      if (b.action === "cancel" && !msHas(access, "cancel")) return msDenied("cancel jobs");
      const reason = String(b.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
      if (!reason) return NextResponse.json({ error: "Write the reason." }, { status: 400 });
      const status: JobStatus = b.action === "cancel" ? "cancelled" : "returned";
      const next = await saveJob(o, job.id, { status, parts: [], labour_paise: 0, cancel_reason: `${reason} — ${access.name}`, delivered_at: new Date().toISOString(), events: ev(`${jobStatus(status).en}: ${reason}`) });
      if (next) await partsBack(o, job).catch((e) => console.error("[mobile] parts back", e));
      return out(next);
    }
    case "deliver": {
      if (!open) return closed();
      if (!msHas(access, "bill")) return msDenied("make bills");
      const labour = b.labour_paise !== undefined ? Math.max(0, Math.min(1e10, Math.round(Number(b.labour_paise) || 0))) : job.labour_paise;
      const withLabour = { ...job, labour_paise: labour };
      if (jobTotals(withLabour).total <= 0) return NextResponse.json({ error: "Type the repair charge (or add the parts used)." }, { status: 400 });
      const tl = await trueLines(o, jobBillLines(withLabour), "sale");
      if ("error" in tl) return NextResponse.json({ error: tl.error }, { status: 400 });
      // The repair line keeps its service HSN; a part keeps the cost it had when it went on the job.
      const lines = tl.lines.map((l, i) => (l.itemId ? { ...l, cost: job.parts[i]?.cost ?? l.cost } : { ...l, hsn: "9987" }));
      // A business customer: its GSTIN goes on the bill, and its state decides IGST or CGST + SGST, as on a bill made at the counter.
      const gstin = String(b.customer_gstin ?? "").replace(/\s+/g, "").toUpperCase().slice(0, 15);
      if (gstin && !/^\d{2}[0-9A-Z]{13}$/.test(gstin)) return NextResponse.json({ error: "That GSTIN does not look right (15 letters and digits).", hi: "GSTIN सही नहीं लग रहा (15 अक्षर और अंक)।" }, { status: 400 });
      const buyer = buyerState(gstin, "");
      const now = new Date().toISOString();
      const fresh = (Array.isArray(b.payments) ? b.payments : []).slice(0, 5).map(cleanPayment).filter((x): x is Payment => !!x).map((p) => ({ ...p, at: now }));
      // An advance bigger than the final bill: the bill takes only what it needs; the rest goes back to the customer.
      let room = billTotals({ lines, payments: [], discountPaise: 0, customerState: buyer }, setup).total;
      const kept: Payment[] = [];
      for (const p of job.payments ?? []) { const take = Math.min(p.paise, room); if (take > 0) kept.push({ ...p, paise: take }); room -= take; }
      const excess = jobTotals(job).paid - kept.reduce((a, p) => a + p.paise, 0);
      const payments = [...kept, ...fresh];
      const t = billTotals({ lines, payments, discountPaise: 0, customerState: buyer }, setup);
      if (t.paid > t.total) return NextResponse.json({ error: `The money received is more than the bill (${rs(t.total)}, advance ${rs(jobTotals(job).paid)}).` }, { status: 400 });
      const notes = [`Repair job ${job.code}`, job.device, job.imei && `IMEI ${job.imei}`, job.warranty_days > 0 && `Repair warranty ${job.warranty_days} days`].filter(Boolean).join(" · ");
      const bill = await createBill(scope, setup, "sale", { customer_name: job.customer_name, customer_phone: job.customer_phone, customer_gstin: gstin, customer_state: buyer, lines, payments, discount_paise: 0, notes: notes.slice(0, 300), due_date: null, client_id: `job-${job.id}-${(job.events ?? []).length}`, store: job.store || "", created_by: scope.userId, created_by_name: access.name }, true);
      if (!bill) return NextResponse.json({ error: "Could not make the bill. Please try again." }, { status: 500 });
      const next = await saveJob(o, job.id, { status: "delivered", labour_paise: labour, bill_id: bill.id, delivered_at: now, events: ev(`Given back · bill ${bill.code} ${rs(bill.total_paise)}${excess > 0 ? ` · ${rs(excess)} of the advance returned` : ""}`) });
      // Given back: thank-you + review link (owner, 26 Nov 2026; the owner's switch decides).
      if (next && job.customer_phone) void askForReview(scope.ownerId, { name: job.customer_name ?? "", phone: job.customer_phone }, `mjob:${job.id}`);
      return out(next, { billId: bill.id });
    }
    default:
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
}
