// Part 5 — "preview first, pay later" (18 Dec 2026). People filled the website form, reached the payment and stopped ("pehle website
// bana do, phir payment karunga"); sales executives heard the same. So the website is made FREE as a private PREVIEW, and the payment
// makes it live. The pure part (shared by the server, the screens and src/lib/site-preview.test.mjs):
//   • who may make one (once per account, once per mobile, a global daily cap, a per-franchise and a per-IP daily cap);
//   • how long it shows (PREVIEW_DAYS) and how long the made website is kept after that (KEEP_DAYS) so a late payment still makes it live;
//   • the reminder schedule (3 at most: ~24 h, ~4 days, 6 days = "ends tomorrow"; 10:00–19:00 IST only; never after the payment)
//     and their words (English / Hindi).
// The server part is src/lib/site-preview-server.ts; the table is site_previews (migration 0117, service role only — the preview's
// token must never sit in cards.data, which the anon key can read). Isomorphic: no 'use client', no 'server-only'.
import type { SitePkg } from "@/lib/site-order";

export const PREVIEW_DAYS = 7;
/** Days the made website is kept after the preview ends: a payment inside them still makes it live at once. */
export const KEEP_DAYS = 30;
/** Since 28 Dec 2026 a preview is made by code from a template (no AI, nothing is spent), so the caps only stop a script: no waiting for a
 *  minutes-old account, email and Google logins too, and one phone may make several people's (a sales executive's phone does).
 *  Abuse limits (constants, not env): previews made per IST day in all, per franchise, and from one IP; build tries per preview.
 *  One IP: 25 a day (26 Dec 2026; it was 2). Indian mobile networks put thousands of phones behind one address, so 2 refused real
 *  people; the per-account, per-mobile and per-device rules are what stop a second preview. */
export const PREVIEW_LIMITS = { dayCap: 3000, franchiseDayCap: 300, ipDayCap: 300, buildTries: 3, minAccountAgeMs: 0, staleDays: 3 } as const;
/** The reminders, in hours from the moment the preview was made: ~1 day, ~4 days, 6 days ("ends tomorrow" — its last day). Nothing at the end. */
export const REMINDER_HOURS = [24, 96, 144] as const;
export const REMINDER_WINDOW = { startHour: 10, endHour: 19 } as const;
/** Two reminders to one owner never come closer than this. */
export const REMINDER_GAP_H = 20;

/** The preview's own strip at the foot of the screen, in px. What a website keeps there itself (its phone bar, WhatsApp button, cart…)
 *  is lifted over it. The strip on top is not fixed: every design's header and side columns count from the top of the screen, and a
 *  fixed one hid half of the header (28 Dec 2026). A design's new floating part has to be named here: site-preview.test.mjs looks. */
export const PREVIEW_FOOT = 48;
export const PREVIEW_LIFT = ["adv-app-bar", "cp-float-at", "cr-dock", "ct-bar", "dk-float", "ets-float", "kt-float", "nv-bar", "pf-float", "s1-wa-float", "site-bar", "site-menu", "sr-wa-float"];
export const previewCss = () => `.pv-wrap :is(${PREVIEW_LIFT.map((c) => `.${c}`).join()},.fixed[class*="bottom-"]:not(.pv-foot)){margin-bottom:${PREVIEW_FOOT}px!important}`
  + `.pv-wrap .cx-rib{bottom:${PREVIEW_FOOT}px!important}.pv-wrap .nv-menu{padding-bottom:${PREVIEW_FOOT + 24}px!important}`;

const HOUR = 3600_000, DAY = 24 * HOUR, IST = 5.5 * HOUR;

/** The preview's secret link part: 24+ characters of [A-Za-z0-9_-]. */
export const isPreviewToken = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(t);

/** An Indian mobile as its 10 digits ("" when it is none): the login (p91XXXXXXXXXX@phone…), the metadata phone or a typed number. */
export function normMobile(raw: unknown): string {
  const d = String(raw ?? "").replace(/\D/g, "");
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  return ten.length === 10 && /^[6-9]/.test(ten) ? ten : "";
}
/** The mobile of a mobile-only login (src/lib/phone.ts phoneEmail), else "". */
export const mobileOfLogin = (email: unknown): string => {
  const m = /^p(\d{10,15})@phone\./.exec(String(email ?? ""));
  return m ? normMobile(m[1]) : "";
};

