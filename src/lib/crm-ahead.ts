// The pure half of three CRM add-ons (29 Dec 2026; the comparison with Zoho, Privyr, LeadSquared):
//  · a month-by-month forecast from the deals' "should close by" day (api/crm/targets, TargetCard);
//  · speed to lead: which new leads nobody has answered after N minutes (api/cron/crm-daily?job=speed → a push to the person it is assigned to);
//  · the by-source report limited to the chosen days, with one name per door and a conversion share (lib/crm-pro2.ts reports).
import { likelyPaise } from "@/lib/crm-forecast";

/* ---------------- forecast by month ---------------- */
export type DatedDeal = { status: string; value_paise?: number | null; budget_paise?: number | null; close_on?: string | null };
export type MonthForecast = { month: string; paise: number; likely_paise: number; deals: number };
/** This month and the next `n - 1`, from today (YYYY-MM-DD, IST). Deals past their day are counted in this month: they are still open. */
export function forecastByMonth(rows: DatedDeal[], today: string, n = 3): MonthForecast[] {
  const [y, m] = today.split("-").map(Number);
  const months = Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 + i, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; });
  const inMonth = (r: DatedDeal, k: string, first: boolean) => { const c = (r.close_on ?? "").slice(0, 7); return c === k || (first && !!r.close_on && c < k); };
  return months.map((k, i) => {
    const deals = rows.filter((r) => inMonth(r, k, i === 0));
    return { month: k, paise: deals.reduce((s, r) => s + (Number(r.value_paise) || Number(r.budget_paise) || 0), 0), likely_paise: likelyPaise(deals), deals: deals.length };
  });
}
export const monthWord = (k: string, hi: boolean) => { const [y, m] = k.split("-").map(Number); return `${(hi ? ["जन", "फ़र", "मार्च", "अप्रै", "मई", "जून", "जुला", "अग", "सित", "अक्टू", "नव", "दिस"] : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])[m - 1]} ${String(y).slice(2)}`; };

/* ---------------- speed to lead ---------------- */
export type FreshLead = { id: string; phone: string; name: string; created_at: string; assigned_to: string | null; first_response_at?: string | null; source?: string | null };
export type Touch = { phone?: string | null; lead_id?: string | null; at: string };
/** Of the fresh leads, which have an answer (the first outbound message or call after they came) and which have none after `minutes`.
 *  `outs` = outbound messages by phone (last 10 digits compared); `calls` = calls by lead id. */
export function speedCheck(leads: FreshLead[], outs: Touch[], calls: Touch[], minutes: number, now = Date.now()): { answered: { id: string; at: string }[]; waiting: FreshLead[] } {
  const d10 = (p: string | null | undefined) => String(p ?? "").replace(/\D/g, "").slice(-10);
  const answered: { id: string; at: string }[] = [], waiting: FreshLead[] = [];
  for (const l of leads) {
    const came = Date.parse(l.created_at);
    const firsts = [...outs.filter((o) => d10(o.phone) === d10(l.phone)), ...calls.filter((c) => c.lead_id === l.id)].map((t) => Date.parse(t.at)).filter((t) => t >= came - 60_000);
    if (firsts.length) { if (!l.first_response_at) answered.push({ id: l.id, at: new Date(Math.min(...firsts)).toISOString() }); continue; }
    if (minutes > 0 && now - came >= minutes * 60_000) waiting.push(l);
  }
  return { answered, waiting };
}
/** Minutes since the lead came, as the card shows it: "12 min", "3 h", "2 d". */
export function waitingWords(created_at: string, hi: boolean, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(created_at)) / 60_000));
  if (min < 60) return hi ? `${min} मिनट` : `${min} min`;
  if (min < 48 * 60) return hi ? `${Math.round(min / 60)} घंटे` : `${Math.round(min / 60)} h`;
  return hi ? `${Math.round(min / 1440)} दिन` : `${Math.round(min / 1440)} d`;
}

/* ---------------- by source, in the chosen days ---------------- */
export type SrcLead = { source: string | null; src?: string | null; ad_title?: string | null; tags?: string[] | null; status: string; value_paise?: number | null; created_at: string };
export type SourceRow = { source: string; leads: number; won: number; value: number; pct: number | null };
const won = (s: string) => s === "converted" || s === "won";
/** One door, one name: the hook's raw strings ("indiamart", "IndiaMART", "facebook lead form") fall together; "form" and the website's own doors too. */
export function sourceName(l: Pick<SrcLead, "source" | "src" | "ad_title" | "tags">): string {
  if (String(l.ad_title ?? "").trim() || (l.tags ?? []).some((t) => typeof t === "string" && t.startsWith("ad:"))) return "ad";
  const s = String(l.source ?? "").trim().toLowerCase(), src = String(l.src ?? "").trim().toLowerCase();
  const k = (!s || s === "form" ? src || "form" : s).slice(0, 40);
  if (/indiamart/.test(k)) return "indiamart"; if (/justdial/.test(k)) return "justdial"; if (/tradeindia/.test(k)) return "tradeindia";
  if (/facebook|fb_|meta/.test(k)) return "facebook"; if (/google/.test(k)) return "google"; if (/website|site|popup|contact|order/.test(k)) return "website";
  if (/whatsapp|wa\b/.test(k)) return "whatsapp"; if (/chat/.test(k)) return "chat"; if (/webhook|zapier|pabbly|make/.test(k)) return "webhook";
  return k;
}
export const SOURCE_WORDS: Record<string, [string, string]> = {
  ad: ["Ads", "विज्ञापन"], whatsapp: ["WhatsApp", "WhatsApp"], form: ["Added by hand / form", "हाथ से / फ़ॉर्म"], website: ["Website", "वेबसाइट"], chat: ["Card chat", "Card chat"],
  indiamart: ["IndiaMART", "IndiaMART"], justdial: ["JustDial", "JustDial"], tradeindia: ["TradeIndia", "TradeIndia"], facebook: ["Facebook lead form", "Facebook lead form"], google: ["Google", "Google"], webhook: ["Webhook (Zapier etc.)", "Webhook (Zapier आदि)"], jewellery: ["Jewellery", "ज्वेलरी"], poster: ["Poster", "पोस्टर"],
};
/** Leads that came in the window, how many of them are won and for how much, and the share — most leads first. */
export function bySourceReport(leads: SrcLead[], sinceIso: string): SourceRow[] {
  const m = new Map<string, SourceRow>();
  for (const l of leads) {
    if (l.created_at < sinceIso) continue;
    const k = sourceName(l), r = m.get(k) ?? { source: k, leads: 0, won: 0, value: 0, pct: null };
    r.leads += 1; if (won(l.status)) { r.won += 1; r.value += Number(l.value_paise) || 0; }
    m.set(k, r);
  }
  return [...m.values()].map((r) => ({ ...r, pct: r.leads ? Math.round((r.won / r.leads) * 100) : null })).sort((a, b) => b.leads - a.leads);
}
