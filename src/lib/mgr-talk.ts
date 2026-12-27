// The AI Manager keeps the conversation (owner, 27 Dec 2026: "पिछले मैसेज को ही भूल जाता है… इसकी थोड़ी मेमोरी बढ़ाओ"). Every sentence
// of the owner's in the popup and every answer is kept for 30 days (table mgr_talk, migration 0137) and the last ones are given to the
// AI with the next sentence: to the one that reads what is wanted (gm-tell-server.ts), the one that answers from the records
// (answerOwner) and the friend (partner-talk.ts). Before the migration nothing is kept and nothing breaks.
// Read only where the OWNER is answered: never put it into a prompt that answers customers. The top half is pure (mgr-talk.test.mjs).
// Server only.
import { svc as rest } from "@/lib/service";
import type { Reply, Shown } from "@/lib/gm-tell-calc";

/** One line of the talk. `at`: when it was said (ISO). */
export type Said = { from: "owner" | "you"; text: string; at: string };
export const TALK_LINES = 20;       // the lines the AI is given
export const TALK_CHARS = 400;      // of each line
export const TALK_DAYS = 30;        // how long a line is kept

/* ---------------- pure ---------------- */
// A password, a PIN, a code or a card / account number that was said is not kept.
const SECRET = /pass\s?word|passcode|पासवर्ड|\botp\b|ओटीपी|\b(?:m|upi\s*)?pin\b(?!\s*code)|पिन(?![\p{L}\p{M}]|\s*कोड)|\bcvv\b|card\s*(?:no|number)|कार्ड\s*(?:नंबर|नम्बर)|aadhaa?r|आधार\s*(?:नंबर|कार्ड)|account\s*(?:no|number)|खाता\s*(?:नंबर|संख्या)|net\s?banking/iu;
const LONG = /\d(?:[\s-]?\d){12,}/;      // 13 digits and more: longer than a phone number with its country code
export const cleanLine = (v: unknown): string => {
  const t = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() : "";
  return !t || SECRET.test(t) || LONG.test(t) ? "" : Array.from(t).slice(0, 700).join("");
};
const STATE: Partial<Record<Shown["status"], string>> = { waiting: "waits for the owner's yes", done: "done", failed: "could not be done", refused: "the owner said no, not done", undone: "taken back, as it was before", expired: "not done, the card is too old" };
/** One card in words: what it is, its lines, and how it stands. */
export function cardLine(r: Pick<Shown, "card" | "status" | "result">): string {
  const what = [r.card?.title, ...(r.card?.lines ?? []).slice(0, 4)].filter(Boolean).join("; ");
  return `[${STATE[r.status] ?? r.status}] ${what}${r.status !== "waiting" && r.result?.text ? ` → ${r.result.text}` : ""}`;
}
/** What it answered, as one line of the talk. */
export const replyLine = (r: Reply): string => (r.kind === "cards" ? [...r.notes.map((n) => n.text), ...r.rows.map(cardLine)].join(" | ") : [r.text, r.kind === "text" && r.link ? `(${r.link.label})` : "", r.kind === "text" && r.draft ? `[your draft, ${r.draft.what}${r.draft.to ? ` to ${r.draft.to}` : ""}] ${r.draft.subject ? `${r.draft.subject}: ` : ""}${r.draft.body}` : ""].filter(Boolean).join(" "));
const DAY = 86_400_000, ist = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString();
/** The talk as the AI reads it, oldest first, with the day and the India time of each line. [] = there was none. */
export function talkText(lines: Said[], now = Date.now()): string[] {
  const today = ist(now).slice(0, 10), yesterday = ist(now - DAY).slice(0, 10);
  return lines.slice(-TALK_LINES).map((l) => {
    const t = ist(Date.parse(l.at) || now), day = t.slice(0, 10);
    return `${l.from === "owner" ? "Owner" : "You"} (${day === today ? "today" : day === yesterday ? "yesterday" : day} ${t.slice(11, 16)}): ${Array.from(l.text).slice(0, TALK_CHARS).join("")}`;
  });
}

/* ---------------- the table ---------------- */
type Row = { who: string; text: string; created_at: string };
/** The last lines, oldest first. [] also when the table is not there yet. */
export async function talkOf(ownerId: string, now = Date.now()): Promise<Said[]> {
  const r = await rest<Row[]>(`mgr_talk?owner_id=eq.${ownerId}&created_at=gte.${encodeURIComponent(new Date(now - TALK_DAYS * DAY).toISOString())}&select=who,text,created_at&order=created_at.desc&limit=${TALK_LINES}`).catch(() => null);
  return (r?.ok && Array.isArray(r.data) ? r.data : []).filter((x) => x && typeof x.text === "string").map((x): Said => ({ from: x.who === "owner" ? "owner" : "you", text: x.text, at: x.created_at })).reverse();
}
/** Keeps what was said, in this order. Never throws: a line that could not be kept must not cost the owner their answer. */
export async function keepTalk(ownerId: string, lines: { from: Said["from"]; text: string }[], now = Date.now()): Promise<void> {
  // One millisecond apart: the order they were said in is the order they are read back in.
  const rows = lines.map((l) => ({ from: l.from, text: cleanLine(l.text) })).filter((l) => l.text).map((l, i) => ({ owner_id: ownerId, who: l.from, text: l.text, created_at: new Date(now + i).toISOString() }));
  if (!rows.length) return;
  const r = await rest("mgr_talk", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(rows) }).catch(() => null);
  if (r?.ok) await rest(`mgr_talk?owner_id=eq.${ownerId}&created_at=lt.${encodeURIComponent(new Date(now - TALK_DAYS * DAY).toISOString())}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }).catch(() => null);
}
/** The whole talk forgotten. true = done, or there is no such table yet. */
export async function forgetTalk(ownerId: string): Promise<boolean> {
  const r = await rest(`mgr_talk?owner_id=eq.${ownerId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }).catch(() => null);
  return !!r && (r.ok || r.status === 404);
}