/** The start of the IST day `now` falls in, as a UTC instant (for "previews made today"). */
export const istDayStart = (now = Date.now()): number => Math.floor((now + IST) / DAY) * DAY - IST;
/** 10:00–19:00 IST. */
export function inIstWindow(now = Date.now()): boolean {
  const h = new Date(now + IST).getUTCHours();
  return h >= REMINDER_WINDOW.startHour && h < REMINDER_WINDOW.endHour;
}

/** The account's language → the reminder / preview words: Hindi for a Hindi or Hinglish account ("hi", "hinglish"); English for
 *  "en", an empty or an unknown value. The one rule for the reminders and the /preview page. */
export const isHindiLang = (lang: unknown): boolean => lang === "hi" || lang === "hinglish";

export type PreviewCounts = {
  /** The account has a running website package (or a paid plan): it never gets a preview — it is made for real. */
  paid: boolean;
  /** The account already has (or had) a preview. */
  hasRow: boolean;
  /** The account's identity mobile: ONLY the mobile login (p91…@phone) — sign-up has no OTP, so a typed / metadata phone is never the
   *  identity. "" for an email login (no free preview then). And whether another account's preview has it. */
  mobile: string;
  mobileUsed: boolean;
  /** Extra blockers only: the metadata phone or the set-up business phone already used by another account's preview. */
  bizUsed: boolean;
  /** This browser (the httpOnly device cookie) already made a preview. */
  deviceUsed: boolean;
  /** Milliseconds since the account was made (NaN when unknown = refused). */
  accountAgeMs: number;
  /** The website form is filled: the person's name and the business name. */
  formFilled: boolean;
  dayCount: number;
  franchiseDayCount: number;
  ipDayCount: number;
};
export type PreviewRefusal = "paid" | "had-preview" | "no-details" | "too-new" | "no-mobile" | "mobile-used" | "device-used" | "day-cap" | "franchise-cap" | "ip-cap";

/** May this account make its one free preview now? */
export function previewEligible(c: PreviewCounts): { ok: true } | { ok: false; reason: PreviewRefusal } {
  if (c.paid) return { ok: false, reason: "paid" };
  if (c.hasRow) return { ok: false, reason: "had-preview" };
  if (!c.formFilled) return { ok: false, reason: "no-details" };
  if (PREVIEW_LIMITS.minAccountAgeMs > 0 && !(c.accountAgeMs >= PREVIEW_LIMITS.minAccountAgeMs)) return { ok: false, reason: "too-new" };
  if (c.mobileUsed) return { ok: false, reason: "mobile-used" };
  if (c.dayCount >= PREVIEW_LIMITS.dayCap) return { ok: false, reason: "day-cap" };
  if (c.franchiseDayCount >= PREVIEW_LIMITS.franchiseDayCap) return { ok: false, reason: "franchise-cap" };
  if (c.ipDayCount >= PREVIEW_LIMITS.ipDayCap) return { ok: false, reason: "ip-cap" };
  return { ok: true };
}

/** "too-new" (an account younger than PREVIEW_LIMITS.minAccountAgeMs) is not shown to the person: the screen waits by itself and asks
 *  again (26 Dec 2026). The server says how long is left (`retryInMs`); the screen asks again then, not every few seconds, because
 *  /api/site/preview allows only 5 asks an hour per account. Without that number it asks every 15 seconds. At most 3 minutes and
 *  4 asks in all. */
export const TOO_NEW_WAIT = { stepMs: 15_000, marginMs: 2_000, maxMs: 3 * 60_000, maxAsks: 4 } as const;
/** How long to wait before asking for the preview again after a "too-new" answer, or null = stop waiting and show the refusal.
 *  `waitedMs`: since the first ask; `asks`: asks made so far. */
