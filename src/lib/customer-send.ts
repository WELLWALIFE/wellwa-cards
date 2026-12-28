// Messages to the owner's CUSTOMERS (phase 2, owner's call 8 Oct 2026): the review ask after a sale, the festival wish,
// an offer to everyone. They go from the owner's own WhatsApp (the linked bridge number), never from Shubhora's, so a
// customer sees the shop they know. Without a linked number the owner gets the message ready to forward in one tap.
import { restAsService } from "@/lib/poster-server";
import { ownerPlanExpiry } from "@/lib/crm-server";
import { serviceExpiry } from "@/lib/single-services-server";
import type { ServiceKey } from "@/lib/single-services";
import { notify } from "@/lib/notify";
import { SITE_URL, cardHome } from "@/lib/site-url";
import { tapLink } from "@/lib/bookings";
import type { Card } from "@/lib/types";
import { reviewUrlFor } from "@/lib/google-server";
import { reviewAskText } from "@/lib/review-ask";
import { autoStop, stopAllIn, STOP_TAG } from "../../bridge/answer-mode.mjs";

export type OwnerCard = { id: string; username: string; company: string | null; name: string | null; data: Card | null };
export type Prefs = { festival_wishes: boolean; review_ask: boolean };

/** The owner's first (primary) card. */
export async function cardOf(ownerId: string): Promise<OwnerCard | null> {
  return (await restAsService<OwnerCard[]>(`cards?owner_id=eq.${ownerId}&order=created_at.asc&limit=1&select=id,username,company,name,data`)).data?.[0] ?? null;
}
export const businessOf = (c: OwnerCard | null) => c?.company || c?.name || "Shubhora";
export const hindiCard = (c: OwnerCard | null) => !c || c.data?.language !== "en";   // Hindi for everyone unless the card is English
export const siteOf = (c: OwnerCard | null) => (c ? cardHome(c.username, c.data?.customDomain) : SITE_URL);
/** The card's Google Maps link (the review goes there), if the owner gave one. */
export function googleLink(c: OwnerCard | null): string {
  const v = c?.data?.links?.find((l) => l.type === "location")?.value ?? "";
  return /google\.|goo\.gl/i.test(v) ? v : "";
}
export async function prefsOf(ownerId: string): Promise<Prefs> {
  const r = (await restAsService<Prefs[]>(`owner_prefs?owner_id=eq.${ownerId}&select=festival_wishes,review_ask`)).data?.[0];
  return { festival_wishes: r?.festival_wishes ?? false, review_ask: r?.review_ask ?? true };
}

const digitsOf = (phone: string) => { const d = String(phone ?? "").replace(/\D/g, ""); return d.length === 10 ? `91${d}` : d.length >= 11 ? d : ""; };

/** Until when this owner may message customers from the CRM: a plan, or one of `services` bought alone (CRM; a review ask also
 *  Google reviews). Broadcasts (blast) stay with the plan only. */
async function sendUntil(ownerId: string, services: ServiceKey[]): Promise<string | null> {
  for (const s of services) { const u = await serviceExpiry(ownerId, s); if (u) return u; }
  return null;
}

/* ---------------- one stop list, one big switch (launch plan C4, 26 Dec 2026; the rules: bridge/answer-mode.mjs) ----------------
 * Every automatic message to a customer asks here first:
 *   the owner's switch "Stop all automatic sending" (owner_prefs.crm.stopAll; the WhatsApp worker reads the same key), and
 *   the customer's own stop: any lead row of that number with opted_out, or the tag "not-interested".
 * Not asked for what a person sends by hand from a chat (/api/crm/send goes to the bridge itself), nor for the AI's answer to a
 * customer who writes (that follows the who-answers choice). */
