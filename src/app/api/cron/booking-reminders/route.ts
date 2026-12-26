// Booking reminders — every 15 minutes from cron (deploy.sh writes /etc/cron.d/shubhora-booking-reminders →
// scripts/booking-reminders.sh):
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/booking-reminders
// For every booking still "booked":
//   • the customer hears a day before and two hours before — from the owner's own WhatsApp when it is linked (the
//     bridge), else the owner gets the reminder with the message ready to forward in one tap;
//   • the owner hears two hours before (push + WhatsApp, type "Booking reminder"), with the customer's number.
// Each reminder is stamped on the row, so it goes once. It is stamped only when it WENT (26 Dec 2026: it used to be stamped also
// when both ways failed, and the reminder was lost without a word): from the owner's WhatsApp, or handed to the owner on at least
// one channel. One that did not go is tried again by the next run, every 15 minutes, while its time window lasts (3 hours for the
// day-before one, 75 minutes for the two-hour one) and never after the booking's own time. Every booking of the next 26 hours is
// read, 500 at a time (it used to stop at the first 500).
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { serviceConfigured } from "@/lib/admin-guard";
import { notify } from "@/lib/notify";
import { ownerPlanExpiry } from "@/lib/crm-server";
import { autoStopFor, sendVia } from "@/lib/customer-send";
import { BOOKING_COLS, customerReminder, fmtWhen, relDay, tapLink, type Booking } from "@/lib/bookings";
import { watched } from "@/lib/job-runs";

type CardRow = { id: string; owner_id: string; company: string | null; name: string | null; data: { language?: string; tagline?: string; about?: string } | null };
const H = 3600_000;
const PAGE = 500, MAX_PAGES = 20;
/** Is the notice to the owner done with? It reached them on a channel (now, or already before), or every channel is switched off
 *  (then there is nothing to wait for). A channel that was tried and failed, with none that worked, is not done: tried again. */
function reached(out: Record<string, { ok: boolean; skipped?: string }> | undefined): boolean {
  const all = Object.values(out ?? {});
  return all.some((x) => x.ok) || (all.length > 0 && all.every((x) => x.skipped));
}

