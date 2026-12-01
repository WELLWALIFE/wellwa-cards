// Phase 7 round 2 (docs/kit-grows.md, "Bench gate"): a drafted section is checked in a real browser before Super Admin is asked to
// approve it. The server side (src/lib/kit-bench-server.ts) draws the recipe on the bench's sample shops (src/lib/kit-draft-sample.ts:
// a full shop, the same shop in Hindi, a sparse one) at a phone's width and a computer's, runs the engine's own checks
// (src/lib/site-checks.ts) on each drawing and hands the results here. This module is the PURE part — what is drawn, how the runs
// become one result, and the one decision "does it pass" — so `node --test` reads it and the inbox, the API and the server agree.
//
// The result is kept small in `kit_drafts.bench` (jsonb, migration 0103). A draft whose result passes gets status `benched`; one
// that does not stays `new` and the inbox shows why.
import { RULES, pageScore, type CheckIssue, type CheckRule } from "./site-checks";

export const BENCH_V = 1;
export const BENCH_WIDTHS = [390, 1280] as const;
/** A draft passes at this score or more — and only with none of the blocking rules below, on every drawing. */
export const BENCH_PASS = 95;
/** Issues kept in the stored result: the costliest first. */
export const BENCH_KEEP = 10;

/** One of these on any drawing and the draft does not pass, whatever the score: a visitor would see it as broken. */
export const BLOCKING: readonly CheckRule[] = ["crash", "blank", "overflow", "cut-off", "broken-img", "junk-text", "made-up", "empty-section", "clipped-text", "mixed-lang"];
/** Rules about a whole page, not about one section: the bench's frame around the draft answers for them, so they are not counted. */
export const NOT_A_SECTIONS: readonly CheckRule[] = ["no-contact", "no-h1", "too-long"];

/** One drawing: the draft on one sample shop at one width. `drawn` false = the recipe drew nothing there (a clean nothing). */
export type BenchRun = { shop: string; width: number; drawn: boolean; issues: CheckIssue[] };
export type BenchIssue = { rule: CheckRule; shop: string; where: string; detail?: string; phone?: boolean; computer?: boolean; n: number };
/** What is kept in `kit_drafts.bench`. */
export type BenchResult = {
  v: typeof BENCH_V; pass: boolean; score: number; phone: number; computer: number; at: string;
  /** Drawings checked, and the shops the draft drew something on. */
  runs: number; drawnOn: string[];
  issues: BenchIssue[];
  /** Why it does not pass, in plain words (empty when it passes). */
  reasons: string[];
};
/** A shop of the plan: its key, and whether the draft MUST draw something on it. */
export type BenchPlanShop = { key: string; must: boolean; label?: string };

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
const isPhone = (w: number) => w < 600;
const side = (w: number) => (isPhone(w) ? "phone" : "computer");

/** Every drawing the bench makes: each shop at each width, phone first. */
export function benchPlan(shops: BenchPlanShop[], widths: readonly number[] = BENCH_WIDTHS): { shop: string; width: number }[] {
  return shops.flatMap((s) => widths.map((width) => ({ shop: s.key, width })));
}

/** The issues of one drawing that are about the section (the page-level rules are the frame's, not the draft's). */
export const sectionIssues = (issues: CheckIssue[]): CheckIssue[] => issues.filter((i) => i.rule in RULES && !NOT_A_SECTIONS.includes(i.rule));

/**
 * The runs of one draft → its result and the decision. It passes only when ALL of these hold:
 * * every planned drawing was checked (a page that could not be opened is "not checked", never a silent pass);
 * * it drew something on every `must` shop at every width;
 * * no blocking rule on any drawing;
 * * the score (phone 60 %, computer 40 %, as on the engine bench) is BENCH_PASS or more.
 */
