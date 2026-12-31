// "Tell the manager, it does it" (owner, 24 Dec 2026: "app ke andar jo kuch karna ho — website edit, poster change — sirf manager
// ko bol ke kara paaye; manager karke dega"). The rules and the words: what the AI may answer with, how its answer is checked, how a
// name the owner said is matched to a real record, and what the owner is shown before anything is done. The AI only ever picks from
// the list of actions below and names things; it never sees an id and never writes a record. Nothing here reads or writes: the server
// part is src/lib/gm-tell-server.ts. No 'use client', no 'server-only'.
import { cleanEvent, cleanWrite, type Draft, type EventWant, type WriteWant } from "@/lib/gm-help-calc";
import { OUTSIDE, OUTSIDE_KEYS } from "@/lib/outside-help";
import type { EditOp } from "@/lib/card-edits";
import { cleanDays, cleanKind, cleanTimes } from "@/lib/partner-calc";
import { nearYear } from "@/lib/near-year";
import { asVoice } from "@/lib/voice-text";
import { toolNames, type SayNext } from "@/lib/gm-guide";

export const STAGES = ["new", "contacted", "interested", "follow_up", "visit_fixed", "visit_done", "converted", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export const TASK_TYPES = ["call", "whatsapp", "visit", "meeting", "other"] as const;
export type TaskType = (typeof TASK_TYPES)[number];
export const PAY_MODES = ["cash", "upi", "card", "bank"] as const;
export type PayMode = (typeof PAY_MODES)[number];

/* ---------------- the business's own details it may fill in ---------------- */
/** What the owner may tell it about the business (phase 3: "what is still missing", filled by telling). Not here on purpose: the
 *  business name, the city, the phone number, the logo and the photos: other things are made from those (posters, the login, the
 *  card's face), so they stay on the Setup screen. */
export const BIZ_FIELDS = ["address", "hours", "about", "map", "gstin", "upi", "whatsapp", "instagram", "facebook", "youtube", "since", "areas"] as const;
export type BizField = (typeof BIZ_FIELDS)[number];
export const BIZ_NAMES: Record<BizField, { en: string; hi: string }> = {
  address: { en: "Address", hi: "पता" }, hours: { en: "Timings", hi: "खुलने का समय" }, about: { en: "About the business", hi: "बिज़नेस के बारे में" }, map: { en: "Google Maps link", hi: "Google Maps का लिंक" },
  gstin: { en: "GST number", hi: "GST नंबर" }, upi: { en: "UPI ID", hi: "UPI ID" }, whatsapp: { en: "WhatsApp number", hi: "WhatsApp नंबर" }, instagram: { en: "Instagram", hi: "Instagram" },
  facebook: { en: "Facebook", hi: "Facebook" }, youtube: { en: "YouTube", hi: "YouTube" }, since: { en: "In business since", hi: "कब से काम कर रहे हैं" }, areas: { en: "Areas served", hi: "किन इलाक़ों में काम" },
};
/** Where each is kept: the account's business details, or the saved answers on the profile (card facts). */
export const BIZ_STORE: Record<BizField, "meta" | "facts"> = { address: "meta", about: "meta", map: "meta", gstin: "meta", hours: "facts", upi: "facts", whatsapp: "facts", instagram: "facts", facebook: "facts", youtube: "facts", since: "facts", areas: "facts" };
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
const UPI = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.]{1,63}$/;
/** The value as it is kept, or "" when what was said cannot be this thing (the owner is then asked again, nothing is guessed). */
export function bizValue(field: BizField, raw: string, thisYear = new Date().getFullYear()): string {
  const v = (raw ?? "").trim();
  switch (field) {
    case "address": { const t = v.replace(/[ \t]+/g, " ").slice(0, 200); return t.length >= 8 ? t : ""; }
    case "hours": { const t = v.replace(/[ \t]+/g, " ").slice(0, 240); return t.length >= 4 && /\d|24|always|हमेशा|बजे/i.test(t) ? t : ""; }
    case "about": { const t = v.replace(/[ \t]+/g, " ").slice(0, 1200); return t.length >= 30 ? t : ""; }
    case "map": return /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|g\.co\/kgs|share\.google)\/?\S*$/i.test(v) && v.length <= 300 ? v : "";
    case "gstin": { const t = v.toUpperCase().replace(/[^0-9A-Z]/g, ""); return GSTIN.test(t) ? t : ""; }
    case "upi": { const t = v.toLowerCase().replace(/\s+/g, ""); return UPI.test(t) ? t : ""; }
    case "whatsapp": { const d = v.replace(/\D/g, ""); const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d; return /^[6-9]\d{9}$/.test(ten) ? ten : ""; }
    case "instagram": case "facebook": case "youtube": {
      const t = v.replace(/\s+/g, "").slice(0, 200);
      if (/^https?:\/\//i.test(t)) return new RegExp(`^https://([a-z0-9-]+\\.)*${field === "youtube" ? "(youtube\\.com|youtu\\.be)" : `${field}\\.com`}/\\S+$`, "i").test(t) ? t : "";
      const h = t.replace(/^@/, "");
      return /^[A-Za-z0-9._-]{2,60}$/.test(h) ? h : "";
    }
    case "since": { const y = Number((v.match(/\b(1[89]\d{2}|20\d{2})\b/) ?? [])[1]); return y >= 1800 && y <= thisYear ? String(y) : ""; }
    case "areas": { const t = v.replace(/[ \t]+/g, " ").slice(0, 200); return t.length >= 3 ? t : ""; }
  }
}

/* ---------------- its own channels (phase 5) ---------------- */
export const PLACES = ["facebook", "instagram", "google"] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_NAMES: Record<Place, string> = { facebook: "Facebook", instagram: "Instagram", google: "Google" };
/** One review or comment and the answer that will be sent to it. */
export type ReplyPlan = { provider: Place; item_id: string; kind: "review" | "comment"; author: string; rating: number | null; text: string; reply: string };
export const stars = (n: number | null) => (n && n >= 1 && n <= 5 ? `${"★".repeat(Math.round(n))}${"☆".repeat(5 - Math.round(n))}` : "");

/* ---------------- what the AI may ask for ---------------- */
/** What the bill book can make on being told: a bill, an estimate, or a paper (lib/papers.ts). */
export const BILL_TYPES = ["sale", "estimate", "proforma", "order", "challan"] as const;
export type BillType = (typeof BILL_TYPES)[number];
export type WantLine = { name: string; alt: string; qty: number; price: number | null };
/** One thing the owner wants done, as the AI read it. Amounts are rupees. A value the owner did not say is null / "" — the app then
 *  asks for it, it is never guessed. */
