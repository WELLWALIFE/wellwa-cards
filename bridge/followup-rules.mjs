// When the WhatsApp assistant's automatic follow-up stops (owner, 24 Dec 2026: "follow up massage lagatar jaate rahte hai, 2/3 baar ke
// baad rukta nahi hai"). Before this the line went 1 → 3 → 6 days and then every week without an end. Pure functions, used by
// bridge/index.mjs; tests: bridge/followup-rules.test.mjs.
//   3 messages, then the end. The weekly check-in goes only when the owner switched it on (botFollow.weekly === true), WEEKLY_MAX times.
//   "No" in Hindi, Hinglish or English ends it for good; "ok" / "thanks" never starts the count again.

export const STEPS = 3;
export const WEEKLY_MAX = 4;
const DAY = 86400_000;
/** A message this late is not sent any more: the AI was off or the number was unlinked, and the chat has gone cold. */
export const STALE_MS = 3 * DAY;

/** How many follow-ups one customer can get in a row. */
export const followLimit = (plan) => STEPS + (plan?.weekly === true ? WEEKLY_MAX : 0);

/** Why an active follow-up must end now ("done" | "stale"), or null. `plan` null = the owner's plan is not loaded yet: the count waits. */
export function endReason(entry, plan, now) {
  if (!entry?.active) return null;
  if ((entry.nextAt ?? 0) < now - STALE_MS) return "stale";
  if (plan && (entry.step ?? 0) >= followLimit(plan)) return "done";
  return null;
}

