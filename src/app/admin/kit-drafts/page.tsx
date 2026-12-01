"use client";
// Super Admin → Kit inbox (Phase 7 of docs/website-engine-roadmap.md, docs/kit-grows.md): the sections the AI drafted because the kit
// lacked them. Each is a recipe — data, never code — and is shown here exactly as a website would draw it: by the one generic renderer
// (components/site-adv/draft.tsx) on a TEST shop (lib/kit-draft-sample.ts), at a phone's width and a computer's. ✓ approves it for the
// kit, ✕ rejects it. Works before the tables exist (migration 0103): it says so and shows what a drafted section looks like.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Monitor, Smartphone, Sparkles, X } from "lucide-react";
import { adminApi, fmtDate, useAdminMe } from "@/lib/admin-client";
import { can } from "@/lib/admin-rights";
import { Badge, Btn, Card, Empty, ErrorBox, PageHeader, Spinner, Stat, Tabs, toast } from "@/components/admin/ui";
import { GROUPS } from "@/lib/site-advanced-archetypes";
import { SAFE_SPEC, advancedVars } from "@/lib/site-advanced";
import { ADV_BASE_CSS } from "@/components/site-adv/shared";
import { DRAFT_CSS, DraftSection, type DraftCtx } from "@/components/site-adv/draft";
import { EXAMPLE_RECIPES, drawRecipe, type DraftRecipe } from "@/lib/kit-recipe";
import { SAMPLE_SHOP } from "@/lib/kit-draft-sample";
import { WeakLooks, type KitUsage } from "@/components/admin/weak-looks";

type Draft = { id: string; recipeId: string; need: string; group: string; status: "new" | "benched" | "approved" | "rejected"; by: string; at: string; decidedBy: string; decidedAt: string; note: string; recipe: DraftRecipe | null; problem: string };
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
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface2 p-3">
      {drawn
        ? <div className={`kd-site ${wide ? "" : "kd-phone"} site mx-auto overflow-hidden rounded-lg shadow-sm`} data-adv="" data-shape="soft" data-density="airy" data-motion="none" lang={hi ? "hi" : "en"} style={{ width: wide ? 1180 : 390 }}><DraftSection draft={recipe} n={1} c={SAMPLE_SHOP} x={x} /></div>
        : <p className="px-3 py-6 text-center text-sm text-muted">This recipe draws nothing on the sample shop (too little to show) — a website would simply leave the section out.</p>}
    </div>
  );
}

function DraftCard({ title, sub, badges, recipe, problem, meta, actions }: { title: string; sub?: string; badges?: React.ReactNode; recipe: DraftRecipe | null; problem?: string; meta?: React.ReactNode; actions?: React.ReactNode }) {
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
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<TabKey>("open");
  const [busy, setBusy] = useState("");
  const [need, setNeed] = useState("");
  const [group, setGroup] = useState("general");
  const [usage, setUsage] = useState<KitUsage | null>(null);
  const load = useCallback(async () => {
    const r = await adminApi<{ ready: boolean; ai: boolean; drafts: Draft[]; usage?: KitUsage }>("/api/admin/v2/kit-drafts");
    if (r.ok) { setUsage(r.data.usage ?? null); setDrafts(r.data.drafts ?? []); setReady(r.data.ready !== false); setAi(!!r.data.ai); setErr(""); } else { setDrafts([]); setErr(r.data.error || "Could not load."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const mayDecide = can(me, "settings.manage");
  const count = (k: TabKey) => (drafts ?? []).filter((d) => k === "all" || (k === "open" ? isOpen(d) : d.status === k)).length;
  const shown = useMemo(() => (drafts ?? []).filter((d) => tab === "all" || (tab === "open" ? isOpen(d) : d.status === tab)), [drafts, tab]);

  async function decide(d: Draft, action: "approve" | "reject") {
    setBusy(d.id + action);
    const r = await adminApi<{ draft: Draft }>("/api/admin/v2/kit-drafts", { method: "POST", json: { id: d.id, action } });
    setBusy("");
    if (!r.ok) { toast(r.data.error || "Could not save.", "err"); return; }
    toast(action === "approve" ? `“${d.recipeId}” approved` : `“${d.recipeId}” rejected`);
    setDrafts((ds) => (ds ?? []).map((x) => (x.id === d.id ? r.data.draft : x)));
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
      <PageHeader title="Kit inbox" sub="Sections the AI drafted because the kit did not have them. Each is a recipe (data, never code) drawn here on a test shop exactly as a website would draw it. ✓ lets it join the kit, ✕ rejects it." />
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
      {ready && <Tabs tabs={[{ key: "open", label: "Waiting", count: count("open") }, { key: "approved", label: "Approved", count: count("approved") }, { key: "rejected", label: "Rejected", count: count("rejected") }, { key: "all", label: "All", count: count("all") }]} value={tab} onChange={setTab} />}
      {!drafts ? <Spinner /> : (
        <>
          {ready && shown.length === 0 && <Empty icon={Sparkles} title={tab === "open" ? "Nothing is waiting" : "Nothing here"} sub="A draft appears here when the AI makes a section the kit did not have." />}
          {shown.map((d) => (
            <DraftCard key={d.id} recipe={d.recipe} problem={d.problem}
              title={d.recipe?.name.en ?? d.recipeId} sub={d.need ? `Needed: ${d.need}` : undefined}
              badges={<><Badge tone={STATUS[d.status].tone} dot>{STATUS[d.status].label}</Badge><Badge>{d.group}</Badge>{d.recipe && <Badge>beside: {d.recipe.kin}</Badge>}</>}
              meta={<><span className="font-mono">{d.recipeId}</span> · {d.by || "ai"} · {fmtDate(d.at, true)}{d.decidedBy ? ` · ${STATUS[d.status].label.toLowerCase()} by ${d.decidedBy}, ${fmtDate(d.decidedAt, true)}` : ""}</>}
              actions={mayDecide && (
                <>
                  {d.status !== "approved" && <Btn size="sm" variant="primary" icon={Check} loading={busy === d.id + "approve"} disabled={!d.recipe || (!!busy && busy !== d.id + "approve")} onClick={() => decide(d, "approve")}>Approve</Btn>}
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
