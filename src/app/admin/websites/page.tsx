"use client";
// Super Admin → Websites (owner, 2 Nov 2026): every website still in its 24-hour wait goes live by itself (lib/site-ready.ts, hourly
// /api/cron/site-live). Here: "Live now" shows one at once (and tells the owner), "Pause" holds one for visitors (the card shows), "Resume"
// lets it show again. Made live in the last 7 days are listed too, so a mistake can be paused.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Globe, Pause, Play, Rocket } from "lucide-react";
import { adminApi, fmtDate } from "@/lib/admin-client";
import { Badge, Btn, Card, Empty, ErrorBox, PageHeader, Spinner, Table, Tabs, td, toast, useConfirm } from "@/components/admin/ui";
import { SitesToNew } from "@/components/admin/sites-to-new";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_ADMIN } from "@/lib/help-texts";

type Row = { id: string; username: string; business: string; owner: string; ownerId: string; readyAt: string | null; advancedReadyAt: string | null; liveAt: string | null; premium: boolean; status: "waiting" | "paused" | "live" };
type TabKey = "waiting" | "paused" | "live" | "all" | "previews";
/** A free website preview (Part 5, lib/site-preview.ts), for following up. */
type Pv = { userId: string; owner: string; business: string; mobile: string; plan: "site_standard" | "site_premium"; createdAt: string; madeAt: string | null; until: string | null; daysLeft: number; status: "building" | "failed" | "ready" | "ended" | "gone" | "paid"; reminders: number; paidAt: string | null; link: string; payLink: string };

function left(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso) - Date.now();
  if (!(ms > 0)) return "due now";
  const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3);
  return h ? `in ${h} h ${m} m` : `in ${m} min`;
}

