// The shop's own phone AI (29 Dec 2026): a shop adds ITS OWN number and ITS OWN provider account — Twilio Programmable Voice or
// Exotel — in CRM → Phone AI, and the AI answers calls on that number and makes calls for the CRM. Shubhora pays nothing for the
// line: every call runs on the shop's account. OFF until the owner switches it on; nothing recorded until "record calls" is on
// (the greeting then says so); never outside the shop's hours.
//
// What lives here, from the outside in:
//   · FIELD: the provider's parameter names, in ONE place (the exact Exotel flow is not certain — see the comments at FIELD.exotel);
//   · TwiML builders (Twilio speaks the answer: <Say voice="Polly.Aditi">, listens: <Gather input="speech" language="hi-IN">);
//   · the signature checks (Twilio: HMAC-SHA1 of URL + sorted params; Exotel: the shop's own webhook token);
//   · the conversation step: what was heard → what the AI says next (ask again / hand over to a person / end). The AI itself is
//     passed in, so the tests run it with a stand-in; phoneAnswer() is the real one — the WhatsApp assistant's brain
//     (buildSystem in lib/wa-ai.ts) with the shop's knowledge, on the "phone" channel;
//   · the shop's settings (table phone_ai_settings, migration 0157; secrets sealed with lib/merchant-pay.ts seal, use "phone-ai"),
//     the hours rule, and the call rows (crm_calls, channel "ai") with transcript, summary, recording.
// Tested in phone-ai.test.mjs. No real call is ever placed from a test.
import { createHmac, timingSafeEqual } from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { seal, unseal } from "@/lib/merchant-pay";
import { geminiComplete } from "@/lib/gemini";
import { buildSystem, getBrandTraining } from "@/lib/wa-ai";
import { getPlatformKnowledge } from "@/lib/platform";
import { cardForOwner } from "@/lib/wa-cloud";
import { rulesBlock } from "../../bridge/ai-rules.mjs";
import { isShubhoraCard } from "../../bridge/shubhora-kb.mjs";
import { notify } from "@/lib/notify";
import type { Card } from "@/lib/types";

export type Provider = "twilio" | "exotel";
export type Lang = "hi" | "en";
export const PROVIDERS: Provider[] = ["twilio", "exotel"];
export const SEAL_USE = "phone-ai";

/* ---------------- the provider's parameter names, in one place ----------------
 * Twilio (Programmable Voice webhooks, https://www.twilio.com/docs/voice/twiml): a POST form on every step; the speech heard by
 * <Gather input="speech"> arrives as SpeechResult; the end of the call as a status callback (CallStatus=completed, CallDuration);
 * the recording as a separate callback (RecordingUrl, add ".mp3" to play it).
 * Exotel (India): there is NO signature on their call-backs, so the shop's webhook token travels in the URL (?t=). Their flow is
 * built in the Exotel dashboard (App Bazaar): Greeting → Passthru (this server, ?step=passthru: 2xx = go on, anything else = the
 * flow's failure branch) → Connect / Voicebot. The speech turn (?step=turn) is a JSON exchange for their Voicebot applet or an
 * adapter in front of it: { CallSid, From, To, SpeechResult } in, { text, action } out — the field names are kept here so that one
 * change fixes every place when the exact shape is known. The end of a call comes as the StatusCallback of the Connect API
 * (Status, ConversationDuration, RecordingUrl, CustomField = our call id), the same as the click-to-call in lib/crm-pro2.ts. */
export const FIELD = {
  twilio: { callSid: "CallSid", from: "From", to: "To", direction: "Direction", status: "CallStatus", duration: "CallDuration", speech: "SpeechResult", recording: "RecordingUrl", signature: "x-twilio-signature" },
  exotel: { callSid: "CallSid", from: "CallFrom", to: "CallTo", direction: "Direction", status: "Status", duration: "ConversationDuration", speech: "SpeechResult", recording: "RecordingUrl", customField: "CustomField" },
} as const;

/* ---------------- settings ---------------- */
export type Settings = {
  owner_id: string; provider: Provider; enabled: boolean; record_calls: boolean; own_number: string;
  /** unsealed on read; "" when none is saved */
  account_sid: string; api_key: string; api_token: string;
  exotel_subdomain: string; exotel_app_id: string; webhook_token: string;
  hours_from: number; hours_to: number; language: Lang; greeting: string; handover_number: string; max_attempts: number; updated_at: string;
};
/** What the screen gets: never a secret, only whether one is saved. */
export type PublicSettings = Omit<Settings, "account_sid" | "api_key" | "api_token" | "webhook_token"> & { has_sid: boolean; has_key: boolean; has_token: boolean; webhook_token: string };
type Row = { owner_id: string; provider: string; enabled: boolean; record_calls: boolean; own_number: string; account_sid_sealed: string; api_key_sealed: string; api_token_sealed: string; exotel_subdomain: string; exotel_app_id: string; webhook_token: string; hours_from: number; hours_to: number; language: string; greeting: string; handover_number: string; max_attempts: number; updated_at: string };
const COLS = "owner_id,provider,enabled,record_calls,own_number,account_sid_sealed,api_key_sealed,api_token_sealed,exotel_subdomain,exotel_app_id,webhook_token,hours_from,hours_to,language,greeting,handover_number,max_attempts,updated_at";
export const DEFAULTS: Omit<Settings, "owner_id" | "updated_at" | "webhook_token"> = { provider: "twilio", enabled: false, record_calls: false, own_number: "", account_sid: "", api_key: "", api_token: "", exotel_subdomain: "api.exotel.com", exotel_app_id: "", hours_from: 9, hours_to: 21, language: "hi", greeting: "", handover_number: "", max_attempts: 3 };

