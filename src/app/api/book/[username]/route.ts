// Booking a time from a business's website (round 2 of docs/website-framework.md, owner 29 Nov 2026): a test ride, an appointment,
// a table, a site visit — a real row in `bookings` (the owner's Bookings tab, the 24 h / 2 h reminders), a lead in the CRM, and the
// owner told at once. Public (no sign-in): same-origin, rate-limited, a honeypot.
//
// GET  ?day=YYYY-MM-DD → { days: [...], day, free: [9…20] }  the days offered and the free hours of that day (src/lib/booking-slots.ts)
// POST { name, phone, day, hour, service?, note?, website? } → { ok, when, waText, startIso }
//      … with wait: true when the time is taken → { ok, waiting: true, when, waText }: the customer waits for it (booking_waits)
//        The customer is NOT messaged from here — a number that never wrote to the business must not get an automatic WhatsApp (it can
//        get the owner's number banned; src/lib/lead-in.ts). The page instead offers "confirm on WhatsApp": the customer sends the
//        prepared line themself, and the owner's AI answers in that chat.
//        Only with CUSTOMER_CONFIRM=1 (off) a short confirmation goes to the number typed here, once, from the owner's linked WhatsApp
//        (lib/customer-confirm.ts) — the owner's choice to take that risk.
import { NextResponse } from "next/server";
import { clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService } from "@/lib/poster-server";
import { createBooking } from "@/lib/bookings-server";
import { alertNewLead, mergeLeadId } from "@/lib/lead-in";
import { bookDays, bookOwnerSwitch, firstFreeDay, freeSlots, hourLabel, mobileOf, openDays, slotInstant, type BookOwnerFacts } from "@/lib/booking-slots";
import { fmtWhen } from "@/lib/bookings";
import { bookingRules, type BookingRules } from "@/lib/site-booking";
import { bookingConfirmText } from "@/lib/customer-confirm";
import { langParam } from "@/lib/langs";
import { confirmToCustomer } from "@/lib/customer-confirm-server";
import { previewCardOf } from "@/lib/template-demo";

type CardRow = { id: string; owner_id: string; active: boolean; data: { name?: string; company?: string; language?: string } & BookOwnerFacts };

async function cardOf(username: string): Promise<CardRow | null> {
  const u = username.toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 40);
  if (!u) return null;
  const r = await restAsService<CardRow[]>(`cards?username=eq.${encodeURIComponent(u)}&select=id,owner_id,active,data`);
  const c = r.data?.[0];
  return c && c.active !== false ? c : null;
}
async function takenOn(ownerId: string, day: string): Promise<string[]> {
  const from = new Date(`${day}T00:00:00+05:30`).toISOString(), to = new Date(`${day}T23:59:59+05:30`).toISOString();
  const r = await restAsService<{ starts_at: string }[]>(`bookings?owner_id=eq.${ownerId}&status=eq.booked&starts_at=gte.${from}&starts_at=lte.${to}&select=starts_at`);
  return (r.data ?? []).map((b) => b.starts_at);
}
/** Every booked starts_at in `days` (one request), or null when the bookings table cannot be read (migration 0064 not run, or the
 *  database did not answer) — then no booking can be saved either, so the website's button goes to WhatsApp instead. */
async function takenIn(ownerId: string, days: string[]): Promise<string[] | null> {
  if (!days.length) return [];
  const from = new Date(`${days[0]}T00:00:00+05:30`).toISOString(), to = new Date(`${days[days.length - 1]}T23:59:59+05:30`).toISOString();
  const r = await restAsService<{ starts_at: string }[]>(`bookings?owner_id=eq.${ownerId}&status=eq.booked&starts_at=gte.${from}&starts_at=lte.${to}&select=starts_at`).catch(() => null);
  if (!r || !r.ok || !Array.isArray(r.data)) return null;
  return r.data.map((b) => b.starts_at);
}
/** The days this business offers: the next days, less the owner's leave. The owner's own words (AI Training: "no bookings", "on
 *  leave until …") are read only with NEXT_PUBLIC_BOOK_OWNER_OFF=1; null = the owner does not take bookings. */