/** Lower case, letters and digits only, one space between words. */
const plain = (text) => String(text ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

const NO = "(?:nahi|nahin|nahee|nhi|nai|nahi+|na|नहीं|नही|नहि|नई|ना)";
/** After the word, "na" is only "…, right?" ("mujhe chahiye na"), never a no. */
const NOT = "(?:nahi|nahin|nahee|nhi|nai|नहीं|नही|नहि|नई)";
const WANT = "(?:chahiye|chahie|chaiye|chaie|chahiy|chiye|chiey|chahye|chaahiye|चाहिए|चाहिये|चाहीए|चाइए)";
const MSG = "(?:message|messages|massage|massages|msg|msgs|mesage|मैसेज|मेसेज|संदेश|whatsapp|व्हाट्सएप)";
const OFF = "(?:band|बंद|बन्द)";
const DO = "(?:karo|kro|kar do|kardo|krdo|kr do|kare|karen|karein|kariye|kijiye|kijie|kar dijiye|करो|कर दो|करदो|करें|करे|करिए|कीजिए|कीजिये|कर दीजिए|कर दीजिये)";
const SEND = "(?:bhejo|bhejna|bheje|bhejen|bhejiye|bhejiyega|bhej|bheja karo|भेजो|भेजना|भेजें|भेजिए|भेजिये|भेजा करो)";
const DONT = "(?:mat|na|मत|ना|न)";
const b = (s) => `(?:^| )(?:${s})(?= |$)`;   // \b does not know Hindi letters

// Clear in a message of any length.
const ALWAYS = new RegExp([
  b("unsubscribe|opt ?out"),
  b("stop (?:sending|messaging|texting|contacting|all|the|these|your)?(?: ?me)? ?(?:message|messages|msg|msgs)|stop (?:messaging|texting|contacting)"),
  b("(?:dont|do not|please dont|never) (?:message|msg|text|contact|disturb|send)(?: me)?"),
  b(`${MSG} (?:karna |bhejna )?${OFF} ${DO}`), b(`${MSG} ${DONT} (?:${SEND}|${DO}|karna|करना)`), b(`${DONT} ${SEND} ${MSG}`),
  b("(?:not|no longer|no more) (?:at all )?interested"),
].join("|"), "u");
// Only when it is the whole message (a few words), not "red nahi chahiye, blue dikhao" or "kal mat bhejo, parso bhejna".
const SHORT = new RegExp([
  b(`${NO} ${WANT}`), b(`${WANT} ${NOT}`), b(`${OFF} ${DO}`), b(`${DONT} ${SEND}`),
  b(`(?:interest|interested|intrested|intrest|इंटरेस्ट|इंटरेस्टेड|रुचि) ${NOT}`), b(`${NO} (?:interested|intrested|interest)`), b("no interest|no need|dont want|do not want|leave me alone"),
  b(`(?:zarurat|jarurat|jaroorat|zaroorat|jrurat|ज़रूरत|जरूरत) ${NOT}`), b(`${NO} (?:lena|leni|लेना|लेनी)`),
  b("pareshan (?:mat|na)|परेशान (?:मत|ना|न)"),
].join("|"), "u");
const BARE = /^(?:(?:please|pls|plz|ab|अब) )?(?:stop|stop (?:it|all|now|this|please|pls|plz|karo|kro|kar do)|no more|band|बंद|बन्द|रोको|रुको मत भेजो)(?: (?:please|pls|plz))?$/u;
// They still want something (another colour, another day, a price), or it is a question.
const BUT = new RegExp(b("lekin|magar|par|but|instead|only|sirf|dikhao|dikhaiye|dikha|batao|bataiye|bata|kab|kal|parso|abhi|today|tomorrow|later|baad|price|rate|kitna|kitne|delivery|order|colou?r|size|लेकिन|मगर|पर|सिर्फ़|सिर्फ|दिखाओ|दिखाइए|बताओ|बताइए|कब|कल|परसों|अभी|बाद|रेट|कितना|कितने|दूसरा|dusra|doosra"), "u");
const SHORT_WORDS = 7;

// "Do not message me" in clear words: stronger than "I do not want this". Nothing automatic may go to them from anywhere.
const STOP_ONLY = new RegExp([
  b("unsubscribe|opt ?out"),
  b("stop (?:sending|messaging|texting|contacting|all|the|these|your)?(?: ?me)? ?(?:message|messages|msg|msgs)|stop (?:messaging|texting|contacting)"),
  b("(?:dont|do not|please dont|never) (?:message|msg|text|contact|disturb|send)(?: me)?"),
  b(`${MSG} (?:karna |bhejna )?${OFF} ${DO}`), b(`${MSG} ${DONT} (?:${SEND}|${DO}|karna|करना)`), b(`${DONT} ${SEND} ${MSG}`),
].join("|"), "u");
const STOP_SHORT = new RegExp([b(`${OFF} ${DO}`), b(`${DONT} ${SEND}`), b("leave me alone"), b("pareshan (?:mat|na)|परेशान (?:मत|ना|न)")].join("|"), "u");
/** The customer asked for no more messages at all ("stop", "band karo", "message mat bhejo", "unsubscribe"). "Nahi chahiye" and
 *  "not interested" are a no to the offer (isRefusal), not this: the CRM marks the lead opted out only for a clear stop. */
export function isStop(text) {
  const p = plain(text);
  if (!p) return false;
  if (BARE.test(p) || STOP_ONLY.test(p)) return true;
  if (/[?？]/.test(String(text)) || p.split(" ").length > SHORT_WORDS || BUT.test(p)) return false;
  return STOP_SHORT.test(p);
}

/** The customer said no: no more automatic follow-ups for them, for good. (The assistant still answers when they write.) */
export function isRefusal(text) {
  const p = plain(text);
  if (!p) return false;
  if (BARE.test(p) || ALWAYS.test(p)) return true;
  if (/[?？]/.test(String(text)) || p.split(" ").length > SHORT_WORDS || BUT.test(p)) return false;
  return SHORT.test(p);
}

const ACK = new Set(["ok", "okay", "okk", "okey", "oky", "k", "kk", "hmm", "hm", "hmmm", "acha", "achha", "accha", "achcha", "thanks", "thank you", "thankyou", "thnx", "thx", "tnx", "ty", "thanks a lot",
  "theek", "theek hai", "thik", "thik hai", "thik h", "theek h", "tik hai", "done", "noted", "sure", "fine", "good", "great", "nice", "welcome", "dhanyavad", "dhanyawad", "shukriya", "ji", "ji ha", "han ji",
  "ok thanks", "ok thank you", "ok ji", "ok sir", "thanks sir", "thank you sir", "ok bhai", "dekhte hai", "dekhta hu", "baad me batata hu",
  "ठीक", "ठीक है", "ठीक है जी", "ओके", "ओके जी", "अच्छा", "धन्यवाद", "शुक्रिया", "थैंक्स", "थैंक यू", "जी", "हम्म"]);
/** "ok", "thanks", 👍 — an answer out of politeness, not a new question. */
export function isAck(text) {
  const raw = String(text ?? "").trim();
  if (!raw || /[?？]/.test(raw)) return false;
  const p = plain(raw);
  return p ? ACK.has(p) : /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\s.!]+$/u.test(raw);
}

const CLOSED = new Set(["converted", "won", "lost"]);
/** The CRM says this customer needs no more follow-ups: sold, lost, asked to stop, or one of the owner's team. `rows` = their lead rows. */
export const leadClosed = (rows) => (Array.isArray(rows) ? rows : []).some((r) => CLOSED.has(r?.status) || r?.opted_out === true || (Array.isArray(r?.tags) && r.tags.includes("team")));

/**
 * The follow-up entry after a message from the customer. `gap` = ms to the first follow-up; `at(ts)` puts a time into message hours.
 * A no ends it for good; "ok" keeps the count where it is (the next one waits at least a day); anything else is a new talk: from the start.
 */
export function onInbound(prev, { name, text, now, gap, at }) {
  const old = prev || {};
  const who = name || old.name || "";
  if (old.optedOut) return old;
  if (isRefusal(text)) return { ...old, name: who, optedOut: true, active: false, updatedAt: now };
  if (prev && isAck(text)) return old.active ? { ...old, nextAt: Math.max(old.nextAt ?? 0, at(now + DAY)), updatedAt: now } : old;
  return { name: who, lastMsg: String(text ?? "").slice(0, 240), step: 0, nextAt: at(now + gap), active: true, optedOut: false, updatedAt: now };
}
