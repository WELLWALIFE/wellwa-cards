// CRM automatic follow-up sequence (Part 4, 18 Dec 2026) — the pure part, shared by the server, the settings card and the tests
// (src/lib/crm-followup.test.mjs). The server part is src/lib/crm-followup-server.ts, the clock is /api/cron/crm-followup
// (every 15 min, scripts/crm-followup.sh), the table is crm_followups (migration 0116), the settings live in owner_prefs.crm.followup.
//
// Ban-safety first (WhatsApp bans numbers that message strangers):
//   • OFF for every account until its owner switches it on.
//   • A lead enters ONLY if they wrote to us first (an incoming WhatsApp message) or a call with them was logged as connected /
//     call back (a human already spoke to them). Never a cold number, never opted out / "not interested" / a personal number /
//     won / lost. When the owner's WhatsApp bridge AI follow-up is on, people who wrote in are left to it (start by a call only).
//   • Sends only 10:00–19:00 IST, at most FU_LIMITS.perRun per owner per 15-min run and FU_LIMITS.perDay per owner per IST day,
//     never two automatic messages to one lead within FU_LIMITS.minGapH hours.
//   • Cloud API: free text only inside the 24-hour window after the lead's last message; outside it the text becomes a WhatsApp
//     task for the person holding the lead (they send it by hand).
//   • Any reply after a send stops the sequence and gives the holder a "call back" task.

import { isLangCode, type LangCode } from "@/lib/langs";
import { SHOP_STEPS, SHOP_STEP_DAYS } from "@/lib/langs-messages";

export type FollowupStep = { day: number; text: string };
/** Which words: `true` = Hindi, `false` = English (as before), or a language code of src/lib/langs.ts (29 Dec 2026). */
export type FollowupLang = boolean | LangCode;
export type FollowupPrefs = { on: boolean; steps: FollowupStep[] };
export type FollowupKind = "sales" | "shop";
export type StartedBy = "inbound" | "call" | "manual";

export const FU_MAX_STEPS = 5;
export const FU_LIMITS = { perRun: 5, perDay: 60, startHour: 10, endHour: 19, minGapH: 20, lookbackDays: 3, retries: 1 } as const;
/** Call outcomes that mean a person on the other side spoke to us. */
export const CONNECTED_OUTCOMES = ["connected", "call_back"] as const;
export const CLOSED_STATUSES = ["converted", "won", "lost"] as const;
export const PLACEHOLDERS = ["{name}", "{business}", "{phone}", "{site}", "{card}", "{checklink}", "{price}"] as const;
export const DEFAULT_FOLLOWUP: FollowupPrefs = { on: false, steps: [] };

const DAY = 86400_000, HOUR = 3600_000, IST = 5.5 * HOUR;

/**
 * The default messages. "sales" = a Shubhora sales CRM (Shubhora's own team, a franchise team: the lead is a business owner);
 * "shop" = any other business (the lead is the shop's customer — no Google check, no Shubhora price).
 */
