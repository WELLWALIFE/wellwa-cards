// "Who answers the customer" (launch plan C, 26 Dec 2026). Pure functions: nothing here reads, writes or sends.
// Used by the WhatsApp worker (bridge/index.mjs) and by the app (src/app/api/wa/who-answers, src/lib/customer-send.ts).
// Tests: node --test bridge/answer-mode.test.mjs
//
//   ONE CHOICE   config.answerMode: "ai" | "me" | "ai_then_me". The old switch `config.enabled` stays the truth for on / off:
//                not enabled = "me", whatever answerMode says; enabled = "ai", or "ai_then_me" when that was chosen. An account
//                that never chose has no answerMode and behaves exactly as before. Only configFor("ai" | "ai_then_me"), sent by
//                the owner's own tap, ever sets enabled to true.
//   HAND-OVER    in "ai_then_me": the customer asks for a person, or the AI does not know → the chat gets the lead tag "ai-off"
//                (the per-chat switch in the CRM shows it and gives it back) and the owner is told once.
//   NOBODY ANSWERED   config.nobodyAnswered: 0 (off, the default) | 15 | 30 | 60 minutes. One alert per customer per waiting spell.
//   STOP         owner_prefs.crm.stopAll === true: no automatic message to customers. A lead with opted_out or the tag
//                "not-interested" gets no automatic message at any time.

export const MODES = ["ai", "me", "ai_then_me"];
export const isMode = (m) => MODES.includes(m);

/** The choice in force. `enabled` wins: an account whose AI is off is "me" even if "ai" was once chosen. */
export function modeOf(config) {
  if (config?.enabled !== true) return "me";
  return config.answerMode === "ai_then_me" ? "ai_then_me" : "ai";
}
/** What a choice writes into the worker's config. null = not one of the three. */
export function configFor(mode) {
  if (!isMode(mode)) return null;
  return { enabled: mode !== "me", answerMode: mode };
}

export const WAIT_CHOICES = [15, 30, 60];
export const WAIT_DEFAULT = 30;
/** Minutes after which "nobody answered" is said; 0 = off (also for anything that is not one of the choices). */
export const waitMinutes = (v) => (WAIT_CHOICES.includes(Number(v)) ? Number(v) : 0);

/* ---------------- what the AI's answer carries ---------------- */
const HUMAN_MARK = /\s*\[\[\s*HUMAN\s*\]\]/gi;
const UNKNOWN_MARK = /\s*\[\[\s*UNKNOWN\s*(?::\s*([^\]]*))?\]\]/gi;
/** Takes [[HUMAN]] and [[UNKNOWN: …]] out of the AI's answer. unknown = the question in the AI's words ("" → null when absent). */
export function splitMarks(raw) {
  const s = String(raw ?? "");
  const human = /\[\[\s*HUMAN\s*\]\]/i.test(s);
  let unknown = null;
  for (const m of s.matchAll(UNKNOWN_MARK)) unknown = (m[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || unknown || "a question";
  const text = s.replace(HUMAN_MARK, "").replace(UNKNOWN_MARK, "").replace(/\n{3,}/g, "\n\n").trim();
  return { text, human, unknown };
}

const plain = (text) => String(text ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const WHO_EN = "(?:a |an |the |some |any |your |real |live |actual )*(?:human|person|people|someone|somebody|agent|owner|executive|representative|staff|manager|customer care|support team|team member)";
const WHO_HI = "(?:kisi|insaan|insan|aadmi|admi|bande|owner|malik|maalik|staff|manager|team|sir|madam|किसी|इंसान|आदमी|बंदे|मालिक|स्टाफ|मैनेजर|टीम|सर|मैडम)";
const TALK_HI = "(?:baat|bat|बात)";
const DO_HI = "(?:kar|karni|karna|karwa|karva|kara|karao|karwao|krni|krna|करनी|करना|करवा|करा|कराओ|करवाओ|कर)";
const PERSON = new RegExp([
  `(?:^| )(?:talk|speak|connect|chat)(?: me)?(?: to| with)? ${WHO_EN}(?= |$)`,
  `(?:^| )(?:need|want|get me|give me) ${WHO_EN}(?= |$)`,
  "(?:^| )(?:not|no) (?:a )?(?:bot|robot|machine|ai)(?= |$)",
  `(?:^| )${WHO_HI}(?: ji| aadmi| insaan| bande)? (?:se|ko|से|को) (?:[^ ]+ ){0,2}?${TALK_HI} ${DO_HI}`,
  `(?:^| )${WHO_HI}(?: ji)? (?:se|से) ${TALK_HI}(?= |$)`,
  `(?:^| )(?:bot|robot|machine|ai|बॉट|मशीन) (?:se|से) (?:nahi|nahin|nhi|नहीं|नही)`,
].join("|"), "u");
/** The customer asks, in clear words, for a person ("talk to a human", "kisi se baat karni hai", "owner se baat karwao"). */
export function asksForPerson(text) {
  const p = plain(text);
  return !!p && p.split(" ").length <= 25 && PERSON.test(p);
}

/** Does this answer hand the chat over to the people? Only in "ai_then_me". "human" wins over "unknown".
 *  @param {{ mode: string, human?: boolean, unknown?: string | null, asked?: boolean }} o
 *  @returns {"human" | "unknown" | null} */
export function handOver({ mode, human = false, unknown = null, asked = false }) {
  if (mode !== "ai_then_me") return null;
  if (human || asked) return "human";
  return unknown ? "unknown" : null;
}

/* ---------------- nobody answered ---------------- */
/** A customer's message while people answer this chat: the waiting spell starts with the first one and keeps its start. */
export function noteWaiting(entry, { now, name = "", text = "" }) {
  const e = entry && typeof entry === "object" ? entry : null;
  return { since: e?.since ?? now, last: now, name: name || e?.name || "", text: String(text || e?.text || "").slice(0, 200), alerted: e?.alerted === true };
}
/** The chats whose customer has waited `minutes` or more with no word from a person, not yet said. `waiting`: Map or [jid, entry][]. */
export function dueWaiting(waiting, now, minutes) {
  const m = waitMinutes(minutes);
  if (!m) return [];
  const out = [];
  for (const [jid, e] of waiting) if (e && !e.alerted && now - e.since >= m * 60_000) out.push(jid);
  return out;
}
/** A spell older than this is dropped unsaid (the worker was down, or the alert could not go): no alert a day late. */
export const WAITING_DROP_MS = 12 * 60 * 60 * 1000;

/* ---------------- stop ---------------- */
export const STOP_TAG = "not-interested";
/** The owner's big switch, in owner_prefs.crm. */
export const stopAllIn = (crm) => !!crm && typeof crm === "object" && crm.stopAll === true;
/** This customer must get no automatic message: they said stop (opted_out) or the owner marked them not interested. `rows` = their lead rows. */
export const leadSaysStop = (rows) => (Array.isArray(rows) ? rows : []).some((r) => r?.opted_out === true || (Array.isArray(r?.tags) && r.tags.includes(STOP_TAG)));
/** May an automatic message go to this customer? Returns why not ("all" | "customer"), or null = it may.
 *  @param {{ stopAll?: boolean, rows?: any[] }} o
 *  @returns {"all" | "customer" | null} */
export function autoStop({ stopAll = false, rows = [] }) {
  if (stopAll) return "all";
  return leadSaysStop(rows) ? "customer" : null;
}
