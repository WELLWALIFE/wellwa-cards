// The owner's numbers (round 6 of docs/website-framework.md — owner: "kahan se visitors aaye (Google / WhatsApp / Instagram / ads),
// kaun se button dabaye, kitni booking; speed aur error alerts"). Pure parts only, shared by /api/poster/numbers, /poster/numbers and
// /api/cron/site-alerts, and unit-tested in owner-numbers.test.mjs:
//   * sourceOf   — a visit's raw ?src= / utm_* / referrer (as src/lib/track.ts writes them into card_events) → one of seven plain buckets;
//   * buttonOf   — a raw click target (site-whatsapp, adv-kt-order-wa, adv-sr-hero-primary …) → WhatsApp / Call / Directions / Book /
//                  Order / Other;
//   * periodDays — Today / 7 days / 30 days as India calendar days, never more than 31;
//   * aggregate  — event rows (one per event, or grouped rows with a count `n` from the 0105 SQL function) → the page's numbers;
//   * siteAlerts — what is wrong with a website today (quality score under 75, the site answering errors), for the daily WhatsApp.
// Nothing here is invented: every number is a count of the card's own rows.

export type Period = "today" | "7d" | "30d";
export const PERIODS: Period[] = ["today", "7d", "30d"];
export const MAX_DAYS = 31;

export type SourceKey = "google" | "whatsapp" | "instagram" | "facebook" | "poster" | "ads" | "qr" | "direct";
export const SOURCES: SourceKey[] = ["google", "whatsapp", "instagram", "facebook", "poster", "ads", "qr", "direct"];
export type ButtonKey = "whatsapp" | "call" | "directions" | "book" | "order" | "save" | "join" | "other";
export const BUTTONS: ButtonKey[] = ["whatsapp", "call", "directions", "book", "order", "save", "join", "other"];

export const SOURCE_LABEL: Record<SourceKey, { en: string; hi: string; why: { en: string; hi: string } }> = {
  google: { en: "Google", hi: "Google", why: { en: "Found you on Google search or Maps.", hi: "Google search या Maps से आए।" } },
  whatsapp: { en: "WhatsApp", hi: "WhatsApp", why: { en: "Opened a link sent on WhatsApp or your status.", hi: "WhatsApp या status पर भेजे link से आए।" } },
  instagram: { en: "Instagram", hi: "Instagram", why: { en: "Came from Instagram (bio, story or post).", hi: "Instagram (bio, story, post) से आए।" } },
  facebook: { en: "Facebook", hi: "Facebook", why: { en: "Came from a Facebook post or page.", hi: "Facebook post या page से आए।" } },
  poster: { en: "Daily poster", hi: "रोज़ का poster", why: { en: "Opened the link under your daily poster (WhatsApp status, Facebook, a share).", hi: "आपके रोज़ के poster के नीचे वाले link से आए (WhatsApp status, Facebook, share)।" } },
  ads: { en: "Ads", hi: "Ads", why: { en: "Came from a paid ad (a link with a campaign tag).", hi: "Paid ad (campaign वाले link) से आए।" } },
  qr: { en: "QR code", hi: "QR code", why: { en: "Scanned your QR code.", hi: "आपका QR code scan किया।" } },
  direct: { en: "Direct / other", hi: "सीधे / दूसरे", why: { en: "Typed the link, a saved link, or a place we cannot tell.", hi: "Link खुद खोला, save किया हुआ, या पता नहीं चला।" } },
};

export const BUTTON_LABEL: Record<ButtonKey, { en: string; hi: string }> = {
  whatsapp: { en: "WhatsApp", hi: "WhatsApp" },
  call: { en: "Call", hi: "Call" },
  directions: { en: "Directions", hi: "रास्ता (Map)" },
  book: { en: "Book", hi: "Booking" },
  order: { en: "Order", hi: "Order" },
  save: { en: "Saved contact / shared", hi: "Contact save / share" },
  join: { en: "Join / sign up", hi: "Join / sign up" },
  other: { en: "Other", hi: "दूसरे बटन" },
};

const low = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");

