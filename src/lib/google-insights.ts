// "How your Google profile did this week" (29 Dec 2026; Google's own Business Profile mails do this, we put it in the marketing report).
// Read from what /api/google/status already keeps on google_accounts.insights (lib/google-server.ts fetchInsights: 28 days of views,
// website taps, calls, direction requests, and the views day by day). Pure: nothing is fetched here and nothing is posted anywhere.
// Tested in google-insights.test.mjs. Isomorphic: no 'use client', no 'server-only'.

export type WeekLine = { views: number; before: number; /** +12 / −8 / null when last week had nothing to compare with */ change: number | null; calls: number; directions: number; website: number; days: number };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : 0);

/** The last seven days of views against the seven before them, and the 28-day calls / directions / website taps. Null when the
 *  insights have never been read (no series), so no line is written from nothing. */
export function weekOf(insights: unknown): WeekLine | null {
  if (!insights || typeof insights !== "object") return null;
  const i = insights as Record<string, unknown>;
  const series = Array.isArray(i.series) ? i.series.filter((x): x is { day: string; impressions: unknown } => !!x && typeof x === "object" && typeof (x as { day?: unknown }).day === "string").sort((a, b) => a.day.localeCompare(b.day)) : [];
  if (!series.length) return null;
  const last = series.slice(-7), before = series.slice(-14, -7);
  const views = last.reduce((n, x) => n + num(x.impressions), 0), was = before.reduce((n, x) => n + num(x.impressions), 0);
  return { views, before: was, change: before.length ? views - was : null, calls: num(i.calls), directions: num(i.directions), website: num(i.website), days: num(i.days) || 28 };
}

/** The line for the report, in plain words: "Google profile this week: 312 views (+40 on the week before) · 28 days: 9 calls, 14 directions, 21 website taps". */
export function googleLine(insights: unknown, hi: boolean): string {
  const w = weekOf(insights); if (!w) return "";
  const n = (v: number) => v.toLocaleString("en-IN");
  const trend = w.change === null ? "" : w.change === 0 ? (hi ? " (पिछले हफ़्ते जितने)" : " (same as the week before)") : hi ? ` (पिछले हफ़्ते से ${w.change > 0 ? "+" : "−"}${n(Math.abs(w.change))})` : ` (${w.change > 0 ? "+" : "−"}${n(Math.abs(w.change))} on the week before)`;
  return hi
    ? `📍 Google profile इस हफ़्ते: ${n(w.views)} बार दिखा${trend} · ${w.days} दिन में: ${n(w.calls)} call, ${n(w.directions)} रास्ता पूछा, ${n(w.website)} website tap`
    : `📍 Google profile this week: ${n(w.views)} views${trend} · ${w.days} days: ${n(w.calls)} calls, ${n(w.directions)} directions, ${n(w.website)} website taps`;
}
