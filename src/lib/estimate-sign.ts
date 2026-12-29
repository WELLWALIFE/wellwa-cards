// An estimate accepted online carries a signature of sorts: the customer types their name and taps "I accept"; with it the time, the
// IP address and the browser are kept (owner, 29 Dec 2026: ahead of Vyapar and Zoho, whose quote links have no record of WHO said yes).
// The pure part: cleaning what was typed, and the line printed on the bill. Kept in ms_bills.accepted (migration 0153); the bill made
// from the estimate carries the same words in its notes, so the record stands even where the column is not there yet.
export type Accepted = { name: string; at: string; ip: string; ua: string };

const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** The name typed under "I accept": 2 to 80 letters, nothing that is only digits or signs. "" = not good enough. */
export function signerName(v: unknown): string {
  const s = txt(v, 80);
  return s.length >= 2 && /\p{L}/u.test(s) ? s : "";
}
export function acceptedBy(name: string, ip: string, ua: unknown, now = new Date()): Accepted {
  return { name: signerName(name), at: now.toISOString(), ip: txt(ip, 45) || "unknown", ua: txt(ua, 160) };
}
/** "Accepted online by Rahul on 29 Dec 2026, 4:05 pm (IP 1.2.3.4)" — the line on the bill made from the estimate. */
export function acceptedLine(a: Pick<Accepted, "name" | "at" | "ip">, hi = false): string {
  const when = new Date(a.at).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return hi ? `${a.name} ने online स्वीकार किया, ${when} (IP ${a.ip})` : `Accepted online by ${a.name} on ${when} (IP ${a.ip})`;
}