/** The table is not there yet (migration 0157 not run): PostgREST says 404 / PGRST205 / 42P01. */
export const notYet = (r: { ok: boolean; status: number; text: string }) => !r.ok && (r.status === 404 || /PGRST205|42P01|does not exist|schema cache/i.test(r.text));
/** A column is not there yet (0157 added columns to crm_calls): PGRST204 / 42703. */
const noColumn = (r: { ok: boolean; text: string }) => !r.ok && /PGRST204|42703|column/i.test(r.text);
const isLang = (v: unknown): v is Lang => v === "hi" || v === "en";
const isProvider = (v: unknown): v is Provider => v === "twilio" || v === "exotel";
const digitsOf = (v: unknown) => String(v ?? "").replace(/\D/g, "");
/** Indian 10-digit numbers get 91; anything with a country code is kept. */
export const withCountry = (v: unknown) => { const d = digitsOf(v); return d.length === 10 ? `91${d}` : d.length === 11 && d.startsWith("0") ? `91${d.slice(1)}` : d; };
export const e164 = (v: unknown) => { const d = withCountry(v); return d ? `+${d}` : ""; };

function rowToSettings(r: Row): Settings {
  const open = (sealed: string) => (sealed ? unseal(sealed, SEAL_USE) ?? "" : "");
  return {
    owner_id: r.owner_id, provider: isProvider(r.provider) ? r.provider : "twilio", enabled: !!r.enabled, record_calls: !!r.record_calls, own_number: r.own_number ?? "",
    account_sid: open(r.account_sid_sealed), api_key: open(r.api_key_sealed), api_token: open(r.api_token_sealed),
    exotel_subdomain: r.exotel_subdomain || "api.exotel.com", exotel_app_id: r.exotel_app_id ?? "", webhook_token: r.webhook_token ?? "",
    hours_from: Number(r.hours_from ?? 9), hours_to: Number(r.hours_to ?? 21), language: isLang(r.language) ? r.language : "hi", greeting: r.greeting ?? "", handover_number: r.handover_number ?? "",
    max_attempts: Math.min(3, Math.max(1, Number(r.max_attempts) || 3)), updated_at: r.updated_at,
  };
}
export function publicView(s: Settings): PublicSettings {
  const { account_sid, api_key, api_token, ...rest } = s;
  return { ...rest, has_sid: !!account_sid, has_key: !!api_key, has_token: !!api_token };
}
/** ready = the table exists; settings = the shop's row, or null when it has none yet. */
export async function readSettings(ownerId: string): Promise<{ ready: boolean; settings: Settings | null }> {
  const r = await restAsService<Row[]>(`phone_ai_settings?owner_id=eq.${ownerId}&select=${COLS}&limit=1`);
  if (notYet(r)) return { ready: false, settings: null };
  const row = Array.isArray(r.data) ? r.data[0] : null;
  return { ready: true, settings: row ? rowToSettings(row) : null };
}

export type SettingsPatch = Partial<Pick<Settings, "provider" | "enabled" | "record_calls" | "own_number" | "exotel_subdomain" | "exotel_app_id" | "hours_from" | "hours_to" | "language" | "greeting" | "handover_number" | "max_attempts">> & { account_sid?: string; api_key?: string; api_token?: string };
/** What the screen sent, made safe. A secret given as "" means "keep the saved one". */
export function cleanPatch(b: Record<string, unknown>): SettingsPatch {
  const p: SettingsPatch = {};
  if (isProvider(b.provider)) p.provider = b.provider;
  if (typeof b.enabled === "boolean") p.enabled = b.enabled;
  if (typeof b.record_calls === "boolean") p.record_calls = b.record_calls;
  if (typeof b.own_number === "string") p.own_number = withCountry(b.own_number);
  if (typeof b.handover_number === "string") p.handover_number = withCountry(b.handover_number);
  if (typeof b.exotel_subdomain === "string") p.exotel_subdomain = b.exotel_subdomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").slice(0, 60) || "api.exotel.com";
  if (typeof b.exotel_app_id === "string") p.exotel_app_id = b.exotel_app_id.trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  const hour = (v: unknown, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };
  const hf = hour(b.hours_from, 23); if (hf !== null) p.hours_from = hf;
  const ht = hour(b.hours_to, 24); if (ht !== null) p.hours_to = ht;
  if (isLang(b.language)) p.language = b.language;
  if (typeof b.greeting === "string") p.greeting = b.greeting.replace(/\s+/g, " ").trim().slice(0, 300);
  const ma = hour(b.max_attempts, 3); if (ma !== null && ma >= 1) p.max_attempts = ma;
  for (const k of ["account_sid", "api_key", "api_token"] as const) if (typeof b[k] === "string" && b[k].trim()) p[k] = (b[k] as string).trim().slice(0, 200);
  return p;
}
/** Why the AI cannot be switched on yet ("" = it can). */
export function missingForOn(s: Settings): string {
  if (!s.own_number || s.own_number.length < 10) return "number";
  if (!s.account_sid || !s.api_key) return "keys";
  if (s.provider === "exotel" && !s.api_token) return "keys";
  return "";
}
/** Saves the patch; secrets are sealed. Returns the saved settings, or why not. */
export async function saveSettings(ownerId: string, patch: SettingsPatch): Promise<{ ok: true; settings: Settings } | { ok: false; ready: boolean; error: string }> {
  const have = await readSettings(ownerId);
  if (!have.ready) return { ok: false, ready: false, error: "being switched on" };
  const cur: Settings = have.settings ?? { ...DEFAULTS, owner_id: ownerId, webhook_token: "", updated_at: "" };
  const next: Settings = { ...cur, ...patch, own_number: withCountry(patch.own_number ?? cur.own_number), handover_number: withCountry(patch.handover_number ?? cur.handover_number), account_sid: patch.account_sid ?? cur.account_sid, api_key: patch.api_key ?? cur.api_key, api_token: patch.api_token ?? cur.api_token };
  if (next.enabled && missingForOn(next)) { next.enabled = false; if (patch.enabled) return { ok: false, ready: true, error: missingForOn(next) }; }
  const sealed = (v: string) => (v ? seal(v, SEAL_USE) ?? "" : "");
  const row: Omit<Row, "updated_at" | "webhook_token"> & { updated_at: string } = {
    owner_id: ownerId, provider: next.provider, enabled: next.enabled, record_calls: next.record_calls, own_number: next.own_number,
    account_sid_sealed: sealed(next.account_sid), api_key_sealed: sealed(next.api_key), api_token_sealed: sealed(next.api_token),
    exotel_subdomain: next.exotel_subdomain, exotel_app_id: next.exotel_app_id, hours_from: next.hours_from, hours_to: next.hours_to, language: next.language,
    greeting: next.greeting, handover_number: next.handover_number, max_attempts: next.max_attempts, updated_at: new Date().toISOString(),
  };
  const r = await restAsService<Row[]>(`phone_ai_settings?on_conflict=owner_id&select=${COLS}`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(row) });
  if (notYet(r)) return { ok: false, ready: false, error: "being switched on" };
  const saved = Array.isArray(r.data) ? r.data[0] : null;
  if (!saved) return { ok: false, ready: true, error: "not saved" };
  return { ok: true, settings: rowToSettings(saved) };
}

