// A paper read from its photo or PDF, for the Documents register: what the AI saw, checked before anything is kept. Only what is printed
// on the paper is kept; a date that is not a real day, or a number that is somebody's Aadhaar, is not. Rules only. Isomorphic.
export type PaperRead = { title: string; tag: string; number: string; day: string; owner: string };

const t = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
/** A 12-digit Aadhaar number is never kept in full: only its last four digits. */
export const maskId = (v: string) => (/^\d{4}\s?\d{4}\s?\d{4}$/.test(v.trim()) ? `XXXX XXXX ${v.replace(/\D/g, "").slice(-4)}` : v);

/** The AI's answer → the fields of a document record. `fallback` = the file's own name, used when no title was read. read = something
 *  was read off the paper (else the owner fills it in by hand). */
export function paperRead(raw: unknown, fallback: string, today: string): { rec: PaperRead; read: boolean; status: "ok" | "renew" } {
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const title = t(o.title, 120), d = t(o.valid_until, 10);
  // A day far in the past or the future is a misreading, not an expiry date.
  const day = isDay(d) && d >= "1990-01-01" && d <= `${Number(today.slice(0, 4)) + 60}-12-31` ? d : "";
  const rec: PaperRead = { title: title || t(fallback.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " "), 120) || "Document", tag: t(o.type, 40), number: maskId(t(o.number, 60)), day, owner: t(o.belongs_to, 80) };
  const soon = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
  return { rec, read: !!(title || rec.number || day), status: day && day <= soon ? "renew" : "ok" };
}
export const PAPER_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
export const PAPER_MAX = 8_000_000;
export const PAPER_PROMPT = `You read ONE business paper of a small business in India from its photo or PDF (a licence, GST certificate, rent agreement, insurance policy, FSSAI / shop-act registration, PAN, an agreement, a warranty card, a bill).
Return ONE JSON object: {"title":"","type":"","number":"","valid_until":"","belongs_to":""}.
"title": what the paper is, in a few plain words, as its heading says (for example "GST Registration Certificate", "Shop Insurance Policy – New India Assurance").
"type": one or two words: Licence, GST, Insurance, Agreement, Registration, Tax, Warranty, Bank, Bill, ID, Other.
"number": the paper's own number (licence / registration / policy / GSTIN / certificate number), exactly as printed.
"valid_until": the day the paper stops being valid (valid upto / expiry / renewal due / policy end date), as YYYY-MM-DD. Not the issue date.
"belongs_to": the person or business the paper is in the name of, exactly as printed.
Write ONLY what is printed on the paper and clearly readable. Anything not there, or not readable, is "". Never guess a number or a date.`;