const stopAllMemo = new Map<string, { at: number; on: boolean }>();
/** Is the owner's big switch on? Read again after 30 seconds; when the database does not answer, the last known answer stays. */
export async function stopAllOn(ownerId: string): Promise<boolean> {
  const hit = stopAllMemo.get(ownerId);
  if (hit && Date.now() - hit.at < 30_000) return hit.on;
  const r = await restAsService<{ crm: Record<string, unknown> | null }[]>(`owner_prefs?owner_id=eq.${ownerId}&select=crm`).catch(() => null);
  if (!r?.ok) return hit?.on ?? false;
  const on = stopAllIn(Array.isArray(r.data) ? r.data[0]?.crm : null);
  if (stopAllMemo.size > 5000) stopAllMemo.clear();
  stopAllMemo.set(ownerId, { at: Date.now(), on });
  return on;
}
/** The owner's own tap on the switch. The other keys of owner_prefs.crm are kept. False = could not be saved. */
export async function setStopAll(ownerId: string, on: boolean): Promise<boolean> {
  const cur = await restAsService<{ crm: Record<string, unknown> | null }[]>(`owner_prefs?owner_id=eq.${ownerId}&select=crm`).catch(() => null);
  if (!cur?.ok) return false;
  const crm = { ...((Array.isArray(cur.data) ? cur.data[0]?.crm : null) ?? {}) } as Record<string, unknown>;
  if (on) { crm.stopAll = true; crm.stopAllAt = new Date().toISOString(); } else { delete crm.stopAll; delete crm.stopAllAt; }
  const r = await restAsService("owner_prefs", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, crm, updated_at: new Date().toISOString() }) }).catch(() => null);
  if (!r?.ok) return false;
  stopAllMemo.set(ownerId, { at: Date.now(), on });
  return true;
}
/** Why an automatic message must NOT go to this customer now: "all" (the owner's switch), "customer" (they said stop / not interested),
 *  "unsure" (the stop list could not be read: better one message missed than one to somebody who said stop). null = it may go. */
export async function autoStopFor(ownerId: string, phone: string): Promise<"all" | "customer" | "unsure" | null> {
  if (await stopAllOn(ownerId)) return "all";
  const tail = String(phone ?? "").replace(/\D/g, "").slice(-10);
  if (tail.length < 10) return null;
  const r = await restAsService<{ opted_out: boolean | null; tags: string[] | null }[]>(`leads?owner_id=eq.${ownerId}&phone=like.${encodeURIComponent(`*${tail}`)}&select=opted_out,tags&limit=20`).catch(() => null);
  if (!r?.ok) return "unsure";
  return autoStop({ stopAll: false, rows: Array.isArray(r.data) ? r.data : [] });
}

const BRIDGE = process.env.WA_BRIDGE_URL ?? "http://127.0.0.1:8787";
/** How one send through the bridge manager ended.
 *  "sent"    WhatsApp took it.
 *  "unsure"  it was handed over and may have gone: the manager said "still sending" (202 pending), or no answer came in time.
 *            NEVER sent again: better one message missed than the same one twice.
 *  "refused" the worker said no before sending (not linked, logged out, plan): may be tried again, or handed to the owner.
 *  "offline" the manager was not reached, or had no worker to give it to (503): nothing was sent. */
