// The credit history in plain words (credit_ledger rows): what each line was, and the month in three numbers. Pure; tested in
// credit-ledger.test.mjs. Shown on /poster/credits and, the newest three, in My plan's Credits box.
export type LedgerRow = { delta: number; reason: string; at: string };
export type LedgerLine = { emoji: string; en: string; hi: string; /** credits that came back for something not made */ back: boolean };

const KNOWN: [RegExp, string, string, string][] = [
  [/^purchase/, "💳", "Credits bought", "Credits ख़रीदे"], [/^welcome/, "🎁", "Welcome bonus", "Welcome bonus"], [/^(manual|admin|franchise|grant|topup|bonus)/, "🎁", "Added by Shubhora", "Shubhora ने जोड़े"],
  [/^partner/, "🎁", "Partner bonus", "Partner bonus"], [/^(monthly|plan|subscription)/, "💎", "Plan credits", "Plan के credits"],
  [/^poster-remake/, "🎨", "Poster change", "Poster में बदलाव"], [/^idea-post/, "💡", "Post from my idea", "Idea से post"], [/^photoshoot/, "📸", "Product photoshoot", "Product photoshoot"],
  [/^reel/, "🎬", "Reel", "Reel"], [/^jingle/, "🎵", "Brand jingle", "Brand jingle"], [/^explainer/, "🗣️", "Long video", "लंबा video"], [/^(ad-|ad$|banner)/, "🎥", "Product video / ad", "Product video / ad"],
  [/write-again/, "✍️", "AI rewrite", "AI से दोबारा लिखा"], [/(site|website)/, "🌐", "Website photo / AI", "Website photo / AI"], [/product/, "🛍️", "Product photo", "Product photo"],
  [/logo/, "🎯", "Logo", "Logo"], [/premium-design/, "🎨", "Premium design", "Premium design"], [/ai-card/, "📇", "AI card", "AI card"],
];
/** A ledger reason ("reel", "photoshoot-refund", "purchase") in plain words. */
export function ledgerLine(reason: string): LedgerLine {
  const r = reason.replace(/[:].*$/, "");
  const back = /-refund$|-unused$|^failed$|cancel/.test(r), base = r.replace(/-(refund|unused)$/, "");
  const m = KNOWN.find(([re]) => re.test(base));
  const name = base.replace(/[-_]/g, " ").trim() || "credits";
  return m ? { emoji: m[1], en: m[2], hi: m[3], back } : { emoji: "✨", en: name, hi: name, back };
}

/** "2026-12" of a moment, by India's clock. */
export const monthKey = (at: string | number) => { const t = typeof at === "number" ? at : Date.parse(at); return Number.isFinite(t) ? new Date(t + 5.5 * 3600e3).toISOString().slice(0, 7) : ""; };
export function byMonth(rows: LedgerRow[]): { key: string; rows: LedgerRow[] }[] {
  const out: { key: string; rows: LedgerRow[] }[] = [];
  for (const r of rows) { const key = monthKey(r.at), last = out[out.length - 1]; if (last && last.key === key) last.rows.push(r); else out.push({ key, rows: [r] }); }
  return out;
}
/** This month: used (what came back is taken off, so a failed video counts nothing) and added. Null when the list was cut inside this month. */
export function thisMonth(rows: LedgerRow[], now: number, limit = 100): { used: number; added: number } | null {
  const key = monthKey(now), mine = rows.filter((r) => monthKey(r.at) === key);
  if (rows.length >= limit && mine.length === rows.length) return null;
  let used = 0, added = 0;
  for (const r of mine) { if (r.delta < 0) used -= r.delta; else if (ledgerLine(r.reason).back) used -= r.delta; else added += r.delta; }
  return { used: Math.max(0, used), added };
}
