// What the AI Manager has learned (phase 8, docs/ai-manager-gm.md): one health score for the business built only from what it already
// looks at, what became of its advice and work, and how the nearby businesses on Google have moved. Rules and words only: the reading
// is in gm-learn-server.ts. It never says its advice CAUSED a change, only what the records show after it; no figure is invented.
import { sayProposal } from "@/lib/gm-calc";
import type { Seen } from "@/lib/gm-eyes-calc";

export type Say = { en: string; hi: string };
export type LearnRaw = {
  now: number;
  /** What it saw around the business (not quiet), and the keys of every source it could read. */
  seen: Seen[]; read: string[];
  /** The business file: how much of it is known. */
  file: { known: number; total: number } | null;
  /** The score kept on earlier days (gm_days.state.health), oldest first. */
  history?: { day: string; score: number }[] | null;
  proposals: { kind: string; data: Record<string, unknown> | null; status: string; base: { metric?: string; value?: number } | null; outcome: { value?: number } | null; created_at: string; decided_at: string | null }[] | null;
  commands: { status: string; created_at: string }[] | null;
  /** The weekly Google reports, any order. */
  checks: { created_at: string; report: { place?: { rating?: number; reviews?: number }; rivals?: { id?: string; name?: string; rating?: number; reviews?: number }[]; local?: { rank?: number | null; total?: number } | null } | null }[] | null;
};
export type Part = { key: string; en: string; hi: string; got: number; of: number };
export type Health = { score: number; band: "good" | "fair" | "weak"; parts: Part[]; /** href: where it is put right */ pulls: (Say & { href?: string })[] };
export type Earned = { days: number; advice: number; yes: number; no: number; lapsed: number; told: number; measured: { en: string; hi: string; dir: "up" | "down" | "same" }[]; up: number; down: number };
export type Rivals = { from: string; to: string; days: number; you: Say[]; others: { name: string; en: string; hi: string }[]; lead: Say | null };
/** The score over the days it was kept. week / month: the change against the score about 7 / 30 days ago (null when there is no such day).
 *  ahead: where the last 30 days point to in 30 more days (null until there are enough days). */
export type Trend = { points: { day: string; score: number }[]; days: number; week: number | null; month: number | null; ahead: number | null; say: Say };
export type Learn = { health: Health | null; trend: Trend | null; earned: Earned | null; rivals: Rivals | null };

const DAY = 86_400_000;
const PARTS: { key: string; en: string; hi: string; of: string[] }[] = [
  { key: "money", en: "Money going out", hi: "जाता हुआ पैसा", of: ["expenses", "suppliers"] },
  { key: "customers", en: "Customers", hi: "ग्राहक", of: ["weborders", "complaints", "followups", "bookings"] },
  { key: "work", en: "Work in hand", hi: "हाथ का काम", of: ["repairs", "orders", "work"] },
  { key: "presence", en: "Being seen", hi: "दिखना", of: ["google", "posting"] },
];

/** 0 to 100, from the parts it could read; under three parts it gives no score. */
export function healthOf(r: LearnRaw): Health | null {
  const parts: Part[] = [], acts: Health["pulls"] = [], watches: Health["pulls"] = [], pulls: Health["pulls"] = [];
  for (const p of PARTS) {
    const keys = p.of.filter((k) => r.read.includes(k));
    if (!keys.length) continue;
    const mine = r.seen.filter((s) => keys.includes(s.key) && s.level !== "ok");
    parts.push({ key: p.key, en: p.en, hi: p.hi, of: 20, got: Math.max(0, 20 - mine.reduce((a, s) => a + (s.level === "act" ? 8 : 4), 0)) });
    for (const s of mine) (s.level === "act" ? acts : watches).push({ en: `${s.en}: ${s.lines[0]?.en ?? ""}`, hi: `${s.hi}: ${s.lines[0]?.hi ?? ""}`, ...(s.href ? { href: s.href } : {}) });
  }
  pulls.push(...acts, ...watches);                                // what needs action first
  if (r.file && r.file.total > 0) {
    const got = Math.round((20 * r.file.known) / r.file.total);
    parts.push({ key: "records", en: "What I know of the business", hi: "बिज़नेस की जानकारी", of: 20, got });
    if (got < 14) pulls.push({ en: `My file on the business knows ${r.file.known} of ${r.file.total} things.`, hi: `बिज़नेस की मेरी फ़ाइल में ${r.file.total} में से ${r.file.known} बातें हैं।` });
  }
  if (parts.length < 3) return null;
  const score = Math.round((parts.reduce((a, p) => a + p.got, 0) / parts.reduce((a, p) => a + p.of, 0)) * 100);
  return { score, band: score >= 80 ? "good" : score >= 60 ? "fair" : "weak", parts, pulls: pulls.slice(0, 5) };
}