export function tooNewWait(retryInMs: unknown, waitedMs: number, asks: number): number | null {
  const left = TOO_NEW_WAIT.maxMs - waitedMs;
  if (asks >= TOO_NEW_WAIT.maxAsks || !(left > 0)) return null;
  const told = typeof retryInMs === "number" && Number.isFinite(retryInMs) && retryInMs >= 0;
  const want = told ? Math.min(retryInMs as number, PREVIEW_LIMITS.minAccountAgeMs) + TOO_NEW_WAIT.marginMs : TOO_NEW_WAIT.stepMs;
  return Math.min(want, left);
}

/** What the owner is told when the preview cannot be made (the Pay buttons stay right below it). */
export function refusalText(r: PreviewRefusal, hi: boolean): string {
  const T = (en: string, h: string) => (hi ? h : en);
  switch (r) {
    case "paid": return T("Your website is paid — it is made for real, no preview needed.", "आपकी website का payment हो चुका है — असली website बनेगी, preview की ज़रूरत नहीं।");
    case "had-preview": return T("This account has already had its free preview.", "इस account का free preview पहले ही बन चुका है।");
    case "no-details": return T("Fill your name and business name first.", "पहले अपना नाम और business का नाम भरें।");
    case "too-new": return T("Please wait a minute and tap again.", "एक मिनट रुककर दोबारा दबाएँ।");
    case "no-mobile": return T("The free preview is for accounts made with a mobile number. Pay and go live below.", "Free preview mobile number से बने account के लिए है। नीचे से payment करके live करें।");
    case "mobile-used": return T("A free preview was already made for this mobile number. Pay and go live below.", "इस mobile number के लिए free preview पहले ही बन चुका है। नीचे से payment करके live करें।");
    case "device-used": return T("A free preview was already made on this phone. Pay and go live below.", "इस phone पर free preview पहले ही बन चुका है। नीचे से payment करके live करें।");
    default: return T("Free previews are full for today. Please try tomorrow — or pay and go live now.", "आज के free preview पूरे हो गए। कल try करें — या अभी payment करके live करें।");
  }
}

export type PreviewRowLike = { created_at: string; tries?: number | null; built_at?: string | null; until?: string | null; paid_at?: string | null; reminders?: number | null; last_reminded_at?: string | null; has_data?: boolean };
export type PreviewStatus = "building" | "failed" | "ready" | "ended" | "gone" | "paid";

/** Where a preview stands: being made, failed (never made: its tries used up, or still not made after PREVIEW_LIMITS.staleDays — the
 *  normal Pay buttons then, never an endless "Try again"), showing, ended (kept KEEP_DAYS for a late payment), gone (past that), or
 *  paid. `running`: its build runs right now (the last try is not failed while it runs). */
export function previewStatus(r: PreviewRowLike, now = Date.now(), running = false): PreviewStatus {
  if (r.paid_at) return "paid";
  if (!r.has_data || !r.built_at) {
    if (running) return "building";
    const age = now - Date.parse(r.created_at);
    return (Number(r.tries) || 0) >= PREVIEW_LIMITS.buildTries || !(age < PREVIEW_LIMITS.staleDays * DAY) ? "failed" : "building";
  }
  const until = Date.parse(r.until ?? "");
  if (!Number.isFinite(until) || until > now) return "ready";
  return now - until < KEEP_DAYS * DAY ? "ended" : "gone";
}
/** When a preview made at `builtAt` ends. */
export const previewUntil = (builtAt: number) => new Date(builtAt + PREVIEW_DAYS * DAY).toISOString();
/** Whole days left (rounded up; 0 once it has ended). */
export function daysLeft(until: string | null | undefined, now = Date.now()): number {
  const t = Date.parse(until ?? "");
  return Number.isFinite(t) && t > now ? Math.ceil((t - now) / DAY) : 0;
}

/** "today" or "tomorrow": the IST calendar day the preview ends on, seen from `now` (the third reminder says which). */
export function endDayIst(until: string | null | undefined, now = Date.now()): "today" | "tomorrow" | "later" {
  const t = Date.parse(until ?? "");
  if (!Number.isFinite(t)) return "later";
  const d = Math.round((istDayStart(t) - istDayStart(now)) / DAY);
  return d <= 0 ? "today" : d === 1 ? "tomorrow" : "later";
}