/* ---------------- the hours rule ---------------- */
/** The hour of the day in India, with minutes as a fraction (13.5 = 1:30 pm). */
export const istHour = (now: Date) => { const m = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440; return m / 60; };
/** from < to: a day shift (9–21). from > to: over midnight (20–2). from = to: all day. to = 24: till midnight. */
export function withinHours(s: Pick<Settings, "hours_from" | "hours_to">, now = new Date()): boolean {
  const h = istHour(now), from = s.hours_from, to = s.hours_to;
  if (from === to) return true;
  return from < to ? h >= from && h < to : h >= from || h < to;
}
/** May the AI answer or call right now? why: "off" (switched off or not set up), "hours" (outside the shop's hours). */
export function mayAnswer(s: Settings | null, now = new Date()): { ok: boolean; why: "" | "off" | "hours" } {
  if (!s || !s.enabled || missingForOn(s)) return { ok: false, why: "off" };
  if (!withinHours(s, now)) return { ok: false, why: "hours" };
  return { ok: true, why: "" };
}
const hourWord = (h: number, hi: boolean) => { const x = h % 24; const n = x % 12 === 0 ? 12 : x % 12; return hi ? `${x < 12 ? "सुबह" : x < 17 ? "दोपहर" : "शाम"} ${n} बजे` : `${n} ${x < 12 ? "am" : "pm"}`; };

/* ---------------- what the AI says, apart from its answers ---------------- */
export const SPEECH = {
  hi: {
    greet: (business: string) => `नमस्ते, ${business} में आपका स्वागत है। मैं यहाँ की AI सहायक बोल रही हूँ।`,
    recorded: "यह call quality के लिए record हो रही है।",
    ask: "बताइए, मैं आपकी क्या मदद कर सकती हूँ?",
    outCall: (name: string, business: string) => `नमस्ते${name ? ` ${name} जी` : ""}, मैं ${business} की AI सहायक बोल रही हूँ।`,
    noHear: "माफ़ कीजिए, आपकी आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए।",
    noHearEnd: "लगता है आवाज़ नहीं आ रही। आप WhatsApp पर message कर दीजिए, हम जल्दी जवाब देंगे। नमस्ते।",
    handover: "ज़रूर, अभी आपकी बात करवाती हूँ। कृपया line पर बने रहिए।",
    noHandover: "अभी कोई व्यक्ति उपलब्ध नहीं है। मैं आपकी बात note कर रही हूँ, हम आपको जल्दी call करेंगे। और कुछ पूछना हो तो बताइए।",
    notReached: "माफ़ कीजिए, अभी बात नहीं हो पाई। हम आपको जल्दी call करेंगे। धन्यवाद।",
    bye: (business: string) => `${business} को call करने के लिए धन्यवाद। नमस्ते।`,
    longEnd: "बाकी बातें हम WhatsApp पर पूरी कर लेंगे। call करने के लिए धन्यवाद, नमस्ते।",
    unclear: "थोड़ा समझ नहीं आया। कृपया फिर से बताइए?",
    closed: (business: string, from: number) => `नमस्ते, ${business} अभी बंद है। कृपया ${hourWord(from, true)} के बाद call करें, या WhatsApp पर message कर दें। धन्यवाद।`,
    off: "यह number अभी AI से जुड़ा नहीं है। कृपया बाद में call करें। धन्यवाद।",
    test: "यह Shubhora phone AI की test call है। आपकी setting सही है। धन्यवाद।",
  },
  en: {
    greet: (business: string) => `Hello, welcome to ${business}. This is the AI assistant speaking.`,
    recorded: "This call is being recorded for quality.",
    ask: "How can I help you today?",
    outCall: (name: string, business: string) => `Hello${name ? ` ${name}` : ""}, this is the AI assistant of ${business}.`,
    noHear: "Sorry, I could not hear you. Please say that again.",
    noHearEnd: "It seems I cannot hear you. Please message us on WhatsApp and we will reply soon. Goodbye.",
    handover: "Sure, connecting you to a person now. Please stay on the line.",
    noHandover: "Nobody is free right now. I am noting your request and we will call you back soon. Is there anything else?",
    notReached: "Sorry, we could not connect you right now. We will call you back soon. Thank you.",
    bye: (business: string) => `Thank you for calling ${business}. Goodbye.`,
    longEnd: "Let us finish the rest on WhatsApp. Thank you for calling, goodbye.",
    unclear: "I did not quite get that. Could you say it again?",
    closed: (business: string, from: number) => `Hello, ${business} is closed right now. Please call after ${hourWord(from, false)}, or message us on WhatsApp. Thank you.`,
    off: "This number is not connected to the AI yet. Please call later. Thank you.",
    test: "This is a test call from the Shubhora phone AI. Your settings work. Thank you.",
  },
} as const;
/** The opening line: the shop's own greeting or the standard one, then the recording notice when recording is on. */
export function greetingOf(s: Pick<Settings, "greeting" | "record_calls" | "language">, business: string, purpose?: { name: string; text: string }): string {
  const L = SPEECH[s.language];
  const first = purpose ? `${L.outCall(purpose.name, business)} ${purpose.text}` : s.greeting.trim() || L.greet(business);
  return [first, s.record_calls ? L.recorded : "", purpose ? "" : L.ask].filter(Boolean).join(" ");
}