export function defaultSteps(kind: FollowupKind, lang: FollowupLang): FollowupStep[] {
  // A shop's customer in Marathi, Tamil…: the same four steps in their language. A sales sequence (to business owners) stays Hindi / English.
  if (kind === "shop" && isLangCode(lang) && SHOP_STEPS[lang]) return SHOP_STEPS[lang]!.map((text, i) => ({ day: SHOP_STEP_DAYS[i], text }));
  const hindi = lang === true || lang === "hi";
  if (kind === "sales") return hindi ? [
    { day: 1, text: "नमस्ते {name} जी 🙏\nआपके business की Google पर जगह की free report यहाँ देखें, 1 मिनट लगेगा:\n👉 {checklink}\n— {business}" },
    { day: 3, text: "नमस्ते {name} जी,\nहमारा काम यहाँ देखें: {site}\nआपकी भी ऐसी अपनी website 24 से 48 घंटे में बन सकती है। कब बात करें?" },
    { day: 7, text: "नमस्ते {name} जी,\nWebsite + digital card सिर्फ़ {price} साल में, GST के साथ। शुरू करना हो तो बस \"हाँ\" लिख दीजिए।" },
    { day: 14, text: "नमस्ते {name} जी,\nआख़िरी बार याद दिला रहे हैं, इसके बाद परेशान नहीं करेंगे। जब भी ज़रूरत हो, इसी नंबर पर लिखें।\n(message बंद करने के लिए STOP लिखें)" },
  ] : [
    { day: 1, text: "Hi {name} 🙏\nHere is your business's free Google report, it takes a minute:\n👉 {checklink}\n— {business}" },
    { day: 3, text: "Hi {name},\nSee our work here: {site}\nYou can have your own website like this in 24–48 hours. When can we talk?" },
    { day: 7, text: "Hi {name},\nWebsite + digital card for just {price} a year, GST included. Reply \"yes\" to get started." },
    { day: 14, text: "Hi {name},\nA last check-in, we won't disturb you after this. Whenever you need us, just write on this number.\n(Reply STOP to stop these messages)" },
  ];
  return hindi ? [
    { day: 1, text: "नमस्ते {name} जी 🙏\n{business} से बात करने के लिए धन्यवाद। कोई सवाल हो तो यहीं लिखें।\nहमारी पूरी जानकारी: {site}" },
    { day: 3, text: "नमस्ते {name} जी,\nहमारा काम और products यहाँ देखें: {site}\nकुछ पसंद आए तो बताइए।" },
    { day: 7, text: "नमस्ते {name} जी,\nइस हफ़्ते {business} में आपके लिए ख़ास offer है। जानकारी के लिए \"हाँ\" लिख दीजिए।" },
    { day: 14, text: "नमस्ते {name} जी,\nआख़िरी बार याद दिला रहे हैं, इसके बाद परेशान नहीं करेंगे। जब भी ज़रूरत हो, इसी नंबर पर लिखें।\n(message बंद करने के लिए STOP लिखें)" },
  ] : [
    { day: 1, text: "Hi {name} 🙏\nThank you for talking to {business}. Any questions, just write here.\nAll about us: {site}" },
    { day: 3, text: "Hi {name},\nSee our work and products here: {site}\nTell us if you like something." },
    { day: 7, text: "Hi {name},\nThis week {business} has a special offer for you. Reply \"yes\" for the details." },
    { day: 14, text: "Hi {name},\nA last check-in, we won't disturb you after this. Whenever you need us, just write on this number.\n(Reply STOP to stop these messages)" },
  ];
}

/** What a saved setting may hold: up to 5 steps, days 1–60 strictly rising, text 1–1000 characters. */
export function cleanFollowup(v: unknown): FollowupPrefs {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const steps: FollowupStep[] = [];
  for (const x of Array.isArray(o.steps) ? (o.steps as Record<string, unknown>[]) : []) {
    const day = Math.round(Number(x?.day));
    const text = String(x?.text ?? "").trim().slice(0, 1000);
    if (!text || !Number.isFinite(day) || day < 1 || day > 60) continue;
    if (steps.length && day <= steps[steps.length - 1].day) continue;
    steps.push({ day, text });
    if (steps.length >= FU_MAX_STEPS) break;
  }
  return { on: o.on === true, steps };
}

/** The steps that are sent: the owner's own, else the defaults. */
export function stepsOf(p: Partial<FollowupPrefs> | null | undefined, kind: FollowupKind, lang: FollowupLang): FollowupStep[] {
  const own = cleanFollowup(p ?? {}).steps;
  return own.length ? own : defaultSteps(kind, lang);
}

/**
 * The placeholders filled in. An empty name drops "{name} जी" / "{name} ji" (and ਜੀ, જી, గారు, ಅವರೇ) cleanly ("नमस्ते 🙏", "Hi,"); a line whose other
 * fill-in ({site}, {checklink}, {price} …) came out empty is dropped whole (no "See our work here:" with nothing after it).
 */