/** Which reminder (1, 2 or 3) is due now, or 0. Counted from the moment the preview was MADE. When the clock missed one (cron down),
 *  only the latest due is sent — never two in a row — and the third only while the preview still runs ("ends tomorrow"). */
export function reminderDue(r: PreviewRowLike, now = Date.now()): 0 | 1 | 2 | 3 {
  if (previewStatus(r, now) !== "ready" || !inIstWindow(now)) return 0;
  const made = Date.parse(r.built_at ?? "");
  if (!Number.isFinite(made)) return 0;
  const sent = Math.max(0, Math.min(REMINDER_HOURS.length, Number(r.reminders) || 0));
  if (sent >= REMINDER_HOURS.length) return 0;
  const last = Date.parse(r.last_reminded_at ?? "");
  if (Number.isFinite(last) && now - last < REMINDER_GAP_H * HOUR) return 0;
  let due = 0;
  REMINDER_HOURS.forEach((h, i) => { if (now >= made + h * HOUR) due = i + 1; });
  return due > sent ? (due as 1 | 2 | 3) : 0;
}

/** The reminder's words (push title/body and the WhatsApp text), English or Hindi by the account's language (isHindiLang). The third
 *  says "ends today" or "ends tomorrow" by `endDay` (endDayIst at send time; "tomorrow" when not given). */
export function reminderText(step: 1 | 2 | 3, o: { hi: boolean; business: string; previewUrl: string; payUrl: string; days: number; plan: SitePkg; price: string; endDay?: "today" | "tomorrow" | "later" }): { title: string; body: string; whatsapp: string } {
  const name = o.business.trim();
  const today = o.endDay === "today";
  const plan = o.plan === "site_premium" ? "Premium" : "Standard";
  if (o.hi) {
    const title = step === 3 ? (today ? "आपकी website का preview आज खत्म होगा" : "आपकी website का preview कल खत्म होगा") : step === 2 ? "आपकी website अभी live नहीं है" : "आपकी website का preview तैयार है";
    const body = step === 3 ? "Payment करें — website 24 से 48 घंटे में live।" : `${name ? `${name} की ` : ""}website देखें — पसंद आए तो confirm करें।`;
    const lead = step === 3
      ? `*${name ? `${name} की ` : ""}website का preview ${today ? "आज" : "कल"} खत्म हो जाएगा* ⏳\nPayment के बाद यही website 24 से 48 घंटे में live हो जाएगी — ग्राहक Google और WhatsApp पर देख सकेंगे।`
      : step === 2
        ? `*${name ? `${name} की ` : ""}website बनकर तैयार है, पर अभी live नहीं है* 🌐\nPreview ${o.days} दिन और खुलेगा। Payment करते ही live।`
        : `*${name ? `${name} की ` : ""}website का preview तैयार है* ✅\nएक बार खोलकर देखें — पसंद आए तो confirm करके payment करें, website 24 से 48 घंटे में live हो जाएगी।`;
    return { title, body, whatsapp: `${lead}\n\nPreview: ${o.previewUrl}\n\nPayment (${plan} — ${o.price} / साल): ${o.payUrl}` };
  }
  const title = step === 3 ? (today ? "Your website preview ends today" : "Your website preview ends tomorrow") : step === 2 ? "Your website is not live yet" : "Your website preview is ready";
  const body = step === 3 ? "Pay and it goes live in 24 to 48 hours." : `See ${name ? `${name}'s ` : "your "}website — confirm it if you like it.`;
  const lead = step === 3
    ? `*${name ? `${name}: your` : "Your"} website preview ends ${today ? "today" : "tomorrow"}* ⏳\nPay and this same website goes live in 24 to 48 hours — customers find it on Google and WhatsApp.`
    : step === 2
      ? `*${name ? `${name}: your` : "Your"} website is made but not live yet* 🌐\nThe preview stays open ${o.days} more day${o.days === 1 ? "" : "s"}. Pay and it goes live.`
      : `*${name ? `${name}: your` : "Your"} website preview is ready* ✅\nOpen it once — if you like it, confirm and pay, and it goes live in 24 to 48 hours.`;
  return { title, body, whatsapp: `${lead}\n\nPreview: ${o.previewUrl}\n\nPay (${plan} — ${o.price} / year): ${o.payUrl}` };
}