/* ---------------- TwiML ---------------- */
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const LOCALE: Record<Lang, string> = { hi: "hi-IN", en: "en-IN" };
export const VOICE = "Polly.Aditi";
export const twiml = (...parts: string[]) => `<?xml version="1.0" encoding="UTF-8"?><Response>${parts.join("")}</Response>`;
export const say = (text: string, lang: Lang) => `<Say voice="${VOICE}" language="${LOCALE[lang]}">${esc(text)}</Say>`;
/** Say, then listen for speech; silence goes back to `action` with silent=1 so the route can count it. */
export function gather(text: string, action: string, lang: Lang): string {
  const silent = `${action}${action.includes("?") ? "&" : "?"}silent=1`;
  return `<Gather input="speech" language="${LOCALE[lang]}" speechTimeout="auto" timeout="6" actionOnEmptyResult="false" action="${esc(action)}" method="POST">${say(text, lang)}</Gather><Redirect method="POST">${esc(silent)}</Redirect>`;
}
/** Say, then ring the hand-over number; if nobody picks up, a line and the end. */
export function dial(number: string, text: string, lang: Lang, record: boolean): string {
  return `${say(text, lang)}<Dial timeout="25" answerOnBridge="true"${record ? ' record="record-from-answer-dual"' : ""}>${esc(e164(number))}</Dial>${say(SPEECH[lang].notReached, lang)}<Hangup/>`;
}
export const hangup = (text: string, lang: Lang) => `${text ? say(text, lang) : ""}<Hangup/>`;

/* ---------------- signatures ---------------- */
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length > 0 && x.length === y.length && timingSafeEqual(x, y); };
/** Twilio: HMAC-SHA1 (the account's Auth Token) over the full URL + every POST field, key then value, keys sorted; base64. */
export function twilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  return createHmac("sha1", authToken).update(data, "utf8").digest("base64");
}
export function verifyTwilio(authToken: string, url: string, params: Record<string, string>, given: string | null): boolean {
  if (!authToken || !given) return false;
  // Twilio signs the URL as it requested it; behind a proxy that adds or drops the port, both forms are accepted.
  const alt = url.replace(/^(https:\/\/[^/:]+):443(\/|$)/, "$1$2");
  return same(twilioSignature(authToken, url, params), given) || (alt !== url && same(twilioSignature(authToken, alt, params), given));
}
/** Exotel: the shop's webhook token in the URL (?t=), compared in constant time. */
export const verifyExotel = (webhookToken: string, given: string | null) => !!webhookToken && !!given && same(webhookToken, given);

