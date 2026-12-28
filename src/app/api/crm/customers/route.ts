// Customer messaging for the owner (bearer):
//   GET            → { customers, plan, linked, prefs, nextFestivals }   (linked: false = WhatsApp must be linked by QR first)
//   PATCH { festival_wishes?, review_ask? } → { prefs }
//   POST  { text }  → sends the text to every customer from the owner's linked WhatsApp ({name} = first name), paced;
//                     answers at once with how many it will reach, the sending carries on behind. Not sent: { error, code }.
import { NextResponse } from "next/server";
import { userFromRequest, restAsUser, restAsService } from "@/lib/poster-server";
import { ownerPlanExpiry } from "@/lib/crm-server";
import { rateLimited } from "@/lib/api-security";
import { blast, customersOf, lineNow, prefsOf, stopAllOn, type Prefs } from "@/lib/customer-send";
import { planOffer, readOfferRound, type OfferRound } from "@/lib/offer-round";
import { upcomingFestivals } from "@/lib/festivals";
import { istToday } from "@/lib/bookings";
import { notify } from "@/lib/notify";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const [customers, prefs, expiry] = await Promise.all([customersOf(me.id), prefsOf(me.id), ownerPlanExpiry(me.id)]);
  // "linked" only said that there is a plan until 28 Dec 2026: with a plan and no WhatsApp the button was open and "sent" to nobody.
  const line = expiry ? await lineNow(me.id, expiry, 4_000) : "off";
  return NextResponse.json({ customers: customers.length, plan: !!expiry, linked: line !== "off", prefs, nextFestivals: upcomingFestivals(istToday(), 3) });
}

export async function PATCH(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Partial<Prefs>;
  const cur = await prefsOf(me.id);
  const prefs: Prefs = { festival_wishes: typeof b.festival_wishes === "boolean" ? b.festival_wishes : cur.festival_wishes, review_ask: typeof b.review_ask === "boolean" ? b.review_ask : cur.review_ask };
  const r = await restAsUser(me.token, "owner_prefs?on_conflict=owner_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: me.id, ...prefs, updated_at: new Date().toISOString() }) });
  if (!r.ok) return NextResponse.json({ error: /relation|does not exist/i.test(r.text) ? "Not set up yet (migration 0065)." : "Could not save." }, { status: 500 });
  return NextResponse.json({ prefs });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const no = (code: string, error: string, status = 409, more: Record<string, unknown> = {}) => NextResponse.json({ error, code, ...more }, { status });
  const b = (await request.json().catch(() => ({}))) as { text?: unknown };
  const text = String(b.text ?? "").trim().slice(0, 900);
  if (text.length < 10) return NextResponse.json({ error: "Write the message first." }, { status: 400 });
  const [list, expiry] = await Promise.all([customersOf(me.id), ownerPlanExpiry(me.id)]);
  if (!expiry) return no("plan_needed", "Sending to your customers opens with the Growth Plan. See My plan.");
  if (!list.length) return no("empty", "No customers with a number in your CRM yet.", 400);
  // What would stop the sending is said now, not after "sent" (28 Dec 2026).
  if (await stopAllOn(me.id)) return no("stopped", "“Stop all automatic sending” is on. Switch it off first, then send.");
  const line = await lineNow(me.id, expiry);
  if (line === "off") return no("not_linked", "Link your WhatsApp first (Connections → WhatsApp), then the message goes from your own number.");
  if (line === "down") return no("line_down", "Your WhatsApp is connecting just now. Please try again in a minute.");
  // A list longer than one send: the place reached is kept per message (lib/offer-round.ts) — the same words go on to the next
  // people and stop at the end; new words start from the first customer; no second send while one is still going out.
  const crmNow = async () => { const r = await restAsService<{ crm: Record<string, unknown> | null }[]>(`owner_prefs?owner_id=eq.${me.id}&select=crm`); return r.ok ? ((r.data?.[0]?.crm ?? {}) as Record<string, unknown>) : null; };
  /** The other keys are read again each time: the owner may have changed one while the message was going out. */
  const keep = async (round: OfferRound) => {
    const crm = await crmNow();
    return !!crm && (await restAsService("owner_prefs", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: me.id, crm: { ...crm, offerRound: round }, updated_at: new Date().toISOString() }) })).ok;
  };
  const crm = await crmNow();
  if (!crm) return no("start", "Could not start. Please try again.", 500);
  const plan = planOffer(readOfferRound(crm.offerRound), text, list.length, Date.now());
  if (!plan.ok) return plan.why === "busy"
    ? no("busy", `Your last message is still going out to customers. Try again in about ${plan.waitMin} minute${plan.waitMin > 1 ? "s" : ""}.`, 409, { waitMin: plan.waitMin })
    : no("done", "Every customer already got this message. Write a new message to send again.");
  // Counted here, when a message really starts: until 28 Dec 2026 three refused tries used up the day.
  if (rateLimited(`blast:${me.id}`, 3, 24 * 3600_000)) return no("limit", "At most 3 messages to everyone a day — so your number stays safe.", 429);
  const { planned, from } = plan;
  // Not kept = the next send could not know where this one stopped, and would repeat it: send nothing.
  if (!(await keep(plan.round))) return no("start", "Could not start. Please try again.", 500);
  void restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: me.id, lead_id: null, kind: "sent", text: `Offer to everyone (${planned}): ${text.slice(0, 200)}` }) }).catch(() => undefined);
  void blast(me.id, text, { max: planned, from }).then(async (r) => {
    // Stopped on the way (WhatsApp logged out, the big switch): the place really reached is kept, so the same words go on from there.
    const rest = r.complete ? 0 : planned - r.reached;
    if (rest > 0) await keep({ ...plan.round, next: from + r.reached, busyUntil: 0 });
    await notify(me.id, "announcement", { title: `📣 Sent to ${r.sent + r.unsure} customers`, body: rest > 0 ? `Then your WhatsApp stopped. ${rest} are left: check the connection and send the same message once more.` : text.slice(0, 120), path: "/poster/automations", ref: `blast:${Date.now()}`, channels: ["push"] });
  }).catch((e) => console.error("[offer]", e instanceof Error ? e.message : e));
  return NextResponse.json({ ok: true, planned, total: list.length, left: plan.left });
}
