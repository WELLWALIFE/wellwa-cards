// Who gets a broadcast on the official WhatsApp number (src/app/api/wa-cloud/broadcast/route.ts), and what the campaign's report says
// afterwards. Pure: the route reads the rows and this file decides. 29 Dec 2026: before this a campaign could be filtered by stage and
// tag only; a shop could not write "everyone in Jaipur who bought in the last 90 days" or "everyone with udhaar", and a failed number was
// failed for good.

export const AI_STOP_TAG_WA = "not-interested";   // = AI_STOP_TAG in crm-pro.ts; copied so this file stays free of server imports

export type SegLead = { id: string; name: string; phone: string; city: string; status: string; tags: string[]; opted_out: boolean };
/** bought: days since the last purchase ("30" = bought within 30 days, "never" = no purchase on record, "" = anyone). */
export type Audience = { all?: boolean; stages?: string[]; tags?: string[]; city?: string; bought?: "" | "30" | "90" | "180" | "never"; udhaar?: boolean };
/** What the shop's books say about a number: when it last bought (ms, by last 10 digits) and whether it owes money. */
export type Facts = { lastBuy: Map<string, number>; due: Set<string> };

export const last10 = (phone: string) => String(phone || "").replace(/\D/g, "").slice(-10);
export const BOUGHT_DAYS: Record<string, number> = { "30": 30, "90": 90, "180": 180 };

/** The audience as the request wrote it, cleaned: unknown values fall back to "anyone". */
export function cleanAudience(b: Record<string, unknown> | null | undefined): Audience {
  const list = (v: unknown, n: number) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, n) : []);
  const bought = String(b?.bought ?? "");
  return {
    all: b?.all === true || b?.all === "1",
    stages: list(b?.stages, 8), tags: list(b?.tags, 12),
    city: typeof b?.city === "string" ? b.city.trim().slice(0, 60) : "",
    bought: bought in BOUGHT_DAYS || bought === "never" ? (bought as Audience["bought"]) : "",
    udhaar: b?.udhaar === true || b?.udhaar === "1",
  };
}
/** Does this audience need the books (bills, udhaar) read? Stage/tag/city come from the lead row alone. */
export const needsFacts = (aud: Audience) => !!aud.bought || !!aud.udhaar;

/** The leads this audience names. Nobody who said STOP or is marked "not interested" (the rule of every automatic message). "All" still
 *  obeys city, purchase and udhaar: they narrow, the stage/tag filter is what "all" switches off. */
export function segmentLeads(leads: SegLead[], aud: Audience, facts: Facts = { lastBuy: new Map(), due: new Set() }, now = Date.now()): SegLead[] {
  const city = (aud.city ?? "").trim().toLowerCase();
  return leads.filter((l) => /^\+\d{10,15}$/.test(l.phone) && !l.opted_out && !(l.tags ?? []).includes(AI_STOP_TAG_WA)).filter((l) => {
    if (!aud.all && aud.stages?.length && !aud.stages.includes(l.status)) return false;
    if (!aud.all && aud.tags?.length && !(l.tags ?? []).some((t) => aud.tags!.includes(t))) return false;
    if (city && (l.city ?? "").trim().toLowerCase() !== city) return false;
    const key = last10(l.phone), buy = facts.lastBuy.get(key);
    if (aud.bought === "never" && buy !== undefined) return false;
    if (aud.bought && aud.bought !== "never" && !(buy !== undefined && now - buy <= BOUGHT_DAYS[aud.bought] * 86400_000)) return false;
    if (aud.udhaar && !facts.due.has(key)) return false;
    return true;
  });
}
/** Last purchase per number from the shop's bills (ms_bills: sale, not cancelled) and the CRM's sales (crm_sales by lead). */
export function lastBuyMap(bills: { customer_phone: string; created_at: string }[], sales: { lead_id: string; sold_at: string }[], leads: SegLead[]): Map<string, number> {
  const out = new Map<string, number>();
  const put = (key: string, at: string) => { const t = Date.parse(at); if (key.length === 10 && t) out.set(key, Math.max(out.get(key) ?? 0, t)); };
  for (const b of bills) put(last10(b.customer_phone), b.created_at);
  const phoneOf = new Map(leads.map((l) => [l.id, last10(l.phone)]));
  for (const s of sales) put(phoneOf.get(s.lead_id) ?? "", s.sold_at);
  return out;
}

/* ---------------- the report, and the morning retry ---------------- */
export type Item = { id?: string; phone: string; name: string; status: string; error: string | null; wa_msg_id?: string | null };
/** A failure worth sending again: Meta did not take it (rate, token, a moment's error). Not: the customer said no, the owner stopped it,
 *  the number is not on WhatsApp (131026), a wrong number (131030/132015 style template or parameter faults are the shop's to fix). */
export function retryable(error: string | null | undefined): boolean {
  const e = String(error ?? "").trim();
  if (!e) return false;
  if (/^(cancelled|customer asked|stopped:|interrupted|API not connected)/i.test(e)) return false;
  if (/^(131026|131030|131031|132000|132001|132005|132007|132012|132015|132016|133010|100) /.test(e)) return false;
  return true;
}
/** Tomorrow 10:00 IST, as an ISO string: a quiet, polite hour; the bridge starts the campaign then. */
export function nextMorningIST(now = Date.now()): string {
  const IST = 5.5 * 3600_000, d = new Date(now + IST);
  d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(10, 0, 0, 0);
  return new Date(d.getTime() - IST).toISOString();
}
export type Report = { total: number; sent: number; delivered: number; read: number; failed: number; replied: number; retryable: number; failedItems: { phone: string; name: string; error: string; retryable: boolean }[] };
/** One campaign in numbers. `replies` = the numbers (last 10 digits) that wrote back after the campaign began. */
export function campaignReport(items: Item[], replies: Iterable<string>): Report {
  const re = new Set([...replies].map(last10));
  const n = (f: (i: Item) => boolean) => items.filter(f).length;
  const failed = items.filter((i) => i.status === "failed").map((i) => ({ phone: i.phone, name: i.name || "", error: i.error || "", retryable: retryable(i.error) }));
  return {
    total: items.length,
    sent: n((i) => ["sent", "delivered", "read"].includes(i.status)),
    delivered: n((i) => ["delivered", "read"].includes(i.status)),
    read: n((i) => i.status === "read"),
    failed: failed.length,
    replied: items.filter((i) => i.status !== "failed" && re.has(last10(i.phone))).length,
    retryable: failed.filter((f) => f.retryable).length,
    failedItems: failed.slice(0, 200),
  };
}