/* ---------------- the conversation step ---------------- */
export type Turn = { role: "caller" | "ai"; text: string };
export type StepIn = { turns: Turn[]; heard: string; silent?: boolean; silences?: number; lang: Lang; handover: string; business: string; maxTurns?: number };
export type StepOut = { action: "ask" | "handover" | "end"; text: string; turns: Turn[]; silences: number };
/** "Talk to a person" in the caller's words. */
export const HUMAN_RE = /\b(baat\s+kar[aw]a?o|baat\s+kar[aw]a\s+d|insaan|human|agent|owner|malik|staff|kisi\s+se\s+baat|real\s+person|operator|manager|receptionist|sir\s+se|madam\s+se|aap\s+nahi|koi\s+aadmi)\b|बात\s+करा|बात\s+करवा|इंसान|मालिक|किसी\s+से\s+बात|स्टाफ|ऑपरेटर|मैनेजर/i;
/** The caller is done. */
export const BYE_RE = /\b(bye|bas\s+itna|bas\s+ho\s+gaya|thank\s+you|thanks|dhanyavaad|dhanyawad|shukriya|rakh(ta|ti)\s+hoon|ok\s+bye|that'?s\s+all|nothing\s+else)\b|धन्यवाद|शुक्रिया|रखता\s+हूँ|रखती\s+हूँ|बाय|बस\s+इतना|बस\s+हो\s+गया/i;
/** An answer written for a chat, made fit for a voice: no marks, no stars, no emoji, no raw links, two or three sentences. */
export function forSpeech(reply: string, lang: Lang): string {
  let t = reply.replace(/\[\[[^\]]*\]\]/g, " ").replace(/[*_`#>]+/g, " ").replace(/https?:\/\/\S+/gi, lang === "hi" ? "link" : "the link").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/\s+/g, " ").trim();
  if (t.length > 420) { const cut = t.slice(0, 420); const end = Math.max(cut.lastIndexOf("।"), cut.lastIndexOf("."), cut.lastIndexOf("?"), cut.lastIndexOf("!")); t = end > 120 ? cut.slice(0, end + 1) : `${cut.trim()}…`; }
  return t;
}
/** One step of the call. `answer` is the AI (phoneAnswer, or a stand-in in tests): the turns so far → its reply, "" when it has none. */
export async function conversationStep(inp: StepIn, answer: (turns: Turn[]) => Promise<string>): Promise<StepOut> {
  const L = SPEECH[inp.lang], turns = [...inp.turns], silences = inp.silences ?? 0, max = inp.maxTurns ?? 12;
  if (inp.silent || !inp.heard.trim()) {
    if (silences >= 1) return { action: "end", text: L.noHearEnd, turns, silences: silences + 1 };
    return { action: "ask", text: L.noHear, turns, silences: silences + 1 };
  }
  const heard = inp.heard.replace(/\s+/g, " ").trim().slice(0, 600);
  turns.push({ role: "caller", text: heard });
  const said = (text: string) => { turns.push({ role: "ai", text }); return text; };
  if (HUMAN_RE.test(heard)) return inp.handover ? { action: "handover", text: said(L.handover), turns, silences: 0 } : { action: "ask", text: said(L.noHandover), turns, silences: 0 };
  if (BYE_RE.test(heard) && turns.filter((t) => t.role === "caller").length > 1) return { action: "end", text: said(L.bye(inp.business)), turns, silences: 0 };
  if (turns.filter((t) => t.role === "caller").length > max) return { action: "end", text: said(L.longEnd), turns, silences: 0 };
  const raw = await answer(turns).catch(() => "");
  if (/\[\[\s*HUMAN\s*\]\]/i.test(raw)) return inp.handover ? { action: "handover", text: said(L.handover), turns, silences: 0 } : { action: "ask", text: said(forSpeech(raw, inp.lang) || L.noHandover), turns, silences: 0 };
  const text = forSpeech(raw, inp.lang);
  return { action: "ask", text: said(text || L.unclear), turns, silences: 0 };
}

/* ---------------- the AI itself: the WhatsApp assistant's brain on the phone ---------------- */
const PHONE_RULES = (lang: Lang, purpose: string) => `\n\nYOU ARE ON A PHONE CALL (voice, not chat). Speak in ${lang === "hi" ? "simple Hindi written in Devanagari (everyday words, English product names as they are)" : "simple Indian English"}. At most two short sentences, then ask one question or stop. No lists, no emoji, no markdown, no links (say that you will send the link on WhatsApp). Numbers and prices in words a listener follows. If the caller asks for a person, the owner or the staff, answer only with [[HUMAN]].${purpose ? `\nWHY YOU CALLED: ${purpose}. Say it plainly in your first answer, then listen.` : ""}`;
/** The real answer: the shop's card, knowledge, training and rules (lib/wa-ai.ts buildSystem, channel "phone"). "" when no key / blocked / error. */
export async function phoneAnswer(card: Card, ownerId: string, turns: Turn[], o: { lang: Lang; purpose?: string }): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return "";
  const wa = card.links.find((l) => l.type === "whatsapp")?.value?.replace(/[^0-9]/g, "");
  try {
    const [platform, brand] = await Promise.all([getPlatformKnowledge(), getBrandTraining(card.username)]);
    const system = buildSystem(card, wa, platform, brand, "phone") + (isShubhoraCard(card) ? "" : rulesBlock(card, card.name.split(" ")[0] || card.company || "")) + PHONE_RULES(o.lang, o.purpose ?? "");
    const recent = turns.slice(-16).map((t) => ({ role: t.role === "ai" ? "model" as const : "user" as const, parts: [{ text: t.text.slice(0, 800) }] }));
    if (!recent.length || recent[0].role !== "user") recent.unshift({ role: "user", parts: [{ text: o.lang === "hi" ? "(call शुरू)" : "(call started)" }] });
    const { text, blocked } = await geminiComplete({ apiKey: key, system, contents: recent, maxOutputTokens: 220, temperature: 0.4, tag: "phone-ai", owner: ownerId });
    return blocked ? "" : text.trim();
  } catch { return ""; }
}

/* ---------------- the call rows: crm_calls, channel "ai" ---------------- */
export type AiCallRow = { id: string; owner_id: string; lead_id: string | null; agent_id: string | null; direction: "in" | "out"; channel: string; provider_sid: string | null; status: string; started_at: string; seconds: number; outcome: string; note: string; recording_url: string | null; transcript: Turn[] | null; summary: string; purpose: string; attempt: number };
const AI_COLS = "id,owner_id,lead_id,agent_id,direction,channel,provider_sid,status,started_at,seconds,outcome,note,recording_url,transcript,summary,purpose,attempt";
const BASE_COLS = "id,owner_id,lead_id,agent_id,direction,channel,provider_sid,status,started_at,seconds,outcome,note,recording_url";
const one = <T,>(r: { data: T[] | null }): T | null => (Array.isArray(r.data) ? r.data[0] ?? null : null);
const widen = (r: Partial<AiCallRow> | null): AiCallRow | null => (r ? { transcript: null, summary: "", purpose: "", attempt: 1, ...r } as AiCallRow : null);
/** The row of a call by the provider's id; works before 0157 too (then without transcript/summary/purpose). */
export async function callBySid(sid: string): Promise<AiCallRow | null> {
  if (!sid) return null;
  let r = await restAsService<AiCallRow[]>(`crm_calls?provider_sid=eq.${encodeURIComponent(sid)}&channel=eq.ai&select=${AI_COLS}&limit=1`);
  if (noColumn(r)) r = await restAsService<AiCallRow[]>(`crm_calls?provider_sid=eq.${encodeURIComponent(sid)}&channel=eq.ai&select=${BASE_COLS}&limit=1`);
  return widen(one(r));
}
export async function callById(id: string): Promise<AiCallRow | null> {
  let r = await restAsService<AiCallRow[]>(`crm_calls?id=eq.${id}&channel=eq.ai&select=${AI_COLS}&limit=1`);
  if (noColumn(r)) r = await restAsService<AiCallRow[]>(`crm_calls?id=eq.${id}&channel=eq.ai&select=${BASE_COLS}&limit=1`);
  return widen(one(r));
}
/** A new call row as the call begins. Outgoing rows are made by the CRM action before the provider is asked (so the id can travel in the URL). */
export async function startCallRow(o: { ownerId: string; sid?: string | null; direction: "in" | "out"; leadId: string | null; agentId?: string | null; phone: string; purpose?: string; attempt?: number }): Promise<AiCallRow | null> {
  const base = { owner_id: o.ownerId, lead_id: o.leadId, agent_id: o.agentId ?? null, direction: o.direction, channel: "ai", provider_sid: o.sid ?? null, status: o.direction === "in" ? "in_progress" : "ringing", started_at: new Date().toISOString(), seconds: 0, outcome: "unknown", note: "", from_number: o.direction === "in" ? withCountry(o.phone) : undefined };
  let r = await restAsService<AiCallRow[]>(`crm_calls?select=${AI_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...base, transcript: [], summary: "", purpose: (o.purpose ?? "").slice(0, 300), attempt: o.attempt ?? 1 }) });
  if (noColumn(r)) r = await restAsService<AiCallRow[]>(`crm_calls?select=${BASE_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(base) });
  if (noColumn(r)) { const { from_number: _drop, ...noFrom } = base; void _drop; r = await restAsService<AiCallRow[]>(`crm_calls?select=${BASE_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(noFrom) }); }
  return widen(one(r));
}
/** The words so far, written after every turn (so a call that drops still has them). Quiet when the column is not there yet. */
export async function saveTurns(callId: string, turns: Turn[], patch: Record<string, unknown> = {}): Promise<void> {
  await restAsService(`crm_calls?id=eq.${callId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ transcript: turns.slice(-200), status: "in_progress", ...patch }) }).catch(() => null);
}
/** The provider's id, once known (Twilio tells it in the first webhook; Exotel in the Connect answer). */
export async function setSid(callId: string, sid: string): Promise<void> {
  if (sid) await restAsService(`crm_calls?id=eq.${callId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ provider_sid: sid }) }).catch(() => null);
}
/** How often the AI already called this customer for this purpose in the last 7 days. */
export async function attemptsSoFar(leadId: string, purpose: string): Promise<number> {
  const since = encodeURIComponent(new Date(Date.now() - 7 * 86400000).toISOString());
  let r = await restAsService<{ id: string }[]>(`crm_calls?lead_id=eq.${leadId}&channel=eq.ai&direction=eq.out&purpose=eq.${encodeURIComponent(purpose)}&started_at=gte.${since}&select=id&limit=10`);
  if (noColumn(r)) r = await restAsService<{ id: string }[]>(`crm_calls?lead_id=eq.${leadId}&channel=eq.ai&direction=eq.out&started_at=gte.${since}&select=id&limit=10`);
  return Array.isArray(r.data) ? r.data.length : 0;
}