export type Want =
  | { do: "site_edit"; words: string }
  | { do: "price"; name: string; alt: string; price: number | null; mrp: number | null; where: "" | "site" | "bill" }
  | { do: "product_add"; name: string; price: number | null; mrp: number | null; about: string }
  | { do: "product_off"; name: string; alt: string }
  | { do: "item_add"; name: string; price: number | null; qty: number | null }
  | { do: "stock"; name: string; alt: string; mode: "set" | "add" | "less"; qty: number | null }
  | { do: "poster_make"; idea: string }
  | { do: "poster_words"; title: string; sub: string; offer: string; note: string }
  | { do: "lead_add"; name: string; phone: string; city: string; note: string }
  | { do: "lead_note"; who: string; alt: string; note: string }
  | { do: "lead_stage"; who: string; alt: string; stage: Stage | ""; reason: string }
  | { do: "lead_task"; who: string; alt: string; type: TaskType; title: string; at: string }
  | { do: "bill"; type: BillType; customer: string; phone: string; lines: WantLine[]; paid: "" | PayMode; discount: number }
  | { do: "bill_pay"; who: string; alt: string; amount: number | null; mode: "" | PayMode }
  | { do: "work"; to: string; alt: string; title: string; at: string }
  | { do: "remind"; title: string; at: string; /** a reminder that repeats (the caring partner, src/lib/partner-calc.ts); absent for a one-time to-do */ repeat?: "daily" | "weekly" | "monthly"; times?: string[]; days?: number[]; until?: string; kind?: string }
  | { do: "biz_set"; field: BizField; value: string }
  | { do: "post_today"; where: Place[] }
  | { do: "review_reply"; who: string; alt: string; text: string; only: "" | "review" | "comment" }
  | { do: "google_post"; text: string }
  | { do: "blog_write"; topic: string }
  | { do: "ad_set"; which: string; alt: string; act: "pause" | "resume" | "budget"; rupees: number | null }
  | { do: "offer"; text: string; from: string; till: string }
  | { do: "dues_remind"; who: string; alt: string }
  | { do: "ticket"; who: string; phone: string; problem: string; urgent: boolean }
  | { do: "po"; supplier: string; alt: string; low: boolean; lines: { name: string; alt: string; qty: number | null }[] }
  | { do: "seo_fix" }
  | { do: "catalogue" }
  | { do: "rule"; title: string; ask: string; source: "records" | "web"; repeat: "" | "daily" | "weekly" | "monthly"; times: string[]; days: number[]; on_day: number | null; until: string }
  | { do: "rule_off"; which: string; alt: string };
export type Routed =
  | { kind: "do"; wants: Want[] }
  | { kind: "answer" }                                   // a question about the business: answered from the records, not here
  | { kind: "ask"; question: string; fields: string[] }  // something needed was not said; `fields`: when it is more than one thing, each one's label (the screen shows a small form)
  | { kind: "cannot"; screen: string }                   // not in its hands yet: the screen where the owner can do it
  | { kind: "open"; screen: string }                     // the owner only wants to be on a screen, to do it themself there
  | { kind: "hello" }                                    // talk, not work: a greeting, thanks, how the owner feels
  // The app itself (29 Dec 2026): how a tool is used, what is filled where and why (gm-guide.ts); and where a new owner begins.
  | { kind: "guide"; about: string }
  | { kind: "start"; /** put the step that is on now aside first */ skip?: true }
  // The business plan (30 Dec 2026): asked for, or an answer to one of its questions (lib/gm-plan.ts).
  | { kind: "plan" }
  // What it prepares on other people's apps and sites (27 Dec 2026): looked up on the web, written ready to send, put into the calendar,
  // the Google profile, and the papers for a registration or a listing. None of these changes anything, so none needs a card.
  | { kind: "web"; question: string; links: string[] }
  | { kind: "write"; want: WriteWant }
  | { kind: "event"; event: EventWant }
  | { kind: "profile" }
  | { kind: "gform"; about: string }
  | { kind: "outside"; key: string }
  // A job on ANOTHER website through the live-window browser (src/lib/live-browser.ts), only offered while the key and the shop's switch are on.
  | { kind: "browse"; job: string; site: string }
  | { kind: "none" };                                    // the answer could not be read