export default function WebsitesPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pauseReady, setPauseReady] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<TabKey>("waiting");
  const [busy, setBusy] = useState("");
  const [confirm, dialog] = useConfirm();
  const load = useCallback(async () => {
    const r = await adminApi<{ websites: Row[]; pauseReady: boolean }>("/api/admin/v2/websites");
    if (r.ok) { setRows(r.data.websites); setPauseReady(r.data.pauseReady); setErr(""); } else setErr(r.data.error || "Could not load.");
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Previews (Part 5): read once, the first time the tab opens.
  const [pvs, setPvs] = useState<Pv[] | null>(null);
  const [pvReady, setPvReady] = useState(true);
  const loadPv = useCallback(async () => {
    const r = await adminApi<{ previews: Pv[]; previewsReady: boolean }>("/api/admin/v2/websites?view=previews");
    if (r.ok) { setPvs(r.data.previews); setPvReady(r.data.previewsReady); } else { setPvs([]); setErr(r.data.error || "Could not load the previews."); }
  }, []);
  useEffect(() => { if (tab === "previews" && pvs === null) void loadPv(); }, [tab, pvs, loadPv]);
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); toast(`${what} copied.`); } catch { toast(text); } };
  async function payLinkFor(p: Pv) {
    setBusy(p.userId);
    const x = await adminApi<{ link?: string }>("/api/admin/v2/websites", { method: "POST", json: { id: p.userId, action: "paylink", plan: p.plan } });
    setBusy("");
    if (!x.ok || !x.data.link) { toast(x.data.error || "Could not make the link.", "err"); return; }
    await copy(x.data.link, `${p.plan === "site_premium" ? "Premium" : "Standard"} payment link`);
  }
  const count = (k: TabKey) => k === "previews" ? (pvs ?? []).filter((p) => p.status === "ready" || p.status === "ended" || p.status === "building").length : (rows ?? []).filter((x) => k === "all" || x.status === k).length;
  const shown = useMemo(() => (rows ?? []).filter((x) => tab === "all" || x.status === tab), [rows, tab]);

  async function act(r: Row, action: "live" | "pause" | "resume") {
    const ask = action === "live"
      ? { title: `Make ${r.business} live now?`, body: "Visitors see the website at once, and the owner gets the “your website is live” message on WhatsApp.", ok: "Live now" }
      : action === "pause"
        ? { title: `Pause ${r.business}'s website?`, body: "Visitors see only the card until you tap Resume. The 24-hour clock will not make it live meanwhile.", ok: "Pause", danger: true }
        : { title: `Resume ${r.business}'s website?`, body: "It shows again — at once if its time has passed, else at its time.", ok: "Resume" };
    if (!(await confirm(ask))) return;
    setBusy(r.id);
    const x = await adminApi<{ told?: boolean }>("/api/admin/v2/websites", { method: "POST", json: { id: r.id, action } });
    setBusy("");
    if (!x.ok) { toast(x.data.error || "Could not save.", "err"); return; }
    toast(action === "live" ? (x.data.told ? "Live — the owner was told." : "Live. (The WhatsApp message could not be sent.)") : action === "pause" ? "Paused." : "Resumed.");
    void load();
  }

  return (
    <div className="space-y-5">
      {dialog}
      <PageHeader title={<>Websites<HelpTip e={HELP_ADMIN.websites} both /></>} sub="New websites go live by themselves 24 hours after they are made. Make one live sooner, or pause one." />
      <SitesToNew />
      {!pauseReady && <ErrorBox>Pause needs migration 0085 (cards.site_paused) in Supabase. Live now works without it.</ErrorBox>}
      <Tabs tabs={[{ key: "waiting", label: "Waiting", count: count("waiting") }, { key: "paused", label: "Paused", count: count("paused") }, { key: "live", label: "Live (7 days)", count: count("live") }, { key: "all", label: "All", count: count("all") }, { key: "previews", label: "Previews", count: count("previews") }]} value={tab} onChange={setTab} />
      {err && <ErrorBox>{err}</ErrorBox>}
      {tab === "previews" ? (
        !pvs ? <Spinner /> : !pvReady ? <ErrorBox>Previews need migration 0117 (site_previews) in Supabase.</ErrorBox> : pvs.length === 0 ? <Empty icon={Globe} title="No preview yet" sub="A free website preview made from the app shows here, so you can follow up and collect the payment." /> : (
          <Card pad={false}>
            <Table head={["Business", "Mobile", "Plan", "Made", "Days left", "Reminders", "Paid", <HelpTip key="help" e={HELP_ADMIN.previews} both />]} minW={900}>
              {pvs.map((p) => (
                <tr key={p.userId} className="hover:bg-surface2/50">
                  <td className={td}><span className="font-semibold">{p.business || "—"}</span><Link href={`/admin/users/${p.userId}`} className="block text-[11px] text-faint hover:text-brand-ink">{p.owner || "User"}</Link></td>
                  <td className={`${td} font-mono text-xs`}>{p.mobile || "—"}</td>
                  <td className={td}>{p.plan === "site_premium" ? <Badge tone="violet">Premium</Badge> : "Standard"}</td>
                  <td className={`${td} text-muted`}>{p.madeAt ? fmtDate(p.madeAt, true) : p.status === "building" ? "Being made" : "Not made"}</td>
                  <td className={`${td} text-muted`}>{p.status === "ready" ? `${p.daysLeft}` : p.status === "ended" ? "Ended" : p.status === "gone" ? "Gone" : p.status === "failed" ? "Not made" : "—"}</td>
                  <td className={`${td} text-muted`}>{p.reminders} / 3</td>
                  <td className={td}>{p.paidAt ? <Badge tone="good" dot>Paid {fmtDate(p.paidAt)}</Badge> : <Badge tone={p.status === "ended" || p.status === "gone" ? "danger" : "warn"} dot>Not paid</Badge>}</td>
                  <td className={`${td} text-right`}>
                    {!p.paidAt && p.madeAt && (
                      <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <Btn size="sm" onClick={() => void copy(p.link, "Preview link")}>Copy preview link</Btn>
                        <Btn size="sm" variant="primary" loading={busy === p.userId} onClick={() => void payLinkFor(p)}>Payment link</Btn>
                        <a href={p.link} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-muted hover:bg-surface2 hover:text-ink" title="Open"><ExternalLink className="h-4 w-4" /></a>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
        )
      ) : !rows ? <Spinner /> : shown.length === 0 ? <Empty icon={Globe} title={tab === "waiting" ? "No website is waiting" : tab === "paused" ? "Nothing paused" : "Nothing here"} sub="A website made in the app appears here for its first 24 hours." /> : (
        <Card pad={false}>
          <Table head={["Business", "Owner", "Status", "Goes live", <HelpTip key="help" e={HELP_ADMIN.siteActions} both />]} minW={760}>
            {shown.map((r) => {
              const due = r.readyAt ?? r.advancedReadyAt;
              return (
                <tr key={r.id} className="hover:bg-surface2/50">
                  <td className={td}><span className="font-semibold">{r.business}</span>{r.premium && <Badge tone="violet">Premium</Badge>}<span className="block font-mono text-[11px] text-faint">/{r.username}</span></td>
                  <td className={td}><Link href={`/admin/users/${r.ownerId}`} className="hover:text-brand-ink">{r.owner || "User"}</Link></td>
                  <td className={td}><Badge tone={r.status === "waiting" ? "warn" : r.status === "paused" ? "danger" : "good"} dot>{r.status === "waiting" ? "Waiting" : r.status === "paused" ? "Paused" : "Live"}</Badge></td>
                  <td className={`${td} text-muted`}>{r.status === "live" ? (r.liveAt ? `Live since ${fmtDate(r.liveAt, true)}` : "Live") : due ? <>{fmtDate(due, true)}<span className="block text-[11px] text-faint">{r.status === "paused" ? "on hold" : left(due)}</span></> : "—"}</td>
                  <td className={`${td} text-right`}>
                    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {r.status === "waiting" && <Btn size="sm" variant="primary" icon={Rocket} loading={busy === r.id} onClick={() => act(r, "live")}>Live now</Btn>}
                      {r.status === "paused" && <Btn size="sm" variant="primary" icon={Play} loading={busy === r.id} onClick={() => act(r, "resume")}>Resume</Btn>}
                      {r.status !== "paused" && pauseReady && <Btn size="sm" icon={Pause} disabled={busy === r.id} onClick={() => act(r, "pause")}>Pause</Btn>}
                      <a href={`/c/${r.username}`} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-muted hover:bg-surface2 hover:text-ink" title="Open"><ExternalLink className="h-4 w-4" /></a>
                    </span>
                  </td>
                </tr>
              );
            })}
          </Table>
        </Card>
      )}
    </div>
  );
}