/** The caller in the CRM: the lead by number, else a new one (source "phone"), like an enquiry on WhatsApp. */
export async function leadForCaller(ownerId: string, phoneDigits: string, card: Card | null): Promise<{ id: string; name: string; status: string } | null> {
  const phone = e164(phoneDigits);
  if (!phone || phone.length < 11) return null;
  const have = one(await restAsService<{ id: string; name: string; status: string }[]>(`leads?owner_id=eq.${ownerId}&phone=eq.${encodeURIComponent(phone)}&select=id,name,status&limit=1`));
  if (have) return have;
  const made = one(await restAsService<{ id: string; name: string; status: string }[]>("leads?select=id,name,status", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: ownerId, card_id: card?.id ?? null, phone, email: "", name: "Caller", message: "📞 Called the shop's number", source: "phone", status: "new", tags: ["phone"] }) }));
  return made;
}

type Sum = { summary: string; intent: "enquiry" | "order" | "booking" | "callback" | "complaint" | "other"; name: string; next: string };
/** One line for the owner, from the words of the call. The AI when there is a key, else the caller's own words. */
export async function summarise(turns: Turn[], business: string, ownerId: string): Promise<Sum> {
  const callerSaid = turns.filter((t) => t.role === "caller").map((t) => t.text).join(" ").slice(0, 200);
  const fallback: Sum = { summary: callerSaid || "Short call, nothing said.", intent: "other", name: "", next: "" };
  const key = process.env.GEMINI_API_KEY;
  if (!key || !turns.some((t) => t.role === "caller")) return fallback;
  try {
    const { text } = await geminiComplete({
      apiKey: key, tag: "phone-ai:summary", maxOutputTokens: 400, temperature: 0.1, json: true, owner: ownerId,
      system: `You read the transcript of a phone call that an AI assistant handled for ${business}, a small Indian business. Reply with one JSON object: {"summary": "1-2 lines in Hinglish of who called / was called and what came of it, for the owner", "intent": "enquiry"|"order"|"booking"|"callback"|"complaint"|"other", "name": "the customer's name if said, else empty", "next": "one line: what the owner should do now, or empty"}.`,
      contents: [{ role: "user", parts: [{ text: turns.map((t) => `${t.role === "ai" ? "AI" : "Customer"}: ${t.text}`).join("\n").slice(0, 12_000) }] }],
    });
    const a = text.indexOf("{"), z = text.lastIndexOf("}");
    const v = JSON.parse(text.slice(a, z + 1)) as Partial<Sum>;
    const intent = (["enquiry", "order", "booking", "callback", "complaint", "other"] as const).find((k) => k === v.intent) ?? "other";
    const S = (x: unknown, n: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
    return { summary: S(v.summary, 300) || fallback.summary, intent, name: S(v.name, 80), next: S(v.next, 200) };
  } catch { return fallback; }
}

/** The end of a call: duration, outcome, recording, the words, one line for the owner; the customer's row and timeline; the owner is told. */
export async function finishCall(call: AiCallRow, o: { status: string; seconds: number; recordingUrl?: string | null; turns?: Turn[]; business: string; handedOver?: boolean }): Promise<void> {
  const turns = o.turns ?? call.transcript ?? [];
  const status = o.status.toLowerCase();
  const spoke = turns.some((t) => t.role === "caller");
  const outcome = o.handedOver ? "connected" : status === "completed" ? (spoke || o.seconds > 0 ? "connected" : "no_answer") : status === "busy" ? "busy" : ["no-answer", "no_answer", "failed", "canceled", "cancelled"].includes(status) ? "no_answer" : spoke ? "connected" : "unknown";
  const sum = spoke ? await summarise(turns, o.business, call.owner_id) : { summary: outcome === "connected" ? "Connected, nothing said." : "", intent: "other" as const, name: "", next: "" };
  const note = [o.handedOver ? "Handed to a person" : "", sum.summary].filter(Boolean).join(" · ").slice(0, 1000);
  const patch: Record<string, unknown> = { status: "done", seconds: Math.max(0, Math.round(o.seconds)), outcome, note };
  if (o.recordingUrl) patch.recording_url = o.recordingUrl;
  let r = await restAsService(`crm_calls?id=eq.${call.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...patch, transcript: turns.slice(-200), summary: sum.summary }) });
  if (noColumn(r)) r = await restAsService(`crm_calls?id=eq.${call.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
  if (call.lead_id) {
    const mins = o.seconds ? ` · ${Math.floor(o.seconds / 60)}:${String(o.seconds % 60).padStart(2, "0")}` : "";
    await restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: call.owner_id, lead_id: call.lead_id, kind: "call", text: `${call.direction === "in" ? "📲" : "📞"} AI ${call.direction === "in" ? "answered" : "called"} · ${outcome.replace("_", " ")}${mins}${sum.summary ? ` — ${sum.summary.slice(0, 200)}` : ""}`.slice(0, 500) }) }).catch(() => null);
    if (spoke) {
      const fields: Record<string, unknown> = { message: `📞 ${sum.summary}`.slice(0, 1000), ai_intent: sum.intent === "other" ? "Phone call" : sum.intent[0].toUpperCase() + sum.intent.slice(1), updated_at: new Date().toISOString(), last_activity_at: new Date().toISOString() };
      if (sum.name) fields.name = sum.name;
      if (sum.intent === "order" || sum.intent === "booking") fields.status = "interested";
      await restAsService(`leads?id=eq.${call.lead_id}&status=in.(new,contacted)`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(fields) }).catch(() => null);
      if (!(sum.intent === "order" || sum.intent === "booking")) await restAsService(`leads?id=eq.${call.lead_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ message: fields.message, ai_intent: fields.ai_intent, updated_at: fields.updated_at, ...(sum.name ? { name: sum.name } : {}) }) }).catch(() => null);
    }
  }
  if (spoke || call.direction === "in") {
    const who = sum.name || (call.lead_id ? "customer" : "caller");
    await notify(call.owner_id, "phone_call", {
      title: call.direction === "in" ? `📲 AI answered a call: ${who}` : `📞 AI called ${who}: ${outcome.replace("_", " ")}`,
      body: (sum.summary || outcome.replace("_", " ")).slice(0, 160), path: call.lead_id ? `/poster/crm?lead=${call.lead_id}&tab=activity` : "/poster/crm", ref: `call:${call.id}`,
      whatsappText: `${call.direction === "in" ? "📲 *AI ne call uthayi*" : "📞 *AI ne call kiya*"} (${Math.round(o.seconds / 60)} min)\n${who}\n\n${sum.summary || outcome.replace("_", " ")}${sum.next ? `\n\n👉 ${sum.next}` : ""}`,
    }).catch(() => undefined);
  }
}

/* ---------------- placing a call (outgoing) ---------------- */
export type PlaceCall = { to: string; answerUrl: string; statusUrl: string; recordingUrl: string; record: boolean; callId: string };
/** Asks the shop's provider to ring the customer and run the AI on the call. Nothing is called when the settings are off. */
export async function placeCall(s: Settings, o: PlaceCall): Promise<{ ok: true; sid: string } | { ok: false; error: string }> {
  if (!s.enabled) return { ok: false, error: "off" };
  const to = e164(o.to), from = e164(s.own_number);
  if (!to || !from) return { ok: false, error: "number" };
  try {
    if (s.provider === "twilio") {
      const body = new URLSearchParams({ To: to, From: from, Url: o.answerUrl, Method: "POST", StatusCallback: o.statusUrl, "StatusCallbackEvent": "completed", Timeout: "25", Record: o.record ? "true" : "false" });
      if (o.record) { body.set("RecordingStatusCallback", o.recordingUrl); body.set("RecordingStatusCallbackEvent", "completed"); }
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(s.account_sid)}/Calls.json`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${s.account_sid}:${s.api_key}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(15000) });
      const j = (await r.json().catch(() => ({}))) as { sid?: string; message?: string };
      return r.ok && j.sid ? { ok: true, sid: j.sid } : { ok: false, error: j.message || `Twilio ${r.status}` };
    }
    // Exotel Connect API: From = the customer (rung first), CallerId = the shop's Exotel number, Url = the flow (App Bazaar app) that
    // speaks the greeting and reaches this server; CustomField carries our call id back in every call-back.
    const host = s.exotel_subdomain || "api.exotel.com";
    const ex = (v: string) => v.replace(/^\+91(\d{10})$/, "0$1").replace(/^\+/, "");
    const body = new URLSearchParams({ From: ex(to), CallerId: ex(from), Url: `http://my.exotel.com/${s.account_sid}/exoml/start_voice/${s.exotel_app_id}`, CustomField: o.callId, StatusCallback: o.statusUrl, "StatusCallbackEvents[0]": "terminal", StatusCallbackContentType: "application/json", Record: o.record ? "true" : "false", TimeLimit: "900" });
    const r = await fetch(`https://${host}/v1/Accounts/${encodeURIComponent(s.account_sid)}/Calls/connect.json`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${s.api_key}:${s.api_token}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(15000) });
    const j = (await r.json().catch(() => ({}))) as { Call?: { Sid?: string }; RestException?: { Message?: string } };
    return r.ok && j.Call?.Sid ? { ok: true, sid: j.Call.Sid } : { ok: false, error: j.RestException?.Message || `Exotel ${r.status}` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Twilio records an INCOMING call only when asked during the call (Recordings on the live call); outgoing ones carry Record=true
 *  when placed. Quiet on failure: a recording that did not start must never end the call. */
export async function startTwilioRecording(s: Settings, callSid: string, callbackUrl: string): Promise<boolean> {
  if (s.provider !== "twilio" || !s.record_calls || !callSid) return false;
  try {
    const body = new URLSearchParams({ RecordingStatusCallback: callbackUrl, RecordingStatusCallbackEvent: "completed", RecordingChannels: "dual" });
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(s.account_sid)}/Calls/${encodeURIComponent(callSid)}/Recordings.json`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${s.account_sid}:${s.api_key}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(8000) });
    return r.ok;
  } catch { return false; }
}

/** The shop as the AI should name it. */
export async function shopOf(ownerId: string): Promise<{ card: Card | null; business: string }> {
  const card = await cardForOwner(ownerId).catch(() => null);
  return { card, business: card?.company || card?.name || "our shop" };
}
/** The purposes the CRM offers, with the line the AI opens with. */
export const PURPOSES: { key: string; en: string; hi: string; say: (lang: Lang, business: string) => string }[] = [
  { key: "payment", en: "Payment reminder", hi: "Payment याद दिलाना", say: (l, b) => l === "hi" ? `आपका ${b} पर एक payment बाकी है। क्या आप आज या कल कर पाएँगे?` : `A payment to ${b} is pending. Could you make it today or tomorrow?` },
  { key: "appointment", en: "Appointment confirmation", hi: "Appointment की पुष्टि", say: (l, b) => l === "hi" ? `आपकी ${b} में appointment है। क्या आप आ रहे हैं? पुष्टि कर दीजिए।` : `You have an appointment at ${b}. Are you coming? Please confirm.` },
  { key: "followup", en: "Follow-up", hi: "Follow-up", say: (l, b) => l === "hi" ? `आपने ${b} से पूछताछ की थी। क्या मैं कुछ और बता सकती हूँ?` : `You had enquired with ${b}. Can I help you with anything more?` },
  { key: "feedback", en: "Ask for feedback", hi: "Feedback पूछना", say: (l, b) => l === "hi" ? `${b} से आपका अनुभव कैसा रहा? एक छोटी सी राय दीजिए।` : `How was your experience with ${b}? A short word of feedback, please.` },
  { key: "test", en: "Test call", hi: "Test call", say: (l) => SPEECH[l].test },
];
export const purposeOf = (key: unknown) => PURPOSES.find((p) => p.key === key) ?? null;