export const GET = watched("booking-reminders", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  const now = Date.now();
  const list: Booking[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const part = (await restAsService<Booking[]>(`bookings?status=eq.booked&starts_at=gte.${new Date(now).toISOString()}&starts_at=lte.${new Date(now + 26 * H).toISOString()}&order=starts_at.asc,id.asc&limit=${PAGE}&offset=${page * PAGE}&select=${BOOKING_COLS}`)).data ?? [];
    list.push(...part);
    if (part.length < PAGE) break;
  }
  const cards = new Map<string, CardRow>();
  const stats = { customer: 0, handed: 0, owner: 0, notSent: 0, stopped: 0 };
  for (const b of list) {
    const ahead = new Date(b.starts_at).getTime() - now;
    const want24 = !b.reminded_customer_24h && ahead <= 25 * H && ahead > 22 * H;
    const want2 = !b.reminded_customer_2h && ahead <= 2.25 * H && ahead > 1 * H;
    const wantOwner = !b.reminded_owner_at && ahead <= 2.25 * H && ahead > 1 * H;
    if (!want24 && !want2 && !wantOwner) continue;
    if (!cards.has(b.owner_id)) {
      const c = (await restAsService<CardRow[]>(`cards?owner_id=eq.${b.owner_id}&order=created_at.asc&limit=1&select=id,owner_id,company,name,data`)).data?.[0];
      if (c) cards.set(b.owner_id, c);
    }
    const c = cards.get(b.owner_id);
    const hindi = !c || c.data?.language !== "en";
    const business = c?.company || c?.name || "Shubhora";
    const stamp: Record<string, string> = {};
    const nowIso = new Date(now).toISOString();

    // The stop list (lib/customer-send.ts): the owner stopped all automatic sending, or this customer said stop. Then the customer's
    // reminder does not go and is not handed to the owner to forward. "all": no stamp, so it still goes if the switch is put back
    // while its time window lasts. The customer's own stop: stamped, it is never due again. The owner's own reminder below goes on.
    const stop = (want24 || want2) && b.phone.replace(/\D/g, "").length >= 10 ? await autoStopFor(b.owner_id, b.phone) : null;
    if (stop) {
      stats.stopped++;
      if (stop === "customer") { if (want24) stamp.reminded_customer_24h = nowIso; if (want2) stamp.reminded_customer_2h = nowIso; }
    } else if ((want24 || want2) && b.phone.replace(/\D/g, "").length >= 10) {
      const text = customerReminder(b, business, hindi);
      const expiry = await ownerPlanExpiry(b.owner_id);
      let sent = false;
      if (expiry) {
        const num = b.phone.replace(/\D/g, "");
        // "unsure" (handed to WhatsApp, no answer in time) counts as gone: the owner is not also asked to forward it, or the customer
        // could get it twice.
        const end = await sendVia(b.owner_id, expiry, { to: num.length === 10 ? `91${num}` : num, text });
        sent = end === "sent" || end === "unsure";
      }
      let went = sent;
      if (sent) stats.customer++;
      else {
        // No linked WhatsApp: the owner forwards it in one tap.
        const link = tapLink(b.phone, text);
        const out = await notify(b.owner_id, "booking_reminder", {
          title: hindi ? `⏰ ${b.name || "ग्राहक"} को याद दिलाएँ` : `⏰ Remind ${b.name || "the customer"}`,
          body: `${fmtWhen(b.starts_at, hindi)}${b.service ? ` · ${b.service}` : ""}`.slice(0, 160), path: "/poster/leads?tab=bookings", ref: `cust:${b.id}:${want24 ? "24h" : "2h"}`,
          whatsappText: hindi
            ? `⏰ *बुकिंग रिमाइंडर भेजें*\n${b.name || b.phone} — ${fmtWhen(b.starts_at, true)}${b.service ? ` · ${b.service}` : ""}\n\nएक टैप में मैसेज भेजें:\n${link || b.phone}`
            : `⏰ *Send the booking reminder*\n${b.name || b.phone} — ${fmtWhen(b.starts_at, false)}${b.service ? ` · ${b.service}` : ""}\n\nSend it in one tap:\n${link || b.phone}`,
        }).catch(() => undefined);
        went = reached(out);
        if (went) stats.handed++; else stats.notSent++;
      }
      // Not gone either way: no stamp, so the next run tries again while the window lasts.
      if (went && want24) stamp.reminded_customer_24h = nowIso;
      if (went && want2) stamp.reminded_customer_2h = nowIso;
    } else if (want24 || want2) {
      if (want24) stamp.reminded_customer_24h = nowIso;
      if (want2) stamp.reminded_customer_2h = nowIso;
    }

    if (wantOwner) {
      const who = `${b.name || (hindi ? "ग्राहक" : "Customer")}${b.phone ? ` · ${b.phone}` : ""}`;
      const out = await notify(b.owner_id, "booking_reminder", {
        title: hindi ? `📅 ${relDay(b.starts_at, true)} ${fmtWhen(b.starts_at, true).split(", ")[1]} — ${b.name || "बुकिंग"}` : `📅 ${relDay(b.starts_at, false)} ${fmtWhen(b.starts_at, false).split(", ")[1]} — ${b.name || "booking"}`,
        body: `${who}${b.service ? ` · ${b.service}` : ""}`.slice(0, 160), path: "/poster/leads?tab=bookings", ref: `own:${b.id}`,
        whatsappText: hindi
          ? `📅 *2 घंटे में बुकिंग*\n${who}\n${fmtWhen(b.starts_at, true)}${b.service ? ` · ${b.service}` : ""}${b.note ? `\n${b.note}` : ""}${b.phone ? `\n\nकॉल / WhatsApp: ${b.phone}` : ""}`
          : `📅 *Booking in 2 hours*\n${who}\n${fmtWhen(b.starts_at, false)}${b.service ? ` · ${b.service}` : ""}${b.note ? `\n${b.note}` : ""}${b.phone ? `\n\nCall / WhatsApp: ${b.phone}` : ""}`,
      }).catch(() => undefined);
      if (reached(out)) { stamp.reminded_owner_at = nowIso; stats.owner++; } else stats.notSent++;
    }
    if (Object.keys(stamp).length) await restAsService(`bookings?id=eq.${b.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(stamp) });
  }
  return NextResponse.json({ ok: true, checked: list.length, ...stats });
});