function daysFor(card: CardRow, rules: BookingRules): string[] | null {
  // The owner's own switch in the website editor (Settings → Booking hours): off = no bookings from the website.
  if (!rules.on) return null;
  if (!bookOwnerSwitch()) return bookDays(Date.now(), rules);
  if (card.data?.botRules?.tasks?.booking === false) return null;
  return openDays(bookDays(Date.now(), rules), card.data);
}
/** The owner's booking hours (card.site.booking, lib/site-booking.ts); no setting = 9 am – 8 pm, every day, hourly, seven days ahead. */
const rulesOf = (card: CardRow) => bookingRules(card.data?.site?.booking);

/** The free hours of a template's sample website: every hour of the next days, from no diary at all. */
function sampleSlots(req: Request) {
  const rules = bookingRules(undefined), now = Date.now();
  const days = bookDays(now, rules);
  const want = new URL(req.url).searchParams.get("day") ?? "";
  const day = days.includes(want) ? want : firstFreeDay(days, [], now, rules);
  return NextResponse.json({ ok: true, open: true, days, day, free: freeSlots(day, [], now, rules) }, { headers: { "cache-control": "no-store" } });
}

export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (rateLimited(clientKey(req, "book-get"), 60, 10 * 60_000)) return NextResponse.json({ error: "Please try again later." }, { status: 429 });
  const card = await cardOf(username);
  if (!card && previewCardOf(username)) return sampleSlots(req);
  if (!card) return NextResponse.json({ error: "not found" }, { status: 404 });
  // `ok: false` (`why`: "off" the owner does not take bookings · "setup" the bookings table cannot be read · "full" no hour left in
  // the days offered) tells the page's button to open WhatsApp / a call instead of the sheet (lib/book-action.ts).
  const no = (why: string) => NextResponse.json({ ok: false, open: false, why, days: [], day: "", free: [] }, { headers: { "cache-control": "no-store" } });
  const rules = rulesOf(card);
  const days = daysFor(card, rules);
  if (!days || !days.length) return no("off");
  const taken = await takenIn(card.owner_id, days);
  if (!taken) return no("setup");
  const now = Date.now();
  const first = firstFreeDay(days, taken, now, rules);
  if (!first) return no("full");
  const want = new URL(req.url).searchParams.get("day") ?? "";
  const day = days.includes(want) ? want : first;
  return NextResponse.json({ ok: true, open: true, days, day, free: freeSlots(day, taken, now, rules) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request, { params }: { params: Promise<{ username: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  if (rateLimited(clientKey(req, "book-post"), 5, 10 * 60_000)) return NextResponse.json({ ok: false, error: "Please try again later." }, { status: 429 });
  if (Number(req.headers.get("content-length") ?? 0) > 5000) return NextResponse.json({ ok: false, error: "Request too large." }, { status: 413 });
  const { username } = await params;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.website) return NextResponse.json({ ok: true }); // honeypot
  const name = String(b.name ?? "").trim().slice(0, 80);
  const phone = mobileOf(b.phone);
  const day = String(b.day ?? "");
  const hour = Number(b.hour);
  const service = String(b.service ?? "").trim().slice(0, 120);
  const note = String(b.note ?? "").trim().slice(0, 300);
  const lang = langParam(b.lang);   // the language the visitor read the website in; null = the card's language decides, as before
  if (!name || !phone) return NextResponse.json({ ok: false, error: "name_phone" }, { status: 400 });
  const card = await cardOf(username);
  if (!card && previewCardOf(username)) {
    // A template's sample website: the sheet is shown to the end and says plainly that nothing was booked.
    const at = /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(hour) && hour >= 0 && hour < 24 ? fmtWhen(slotInstant(day, hour).toISOString(), false) : "";
    return NextResponse.json({ ok: true, sample: true, when: `${at ? `${at} · ` : ""}sample website, nothing was booked`, waText: "" });
  }
  if (!card) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  // The owner's "no bookings" / leave days hold for a posted booking too (only with the switch on; without it every offered day passes).
  // The owner's hours hold for a posted booking too (someone posting by hand): bookings switched off → closed; a day, hour or
  // half hour the owner does not offer is not in freeSlots → refused like a taken one.
  const rules = rulesOf(card);
  const days = daysFor(card, rules);
  if (!days || (bookOwnerSwitch() && !days.includes(day))) return NextResponse.json({ ok: false, error: "closed" }, { status: 409 });
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(hour) && hour >= 0 && hour < 24;
  const hindi = card.data?.language !== "en";
  const what = service || (hindi ? "बुकिंग" : "booking");
  // The time is taken and the customer wants to wait for it (booking_waits, migration 0153): the owner hears when it frees up. Nobody is
  // messaged by itself. Asked twice: still one row.
  if (b.wait === true) {
    if (!dayOk) return NextResponse.json({ ok: false, error: "slot_taken" }, { status: 409 });
    const w = await restAsService<{ id: string }[]>("booking_waits?on_conflict=owner_id,phone,day,hour", { method: "POST", headers: { Prefer: "return=representation,resolution=ignore-duplicates" }, body: JSON.stringify({ owner_id: card.owner_id, card_id: card.id, name, phone: `+91${phone}`, service: what, day, hour, note }) });
    if (!w.ok) return NextResponse.json({ ok: false, error: "save" }, { status: 502 });
    const when = fmtWhen(slotInstant(day, hour).toISOString(), hindi), biz = (card.data?.company || card.data?.name || "").trim();
    void alertNewLead(card.owner_id, { name, phone: `+91${phone}`, message: `⏳ ${what} — ${when} (${hindi ? "इंतज़ार में: समय भरा है" : "waiting: the time is taken"})`, source: "website booking" });
    const waText = hindi ? `नमस्ते${biz ? ` ${biz}` : ""} 🙏 ${when} का समय भरा था; खाली हो तो मुझे बताइए। ${what}, नाम: ${name}।` : `Hello${biz ? ` ${biz}` : ""} 🙏 ${when} was taken; please tell me if it frees up. ${what}, name: ${name}.`;
    return NextResponse.json({ ok: true, waiting: true, when, slot: hourLabel(hour, hindi), waText });
  }
  if (!dayOk || !freeSlots(day, await takenOn(card.owner_id, day), Date.now(), rules).includes(hour)) {
    return NextResponse.json({ ok: false, error: "slot_taken" }, { status: 409 });
  }
  const at = slotInstant(day, hour);
  const when = fmtWhen(at.toISOString(), hindi);
  // The CRM lead first (the booking points at it), then the booking.
  // A customer who is already a lead keeps that one row (one per mobile number): the booking is written into it.
  const leadText = `📅 ${what} — ${when}${note ? ` · ${note}` : ""}`;
  const old = await mergeLeadId(card.owner_id, phone, leadText, { name, tag: "booking" });
  const lead = old ? { data: [{ id: old }] } : await restAsService<{ id: string }[]>("leads", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ card_id: card.id, owner_id: card.owner_id, name, phone: `+91${phone}`, message: leadText, source: "form", ...(lang && lang !== "en" && lang !== "hi" ? { lang } : {}) }),
  });
  const id = await createBooking({ ownerId: card.owner_id, cardId: card.id, leadId: lead.data?.[0]?.id ?? null, name, phone: `+91${phone}`, service: what, startsAt: at, note, source: "website" });
  if (!id) return NextResponse.json({ ok: false, error: "save" }, { status: 502 });
  void alertNewLead(card.owner_id, { name, phone: `+91${phone}`, message: `📅 ${what} — ${when}`, source: "website booking" });
  void confirmToCustomer(card.owner_id, phone, bookingConfirmText({ biz: (card.data?.company || card.data?.name || "").trim(), name, what, when, hindi, lang }), `booking:${id}`);
  const biz = (card.data?.company || card.data?.name || "").trim();
  const waText = hindi
    ? `नमस्ते${biz ? ` ${biz}` : ""} 🙏 मैंने website से बुक किया है: ${what}, ${when}। नाम: ${name}।`
    : `Hello${biz ? ` ${biz}` : ""} 🙏 I booked on your website: ${what}, ${when}. Name: ${name}.`;
  // startIso: the customer's "add to calendar" (lib/booking-calendar.ts).
  return NextResponse.json({ ok: true, when, slot: hourLabel(hour, hindi), waText, startIso: at.toISOString() });
}