export function summarizeBench(runs: BenchRun[], shops: BenchPlanShop[], at = new Date().toISOString(), widths: readonly number[] = BENCH_WIDTHS): BenchResult {
  const reasons: string[] = [];
  const name = (key: string) => shops.find((s) => s.key === key)?.label ?? key;
  const got = (shop: string, width: number) => runs.find((r) => r.shop === shop && r.width === width);

  for (const p of benchPlan(shops, widths)) if (!got(p.shop, p.width)) reasons.push(`Not checked: ${name(p.shop)} on a ${side(p.width)} (the page did not open)`);
  for (const s of shops) {
    if (!s.must) continue;
    const blank = widths.filter((w) => got(s.key, w) && !got(s.key, w)!.drawn);
    if (blank.length) reasons.push(`Draws nothing on the ${name(s.key)}${blank.length < widths.length ? ` on a ${side(blank[0])}` : ""}`);
  }

  const scored = runs.filter((r) => r.drawn).map((r) => ({ ...r, issues: sectionIssues(r.issues) })).map((r) => ({ ...r, score: pageScore(r.issues) }));
  const phones = scored.filter((r) => isPhone(r.width)), computers = scored.filter((r) => !isPhone(r.width));
  const phone = avg(phones.map((r) => r.score)), computer = avg(computers.map((r) => r.score));
  const score = phones.length && computers.length ? Math.round(phone * 0.6 + computer * 0.4) : phones.length ? phone : computer;

  const merged = new Map<string, BenchIssue>();
  for (const r of scored) for (const i of r.issues) {
    const key = `${i.rule}|${r.shop}|${i.where}|${i.detail ?? ""}`;
    const cur = merged.get(key) ?? { rule: i.rule, shop: r.shop, where: i.where, ...(i.detail ? { detail: i.detail } : {}), n: 0 };
    cur.n++;
    if (isPhone(r.width)) cur.phone = true; else cur.computer = true;
    merged.set(key, cur);
  }
  const all = [...merged.values()].sort((a, b) => RULES[b.rule].cost - RULES[a.rule].cost || b.n - a.n || a.shop.localeCompare(b.shop));
  const blocking = [...new Set(all.filter((i) => BLOCKING.includes(i.rule)).map((i) => i.rule))];
  for (const rule of blocking) {
    const first = all.find((i) => i.rule === rule)!;
    reasons.push(`${RULES[rule].en} — ${name(first.shop)}, ${first.phone ? "phone" : "computer"}${first.detail ? `: ${first.detail}` : first.where ? `: ${first.where}` : ""}`);
  }
  if (!scored.length) { if (!reasons.length) reasons.push("Nothing was drawn, so nothing could be checked"); }
  else if (score < BENCH_PASS) reasons.push(`Score ${score} is under ${BENCH_PASS}`);

  return { v: BENCH_V, pass: reasons.length === 0, score: scored.length ? score : 0, phone, computer, at, runs: runs.length, drawnOn: [...new Set(scored.map((r) => r.shop))], issues: all.slice(0, BENCH_KEEP), reasons: reasons.slice(0, 8) };
}

/** A stored result read back: anything that is not one is "not checked" (null) — a hand-edited row never breaks the inbox, and
 *  never counts as a pass. */
export function readBench(v: unknown): BenchResult | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const b = v as Partial<BenchResult>;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(100, Math.round(x))) : null);
  const score = n(b.score);
  if (b.v !== BENCH_V || score === null || typeof b.at !== "string" || typeof b.pass !== "boolean") return null;
  const issues = (Array.isArray(b.issues) ? b.issues : [])
    .filter((i): i is BenchIssue => !!i && typeof i === "object" && typeof i.rule === "string" && i.rule in RULES && typeof i.shop === "string" && typeof i.where === "string")
    .slice(0, BENCH_KEEP);
  const reasons = (Array.isArray(b.reasons) ? b.reasons : []).filter((r): r is string => typeof r === "string" && !!r.trim()).map((r) => r.slice(0, 200)).slice(0, 8);
  // A stored "pass" is believed only when it is one by the rules: the score, and no reason against it.
  const pass = b.pass && score >= BENCH_PASS && reasons.length === 0 && !issues.some((i) => BLOCKING.includes(i.rule));
  return {
    v: BENCH_V, pass, score, phone: n(b.phone) ?? score, computer: n(b.computer) ?? score, at: b.at, runs: typeof b.runs === "number" ? b.runs : 0,
    drawnOn: (Array.isArray(b.drawnOn) ? b.drawnOn : []).filter((s): s is string => typeof s === "string").slice(0, 8), issues, reasons,
  };
}

export type DraftStatus = "new" | "benched" | "approved" | "rejected";

/** The status a draft takes after a bench run: an open draft is `benched` when it passes and `new` when it does not (a draft that
 *  passed once and fails a later run goes back to `new`); a decided draft keeps Super Admin's decision. */
export function statusAfterBench(current: string, bench: BenchResult): DraftStatus {
  if (current === "approved" || current === "rejected") return current;
  return bench.pass ? "benched" : "new";
}

/** May this draft be approved? Only a benched draft whose stored result passes — unless Super Admin overrides, which is allowed and
 *  comes back with the warning to show and to write in the audit log. */
export function approveCheck(status: string, bench: BenchResult | null, override = false): { ok: boolean; warning: string } {
  // `benched` is the open draft that passed; a draft Super Admin once rejected keeps its bench result and may be approved on it.
  const passed = !!bench?.pass && status !== "new";
  if (passed) return { ok: true, warning: "" };
  const warning = !bench ? "The bench has not checked this draft in a browser yet." : bench.pass ? "The bench result is there but the draft is not marked as passed — run the check again." : `The bench did not pass it: ${bench.reasons.slice(0, 2).join("; ") || `score ${bench.score}`}.`;
  return { ok: override, warning };
}

/** One line for the inbox and the logs: "Passed · 98 (phone 97, computer 100) · 6 drawings". */
export function benchLine(b: BenchResult | null): string {
  if (!b) return "Not checked in a browser yet";
  return `${b.pass ? "Passed" : "Did not pass"} · ${b.score} (phone ${b.phone}, computer ${b.computer}) · ${b.runs} drawing${b.runs === 1 ? "" : "s"}`;
}