const S = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** A plain amount in rupees: never negative, at most ten crore, two decimals. null when it is not a number. */
export function amount(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^₹?\s*[\d,]+(\.\d+)?$/.test(v.trim()) ? Number(v.replace(/[₹,\s]/g, "")) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 1e9 ? Math.round(n * 100) / 100 : null;
}
const whole = (v: unknown, max = 1e6): number | null => { const n = amount(v); return n !== null && Number.isInteger(n) && n <= max ? n : null; };
const above0 = (v: unknown): number | null => { const n = amount(v); return n !== null && n > 0 ? n : null; };
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** "2026-12-25T11:00", India time, as the AI is asked to write it. "" when it is anything else. */
const at = (v: unknown) => { const s = S(v, 20); return AT.test(s) && !Number.isNaN(Date.parse(`${s}:00+05:30`)) ? nearYear(s) : ""; };
/** That time as the database keeps it. */
export const atIso = (v: string) => new Date(`${v}:00+05:30`).toISOString();
const dayOnly = (v: unknown) => { const d = S(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00+05:30`)) ? nearYear(d) : ""; };
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const mode = (v: unknown): "" | PayMode => (PAY_MODES.includes(v as PayMode) ? (v as PayMode) : "");

function cleanWant(raw: unknown): Want | null {
  const o = obj(raw), name = S(o.name, 100), alt = S(o.alt, 100), who = S(o.who, 80);
  switch (o.do) {
    case "site_edit": { const words = S(o.words, 600); return words.length >= 3 ? { do: "site_edit", words } : null; }
    case "price": return name ? { do: "price", name, alt, price: above0(o.price), mrp: above0(o.mrp), where: o.where === "site" || o.where === "bill" ? o.where : "" } : null;
    case "product_add": return name.length >= 2 ? { do: "product_add", name: name.slice(0, 60), price: above0(o.price), mrp: above0(o.mrp), about: S(o.about, 240) } : null;
    case "product_off": return name ? { do: "product_off", name, alt } : null;
    case "item_add": return name.length >= 2 ? { do: "item_add", name, price: above0(o.price), qty: whole(o.qty) } : null;
    case "stock": return name ? { do: "stock", name, alt, mode: oneOf(o.mode, ["set", "add", "less"] as const, "set"), qty: whole(o.qty) } : null;
    case "poster_make": { const idea = S(o.idea, 300); return idea.length >= 3 ? { do: "poster_make", idea } : null; }
    case "poster_words": { const w = { title: S(o.title, 120), sub: S(o.sub, 120), offer: S(o.offer, 120), note: S(o.note, 300) }; return w.title || w.sub || w.offer || w.note ? { do: "poster_words", ...w } : null; }
    case "lead_add": return { do: "lead_add", name: S(o.name, 80), phone: S(o.phone, 24), city: S(o.city, 60), note: S(o.note, 500) };
    case "lead_note": { const note = S(o.note, 500); return who && note ? { do: "lead_note", who, alt, note } : null; }
    case "lead_stage": return who ? { do: "lead_stage", who, alt, stage: STAGES.includes(o.stage as Stage) ? (o.stage as Stage) : "", reason: S(o.reason, 200) } : null;
    case "lead_task": return who ? { do: "lead_task", who, alt, type: oneOf(o.type, TASK_TYPES, "call"), title: S(o.title, 120), at: at(o.at) } : null;
    case "bill": {
      const lines = (Array.isArray(o.lines) ? o.lines : []).slice(0, 12).map((x): WantLine => { const l = obj(x); return { name: S(l.name, 100), alt: S(l.alt, 100), qty: Math.max(1, whole(l.qty, 9999) ?? 1), price: above0(l.price) }; }).filter((l) => l.name);
      return lines.length ? { do: "bill", type: oneOf(o.type, BILL_TYPES, "sale"), customer: S(o.customer, 80), phone: S(o.phone, 24), lines, paid: mode(o.paid), discount: amount(o.discount) ?? 0 } : null;
    }
    case "bill_pay": return who ? { do: "bill_pay", who, alt, amount: above0(o.amount), mode: mode(o.mode) } : null;
    case "work": { const title = S(o.title, 200), to = S(o.to, 80); return to && title.length >= 2 ? { do: "work", to, alt, title, at: at(o.at) } : null; }
    case "remind": {
      const title = S(o.title, 200); if (title.length < 2) return null;
      // A reminder that repeats keeps every clock time, its weekdays, its last day and its kind (launch list A1).
      const times = cleanTimes(o.times), days = cleanDays(o.days), kind = cleanKind(o.kind), until = S(o.until, 10);
      const repeat = o.repeat === "daily" || o.repeat === "weekly" || o.repeat === "monthly" ? o.repeat : days.length ? "daily" : "";
      if (!repeat) return { do: "remind", title, at: at(o.at), ...(kind ? { kind } : {}) };
      return { do: "remind", title, at: "", repeat, times, days, until: /^\d{4}-\d{2}-\d{2}$/.test(until) && !Number.isNaN(Date.parse(until)) ? until : "", kind };
    }
    // The value is checked when the card is made (bizValue): a wrong one is asked for again, in words, not dropped here.
    case "biz_set": { const value = (typeof o.value === "string" ? o.value : typeof o.value === "number" ? String(o.value) : "").replace(/[ \t]+/g, " ").trim().slice(0, 1200); return BIZ_FIELDS.includes(o.field as BizField) && value ? { do: "biz_set", field: o.field as BizField, value } : null; }
    case "post_today": return { do: "post_today", where: [...new Set((Array.isArray(o.where) ? o.where : []).filter((x): x is Place => PLACES.includes(x as Place)))] };
    case "review_reply": return { do: "review_reply", who, alt, text: S(o.text, 600), only: o.only === "review" || o.only === "comment" ? o.only : "" };
    case "google_post": { const text = (typeof o.text === "string" ? o.text : "").replace(/[ \t]+/g, " ").trim().slice(0, 1500); return text.length >= 10 ? { do: "google_post", text } : null; }
    case "blog_write": { const topic = S(o.topic, 200); return topic.length >= 3 ? { do: "blog_write", topic } : null; }
    case "ad_set": { const act = oneOf(o.act, ["pause", "resume", "budget"] as const, "pause"); return o.act === act ? { do: "ad_set", which: S(o.which, 80), alt, act, rupees: act === "budget" ? whole(o.rupees) : null } : null; }
    case "offer": { const text = S(o.text, 60); return text.length >= 3 ? { do: "offer", text, from: dayOnly(o.from), till: dayOnly(o.till) } : null; }
    case "dues_remind": return { do: "dues_remind", who, alt };
    case "ticket": { const problem = S(o.problem, 200); return problem.length >= 3 ? { do: "ticket", who, phone: cleanPhone(S(o.phone, 20)), problem, urgent: o.urgent === true } : null; }
    case "po": {
      const lines = (Array.isArray(o.lines) ? o.lines : []).slice(0, 12).map((l) => (l && typeof l === "object" ? (l as Record<string, unknown>) : {})).map((l) => ({ name: S(l.name, 80), alt: S(l.alt, 80), qty: whole(l.qty) })).filter((l) => l.name);
      const low = o.low === true && !lines.length;
      return lines.length || low ? { do: "po", supplier: S(o.supplier, 80), alt, low, lines } : null;
    }
    case "seo_fix": return { do: "seo_fix" };
    case "catalogue": return { do: "catalogue" };
    case "rule": {
      const ask = S(o.ask, 600), title = S(o.title, 160) || ask.slice(0, 120); if (ask.length < 3) return null;
      const n = o.on_day === null || o.on_day === undefined || o.on_day === "" ? NaN : Number(o.on_day), until = dayOnly(o.until);
      return { do: "rule", title, ask, source: o.source === "web" ? "web" : "records", repeat: o.repeat === "daily" || o.repeat === "weekly" || o.repeat === "monthly" ? o.repeat : "", times: cleanTimes(o.times).slice(0, 3), days: cleanDays(o.days), on_day: Number.isInteger(n) && n >= 0 && n <= 31 ? n : null, until };
    }
    case "rule_off": return { do: "rule_off", which: S(o.which, 160), alt };
    default: return null;
  }
}
/** The AI's answer, checked: an unknown shape is dropped, every value is capped, at most three things at once. Only the business's own
 *  details may be more: whoever tells address, timings, UPI and Instagram in one breath is not asked to say half of it again. */
export function cleanRouted(raw: unknown): Routed {
  const o = obj(raw);
  switch (o.kind) {
    case "do": { const acts: unknown[] = Array.isArray(o.actions) ? o.actions : [], wants = acts.slice(0, acts.every((a) => obj(a).do === "biz_set") ? BIZ_FIELDS.length : 3).map(cleanWant).filter((w): w is Want => !!w); return wants.length ? { kind: "do", wants } : { kind: "none" }; }
    case "answer": return { kind: "answer" };
    case "ask": { const question = S(o.question, 300); return question ? { kind: "ask", question, fields: (Array.isArray(o.fields) ? o.fields : []).filter((x): x is string => typeof x === "string").map((x) => S(x, 40)).filter(Boolean).slice(0, 4) } : { kind: "none" }; }
    case "guide": return { kind: "guide", about: S(o.about, 120) };
    case "start": return o.skip === true ? { kind: "start", skip: true } : { kind: "start" };
    case "plan": return { kind: "plan" };
    case "open": case "cannot": { const screen = S(o.screen, 30); return { kind: o.kind, screen: Object.hasOwn(SCREENS, screen) ? screen : "tools" }; }
    case "hello": return { kind: "hello" };
    case "web": { const question = S(o.question, 600); return question.length >= 3 ? { kind: "web", question, links: (Array.isArray(o.links) ? o.links : []).filter((x): x is string => typeof x === "string").slice(0, 3).map((x) => x.trim().slice(0, 500)).filter(Boolean) } : { kind: "none" }; }
    case "write": { const want = cleanWrite(o); return want ? { kind: "write", want } : { kind: "none" }; }
    case "event": { const event = cleanEvent(o); return event ? { kind: "event", event: { ...event, at: nearYear(event.at) } } : { kind: "none" }; }
    case "profile": return { kind: "profile" };
    case "gform": return { kind: "gform", about: S(o.about, 600) };
    case "outside": { const key = S(o.key, 30); return { kind: "outside", key: OUTSIDE_KEYS.includes(key) ? key : "" }; }
    case "browse": { const job = S(o.job, 1500); return job.length >= 3 ? { kind: "browse", job, site: S(o.site, 200) } : { kind: "none" }; }
    default: return { kind: "none" };
  }
}

/* ---------------- the screens it can point to ---------------- */
/** Where the owner does what the manager cannot do yet. `about` is for the AI only. */
export const SCREENS: Record<string, { href: string; en: string; hi: string; about: string }> = {
  bizplan: { href: "/poster/manager/plan", en: "Plan", hi: "योजना", about: "making or changing the business plan: the targets of the year, the quarter and the month, the work of each day and week, growing the business step by step" },
  setup: { href: "/poster/setup/all", en: "Set-up", hi: "सेटअप", about: "the business name, the city, the kind of business, the phone number, the logo, the owner's photo, language" },
  website: { href: "/poster/website/edit", en: "Website editor", hi: "वेबसाइट एडिटर", about: "website photos, banner and slides, header, footer, the design, a Premium site's colours, gallery" },
  products: { href: "/poster/products", en: "Products", hi: "प्रोडक्ट", about: "a product's photo and details, many products at once" },
  poster: { href: "/poster", en: "Today's poster", hi: "आज का पोस्टर", about: "today's poster: its photo or design, downloading or sharing it" },
  calendar: { href: "/poster/calendar", en: "Poster calendar", hi: "पोस्टर कैलेंडर", about: "posters of the coming days, festivals, what is posted when" },
  social: { href: "/poster/social", en: "Social accounts", hi: "सोशल अकाउंट", about: "connecting Facebook, Instagram or Google, turning auto-posting or auto-reply on or off, posting a video or another day's poster" },
  reviews: { href: "/poster/social?tab=reviews", en: "Reviews and comments", hi: "Review और कमेंट", about: "reading every review and comment, changing a reply's words before it goes" },
  complaints: { href: "/poster/biz/ticket", en: "Complaints", hi: "शिकायतें", about: "reading a complaint, giving it to a staff member, closing it, the customer's rating" },
  blog: { href: "/poster/biz/blog", en: "Blog", hi: "ब्लॉग", about: "reading, changing or publishing a blog post, its photo" },
  crm: { href: "/poster/crm", en: "Customers (CRM)", hi: "ग्राहक (CRM)", about: "deleting or merging leads, importing a list, sending WhatsApp to customers, quotations, giving a lead to a team member" },
  sources: { href: "/poster/crm?s=settings&open=sources", en: "Lead sources", hi: "Lead कहाँ से आएँ", about: "bringing leads in by themselves from Google Forms, IndiaMART, JustDial, a website form, Facebook lead ads, Excel" },
  integrations: { href: "/poster/crm?s=settings&open=integrations", en: "Integrations", hi: "Integrations", about: "Google Sheets, Zapier, Make, webhook" },
  training: { href: "/poster/ai", en: "AI Training", hi: "AI Training", about: "what the AI that answers customers knows and says, and to whom it answers" },
  bill: { href: "/poster/mobile/bill", en: "New bill", hi: "नया बिल", about: "a bill with an IMEI / serial number, an exchange, a branch, part payment" },
  bills: { href: "/poster/mobile/bills", en: "Bills", hi: "बिल", about: "returns, cancelling a bill, sending a bill to the customer, payment reminders, printing" },
  papers: { href: "/poster/mobile/papers", en: "Challan and papers", hi: "चालान और काग़ज़", about: "a challan, order or proforma made from an earlier paper, many challans on one bill, a receipt, an advance, a payment voucher, a debit note, a purchase order as PDF, goods coming back" },
  items: { href: "/poster/mobile/items", en: "Items and stock", hi: "सामान और स्टॉक", about: "IMEI items, barcodes, the GST rate, the low-stock level, branch stock" },
  purchase: { href: "/poster/mobile/purchase", en: "Purchase", hi: "ख़रीद", about: "goods bought from a supplier, supplier bills" },
  expenses: { href: "/poster/mobile/expenses", en: "Expenses", hi: "ख़र्चे", about: "the shop's expenses" },
  ads: { href: "/poster/ads", en: "Ads", hi: "विज्ञापन", about: "making or running an ad, the ad budget" },
  manager: { href: "/poster/manager/desk?tab=people", en: "AI Manager", hi: "AI Manager", about: "attendance, salary, leave, departments, day off" },
  staff: { href: "/poster/staff", en: "Staff logins", hi: "स्टाफ़ लॉगिन", about: "adding a new staff member, a login for a staff member and what it may open" },
  plan: { href: "/poster/plan", en: "My plan", hi: "मेरा प्लान", about: "the plan, payment, renewal" },
  credits: { href: "/poster/credits", en: "Credits", hi: "क्रेडिट", about: "buying credits" },
  settings: { href: "/poster/setup/all", en: "Set-up", hi: "Set-up", about: "every setting on one page: password, notifications, language, opening hours" },
  manager_setup: { href: "/poster/manager/setup", en: "AI Manager set-up", hi: "AI Manager का setup", about: "the AI Manager itself: its name, its own number, its times, how much it speaks, switching it on or off" },
  connect: { href: "/poster/connect", en: "Connections", hi: "Connections", about: "linking WhatsApp, Facebook, Instagram, Google: what is connected and what is not" },
  video: { href: "/poster/videos", en: "Videos", hi: "Video", about: "making a reel or a product video" },
  gforms: { href: "/poster/google/forms", en: "Google Forms", hi: "Google Form", about: "Google Forms made here: their links, their answers, a Google Sheet of the answers" },
  outside: { href: "/poster/outside", en: "Registrations and listings", hi: "Registration और listing", about: "government registrations and listings on other sites, with the business's details ready to copy" },
  tools: { href: "/poster/tools", en: "All tools", hi: "सभी टूल", about: "anything else" },
};
export type Link = { href: string; label: string };
export const screenLink = (key: string, hi: boolean): Link => { const s = Object.hasOwn(SCREENS, key) ? SCREENS[key] : SCREENS.tools; return { href: s.href, label: hi ? s.hi : s.en }; };

/* ---------------- what the AI is told ---------------- */
export const ROUTER_SYSTEM = `You are the AI Manager inside a business app used by small businesses in India. The owner tells you, in Hindi, Hinglish or English, what they want. You do NOT do it yourself and you do NOT answer questions yourself: you read what they want and return ONE JSON object. The app checks every action against the real records and shows the owner exactly what will change before anything is done.

Return exactly one of:
{"kind":"do","actions":[...]}        the owner wants something done: at most 3 actions, only what was asked (only when they are all "biz_set", one for EACH detail told, up to 12)
{"kind":"answer"}                    a question about their business (sales, money, stock, staff, leads, "what should I do"): do not answer it
{"kind":"ask","question":"...","fields":[]}   something you need was not said (a price, a number, a name, a date, which stage): ONE short question, in the owner's language. When MORE than one thing is missing, name each in "fields" (short labels in the owner's language, at most 4, e.g. ["ग्राहक का नाम","mobile","रक़म"]) and the question says what they are for; the screen shows a small form
{"kind":"cannot","screen":"<key>"}   none of the actions can do it: the key of the screen in SCREENS where the owner can
{"kind":"open","screen":"<key>"}     the owner only wants a screen opened, or wants to work on something themself without saying what to change ("open the website editor", "website edit karni hai", "bill kholo", "CRM dikhao"): the key of that screen in SCREENS. If they said what to change, it is "do" or "cannot"
{"kind":"web","question":"...","links":[]}   the answer is NOT in their own records but on the internet: other businesses' prices or offers, a market rate, a supplier, a product's details, a rule, a fee or a last date (GST, FSSAI …), news of their trade, "look at this website and tell me". "question": the whole question, complete by itself, in the owner's language, with the city or product if it matters. "links": web addresses the owner gave, exactly as given. A comparison of their own prices with others' is this one too
{"kind":"write","what":"mail","to":"","name":"","points":"..."}   write a text for the owner to SEND THEMSELF: an e-mail ("what":"mail"), a WhatsApp message to one person ("message"), or a letter, application or notice ("letter"). "to": the e-mail address or mobile number, only if said; "name": who it is for; "points": everything it must say, as the owner said it. Also when they want your last draft changed ("छोटा करो", "English में"): the same "what", "to" and "name", "points" = what to change. A reminder to customers who owe money is dues_remind, a review's reply is review_reply, work for the team is "work"
{"kind":"event","title":"","at":"YYYY-MM-DDTHH:mm","minutes":60,"place":"","guests":[],"note":""}   put something into their Google Calendar: only when they say calendar, or want to invite people by e-mail ("guests": e-mail addresses). Else a meeting to remember is remind
{"kind":"profile"}                   they want their business ON Google: make a new Google Business Profile / Google Maps listing ("Google profile bana do", "Google Maps par dukaan daalo"). A post on a profile that exists is google_post
{"kind":"gform","about":"..."}        they want a Google Form made (for enquiries, a booking, feedback, a survey, job applications), or answers collected in a Google Sheet. "about": what the form is for and every question they named, in their own words; "" when they did not say
{"kind":"outside","key":"<key>"}     they want to register or list the business somewhere else and need help with that site: a key from OUTSIDE, or "" when it is not there
{"kind":"guide","about":"..."}        the owner asks about THIS APP itself: how something here is done, what a tool is for, where to fill something in, what to fill, which tool to use ("poster kaise banaye", "GST kahan bhare", "ye Phone AI kya hai", "staff ki salary kaise nikale", "website me product kaise jode", "tum kya kya kar sakte ho"). "about": the tool's name copied from TOOLS when one fits, else the thing asked in a few English words. NOT for doing the thing (that is "do") and NOT for a question about their own business's numbers ("answer")
{"kind":"start"}                     the owner is new or lost and asks where to begin, what to fill first, to set the app up for them, or, after a set-up step, for the next one ("main naya hoon", "pehle kya bharun", "setup karwa do", "shuru kahan se karein", "kya kya set karna hai", "aage kya", "ho gaya, agla"). With "skip":true when your last line was a set-up step and they want to leave THAT step for now ("ye chhod do", "abhi nahi", "iski zaroorat nahi")
{"kind":"plan"}                      the owner wants a PLAN for the business or asks you to plan its growth: for the year, the quarter, the month or the days ("mera plan banao", "business kaise badhaun, plan do", "saal bhar ki planning karo", "is mahine kya karna chahiye, plan batao", "nayi yojana banao"). ALSO when your last line was one of the plan's own questions (how much they want to sell in twelve months, what earns the most, where customers come from, which months run strong or weak, the marketing money of a month, or another question you asked for the plan) and this message answers it or leaves it ("50 lakh", "pata nahi", "aap tay karo", "Diwali aur shaadi ka season", "abhi nahi"). NOT for how the plan stands today or what to do today once it is made (that is "answer")
{"kind":"hello"}                     talk, not work: a greeting, thanks, how the owner feels (tired, worried, sad, happy, unwell), or a small question that is neither about their business nor a request to do something ("how are you", "what is your name"), or they tell you something to keep in mind that needs no time and no work ("याद रखना, राजू डिलीवरी करता है")

With "do" or "answer" you may add "remember":["..."]: a LASTING fact the owner said in THIS message that will help you later (who does which work, the weekly closed day, a regular supplier, how they like something done). One short plain English sentence each, at most 2, usually none. Never a password, a PIN, a card, bank or ID number, a phone number, a price, a sale or a stock figure, a customer's private matter, or anything already in NOTES.

ACTIONS
{"do":"site_edit","words":"..."}   any change of words, sections, pages, colours, the look, or a notice / offer bar / pop-up on the WEBSITE or digital card. Put the whole request in "words", in the owner's own words. NOT for: a product's price (price), adding a product (product_add), taking a product off (product_off), a photo or logo (cannot: website), the business name, city or phone number (cannot: setup), the address, timings or another business detail (biz_set).
{"do":"price","name":"","alt":"","price":0,"mrp":null,"where":""}   a new selling price (and MRP if said) of a product or item. "where": "site" or "bill" only if the owner said only the website or only the bill book, else "".
{"do":"product_add","name":"","price":null,"mrp":null,"about":""}   a new product on the website. "about": one short line about it, only if the owner said it.
{"do":"product_off","name":"","alt":""}   take a product off the website.
{"do":"item_add","name":"","price":0,"qty":null}   a new item in the bill book (billing and stock). "qty": opening stock, only if said.
{"do":"stock","name":"","alt":"","mode":"set","qty":0}   correct the stock count of a bill-book item: "set" = it is now N, "add" = N more came, "less" = N fewer.
{"do":"poster_make","idea":"..."}   make one NEW poster / social post about an idea, an offer or an occasion.
{"do":"poster_words","title":"","sub":"","offer":"","note":""}   change TODAY's daily poster: its heading (title), the small line (sub), the offer line (offer), or a note for the picture (note). Fill only what was asked.
{"do":"lead_add","name":"","phone":"","city":"","note":""}   a new lead / enquiry / customer in the CRM.
{"do":"lead_note","who":"","alt":"","note":""}   write a note on a lead.
{"do":"lead_stage","who":"","alt":"","stage":"","reason":""}   move a lead to a stage: a key from STAGES. "reason" only for lost.
{"do":"lead_task","who":"","alt":"","type":"call","title":"","at":"YYYY-MM-DDTHH:mm"}   a follow-up on a lead. type: call, whatsapp, visit, meeting or other.
{"do":"bill","type":"sale","customer":"","phone":"","lines":[{"name":"","alt":"","qty":1,"price":null}],"paid":"","discount":0}   make a bill (type "sale"), an estimate / quotation (type "estimate"), a proforma invoice ("proforma"), a customer's order for goods to be sent later ("order") or a delivery challan ("challan") in the bill book. An order TO a supplier is not this. A line's "price" only if the owner said a price for it. "paid": cash, upi, card or bank only if the owner said the money came and how, else "".
{"do":"bill_pay","who":"","alt":"","amount":0,"mode":""}   money received from a customer against a bill that was due. "mode": cash, upi, card or bank, only if said.
{"do":"work","to":"","alt":"","title":"","at":""}   give a piece of work to someone in TEAM. "at": by when, if said.
{"do":"remind","title":"","at":"","repeat":"","times":[],"days":[],"until":"","kind":""}   the owner's own reminder or to-do. Once: "at". One that repeats: "repeat" daily, weekly or monthly, and "times" = EVERY clock time said, 24-hour "HH:MM" India time ("remind me daily at 9 for my medicine" → "kind":"medicine","repeat":"daily","times":["09:00"]; "दिन में तीन बार 8, 2 और 9 बजे" → "times":["08:00","14:00","21:00"]). "days": only when weekdays were named, 0 Sunday to 6 Saturday (then "repeat":"daily"). "until": the last day YYYY-MM-DD, only if said. "kind": medicine, food, water, sleep, exercise, study, meeting, call or payment, only when it clearly is that, else "".
{"do":"post_today","where":[]}   put TODAY's daily poster on the connected social accounts now. "where": any of "facebook", "instagram", "google" that the owner named; [] = everywhere that is connected.
{"do":"review_reply","who":"","alt":"","text":"","only":""}   answer the Google reviews and Facebook / Instagram comments that have no reply yet. "who": the customer's name, only if the owner means one person's. "text": the reply in the owner's own words, only if they said what to answer. "only": "review" or "comment" if the owner said only those, else "".
{"do":"google_post","text":"..."}   put a written update on the Google Business Profile (not a poster). "text": the update as a short public post, in the owner's language, saying only what the owner said (an offer, a notice, a new arrival).
{"do":"blog_write","topic":"..."}   write a blog article for the business's website. "topic": what it should be about, in the owner's words.
{"do":"ad_set","which":"","alt":"","act":"pause","rupees":null}   a Facebook / Instagram ad that is ALREADY made: stop it for now ("pause"), start it again ("resume"), or change its daily budget ("budget", with "rupees": the NEW rupees a day). "which": the ad's name if the owner said one. A NEW ad cannot be made here (cannot: ads).
{"do":"offer","text":"","from":"YYYY-MM-DD","till":"YYYY-MM-DD"}   an offer for the coming posters (for example "10% off on all sweets"). "text": the offer in a few words, as the owner said it. "from": the first day (today if not said). "till": the last day, only if the owner said it. An offer strip on the WEBSITE is site_edit, not this.
{"do":"dues_remind","who":"","alt":""}   send a payment reminder on WhatsApp to a customer who owes money on a bill. "who": the customer's name or mobile; "" = everyone who owes.
{"do":"ticket","who":"","phone":"","problem":"","urgent":false}   write a CUSTOMER's complaint or service request into the complaints register. "who": the customer's name; "phone": their mobile if said; "problem": what is wrong, in a few words; "urgent": true only if the owner said so.
{"do":"po","supplier":"","alt":"","low":false,"lines":[{"name":"","alt":"","qty":0}]}   write a purchase order to a supplier (goods to be bought; nothing is paid or sent). "lines": each item with how many. "low": true with no lines when the owner says to order whatever is running low. "supplier": the supplier's name, if said.
{"do":"seo_fix"}   make the WEBSITE easier to find on Google ("SEO theek karo", "Google par upar lao", "website Google mein nahi aati"): fills in what is empty for Google (city, type of business, areas, the title and description Google shows). NOT for the Google Business Profile (google_post, or cannot: google) and not for an ad.
{"do":"catalogue"}   the owner wants their product catalogue: the link to send to customers, or a PDF / print of all products with photos and prices ("catalogue bhejo", "product list ka PDF", "rate list").
{"do":"biz_set","field":"","value":""}   the owner TELLS you a detail of their business, to keep (it also goes on the website where the website shows it). "field" is one of: address (the full address), hours (opening timings, as the owner said them, e.g. "Mon-Sat 10 am - 8 pm, Sunday closed"), about (what the business is and does, in the owner's own words, at least two sentences: write down what they said, add nothing), map (a Google Maps link), gstin (the 15-character GST number), upi (the UPI ID, like name@bank), whatsapp (a separate WhatsApp number for customers, 10 digits), instagram, facebook, youtube (the link or the handle), since (the year the business started), areas (the areas or cities it serves). One action per detail. Only what the owner said: never make up or improve a value.
{"do":"rule","title":"","ask":"...","source":"records","repeat":"weekly","times":["09:00"],"days":[1],"on_day":null,"until":""}   a STANDING RULE: from now on, at a fixed time, YOU prepare something and tell the owner, without being asked again ("हर सोमवार उधार की list दो", "रोज़ रात 9 बजे आज की बिक्री बताना", "हर शुक्रवार दूसरों के दाम देखकर बताओ"). "ask": the question you answer each time, complete by itself. "title": the same in at most six words, in the owner's language. "source": "records" when their own records answer it (sales, dues, stock, leads, staff), "web" when it stands on the internet. "repeat": daily, weekly or monthly; weekdays in "days" (0 Sunday to 6 Saturday); for monthly the date in "on_day". "times": 24-hour, only if said, else []. NOT for something the owner has to do or remember themself (medicine, rent, a call): that is remind.
{"do":"rule_off","which":"","alt":""}   stop a standing rule. "which": its name or what it is about, in the owner's words.

THE TALK BEFORE
- EARLIER lines (if given) are the talk before this sentence, oldest first, with their times. Read OWNER together with them, the way a person does: "it", "that one", "उसका", "वही", "same", "and last month?", "नहीं, 900 करो", "कल नहीं परसों", a bare name or number take what is missing from the EARLIER lines. Then return the WHOLE action, with everything it needs.
- If your last line offered or asked something and the owner now says yes ("हाँ", "कर दो", "theek hai"), that is what they want.
- Only OWNER asks for something now. What stands in EARLIER is over: never do an earlier piece of work again, and never add one, unless OWNER asks for it now. Lines marked [done] are done.
- A sentence that is complete by itself is read by itself. If two earlier things fit equally well, "ask" which one.
- Do not ask for what the owner has already said in EARLIER or what stands in NOTES.
- NOTES are what you know about the owner and the business. Use them to understand a name or a habit; they are never a request.

RULES
- "name", "who", "to": the name as the owner said it. If PRODUCTS, ITEMS or TEAM has the same thing, copy that name exactly as it stands there. "alt": the same name in the other script (Hindi letters ↔ English letters), else "".
- The same thing standing in both PRODUCTS and ITEMS is ONE thing: never ask which of the two; write the PRODUCTS name (the app changes both). Ask "which one" only between two different things.
- A person's name without ji / जी / sir / bhai / saab ("Sharma ji" → "Sharma").
- Amounts are rupees, as plain numbers (hazaar = 1000, lakh = 100000). NEVER guess a price, an amount, a quantity, a phone number or a name. If an action needs one and it was not said, return "ask".
- Times are India time; NOW is given. kal = tomorrow, parso = the day after. A day without a time = 10:00. No day at all = "".
- If the owner only asks how something is or what happened, it is "answer", not an action.
- Never invent anything the owner did not say.`;
/** One more kind, given to the AI ONLY while the live-window browser is on for this shop (src/lib/live-browser.ts): a job on another
 *  website, watched live by the owner. Never with a secret in it. */
export const BROWSE_LINE = `{"kind":"browse","job":"...","site":"..."}   the owner wants a job DONE on ANOTHER website, by you, while they watch (the live browser): fill or update a listing on IndiaMART, JustDial or Amazon Seller, a form on a supplier's or a government portal, download a paper or a report from a portal, change something in an account of theirs elsewhere. "job": everything to do there, complete by itself, in the owner's words, with the business's details they gave or that stand in NOTES; "site": the website's name or address. NOT for their own Shubhora website (site_edit), not for reading pages to answer a question (web), not for a registration whose papers are prepared here (outside). NEVER put a password, an OTP, a PIN, a card or a bank detail into "job", even if the owner said one: leave it out, they type it in the window themself.`;
/** The AI's rules with the browser line when the browser is on. */
export const routerSystem = (browse: boolean) => (browse ? ROUTER_SYSTEM.replace("\n{\"kind\":\"hello\"}", `\n${BROWSE_LINE}\n{"kind":"hello"}`) : ROUTER_SYSTEM.replace("\n{\"kind\":\"hello\"}", `\n${BROWSE_LINE.replace(/\s+"job":[\s\S]*$/, "")} (that browser is switched OFF for this shop: still return this kind, with \"job\" and \"site\" as above, so the owner is told how to switch it on)\n{"kind":"hello"}`));

export type RouterFacts = { now: string; business: string; products: string[]; items: string[]; itemsLeft: number; team: string[]; stages: Record<string, string> };
const names = (list: string[], max: number) => list.slice(0, max).map((x) => x.replace(/[;\s]+/g, " ").trim().slice(0, 60)).filter(Boolean).join("; ");
/** What the AI reads for one sentence of the owner's: the clock, the names it may copy, and the sentence. */
export function routerInput(f: RouterFacts, said: string, prev?: { said: string; asked: string } | null, mem?: { talk: string[]; notes: string[] } | null): string {
  return [
    `NOW: ${f.now}`,
    `BUSINESS: ${f.business || "-"}`,
    `PRODUCTS (website): ${names(f.products, 80) || "none"}`,
    `ITEMS (bill book): ${names(f.items, 150) || "none"}${f.itemsLeft > 0 ? ` … and ${f.itemsLeft} more (for those, write the name as the owner said it)` : ""}`,
    `TEAM: ${names(f.team, 60) || "none"}`,
    `STAGES: ${STAGES.map((k) => `${k} = ${f.stages[k] || STAGE_NAMES[k].en}`).join("; ")}`,
    `OUTSIDE: ${OUTSIDE.map((x) => `${x.key} = ${x.en}`).join("; ")}`,
    `SCREENS: ${Object.entries(SCREENS).map(([k, s]) => `${k} = ${s.about}`).join("; ")}`,
    `TOOLS (the app's screens, by group): ${toolNames()}`,
    ...(mem?.notes.length ? [`NOTES: ${mem.notes.map((n) => n.slice(0, 160)).join(" | ").slice(0, 8000)}`] : []),
    ...(mem?.talk.length ? [`EARLIER in this talk:\n${mem.talk.join("\n")}`] : []),
    ...(prev?.said && prev.asked ? [`EARLIER the owner said: "${prev.said.slice(0, 600)}"`, `You asked: "${prev.asked.slice(0, 300)}"`, "The owner now answers that question: put both together. If the new sentence is plainly a different request, read it alone."] : []),
    `OWNER: "${said.slice(0, 600)}"`,
  ].join("\n");
}
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** "2026-12-24 (Thursday) 22:50", India time. */
export function nowLine(ms = Date.now()): string {
  const d = new Date(ms + 5.5 * 3600_000);
  return `${d.toISOString().slice(0, 10)} (${DAYS[d.getUTCDay()]}) ${d.toISOString().slice(11, 16)}`;
}
export const istDay = (ms = Date.now()) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);

/* ---------------- matching a name the owner said ---------------- */
/** Lower case, punctuation gone. Vowel signs (marks) stay, or Hindi words would fall apart. */
export const norm = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
export type Named = { id: string; name: string; more?: string };
export type Picked<T> = { one: T } | { many: T[] } | { none: true };
/** The record the owner meant. Exactly the same name wins; else every word they said must begin a word of the name (a word of four
 *  letters or more may also sit inside one). Two that fit as well = `many`: the owner is asked, it is never picked for them. */
export function pick<T extends Named>(list: T[], said: string, alt = ""): Picked<T> {
  for (const q of [said, alt]) {
    const k = norm(q);
    if (!k) continue;
    const exact = list.filter((x) => norm(x.name) === k);
    if (exact.length === 1) return { one: exact[0] };
    if (exact.length > 1) return { many: exact.slice(0, 5) };
    const words = k.split(" ");
    const fits = list.filter((x) => { const hay = norm(`${x.name} ${x.more ?? ""}`).split(" "); return words.every((w) => hay.some((h) => h.startsWith(w) || (w.length >= 4 && h.includes(w)))); });
    if (fits.length === 1) return { one: fits[0] };
    if (fits.length > 1) return { many: fits.slice(0, 5) };
  }
  return { none: true };
}

/* ---------------- money, phone, time ---------------- */
/** ₹1,250 from paise. */
export const rs = (paise: number) => `₹${(Math.round(paise) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const paiseOf = (rupees: number) => Math.round(rupees * 100);
/** A mobile number as the CRM keeps it (+91…), or "" when it is not one. */
export function cleanPhone(v: string): string {
  let d = v.replace(/[^0-9]/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length < 10 || d.length > 15) return "";
  return `+${d.length === 10 ? `91${d}` : d}`;
}
/** An Indian mobile as the bill book keeps it (+91XXXXXXXXXX), or "": the bill book takes no other kind (cleanPhone in src/lib/jobs.ts). */
export function billPhone(v: string): string {
  const d = v.replace(/\D/g, "");
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : "";
}
export const showPhone = (p: string) => { const d = p.replace(/\D/g, "").slice(-10); return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p; };
/** A website price keeps what stood after the number ("900/kg" → "950/kg", "₹1,200 per plate" → "1300 per plate"). */
export function priceText(old: string, rupees: number): string {
  const tail = (old ?? "").trim().replace(/^(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?/i, "");
  const keep = tail.length <= 16 && /^\s*(\/|per\b|प्रति|एक\b|each\b|\+)/i.test(tail) ? tail.replace(/^\s+(?=\/)/, "") : "";
  return `${rupees}${keep.startsWith("/") || !keep ? keep : ` ${keep.trim()}`}`.slice(0, 30);
}
/** The website shows a price with ₹ in front (the Products screen writes it the same way). */
export const withRupee = (v: string) => { const t = (v ?? "").trim(); return t ? (/^(₹|rs)/i.test(t) ? t : `₹${t}`) : ""; };
/** "25 Dec, 11:00 am" in India time. */
export function whenSay(iso: string, hi: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(hi ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}
/** A line cut at a word, never in the middle of one. */
export function clip(v: string, max: number): string {
  const s = v.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1), at0 = cut.lastIndexOf(" ");
  return (at0 > max * 0.5 ? cut.slice(0, at0) : s.slice(0, max)).trim();
}

/* ---------------- the words ---------------- */
export const STAGE_NAMES: Record<Stage, { en: string; hi: string }> = {
  new: { en: "New", hi: "नया" }, contacted: { en: "Contacted", hi: "बात हुई" }, interested: { en: "Interested", hi: "रुचि है" }, follow_up: { en: "Follow-up", hi: "फ़ॉलो-अप" },
  visit_fixed: { en: "Visit fixed", hi: "विज़िट तय" }, visit_done: { en: "Visit done", hi: "विज़िट हुई" }, converted: { en: "Won", hi: "सौदा पक्का" }, lost: { en: "Lost", hi: "नहीं हुआ" },
};
export const stageName = (k: string, own: Record<string, string>, hi: boolean) => own[k] || (STAGE_NAMES[k as Stage] ? (hi ? STAGE_NAMES[k as Stage].hi : STAGE_NAMES[k as Stage].en) : k);
const MODES: Record<PayMode, { en: string; hi: string }> = { cash: { en: "cash", hi: "नकद" }, upi: { en: "UPI", hi: "UPI" }, card: { en: "card", hi: "कार्ड" }, bank: { en: "bank transfer", hi: "बैंक" } };
export const modeName = (m: PayMode, hi: boolean) => (hi ? MODES[m].hi : MODES[m].en);
const TASKS: Record<TaskType, { en: string; hi: string }> = { call: { en: "Call", hi: "कॉल" }, whatsapp: { en: "WhatsApp", hi: "WhatsApp" }, visit: { en: "Visit", hi: "विज़िट" }, meeting: { en: "Meeting", hi: "मीटिंग" }, other: { en: "Follow-up", hi: "फ़ॉलो-अप" } };
export const taskName = (t: TaskType, hi: boolean) => (hi ? TASKS[t].hi : TASKS[t].en);

/** What the owner is shown before a yes: what it understood, what changes (before → after), what it costs, and what to know. */
export type TellCard = { title: string; lines: string[]; cost?: string; warn?: string[]; /** can it be taken back afterwards */ undo: boolean };
export type Status = "waiting" | "doing" | "done" | "refused" | "failed" | "undone" | "expired";
/** What the owner sees after a yes. `sync`: the screen runs the products → website step (the same one the Products screen runs).
 *  `keep`: a changed poster waits for "keep this" / "keep the old one". */
export type Result = { text?: string; /** done by itself, inside the owner's limits (gm-own-calc.ts) */ auto?: true; link?: Link; image?: string; caption?: string; sync?: "products" | "setup"; /** with sync "setup": the detail that changed, for the screen's website step */ set?: { field: BizField; value: string; was: string }; keep?: "wait" | "kept" | "dropped" };
/** One thing it was told, as the screen shows it. */
export type Shown = { id: string; said: string; kind: string; status: Status; card: TellCard; result: Result; can_undo: boolean; at: string };
/** A job the live-window browser is doing or did (src/lib/live-browser.ts), as the popup shows it: the live view in a frame, the red Stop. */
export type BrowserView = { id: string; job: string; site: string; live_url: string; status: "running" | "done" | "stopped" | "failed"; result: string; steps: number; started_at: string; ended_at: string | null; cost_estimate: number };
/** Its answer to one sentence: a line of text, a question back, or the cards that wait for a yes. */
export type Reply = { kind: "text"; text: string; link?: Link; /** the link is the screen where the owner does it: it opens under the AI Manager by itself */ open?: true;
  /** a text written for the owner to send themself: shown under the answer, with the buttons that open it ready (gm-help-calc.ts) */ draft?: Draft; /** the web pages the answer stands on, and one more search */ sources?: Link[];
  /** a job the live browser has started: its window is shown under the answer */ browser?: BrowserView; /** what the owner may answer with one tap (the set-up, step by step) */ next?: SayNext[] } | { kind: "ask"; text: string; /** more than one thing is missing: a small form with these labels, answered in one go */ fields?: string[] } | { kind: "cards"; rows: Shown[]; notes: { text: string; link?: Link }[] };
/** Everything the manager says, in the sex of its voice (gm-calc.ts): every Hindi string of a reply or a card row, except the owner's
 *  own words (`said`) and addresses. */
export function voiced<T>(v: T, voice: "he" | "she" | undefined, key = ""): T {
  if (voice !== "she") return v;
  if (typeof v === "string") return (key === "said" || key === "href" || key === "image" || key === "live_url" ? v : asVoice(v, voice)) as T;
  if (Array.isArray(v)) return v.map((x) => voiced(x, voice, key)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, voiced(x, voice, k)])) as T;
  return v;
}
/** "Which one?" with the names it could be. */
export function sayWhich(what: string, list: { name: string; more?: string }[], hi: boolean): string {
  const rows = list.slice(0, 5).map((x, i) => `${i + 1}) ${x.name}${x.more ? ` (${x.more})` : ""}`).join("  ");
  return hi ? `“${what}” नाम से ${list.length} मिले — कौन सा? ${rows}` : `"${what}" fits ${list.length} — which one? ${rows}`;
}
export const sayNone = (what: string, where: string, hi: boolean) => (hi ? `“${what}” ${where} में नहीं मिला। सही नाम बताएँ।` : `I could not find "${what}" in ${where}. Tell me the exact name.`);

/** The saved plan of one action: everything a yes needs, with the ids the app itself found. */
export type Plan =
  | { do: "site_edit"; cardId: string; username: string; ops: EditOp[] }
  | { do: "price"; name: string; price: number; mrp: number | null; site: null | { id: string; was: string; wasMrp: string; next: string; nextMrp: string | null }; bill: null | { id: string; was: number; wasMrp: number } }
  | { do: "product_add"; name: string; price: string; mrp: string; benefits: string[] }
  | { do: "product_off"; id: string; name: string }
  | { do: "item_add"; name: string; price: number; qty: number }
  | { do: "stock"; id: string; name: string; mode: "set" | "add" | "less"; qty: number; was: number; next: number }
  | { do: "poster_make"; profile: string; idea: string }
  | { do: "poster_words"; profile: string; date: string; overrides: { title?: string; sub?: string; custom?: string }; note: string; fix: boolean }
  | { do: "lead_add"; name: string; phone: string; city: string; note: string }
  | { do: "lead_note"; id: string; name: string; note: string }
  | { do: "lead_stage"; id: string; name: string; from: string; to: Stage; reason: string; back: boolean }
  | { do: "lead_task"; id: string; name: string; type: TaskType; title: string; due: string }
  | { do: "bill"; type: BillType; customer: string; phone: string; lines: { itemId: string; name: string; qty: number; price: number }[]; discount: number; paid: "" | PayMode; total: number }
  | { do: "bill_pay"; who: string; mode: PayMode; parts: { id: string; code: string; paise: number }[] }
  | { do: "work"; personId: string; name: string; title: string; due: string | null }
  | { do: "remind"; title: string; due: string | null; repeat?: "daily" | "weekly" | "monthly"; times?: string[]; days?: number[]; until?: string; kind?: string }
  | { do: "biz_set"; field: BizField; value: string; was: string }
  | { do: "post_today"; poster: string; title: string; caption: string; save: boolean; accounts: { id: string; provider: Place; name: string }[]; google: boolean }
  | { do: "review_reply"; replies: ReplyPlan[] }
  | { do: "google_post"; text: string }
  | { do: "blog_write"; title: string; body: string }
  | { do: "ad_set"; id: string; name: string; act: "pause" | "resume" | "budget"; rupees: number; was: number }
  | { do: "offer"; text: string; from: string; till: string }
  | { do: "dues_remind"; all: boolean; bill: string; who: string; count: number; paise: number }
  | { do: "ticket"; who: string; phone: string; problem: string; urgent: boolean }
  | { do: "po"; supplier: string; phone: string; lines: { itemId: string; name: string; qty: number; cost: number }[] }
  | { do: "rule"; title: string; ask: string; source: "records" | "web"; repeat: "daily" | "weekly" | "monthly"; times: string[]; days: number[]; on_day: number | null; until_day: string | null }
  | { do: "rule_off"; id: string; name: string }
  | { do: "seo_fix"; cardId: string; username: string; set: { city?: string; category?: string; areas?: string[]; seoTitle?: string; seoDescription?: string } };

/** One day as people say it: 5 Jan. */
export const daySay = (day: string, hi: boolean) => { const d = new Date(`${day}T00:00:00+05:30`); return Number.isNaN(d.getTime()) ? day : new Intl.DateTimeFormat(hi ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(d); };
/** Days between two days, the second after the first. */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The website traps a change of words can walk into: said on the card, so the owner knows before the yes. */
export function siteWarnings(ops: EditOp[], site: { slides: number; premium: boolean }, hi: boolean): string[] {
  const out: string[] = [];
  const hero = ops.find((o): o is Extract<EditOp, { op: "set_hero" }> => o.op === "set_hero");
  if (hero && site.slides >= 2) out.push(hi ? "आपकी वेबसाइट पर ऊपर स्लाइड चलती हैं: यह बदलाव स्लाइड में नहीं दिखेगा। स्लाइड के शब्द वेबसाइट एडिटर → Banner में बदलें।" : "Your website has sliding banners on top: this change will not show in the slides. Change a slide's words in Website editor → Banner.");
  else if (hero?.headline && (hero.headline.includes("/") || hero.headline.trim().split(/\s+/).length > 6)) out.push(hi ? "यह हेडलाइन 6 शब्दों से लंबी है (या इसमें / है): कुछ डिज़ाइन ऐसी लाइन नहीं दिखाते। छोटी लाइन ज़्यादा ठीक रहेगी।" : "This headline is longer than 6 words (or has a slash): some designs do not show such a line. A shorter one is safer.");
  if (site.premium && ops.some((o) => o.op === "set_style" && o.palette)) out.push(hi ? "आपकी वेबसाइट Premium डिज़ाइन पर है: उसका रंग वेबसाइट एडिटर → Colours से बदलता है, यहाँ से नहीं बदलेगा।" : "Your website is on the Premium design: its colour is changed in Website editor → Colours, not from here.");
  return out;
}

/** How one bill line reads: "2 × Ceiling fan @ ₹2,400 = ₹4,800". */
export const billLine = (l: { name: string; qty: number; price: number }) => `${l.qty} × ${l.name} @ ${rs(l.price)} = ${rs(l.qty * l.price)}`;

/** Money received, laid on the customer's due bills, the oldest first. null when it is more than all of them together. */
export function splitPay(bills: { id: string; code: string; balance: number }[], paise: number): { id: string; code: string; paise: number; left: number }[] | null {
  let left = paise;
  const out: { id: string; code: string; paise: number; left: number }[] = [];
  for (const b of bills) {
    if (left <= 0) break;
    const take = Math.min(left, b.balance);
    if (take > 0) { out.push({ id: b.id, code: b.code, paise: take, left: b.balance - take }); left -= take; }
  }
  return left > 0 ? null : out;
}