/** The last 30 days of its advice and the work done by telling; and, for advice that got a yes, the count before and after. */
export function earnedOf(r: LearnRaw): Earned | null {
  if (!r.proposals && !r.commands) return null;
  const since = r.now - 30 * DAY, recent = (r.proposals ?? []).filter((p) => Date.parse(p.created_at) >= since);
  const told = (r.commands ?? []).filter((c) => c.status === "done" && Date.parse(c.created_at) >= since).length;
  const measured: Earned["measured"] = [];
  for (const p of r.proposals ?? []) {
    const b = p.base?.value, o = p.outcome?.value;
    if (p.status !== "done" || typeof b !== "number" || typeof o !== "number") continue;
    const dir = o > b ? "up" : o < b ? "down" : "same", unit = p.base?.metric === "leads_week" ? { en: "leads in a week", hi: "lead एक हफ़्ते में" } : { en: "sold in 30 days", hi: "30 दिन में बिके" };
    measured.push({ dir, en: `My advice “${sayProposal({ kind: p.kind, data: p.data ?? {} } as Parameters<typeof sayProposal>[0], false).title}”: ${b} ${unit.en} before, ${o} after.`, hi: `मेरी सलाह “${sayProposal({ kind: p.kind, data: p.data ?? {} } as Parameters<typeof sayProposal>[0], true).title}”: पहले ${b} ${unit.hi}, बाद में ${o}।` });
  }
  if (!recent.length && !told && !measured.length) return null;
  return { days: 30, advice: recent.length, yes: recent.filter((p) => p.status === "done").length, no: recent.filter((p) => p.status === "rejected").length, lapsed: recent.filter((p) => p.status === "expired").length, told,
    measured: measured.slice(0, 6), up: measured.filter((m) => m.dir === "up").length, down: measured.filter((m) => m.dir === "down").length };
}

/** The newest weekly Google report against the oldest one kept, at least two weeks apart. Only businesses in both are compared. */
export function rivalsOf(r: LearnRaw): Rivals | null {
  const rows = (r.checks ?? []).filter((c) => c.report && !Number.isNaN(Date.parse(c.created_at))).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (rows.length < 2) return null;
  const a = rows[0], b = rows[rows.length - 1], days = Math.round((Date.parse(b.created_at) - Date.parse(a.created_at)) / DAY);
  if (days < 13) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const you: Say[] = [];
  const r0 = n(a.report?.place?.reviews), r1 = n(b.report?.place?.reviews), s0 = n(a.report?.place?.rating), s1 = n(b.report?.place?.rating), k0 = n(a.report?.local?.rank), k1 = n(b.report?.local?.rank);
  const mine = r0 !== null && r1 !== null ? r1 - r0 : null;
  if (mine !== null) you.push({ en: `Your reviews: ${r0} → ${r1} (${mine >= 0 ? "+" : ""}${mine}).`, hi: `आपके review: ${r0} → ${r1} (${mine >= 0 ? "+" : ""}${mine})।` });
  if (s0 !== null && s1 !== null && s0 > 0 && s1 > 0) you.push({ en: `Your rating: ${s0.toFixed(1)} → ${s1.toFixed(1)}.`, hi: `आपकी rating: ${s0.toFixed(1)} → ${s1.toFixed(1)}।` });
  if (k0 !== null && k1 !== null && k0 > 0 && k1 > 0) you.push({ en: `Your place in the nearby list: ${k0} → ${k1}${k1 < k0 ? " (up)" : k1 > k0 ? " (down)" : ""}.`, hi: `आस-पास की सूची में आपकी जगह: ${k0} → ${k1}${k1 < k0 ? " (ऊपर)" : k1 > k0 ? " (नीचे)" : ""}।` });
  const others: (Rivals["others"][number] & { gain: number })[] = [];
  for (const x of b.report?.rivals ?? []) {
    const was = (a.report?.rivals ?? []).find((y) => y.id && y.id === x.id), w = n(was?.reviews), now = n(x.reviews);
    if (!was || w === null || now === null || !x.name) continue;
    const gain = now - w, name = String(x.name).slice(0, 60);
    others.push({ name, gain, en: `${name}: reviews ${w} → ${now} (${gain >= 0 ? "+" : ""}${gain})${n(x.rating) ? `, rating ${Number(x.rating).toFixed(1)}` : ""}.`, hi: `${name}: review ${w} → ${now} (${gain >= 0 ? "+" : ""}${gain})${n(x.rating) ? `, rating ${Number(x.rating).toFixed(1)}` : ""}।` });
  }
  if (!you.length && !others.length) return null;
  others.sort((p, q) => q.gain - p.gain);
  const top = others[0];
  const lead: Say | null = mine === null || !top ? null : top.gain > mine ? { en: `${top.name} gained ${top.gain} reviews in these ${days} days; you gained ${mine}. Ask your happy customers for a review.`, hi: `इन ${days} दिनों में ${top.name} को ${top.gain} review मिले; आपको ${mine}। अपने ख़ुश ग्राहकों से review माँगें।` }
    : { en: `You gained ${mine} reviews in these ${days} days, as many as or more than the businesses near you.`, hi: `इन ${days} दिनों में आपको ${mine} review मिले, आस-पास के बिज़नेस जितने या उनसे ज़्यादा।` };
  return { from: a.created_at.slice(0, 10), to: b.created_at.slice(0, 10), days, you, others: others.map(({ name, en, hi }) => ({ name, en, hi })), lead };
}

