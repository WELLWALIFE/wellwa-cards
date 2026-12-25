// A customer who complains or asks for a person on WhatsApp: whose job it is (owner's rule, 24 Dec 2026: "A customer asking for a human
// goes to customer care, not to the boss"). Rules and words only; the sending is in care-alert.ts. Nothing here reads or writes.
export type AlertKind = "complaint" | "human" | "other";

const COMPLAINT = /^\s*complaint\b|complain|shikaa?yat|शिकायत|not happy|unhappy|नाराज़|naraz|refund|रिफंड|not working|kharab|ख़राब|खराब|damaged|defect/i;
const HUMAN = /wants to talk to you|talk to (a |the )?(person|human|owner|someone)|asked for an urgent call|किसी से बात|insaan se baat|kisi se baat/i;
/** What the bot's alert is about. hint = the menu's own "talk to a person" choice. An order, a booking or a buyer is "other": that stays
 *  the owner's (or the sales team's) to hear. */
export function alertKind(alert: string, hint?: string): AlertKind {
  const a = String(alert ?? "");
  if (COMPLAINT.test(a)) return "complaint";
  if (hint === "human" || HUMAN.test(a)) return "human";
  return "other";
}
/** The complaint in a line, without the bot's own marker. */
export const complaintTitle = (alert: string) => String(alert ?? "").replace(/^\s*(ai alert:\s*)?complaint\s*[-:–—]*\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 200) || "Customer complaint on WhatsApp";
export const last10 = (v: string | null | undefined) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };

/** The message to the customer care person (Hindi; the sender puts it in the person's own language). again = the same customer wrote once
 *  more while their complaint is still open. */
export function careText(kind: "complaint" | "human", a: { name?: string; phone?: string; alert: string; inbound?: string }, again = false): string {
  const digits = String(a.phone ?? "").replace(/\D/g, ""), who = `${a.name?.trim() || "ग्राहक"}${digits ? ` (+${digits})` : ""}`;
  const head = kind === "human" ? "🔔 *ग्राहक किसी से बात करना चाहते हैं*" : again ? "🔔 *वही ग्राहक फिर लिख रहे हैं (शिकायत अभी खुली है)*" : "🔔 *ग्राहक की शिकायत*";
  return `${head}\n👤 ${who}\n📌 ${(kind === "complaint" ? complaintTitle(a.alert) : a.alert).slice(0, 200)}${a.inbound ? `\n💬 "${a.inbound.slice(0, 160)}"` : ""}${digits ? `\n\n👉 अभी जवाब दें: https://wa.me/${digits}` : ""}`;
}

/** What is done with a complaint or a "talk to a person": "owner" = it goes to the owner as before (the switch is off, the AI Manager is
 *  off, or nobody is in customer care); "quiet" = this customer was passed on in the last 30 minutes; "human" = tell customer care;
 *  "again" = the same customer, complaint still open: tell whoever has it; "new" = write the complaint down and give it. */
export function carePlan(x: { kind: AlertKind; on: boolean; managerOn: boolean; people: number; openComplaint: boolean; toldMsAgo: number | null }): "owner" | "quiet" | "human" | "again" | "new" {
  if (x.kind === "other" || !x.on || !x.managerOn || x.people < 1) return "owner";
  if (x.toldMsAgo !== null && x.toldMsAgo < 30 * 60_000) return "quiet";
  return x.kind === "human" ? "human" : x.openComplaint ? "again" : "new";
}