/** The host of a referrer, whether it came as a full URL or as a bare host (the 0105 SQL function keeps only the host). */
export function refHost(referrer: unknown): string {
  const r = low(referrer);
  if (!r) return "";
  const m = /^[a-z][a-z0-9+.-]*:\/\/([^/:?#]+)/.exec(r);
  return (m ? m[1] : r.split(/[/:?#]/)[0]).replace(/^www\./, "");
}

const PAID_MEDIUM = /^(cpc|ppc|cpm|paid|paid[_-]?social|paidsocial|ad|ads|display|sponsored|banner|boost(ed)?)$/;

/** One word (?src= or utm_source) → a bucket, or null when it says nothing we know. */
function sourceWord(w: string): SourceKey | null {
  if (!w) return null;
  if (/^poster/.test(w)) return "poster"; // the card link under a daily poster carries ?src=poster, wherever it was posted
  if (/(^|[^a-z])(qr|scan|nfc)([^a-z]|$)|^qr/.test(w)) return "qr";
  if (/whatsapp|^wa$|^wa[-_]|status|wa\.me/.test(w)) return "whatsapp";
  if (/insta|^ig$|^ig[-_]/.test(w)) return "instagram";
  if (/facebook|^fb$|^fb[-_]|^meta$/.test(w)) return "facebook";
  if (/google|^gmb$|^gbp$|maps/.test(w)) return "google";
  return null;
}

/** Where a visit came from. Paid tags first (an ad on Instagram is an Ad), then the share tag / utm_source, then the referrer. */
export function sourceOf(v: { src?: unknown; utm_source?: unknown; utm_medium?: unknown; utm_campaign?: unknown; has_campaign?: unknown; referrer?: unknown; ref_host?: unknown }): SourceKey {
  const medium = low(v.utm_medium), src = low(v.src), us = low(v.utm_source);
  if (v.has_campaign === true || low(v.utm_campaign) || PAID_MEDIUM.test(medium) || /^(ad|ads|fbads|gads|adwords)$/.test(src)) return "ads";
  const fromTag = sourceWord(us) ?? sourceWord(src);
  if (fromTag) return fromTag;
  const host = refHost(v.ref_host ?? v.referrer);
  if (host) {
    if (/(^|\.)google\.[a-z.]+$|^maps\.app\.goo\.gl$|^g\.co$|googleusercontent/.test(host)) return "google";
    if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
    if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(host)) return "facebook";
    if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return "whatsapp";
  }
  return "direct";
}

/** What a tapped button was, in the owner's words. Raw targets come from the basic page (site-whatsapp, site-bar-phone, primary-call,
 *  whatsapp …) and the Premium designs (adv- + kt-order-wa, sr-hero-primary, book-open …). */
export function buttonOf(target: unknown): ButtonKey {
  const t = low(target).replace(/^adv-/, "");
  if (!t) return "other";
  if (/-instead$/.test(t)) return /call|phone/.test(t) ? "call" : /wa|whatsapp/.test(t) ? "whatsapp" : "other";
  if (/(^|-)(map|maps|directions?|location)(-|$)/.test(t)) return "directions";
  if (/book-shut/.test(t)) return "other";
  if (/(^|-)(book|booking|appointment|slot|schedule)(-|$)/.test(t)) return "book";
  if (/(^|-)(order|cart|zomato|swiggy|quote)(-|$)|^kt-float$/.test(t)) return /(^|-)(call|phone)(-|$)/.test(t) ? "call" : "order";
  // Seen live 5 Dec 2026: 86% of one owner's taps fell in "Other" — the real names below were not known yet.
  if (/(^|-)(join|signup|start)(-|$)|^shubhora-(join|more|bar)$|^popup-join$/.test(t)) return "join";
  if (/^(vcard|share|share-copy|share-whatsapp|product-share|proof-share|contact-copy|upi|upi-copy)$/.test(t)) return "save";
  if (/whatsapp|(^|-)wa\d*(-|$)|(^|-)(enquire|ask|reach|compose)(-|$)|^ask-|(^|-)float$|^sr-hero-primary$/.test(t)) return "whatsapp";
  if (/(^|-)(call|phone|tel|hotline|number)(-|$)/.test(t)) return "call";
  if (/(^|-)map[a-z]*(-|$)/.test(t)) return "directions";
  return "other";
}

const IST = 5.5 * 3600_000;
/** An instant → its India calendar day, yyyy-mm-dd. */
export const istDay = (iso: string | number | Date) => new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 10);

/** The days a period covers (India calendar days, oldest first, today last) and the instant it starts (India midnight). */
export function periodDays(p: Period, now = Date.now()): { since: string; days: string[] } {
  const n = Math.min(MAX_DAYS, p === "today" ? 1 : p === "7d" ? 7 : 30);
  const today = istDay(now);
  const midnight = Date.parse(`${today}T00:00:00Z`) - IST;
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) days.push(istDay(midnight - i * 86400_000));
  return { since: new Date(midnight - (n - 1) * 86400_000).toISOString(), days };
}
export const isPeriod = (v: unknown): v is Period => v === "today" || v === "7d" || v === "30d";

/** One event, or a group of `n` alike events (the 0105 SQL function). `day` (India) or `created_at`. */
export type EventRow = {
  kind: string; target?: string | null; n?: number | string | null; day?: string | null; created_at?: string | null;
  src?: string | null; utm_source?: string | null; utm_medium?: string | null; utm_campaign?: string | null; has_campaign?: boolean | null;
  referrer?: string | null; ref_host?: string | null;
};
export type Numbers = {
  views: number; taps: number;
  perDay: { day: string; views: number; taps: number }[];
  sources: { key: SourceKey; n: number }[];
  buttons: { key: ButtonKey; n: number }[];
};

/** Rows → the page's numbers. Rows outside the given days are ignored; buckets with nothing are left out, biggest first. */
export function aggregate(rows: EventRow[], days: string[]): Numbers {
  const want = new Set(days);
  const perDay = new Map(days.map((d) => [d, { day: d, views: 0, taps: 0 }]));
  const src = new Map<SourceKey, number>(), btn = new Map<ButtonKey, number>();
  let views = 0, taps = 0;
  for (const r of rows) {
    const n = Math.max(0, Math.floor(Number(r.n ?? 1)) || 0);
    if (!n) continue;
    const day = r.day ? String(r.day).slice(0, 10) : r.created_at ? istDay(r.created_at) : "";
    if (!want.has(day)) continue;
    const d = perDay.get(day)!;
    if (r.kind === "view") {
      views += n; d.views += n;
      const k = sourceOf(r); src.set(k, (src.get(k) ?? 0) + n);
    } else if (r.kind === "click") {
      taps += n; d.taps += n;
      const k = buttonOf(r.target); btn.set(k, (btn.get(k) ?? 0) + n);
    }
  }
  const sorted = <K extends string>(m: Map<K, number>, order: K[]) => order.filter((k) => m.get(k)).map((key) => ({ key, n: m.get(key)! })).sort((a, b) => b.n - a.n);
  return { views, taps, perDay: days.map((d) => perDay.get(d)!), sources: sorted(src, SOURCES), buttons: sorted(btn, BUTTONS) };
}

/* ---------------- the daily site alert ---------------- */

export const QUALITY_FLOOR = 75;
export type SiteAlert = { key: "quality" | "down"; ref: string; en: string; hi: string };

/** What is wrong with one website today. Only real trouble: a quality score under 75 from a check of the last 8 days, or an address
 *  that answered an error (or nothing). `opens` = each public address and whether it opened (null = could not tell → no alert). */
export function siteAlerts(input: { quality?: { score?: unknown; at?: unknown } | null; opens?: { url: string; ok: boolean | null; status?: number }[]; now?: number }): SiteAlert[] {
  const now = input.now ?? Date.now();
  const out: SiteAlert[] = [];
  const q = input.quality;
  const score = typeof q?.score === "number" && Number.isFinite(q.score) ? Math.round(q.score) : null;
  const at = typeof q?.at === "string" ? Date.parse(q.at) : NaN;
  if (score !== null && score < QUALITY_FLOOR && Number.isFinite(at) && now - at <= 8 * 86400_000 && at <= now + 3600_000) {
    out.push({ key: "quality", ref: `quality:${q!.at}`,
      en: `Your website's quality check scored ${score}/100 (below ${QUALITY_FLOOR}). Open the editor and fix what it lists.`,
      hi: `आपकी website की quality जाँच में ${score}/100 आए (${QUALITY_FLOOR} से कम)। Editor खोलकर बताई गई चीज़ें ठीक करें।` });
  }
  const down = (input.opens ?? []).filter((o) => o.ok === false);
  if (down.length) {
    const what = down.map((o) => `${o.url.replace(/^https?:\/\//, "")}${o.status ? ` (${o.status})` : ""}`).join(", ");
    out.push({ key: "down", ref: `down:${istDay(now)}`,
      en: `Your website did not open just now: ${what}. Visitors see an error. Please check it, or tell us on WhatsApp.`,
      hi: `आपकी website अभी नहीं खुली: ${what}। Visitors को error दिख रहा है। एक बार देखें, या हमें WhatsApp पर बताएँ।` });
  }
  return out;
}