const ist = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);
const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
/** The score over the days: today's score with the days kept before it. Under two days there is nothing to say. The forecast is a straight
 *  line through the last 30 days and is given only from seven kept days spread over ten or more; it is never a promise. */
export function trendOf(r: LearnRaw, health: Health | null = healthOf(r)): Trend | null {
  if (!health) return null;
  const today = ist(r.now), by = new Map<string, number>();
  for (const h of r.history ?? []) if (/^\d{4}-\d{2}-\d{2}$/.test(h?.day ?? "") && Number.isFinite(Number(h.score)) && h.day < today && dayNo(today) - dayNo(h.day) <= 90) by.set(h.day, Math.max(0, Math.min(100, Math.round(Number(h.score)))));
  by.set(today, health.score);
  const points = [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([day, score]) => ({ day, score }));
  if (points.length < 2) return null;
  const t0 = dayNo(today), near = (back: number, slack: number) => {
    const c = points.filter((p) => p.day < today && Math.abs(t0 - dayNo(p.day) - back) <= slack).sort((a, b) => Math.abs(t0 - dayNo(a.day) - back) - Math.abs(t0 - dayNo(b.day) - back))[0];
    return c ? health.score - c.score : null;
  };
  const week = near(7, 2), month = near(30, 5), last = points.filter((p) => t0 - dayNo(p.day) <= 30), span = dayNo(last[last.length - 1].day) - dayNo(last[0].day);
  let ahead: number | null = null;
  if (last.length >= 7 && span >= 10) {
    const xs = last.map((p) => dayNo(p.day) - t0), mx = xs.reduce((a, x) => a + x, 0) / xs.length, my = last.reduce((a, p) => a + p.score, 0) / last.length;
    const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0), slope = den ? xs.reduce((a, x, i) => a + (x - mx) * (last[i].score - my), 0) / den : 0;
    ahead = Math.max(0, Math.min(100, Math.round(my - slope * mx + slope * 30)));
  }
  const n = points.length, sign = (v: number) => (v > 0 ? `+${v}` : `${v}`);
  const say: Say = ahead === null
    ? { en: `I have kept the score on ${n} days. A forecast needs seven days of it, spread over ten or more.`, hi: `मैंने ${n} दिन का स्कोर रखा है। आगे का अनुमान तब दूँगा जब दस या ज़्यादा दिनों में फैले सात दिन का रिकॉर्ड हो।` }
    : Math.abs(ahead - health.score) < 3
      ? { en: `It has held steady over the last ${span} days. If things go on like this, it stays near ${ahead}.`, hi: `पिछले ${span} दिन में यह लगभग वहीं रहा है। ऐसा ही चला तो ${ahead} के आस-पास रहेगा।` }
      : { en: `If the last ${span} days go on like this, it would be near ${ahead} in 30 days (${sign(ahead - health.score)}). That is a straight line through the record, not a promise.`, hi: `पिछले ${span} दिन जैसा ही चला तो 30 दिन में यह ${ahead} के आस-पास होगा (${sign(ahead - health.score)})। यह रिकॉर्ड से खींची सीधी लकीर है, वादा नहीं।` };
  return { points: points.slice(-60), days: n, week, month, ahead, say };
}

export const learnOf = (r: LearnRaw): Learn => { const health = healthOf(r); return { health, trend: trendOf(r, health), earned: earnedOf(r), rivals: rivalsOf(r) }; };
/** For the AI that answers the owner: only what was seen. */
export function learnFactsOf(l: Learn): Record<string, unknown> {
  return { ...(l.health ? { business_health_score: `${l.health.score} of 100`, ...(l.health.pulls.length ? { what_pulls_the_score_down: l.health.pulls.map((p) => p.en) } : {}) } : {}),
    ...(l.trend ? { health_score_over_time: [...(l.trend.week !== null ? [`${l.trend.week > 0 ? "+" : ""}${l.trend.week} against a week ago`] : []), ...(l.trend.month !== null ? [`${l.trend.month > 0 ? "+" : ""}${l.trend.month} against a month ago`] : []), l.trend.say.en] } : {}),
    ...(l.earned?.measured.length ? { what_became_of_my_advice: l.earned.measured.map((m) => m.en) } : {}), ...(l.rivals ? { nearby_businesses_on_google: [...l.rivals.you, ...l.rivals.others, ...(l.rivals.lead ? [l.rivals.lead] : [])].map((x) => x.en) } : {}) };
}
