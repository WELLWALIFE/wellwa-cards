"use client";
// Super Admin → Kit inbox (Phase 7 of docs/website-engine-roadmap.md, docs/kit-grows.md): the sections the AI drafted because the kit
// lacked them. Each is a recipe — data, never code — and is shown here exactly as a website would draw it: by the one generic renderer
// (components/site-adv/draft.tsx) on a TEST shop (lib/kit-draft-sample.ts), at a phone's width and a computer's. ✓ approves it for the
// kit, ✕ rejects it. Works before the tables exist (migration 0103): it says so and shows what a drafted section looks like.
// Round 2: each draft shows what the BENCH found when it drew it in a real browser (src/lib/kit-bench.ts) — "Run the check" runs it
// again — and ✓ is for a draft the bench passed; Super Admin may still "Approve anyway", with the warning in view and in the audit log.
// Round 3: each draft says which page it stands on, how many websites carry it and whether a build put it on one website "as new"
// (✕ then takes it off that website); "Draft this month's ideas now" runs the monthly drafting (lib/kit-monthly-server.ts).
import { useCallback, useEffect, useMemo, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { CalendarPlus, Check, Monitor, ScanSearch, Smartphone, Sparkles, TriangleAlert, X } from "lucide-react";
import { adminApi, fmtDate, useAdminMe } from "@/lib/admin-client";
import { can } from "@/lib/admin-rights";
import { Badge, Btn, Card, Empty, ErrorBox, PageHeader, Spinner, Stat, Tabs, toast } from "@/components/admin/ui";
import { GROUPS } from "@/lib/site-advanced-archetypes";
import { SAFE_SPEC, advancedVars } from "@/lib/site-advanced";
import { ADV_BASE_CSS } from "@/components/site-adv/shared";
import { DRAFT_CSS, DraftSection, type DraftCtx } from "@/components/site-adv/draft";
import { EXAMPLE_RECIPES, drawRecipe, type DraftRecipe } from "@/lib/kit-recipe";
import { BENCH_SHOPS, SAMPLE_SHOP } from "@/lib/kit-draft-sample";
import { BENCH_PASS, approveCheck, benchLine, type BenchResult } from "@/lib/kit-bench";
import { RULES } from "@/lib/site-checks";
import { WeakLooks, type KitUsage } from "@/components/admin/weak-looks";

type Draft = { id: string; recipeId: string; need: string; group: string; status: "new" | "benched" | "approved" | "rejected"; by: string; at: string; decidedBy: string; decidedAt: string; note: string; recipe: DraftRecipe | null; problem: string; bench: BenchResult | null;
  /** Round 3: the page it stands on, the websites that carry it, and whether a build put it on one website as new. */
  place?: string; cards?: number; cardNames?: string[]; onOne?: boolean };
type Switches = { monthly: boolean; monthlyMax: number; buildDrafts: boolean; buildPerDay: number };
type TabKey = "open" | "approved" | "rejected" | "all";

const STATUS: Record<Draft["status"], { label: string; tone: "brand" | "violet" | "good" | "danger" }> = {
  new: { label: "New", tone: "brand" }, benched: { label: "Bench passed", tone: "violet" }, approved: { label: "Approved", tone: "good" }, rejected: { label: "Rejected", tone: "danger" },
};
const isOpen = (d: Draft) => d.status === "new" || d.status === "benched";

/** The sample shop's page tokens (the safe default design in a warm colour) and the renderer's CSS, once for the whole page. */
// The phone frame sits in a wide window, so the page's viewport-sized gutter and section gap are set to what a phone gets.
const PREVIEW_CSS = `.kd-site.site[data-adv]{${advancedVars({ themeColor: "#b23a17" }, SAFE_SPEC)}}${ADV_BASE_CSS}${DRAFT_CSS}.kd-site{pointer-events:none}.kd-site.kd-phone.site[data-adv]{--gutter:20px;--section-pad:3rem}`;

/** A recipe drawn on the sample shop, in a frame as wide as a phone (390) or a computer (1180). */
function Preview({ recipe, wide, hi }: { recipe: DraftRecipe; wide: boolean; hi: boolean }) {
  const x: DraftCtx = useMemo(() => ({
    hi, t: (s: string) => s, ui: (en: string, h: string) => (hi ? h : en), waHref: () => "#", track: () => {}, zoom: () => {},
    wa: { id: "s-wa", type: "whatsapp", label: "WhatsApp", value: "+910000000000" }, phone: { id: "s-ph", type: "phone", label: "Call", value: "+910000000000" }, mapLink: undefined,
  }), [hi]);
  const drawn = drawRecipe(recipe, SAMPLE_SHOP, { n: 1, hi, can: { whatsapp: true, call: true, map: true } });
  // The computer frame is drawn at 1180 and shrunk to the box (owner, 5 Dec 2026: the right side was cut off, the heading half shown).
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    if (!box || !wide) { setK(1); return; }
    const fit = () => setK(Math.min(1, (box.clientWidth - 24) / 1180));
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box);
    return () => ro.disconnect();
  }, [box, wide]);
  return (
    <div ref={setBox} className="overflow-x-auto rounded-xl border border-border bg-surface2 p-3">
      {drawn
        ? <div className={`kd-site ${wide ? "" : "kd-phone"} site mx-auto overflow-hidden rounded-lg shadow-sm`} data-adv="" data-shape="soft" data-density="airy" data-motion="none" lang={hi ? "hi" : "en"} style={{ width: wide ? 1180 : 390, ...(wide && k < 1 ? { zoom: k } : {}) }}><DraftSection draft={recipe} n={1} c={SAMPLE_SHOP} x={x} /></div>
        : <p className="px-3 py-6 text-center text-sm text-muted">This recipe draws nothing on the sample shop (too little to show) — a website would simply leave the section out.</p>}
    </div>
  );
}

