// A day said without its year. In the last weeks of December "5 January" now and then comes back from the AI with the old year: the
// reminder was "already past", a booking or a leave was dropped without a word. A day more than ten months behind us is that mistake,
// so the same day of the next year is meant; every other day stays exactly as it was. Pure (near-year.test.mjs).
const DAY = 86_400_000;

/** "2026-01-05" or "2026-01-05T16:00…" (India time) as the AI wrote it → the same with the right year. Anything else comes back unchanged. */
export function nearYear(v: string, now = Date.now()): string {
  const m = /^(\d{4})(-\d{2}-\d{2})(?=$|[T ])/.exec(v);
  if (!m) return v;
  const behind = now - Date.parse(`${m[1]}${m[2]}T00:00:00+05:30`);
  if (!(behind > 300 * DAY && behind < 372 * DAY)) return v;
  const next = `${Number(m[1]) + 1}${m[2]}`;
  // 29 February has no next year's day
  return new Date(`${next}T00:00:00Z`).toISOString().slice(0, 10) === next ? `${next}${v.slice(10)}` : v;
}