export function fillFollowup(text: string, v: Partial<Record<"name" | "business" | "phone" | "site" | "card" | "checklink" | "price", string>>): string {
  const first = String(v.name ?? "").trim().split(/\s+/)[0] || "";
  const keys = ["business", "phone", "site", "card", "checklink", "price"] as const;
  const lines = String(text ?? "").split("\n").filter((line) => !keys.some((k) => new RegExp(`\\{${k}\\}`, "i").test(line) && !String(v[k] ?? "").trim()));
  let t = lines.join("\n").replace(/[ \t]*\{name\}([ \t]*(जी|ਜੀ|જી|గారు|ಅವರೇ|ji(?![a-z])))?/gi, (_m, ji: string | undefined) => (first ? ` ${first}${ji ?? ""}` : ""));
  for (const k of keys) t = t.replace(new RegExp(`\\{${k}\\}`, "gi"), String(v[k] ?? "").trim());
  return t.replace(/[ \t]{2,}/g, " ").replace(/^[ \t]+/gm, "").replace(/[ \t]+([,!?।])/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * "Stop messaging me" — the whole message is only that (English, Hinglish, Hindi). Shared by the Cloud API webhook (lib/wa-cloud.ts)
 * and the follow-up, which also reads messages that came through the bridge (the bridge itself never sets leads.opted_out).
 */
export const STOP_RE = /^\s*(stop|stop all|stop it|unsubscribe|no more|don'?t message|do not message|band|band karo|band kar do|band kardo|band kijiye|band kare|mat bhejo|message mat bhejo|messages mat bhejo|msg mat bhejo|बंद|बंद करो|बंद कर दो|बंद कीजिए|बंद करें|मत भेजो|मैसेज मत भेजो|message मत भेजो)\s*(?:[.!।]|🙏)*\s*$/i;
export const isStopText = (text: string | null | undefined) => STOP_RE.test(String(text ?? ""));

export type Inbound = { at: string; text: string };
/**
 * What the lead's incoming messages mean for a running sequence (newest first; those after the start, plus the last one before it):
 *   opted_out  a STOP among them → stop and mark the lead opted out
 *   bridge_ai  they wrote after the start while the bridge AI follows people who write in → stop (the AI has them now)
 *   stop       a reply after one of our sends → stop, call-back task
 *   rebase     a message after the start but before the first send → the days count from it
 */
export function inboundVerdict(o: { inbound: Inbound[]; startedAt: string; lastSentAt: string | null; bridgeFollows: boolean }): "opted_out" | "bridge_ai" | "stop" | "rebase" | null {
  const start = Date.parse(o.startedAt);
  const after = o.inbound.filter((m) => Date.parse(m.at) > start);
  const before = o.inbound.filter((m) => Date.parse(m.at) <= start).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  if ([...after, ...(before ? [before] : [])].some((m) => isStopText(m.text))) return "opted_out";
  if (!after.length) return null;
  if (o.bridgeFollows) return "bridge_ai";
  const last = after.reduce((m, x) => (Date.parse(x.at) > Date.parse(m.at) ? x : m), after[0]);
  return replyEffect({ lastInAt: last.at, startedAt: o.startedAt, lastSentAt: o.lastSentAt });
}

/** The IST hour (0–23) of an instant. */
export const istHour = (now: number) => new Date(now + IST).getUTCHours();
/** The IST calendar day (YYYY-MM-DD) of an instant. */
export const istDay = (now: number) => new Date(now + IST).toISOString().slice(0, 10);
/** UTC instant where the IST day of `now` starts. */
export const istDayStart = (now: number) => Date.parse(`${istDay(now)}T00:00:00+05:30`);
export const inSendWindow = (now: number) => { const h = istHour(now); return h >= FU_LIMITS.startHour && h < FU_LIMITS.endHour; };

/** The instant itself when it is inside 10:00–19:00 IST, else the next 10:00 IST. */
export function intoWindow(ts: number): number {
  const d = new Date(ts + IST);
  const h = d.getUTCHours();
  if (h < FU_LIMITS.startHour) { d.setUTCHours(FU_LIMITS.startHour, 0, 0, 0); return d.getTime() - IST; }
  if (h >= FU_LIMITS.endHour) { d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(FU_LIMITS.startHour, 0, 0, 0); return d.getTime() - IST; }
  return ts;
}

/** When a step is due: `day` days after the start, never sooner than minGapH hours after the last automatic message, in the window. */
export function dueAt(startedAt: number, day: number, lastSentAt: number | null = null): number {
  const t = Math.max(startedAt + day * DAY, lastSentAt ? lastSentAt + FU_LIMITS.minGapH * HOUR : 0);
  return intoWindow(t);
}

/**
 * When the FIRST step is due. On the Cloud API a message after day 1 would always fall outside WhatsApp's 24-hour window (and become a
 * task), so there it goes 20 hours after their last message (the first 10:00–19:00 IST moment from then, while still under 23.5 h);
 * when that moment does not exist (night), the usual day offset — the send then turns into a task as before.
 */
export function firstDue(o: { startedAt: number; day: number; cloud: boolean; lastInAt?: number | null }): number {
  const base = dueAt(o.startedAt, o.day);
  if (!o.cloud || !o.lastInAt || !Number.isFinite(o.lastInAt)) return base;
  const early = intoWindow(o.lastInAt + FU_LIMITS.minGapH * HOUR);
  return early <= o.lastInAt + 23.5 * HOUR ? Math.min(base, early) : base;
}

/** Cloud API free text is allowed only within 24 hours of the customer's last message (a 10-minute margin is kept). */
export function cloudWindowOpen(lastInAt: string | number | null | undefined, now: number): boolean {
  const t = typeof lastInAt === "number" ? lastInAt : lastInAt ? Date.parse(lastInAt) : NaN;
  return Number.isFinite(t) && now - t < 24 * HOUR - 10 * 60_000;
}

export type LeadLite = { status: string; opted_out?: boolean | null; tags?: string[] | null; phone?: string | null };

/** Why a lead must not be (or stay) in the sequence; null = fine. `blocked` = on the owner's personal-numbers list. */
export function blockReason(l: LeadLite, blocked = false): string | null {
  const tags = l.tags ?? [];
  if (blocked) return "blocked";
  if (l.status === "converted" || l.status === "won") return "converted";
  if (l.status === "lost") return "lost";
  if (l.opted_out) return "opted_out";
  if (tags.includes("not-interested")) return "not_interested";
  if ((tags.includes("personal") || tags.includes("team")) && !tags.includes("not-personal")) return "personal";
  if (!/^\+\d{10,15}$/.test(String(l.phone ?? ""))) return "no_number";
  return null;
}

/**
 * How a lead may enter the sequence, or null: they wrote to us first (unless the bridge AI already follows such people up), or a
 * call with them connected. Nothing else ever starts it — not a manual restart either (that uses this same rule).
 */
export function startReason(o: { lead: LeadLite; blocked?: boolean; hasInbound: boolean; connectedCall: boolean; bridgeFollows: boolean; /** Any incoming message ever (not just recent). */ anyInbound?: boolean; /** Their last message was a STOP. */ lastInStop?: boolean }): "inbound" | "call" | null {
  if (blockReason(o.lead, o.blocked) || o.lastInStop) return null;
  // The bridge AI follows up everyone who ever wrote in: such a lead is never started here (two sequences = double messages).
  if (o.bridgeFollows && (o.anyInbound ?? o.hasInbound)) return null;
  if (o.hasInbound && !o.bridgeFollows) return "inbound";
  if (o.connectedCall) return "call";
  return null;
}

/** After a send, a message from the lead stops the sequence; before the first send it only moves the start to that message. */
export function replyEffect(o: { lastInAt: string | null; startedAt: string; lastSentAt: string | null }): "stop" | "rebase" | null {
  const inT = o.lastInAt ? Date.parse(o.lastInAt) : NaN;
  if (!Number.isFinite(inT)) return null;
  if (o.lastSentAt) return inT > Date.parse(o.lastSentAt) ? "stop" : null;
  return inT > Date.parse(o.startedAt) ? "rebase" : null;
}

/** What happens to the row after a step went (or was handed to a person): the next step and its time, or the end. */
export function afterStep(o: { step: number; steps: FollowupStep[]; startedAt: number; now: number }): { step: number; next_at: string | null; done: boolean } {
  const step = o.step + 1;
  if (step >= o.steps.length) return { step, next_at: null, done: true };
  return { step, next_at: new Date(dueAt(o.startedAt, o.steps[step].day, o.now)).toISOString(), done: false };
}

/** A failed send: retried at the next run once, then that step is skipped. */
export function afterFailure(o: { fails: number; step: number; steps: FollowupStep[]; startedAt: number; now: number; lastSentAt?: number | null }): { retry: boolean; step: number; fails: number; next_at: string | null; done: boolean } {
  if (o.fails < FU_LIMITS.retries) return { retry: true, step: o.step, fails: o.fails + 1, next_at: new Date(intoWindow(o.now + 15 * 60_000)).toISOString(), done: false };
  const step = o.step + 1;
  if (step >= o.steps.length) return { retry: false, step, fails: 0, next_at: null, done: true };
  return { retry: false, step, fails: 0, next_at: new Date(dueAt(o.startedAt, o.steps[step].day, o.lastSentAt ?? null)).toISOString(), done: false };
}

/** How many may go for one owner in this run: the per-run cap, and what is left of the day's cap. */
export const sendBudget = (sentToday: number) => Math.max(0, Math.min(FU_LIMITS.perRun, FU_LIMITS.perDay - sentToday));