export type SendEnd = "sent" | "unsure" | "refused" | "offline";
export async function sendVia(ownerId: string, expiry: string, body: Record<string, unknown>): Promise<SendEnd> {
  try {
    const r = await fetch(`${BRIDGE}/send`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(25_000),
      headers: { "X-Shubhora-User": ownerId, "X-Shubhora-Plan-Expires": expiry, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const data = (await r.json().catch(() => ({}))) as { pending?: boolean };
    if (r.status === 202 || (r.ok && data.pending)) return "unsure";
    return r.ok ? "sent" : r.status === 503 ? "offline" : "refused";
  } catch (e) {
    // Not reached at all = not sent. Anything else (our own time limit, a connection cut half way) = it may have gone.
    return (e as { cause?: { code?: string } })?.cause?.code === "ECONNREFUSED" ? "offline" : "unsure";
  }
}
/** The number linked by QR, this minute. "off": never linked, or WhatsApp logged it out (a new scan is needed). "down": linked, but not to
 *  be reached right now (reconnecting, the manager restarting). Asking starts nothing for an account that never linked. */
export type LineNow = "on" | "off" | "down";
export async function lineNow(ownerId: string, expiry: string, ms = 20_000): Promise<LineNow> {
  try {
    const r = await fetch(`${BRIDGE}/status`, { cache: "no-store", signal: AbortSignal.timeout(ms), headers: { "X-Shubhora-User": ownerId, "X-Shubhora-Plan-Expires": expiry } });
    const d = (await r.json().catch(() => ({}))) as { state?: string; linked?: boolean };
    return !r.ok ? "down" : d.state === "connected" ? "on" : d.linked === false || d.state === "awaiting_qr" ? "off" : "down";
  } catch { return "down"; }
}
/** Sent, or maybe sent: either way it must not go a second time, by this code or by the owner's hand. */
const went = (end: SendEnd) => end === "sent" || end === "unsure";

/** One message from the owner's linked WhatsApp. False when the number is not linked (or the plan does not allow it), and when the
 *  stop list says no (autoStopFor: the owner stopped all automatic sending, or this customer said stop).
 *  byHand: a person typed this one message to this one customer, or it confirms what the customer just did (a booking, an order):
 *  that is not automatic sending, so the stop list is not asked. */
export async function sendCustomer(ownerId: string, phone: string, text: string, services: ServiceKey[] = ["crm"], opts: { byHand?: boolean } = {}): Promise<boolean> {
  const to = digitsOf(phone);
  if (!to) return false;
  if (!opts.byHand && (await autoStopFor(ownerId, phone))) return false;
  const expiry = await sendUntil(ownerId, services);
  if (!expiry) return false;
  return went(await sendVia(ownerId, expiry, { to, text }));
}

/** Thank-you + review link after a sale. */
/** Where the customer writes the review: Google's own review box of the connected profile, else the card's Maps link. */
export async function googleReviewUrl(ownerId: string, c: OwnerCard | null): Promise<string> {
  return (await reviewUrlFor(ownerId).catch(() => "")) || googleLink(c);
}
/** The review helper page (stars, what they liked, a ready draft, then Google), when there is a Google address to send them on to. */
/** On the owner's own domain when they have one (review.theirshop.com/r), else on ours. */
export const reviewPage = (c: OwnerCard) => {
  const home = cardHome(c.username, c.data?.customDomain);
  return home.startsWith(`${SITE_URL}/`) ? `${SITE_URL}/r/${encodeURIComponent(c.username)}` : `${home}/r`;
};
export async function reviewLinkOf(ownerId: string, c: OwnerCard | null): Promise<string> {
  const g = await googleReviewUrl(ownerId, c);
  return g && c ? reviewPage(c) : g;
}

export function reviewText(c: OwnerCard | null, name: string, hindi: boolean, link?: string): string {
  if (link !== undefined) return reviewAskText({ biz: businessOf(c), name, link, site: siteOf(c), hindi });
  const first = (name || "").split(" ")[0];
  const g = googleLink(c);
  const biz = businessOf(c);
  return hindi
    ? `नमस्ते${first ? ` ${first} जी` : ""} 🙏 *${biz}* को चुनने के लिए धन्यवाद! ${g ? `अगर सेवा अच्छी लगी तो 2 मिनट में Google पर रिव्यू दे दें — इससे हमें बहुत मदद मिलती है:\n${g}` : `अगर सेवा अच्छी लगी तो अपने दोस्तों को हमारा लिंक भेज दें:\n${siteOf(c)}`}\nफिर से मिलते हैं!`
    : `Hi${first ? ` ${first}` : ""} 🙏 Thank you for choosing *${biz}*! ${g ? `If you were happy with us, a 2-minute Google review helps a lot:\n${g}` : `If you were happy with us, do share our link with friends:\n${siteOf(c)}`}\nSee you again!`;
}

/** Ask a customer for a review (after a booking is done or a lead converts). Sends from the owner's WhatsApp; without
 *  one, hands the owner the message. Never throws. */
export async function askForReview(ownerId: string, who: { name: string; phone: string }, ref: string): Promise<void> {
  try {
    if (!who.phone || !digitsOf(who.phone)) return;
    // Stopped (the owner's switch, or this customer said stop): no ask, and nothing handed to the owner to forward either.
    if (await autoStopFor(ownerId, who.phone)) return;
    const [c, prefs] = await Promise.all([cardOf(ownerId), prefsOf(ownerId)]);
    if (!prefs.review_ask) return;
    const hindi = hindiCard(c);
    const link = await reviewLinkOf(ownerId, c);
    // "Rating first" (AI Training → More settings): a number is asked; the WhatsApp worker sends the review link only to 4–5 and
    // alerts the owner on 1–3 (bridge/shop-desk.mjs). Needs the linked number; without it the usual message goes as before.
    if (c?.data?.botRules?.rateFirst) {
      const first = (who.name || "").split(" ")[0];
      const ask = hindi
        ? `नमस्ते${first ? ` ${first} जी` : ""} 🙏 *${businessOf(c)}* को चुनने के लिए धन्यवाद!\nहमारी सेवा आपको कैसी लगी? 1 से 5 में एक नंबर भेज दीजिए ⭐\n(5 = बहुत अच्छी, 1 = ख़राब)`
        : `Hi${first ? ` ${first}` : ""} 🙏 Thank you for choosing *${businessOf(c)}*!\nHow was our service? Please reply with a number from 1 to 5 ⭐\n(5 = very good, 1 = poor)`;
      const to = digitsOf(who.phone), expiry = await sendUntil(ownerId, ["crm", "google"]);
      if (to && expiry && went(await sendVia(ownerId, expiry, { to, text: ask, expect: "rating", reviewLink: link }))) return;
    }
    const text = reviewText(c, who.name, hindi, link);
    if (await sendCustomer(ownerId, who.phone, text, ["crm", "google"])) return;
    const tap = tapLink(who.phone, text);
    await notify(ownerId, "review_ask", {
      title: hindi ? `⭐ ${who.name || "ग्राहक"} से रिव्यू माँगें` : `⭐ Ask ${who.name || "the customer"} for a review`,
      body: hindi ? "धन्यवाद + Google रिव्यू लिंक तैयार है — एक टैप में भेजें।" : "Thank-you + Google review link is ready — send in one tap.",
      path: "/poster/crm", ref: `review:${ref}`,
      whatsappText: hindi ? `⭐ *रिव्यू माँगें*\n${who.name || who.phone} को धन्यवाद और रिव्यू लिंक एक टैप में भेजें:\n${tap}` : `⭐ *Ask for a review*\nSend ${who.name || who.phone} the thank-you and review link in one tap:\n${tap}`,
    });
  } catch (e) { console.error("[review-ask]", e instanceof Error ? e.message : e); }
}

/** Every customer the owner may message: distinct numbers from the CRM, opted-out ones left out. The oldest first, a new one at the end:
 *  an offer goes down this list in rounds and keeps its place by number (lib/offer-round.ts). With the newest first (until 28 Dec 2026)
 *  one new customer moved everybody by a place: the next round wrote to one person twice, and never to the new one. */
export async function customersOf(ownerId: string): Promise<{ name: string; phone: string }[]> {
  const rows = (await restAsService<{ name: string; phone: string; opted_out: boolean | null; tags: string[] | null }[]>(`leads?owner_id=eq.${ownerId}&phone=neq.&select=name,phone,opted_out,tags&order=created_at.desc&limit=3000`)).data ?? [];
  const seen = new Set<string>(); const out: { name: string; phone: string }[] = [];
  // The owner's own team and personal chats sit in the same table (tags "team" / "personal"): an offer or a festival wish to
  // "every customer" never goes to them (23 Dec 2026).
  // "not-interested" (the stop tag) is left out like opted_out (26 Dec 2026): the AI is silent for them, so are offers and wishes.
  const notCustomer = (t: string[] | null) => (t ?? []).some((x) => x === "team" || x === "personal" || x === STOP_TAG);
  for (const r of rows) { const d = digitsOf(r.phone); if (!d || seen.has(d) || r.opted_out || notCustomer(r.tags)) continue; seen.add(d); out.push({ name: r.name ?? "", phone: r.phone }); }
  return out.reverse();
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
/** The same message to every customer, paced (a human's speed, well under WhatsApp's patience). `{name}` in the text
 *  becomes the customer's first name. Returns how many went. Optional: `until` (a Date.now() deadline: no new send is
 *  started after it) and `claim` / `release` (claim a number before sending, false = already sent, skip it; release it
 *  again when the send failed) — the festival cron uses them to resume a big list over several runs without sending
 *  anyone the same wish twice. `complete` is false when the deadline or a gone bridge stopped the list early; `reached` = how many of
 *  the list were dealt with till then. WhatsApp not linked: `linked` false and nothing is tried (until 28 Dec 2026 every number was
 *  refused one after the other and the owner read "sent").
 *  A send that is "unsure" (handed to WhatsApp, no answer in time: see sendVia) keeps its claim and is counted in `unsure`, never
 *  in `sent`: until 26 Dec 2026 its claim was released and the next run sent the same wish again. */
export async function blast(ownerId: string, text: string, opts: { max?: number; from?: number; gapMs?: number; until?: number; claim?: (to: string) => Promise<boolean>; release?: (to: string) => Promise<void> } = {}): Promise<{ sent: number; unsure: number; total: number; plan: boolean; linked: boolean; complete: boolean; reached: number }> {
  const expiry = await ownerPlanExpiry(ownerId);
  const list = await customersOf(ownerId);
  const none = { sent: 0, unsure: 0, total: list.length, plan: !!expiry, linked: true, complete: true, reached: 0 };
  if (!expiry) return { ...none, linked: false };
  // "Stop all automatic sending": nothing goes, and the list is not called finished (a caller that resumes asks again later).
  if (await stopAllOn(ownerId)) return { ...none, complete: false };
  // Reconnecting: a minute's patience, then the caller comes back later.
  let line = await lineNow(ownerId, expiry);
  for (let i = 0; line === "down" && i < 6; i++) { await sleep(opts.gapMs ?? 10_000); line = await lineNow(ownerId, expiry); }
  if (line !== "on") return { ...none, linked: line === "down", complete: line === "off" };
  const max = Math.max(0, opts.max ?? 100);
  let sent = 0, unsure = 0, reached = 0, complete = true;
  // `from`: where in the list this send starts (the "offer to everyone" goes down the list 150 at a time — lib/offer-round.ts).
  // It never wraps round: past the end there is nobody left to send to.
  const off = Math.max(0, Math.round(opts.from ?? 0));
  for (const c of list.slice(off, off + max)) {
    if (opts.until && Date.now() > opts.until) { complete = false; break; }
    if (await stopAllOn(ownerId)) { complete = false; break; }   // switched on while this list was going: it stops here
    const to = digitsOf(c.phone);
    if (opts.claim && !(await opts.claim(to))) { reached++; continue; }
    const body = text.replace(/\{name\}/g, (c.name || "").split(" ")[0] || (/[ऀ-ॿ]/.test(text) ? "जी" : "there"));
    const end = await sendVia(ownerId, expiry, { to, text: body });
    if (end === "sent") sent++;
    else if (end === "unsure") unsure++;                          // the claim stays: this number is not written to again
    else await opts.release?.(to).catch(() => undefined);        // certainly not sent: a later run may try this number again
    if (end === "offline") { complete = false; break; } // bridge gone: stop, do not hammer
    // Refused: only this number, or the whole line (logged out on the phone, reconnecting)? Then all the rest would be refused too.
    if (end === "refused" && (line = await lineNow(ownerId, expiry)) !== "on") { complete = false; break; }
    reached++;
    await sleep(opts.gapMs ?? 2500 + Math.floor(Math.random() * 1500));
  }
  return { sent, unsure, total: list.length, plan: true, linked: line !== "off", complete, reached };
}