const shopLabel = (key: string) => BENCH_SHOPS.find((s) => s.key === key)?.label ?? key;

/** What the bench found when it drew the draft in a browser — or that it has not looked yet — and the button that runs it. */
function BenchPanel({ bench, browser, busy, onRun }: { bench: BenchResult | null; browser: boolean; busy: boolean; onRun?: () => void }) {
  return (
    <div className={`rounded-xl border p-3 text-xs ${bench ? (bench.pass ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30" : "border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30") : "border-border bg-surface2"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
          <ScanSearch className="h-4 w-4" aria-hidden="true" />
          Bench: {benchLine(bench)}
          {bench && <span className="font-normal text-muted">· {fmtDate(bench.at, true)}</span>}
        </p>
        {onRun && <Btn size="sm" variant="secondary" icon={ScanSearch} loading={busy} disabled={!browser} onClick={onRun}>{bench ? "Run the check again" : "Run the check"}</Btn>}
      </div>
      {!bench && <p className="mt-1.5 text-muted">The bench draws the section on three test shops (a full one, the same in Hindi, a sparse one) at a phone&apos;s width and a computer&apos;s, in a real browser. It passes at {BENCH_PASS} or more with nothing broken.</p>}
      {!browser && <p className="mt-1.5 text-muted">This server has no browser to draw with (local dev without CHROME_PATH), so the check cannot run here. It runs on the live server.</p>}
      {bench && bench.reasons.length > 0 && (
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-ink">{bench.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
      )}
      {bench && bench.issues.length > 0 && (
        <details className="mt-2 text-muted">
          <summary className="cursor-pointer select-none">What the checks saw ({bench.issues.length})</summary>
          <ul className="mt-1.5 space-y-0.5">
            {bench.issues.map((i, k) => <li key={k}><span className="font-semibold text-ink">{RULES[i.rule]?.en ?? i.rule}</span> — {shopLabel(i.shop)}, {[i.phone && "phone", i.computer && "computer"].filter(Boolean).join(" + ")}{i.where ? ` · ${i.where}` : ""}{i.detail ? ` · ${i.detail}` : ""}</li>)}
          </ul>
        </details>
      )}
      {bench && bench.drawnOn.length > 0 && <p className="mt-1.5 text-muted">Drew something on: {bench.drawnOn.map(shopLabel).join(", ")}.</p>}
    </div>
  );
}

function DraftCard({ title, sub, badges, recipe, problem, meta, actions, bench }: { title: string; sub?: string; badges?: React.ReactNode; recipe: DraftRecipe | null; problem?: string; meta?: React.ReactNode; actions?: React.ReactNode; bench?: React.ReactNode }) {
  const [wide, setWide] = useState(false);
  const [hi, setHi] = useState(false);
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">{title}{badges}</p>
          {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
          {meta && <p className="mt-1 text-[11px] text-faint">{meta}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Btn size="sm" variant={wide ? "ghost" : "secondary"} icon={Smartphone} onClick={() => setWide(false)} aria-pressed={!wide}>Phone</Btn>
          <Btn size="sm" variant={wide ? "secondary" : "ghost"} icon={Monitor} onClick={() => setWide(true)} aria-pressed={wide}>Computer</Btn>
          <Btn size="sm" variant="ghost" onClick={() => setHi((v) => !v)} aria-pressed={hi}>{hi ? "हिंदी" : "English"}</Btn>
          {actions}
        </div>
      </div>
      <div className="mt-3 space-y-3">
        {bench}
        {recipe ? <Preview recipe={recipe} wide={wide} hi={hi} /> : <ErrorBox>This draft does not pass the recipe rules and is never drawn: {problem || "unknown problem"}.</ErrorBox>}
        {recipe && (
          <details className="text-xs text-muted">
            <summary className="cursor-pointer select-none">The recipe ({recipe.parts.map((p) => p.p).join(" · ")})</summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-surface2 p-3 font-mono text-[11px] leading-relaxed text-ink">{JSON.stringify(recipe, null, 2)}</pre>
          </details>
        )}
      </div>
    </Card>
  );
}

export default function KitDraftsPage() {
  const { me } = useAdminMe();
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [ready, setReady] = useState(true);
  const [ai, setAi] = useState(false);
  const [browser, setBrowser] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<TabKey>("open");
  const [busy, setBusy] = useState("");
  const [need, setNeed] = useState("");
  const [group, setGroup] = useState("general");
  const [usage, setUsage] = useState<KitUsage | null>(null);
  const [switches, setSwitches] = useState<Switches | null>(null);
  const load = useCallback(async () => {
    const r = await adminApi<{ ready: boolean; ai: boolean; browser?: boolean; drafts: Draft[]; usage?: KitUsage; switches?: Switches }>("/api/admin/v2/kit-drafts");
    if (r.ok) { setUsage(r.data.usage ?? null); setSwitches(r.data.switches ?? null); setDrafts(r.data.drafts ?? []); setReady(r.data.ready !== false); setAi(!!r.data.ai); setBrowser(r.data.browser !== false); setErr(""); } else { setDrafts([]); setErr(r.data.error || "Could not load."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const mayDecide = can(me, "settings.manage");
  const count = (k: TabKey) => (drafts ?? []).filter((d) => k === "all" || (k === "open" ? isOpen(d) : d.status === k)).length;
  const shown = useMemo(() => (drafts ?? []).filter((d) => tab === "all" || (tab === "open" ? isOpen(d) : d.status === tab)), [drafts, tab]);

  const mayRun = can(me, "content.manage");
  /** ✓ is for a draft the bench passed. Anything else is an override: Super Admin sees the warning and says yes to it first. */
  async function decide(d: Draft, action: "approve" | "reject") {
    let override = false;
    if (action === "reject" && d.onOne && d.status !== "approved" && (d.cards ?? 0) > 0) {
      if (!(await confirmSheet({ title: `“${d.recipeId}” is on ${d.cards === 1 ? "one website" : `${d.cards} websites`} as new${d.cardNames?.length ? ` (${d.cardNames.join(", ")})` : ""}.`, body: `Rejecting it takes the section off ${d.cards === 1 ? "that website" : "those websites"}. Go on?`, ok: "Reject", danger: true, hi: false }))) return;
    }
    if (action === "approve") {
      const may = approveCheck(d.status, d.bench);
      if (!may.ok) {
        if (!(await confirmSheet({ title: `Approve “${d.recipeId}” anyway?`, body: `${may.warning}\n\nIt will be offered to shops without a bench pass, and this is written in the audit log.`, ok: "Approve anyway", danger: true, hi: false }))) return;
        override = true;
      }
    }
    setBusy(d.id + action);
    const r = await adminApi<{ draft: Draft; needsOverride?: boolean; warning?: string; removedFrom?: number }>("/api/admin/v2/kit-drafts", { method: "POST", json: { id: d.id, action, ...(override ? { override: true } : {}) } });
    setBusy("");
    if (!r.ok) { toast(r.data.error || "Could not save.", "err"); if (r.data.needsOverride) void load(); return; }
    toast(action === "approve" ? `“${d.recipeId}” approved` : `“${d.recipeId}” rejected${r.data.removedFrom ? ` and taken off ${r.data.removedFrom === 1 ? "one website" : `${r.data.removedFrom} websites`}` : ""}`);
    setDrafts((ds) => (ds ?? []).map((x) => (x.id === d.id ? r.data.draft : x)));
  }
  async function runBench(d: Draft) {
    setBusy(d.id + "bench");
    const r = await adminApi<{ draft: Draft; ran?: boolean; message?: string }>("/api/admin/v2/kit-drafts", { method: "POST", json: { id: d.id, action: "bench" } });
    setBusy("");
    if (!r.ok) { toast(r.data.error || "Could not run the check.", "err"); return; }
    setDrafts((ds) => (ds ?? []).map((x) => (x.id === d.id ? r.data.draft : x)));
    if (r.data.ran === false) toast(r.data.message || "The check could not run.", "err");
    else toast(r.data.draft.bench?.pass ? `“${d.recipeId}” passed the bench` : `“${d.recipeId}” did not pass the bench`, r.data.draft.bench?.pass ? undefined : "err");
  }
  /** "Draft this month's ideas now": the monthly drafting, whatever its switch says. It calls the AI a few times — asked once more. */
  async function draftMonth() {
    if (!(await confirmSheet({ title: `Ask the AI for up to ${switches?.monthlyMax ?? 6} new sections now, for the trades where the kit is thin?`, body: "They are filed here as New; nothing reaches a website before the bench and your ✓.", ok: "Ask the AI", hi: false }))) return;
    setBusy("monthly");
    const r = await adminApi<{ asked: number; made: number; refused: number }>("/api/admin/v2/kit-drafts", { method: "POST", json: { action: "monthly" } });
    setBusy("");
    if (!r.ok) { toast(r.data.error || "Could not draft.", "err"); return; }
    toast(r.data.made ? `Drafted ${r.data.made} new ${r.data.made === 1 ? "section" : "sections"}${r.data.refused ? ` (${r.data.refused} did not pass the rules)` : ""}` : r.data.asked ? "The AI's answers did not pass the rules. Try again later." : "The kit is not thin anywhere right now: nothing to draft.", r.data.made ? undefined : "err");
    setTab("open"); void load();
  }
  async function askAi() {
    setBusy("draft");
    const r = await adminApi<{ draft: Draft }>("/api/admin/v2/kit-drafts", { method: "POST", json: { action: "draft", need, group } });
    setBusy("");
    if (!r.ok) { toast(r.data.error || "Could not draft.", "err"); return; }
    toast(`Drafted “${r.data.draft.recipeId}”`);
    setDrafts((ds) => [r.data.draft, ...(ds ?? [])]); setNeed(""); setTab("open");
  }

  return (
    <div className="space-y-5">
      <style dangerouslySetInnerHTML={{ __html: PREVIEW_CSS }} />
      <PageHeader title="Kit inbox" sub="Sections the AI drafted because the kit did not have them. Each is a recipe (data, never code) drawn here on a test shop exactly as a website would draw it. The bench checks each one in a real browser; ✓ lets a draft that passed join the kit, ✕ rejects it." />
      {!ready && (
        <Card>
          <p className="text-sm font-semibold text-ink">Not set up yet</p>
          <p className="mt-1 text-sm text-muted">The kit&apos;s tables are not in the database (migration <span className="font-mono text-xs">supabase/migrations/0103_kit_grows.sql</span>). Until it is applied there is nothing to approve; the two examples below show what a drafted section looks like.</p>
        </Card>
      )}
      {err && <ErrorBox>{err}</ErrorBox>}
      {drafts && ready && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Waiting for you" value={count("open")} icon={Sparkles} tone={count("open") ? "brand" : "neutral"} />
          <Stat label="Approved" value={count("approved")} tone="good" />
          <Stat label="Rejected" value={count("rejected")} tone="neutral" />
        </div>
      )}
      {ready && (
        <Card title="Ask the AI for a section" sub="Say what a shop needs that the kit lacks. The AI answers with a recipe; one that breaks a rule is thrown away, never stored.">
          <div className="flex flex-wrap items-end gap-2">
            <textarea value={need} onChange={(e) => setNeed(e.target.value)} maxLength={300} rows={2} placeholder="e.g. a band of the shop's promises beside a photo of the kitchen, with a WhatsApp button" className="min-w-[240px] flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand" />
            <select value={group} onChange={(e) => setGroup(e.target.value)} className="h-10 max-w-[220px] rounded-lg border border-border bg-surface px-2 text-sm text-ink" aria-label="Trade group">
              {GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
            <Btn variant="primary" icon={Sparkles} loading={busy === "draft"} disabled={!ai || need.trim().length < 8 || !!busy} onClick={askAi}>Draft</Btn>
          </div>
          {!ai && <p className="mt-2 text-xs text-muted">This server has no AI key (GEMINI_API_KEY), so nothing can be drafted here.</p>}
        </Card>
      )}
      {ready && mayDecide && (
        <Card title="This month's ideas" sub="Each month a few new section styles are drafted for the trades where the kit is thin — where it has few approved sections of a kind, and where owners take the kit's own looks back. They arrive here as New.">
          <div className="flex flex-wrap items-center gap-3">
            <Btn variant="secondary" icon={CalendarPlus} loading={busy === "monthly"} disabled={!ai || !!busy} onClick={draftMonth}>Draft this month&apos;s ideas now</Btn>
            {switches && <p className="text-xs text-muted">By itself each month: <span className="font-semibold text-ink">{switches.monthly ? "on" : "off"}</span> (KIT_MONTHLY_DRAFTS, at most {switches.monthlyMax} a month — and the cron line must be added on the server). A draft for one new website as new: <span className="font-semibold text-ink">{switches.buildDrafts ? "on" : "off"}</span> (KIT_BUILD_DRAFTS, at most {switches.buildPerDay} a day).</p>}
          </div>
        </Card>
      )}
      {ready && <Tabs tabs={[{ key: "open", label: "Waiting", count: count("open") }, { key: "approved", label: "Approved", count: count("approved") }, { key: "rejected", label: "Rejected", count: count("rejected") }, { key: "all", label: "All", count: count("all") }]} value={tab} onChange={setTab} />}
      {!drafts ? <Spinner /> : (
        <>
          {ready && shown.length === 0 && <Empty icon={Sparkles} title={tab === "open" ? "Nothing is waiting" : "Nothing here"} sub="A draft appears here when the AI makes a section the kit did not have." />}
          {shown.map((d) => (
            <DraftCard key={d.id} recipe={d.recipe} problem={d.problem}
              title={d.recipe?.name.en ?? d.recipeId} sub={d.need ? `Needed: ${d.need}` : undefined}
              badges={<><Badge tone={STATUS[d.status].tone} dot>{STATUS[d.status].label}</Badge>{d.status === "approved" && d.bench && !d.bench.pass && <Badge tone="warn">approved without a bench pass</Badge>}<Badge>{d.group}</Badge>{d.recipe && <Badge>beside: {d.recipe.kin}</Badge>}{d.recipe && <Badge>page: {d.place && d.place !== "home" ? d.place : "home"}</Badge>}{d.onOne && <Badge tone="warn">{(d.cards ?? 0) > 0 ? "new on one site" : "made for one site"}</Badge>}{(d.cards ?? 0) > 0 && <Badge tone="good">on {d.cards} {d.cards === 1 ? "website" : "websites"}</Badge>}</>}
              meta={<><span className="font-mono">{d.recipeId}</span> · {d.by || "ai"} · {fmtDate(d.at, true)}{d.decidedBy ? ` · ${STATUS[d.status].label.toLowerCase()} by ${d.decidedBy}, ${fmtDate(d.decidedAt, true)}` : ""}{d.note ? ` · ${d.note}` : ""}{d.cardNames?.length ? ` · carried by ${d.cardNames.join(", ")}${(d.cards ?? 0) > d.cardNames.length ? ` and ${(d.cards ?? 0) - d.cardNames.length} more` : ""}` : ""}</>}
              bench={d.recipe && (
                <>
                  <BenchPanel bench={d.bench} browser={browser} busy={busy === d.id + "bench"} onRun={mayRun ? () => { if (!busy) void runBench(d); } : undefined} />
                  {mayDecide && d.status !== "approved" && !approveCheck(d.status, d.bench).ok && (
                    <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{approveCheck(d.status, d.bench).warning} ✓ is for a draft the bench passed. As Super Admin you can still approve it — &ldquo;Approve anyway&rdquo; asks you once more and is written in the audit log.</span>
                    </p>
                  )}
                </>
              )}
              actions={mayDecide && (
                <>
                  {d.status !== "approved" && (approveCheck(d.status, d.bench).ok
                    ? <Btn size="sm" variant="primary" icon={Check} loading={busy === d.id + "approve"} disabled={!d.recipe || (!!busy && busy !== d.id + "approve")} onClick={() => decide(d, "approve")}>Approve</Btn>
                    : <Btn size="sm" variant="secondary" icon={TriangleAlert} loading={busy === d.id + "approve"} disabled={!d.recipe || (!!busy && busy !== d.id + "approve")} onClick={() => decide(d, "approve")}>Approve anyway</Btn>)}
                  {d.status !== "rejected" && <Btn size="sm" variant="danger" icon={X} loading={busy === d.id + "reject"} disabled={!!busy && busy !== d.id + "reject"} onClick={() => decide(d, "reject")}>Reject</Btn>}
                </>
              )} />
          ))}
          {(!ready || (drafts.length === 0 && !err)) && (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-faint">Examples — what a drafted section looks like (not in the database)</p>
              {EXAMPLE_RECIPES.map((r) => <DraftCard key={r.id} recipe={r} title={r.name.en} sub={r.name.hi} badges={<><Badge tone="violet">Example</Badge><Badge>beside: {r.kin}</Badge></>} />)}
            </div>
          )}
        </>
      )}
      <WeakLooks usage={usage} />
    </div>
  );
}
