"use client";
// Super Admin → Website quality (Phase 3 of docs/website-engine-roadmap.md): the engine test bench's checks run on the server's browser
// for every website the engine builds (src/lib/site-quality-gate-server.ts). Here every website that is on, worst score first, with
// what pulled it down; "Check" runs the gate on one website now (also for websites made before the gate, which have no score yet).
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ExternalLink, Gauge, RefreshCw } from "lucide-react";
import { adminApi, fmtDate } from "@/lib/admin-client";
import { Badge, Btn, Card, Empty, ErrorBox, PageHeader, Spinner, Stat, Table, Tabs, td, toast } from "@/components/admin/ui";
import { RULES } from "@/lib/site-checks";
import { WEAK, type SiteQuality } from "@/lib/site-quality-gate";

type Row = { id: string; username: string; business: string; owner: string; ownerId: string; status: "waiting" | "live"; premium: boolean; quality: SiteQuality | null };
type TabKey = "all" | "weak" | "unchecked";

const tone = (n: number) => (n >= 90 ? "good" as const : n >= WEAK ? "warn" as const : "danger" as const);
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

export default function SiteQualityPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [gate, setGate] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<TabKey>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    const r = await adminApi<{ websites: Row[]; gate: boolean }>("/api/admin/v2/site-quality");
    if (r.ok) { setRows(r.data.websites); setGate(r.data.gate); setErr(""); } else setErr(r.data.error || "Could not load.");
  }, []);
  useEffect(() => { void load(); }, [load]);

  const checked = useMemo(() => (rows ?? []).filter((x) => x.quality), [rows]);
  const weak = checked.filter((x) => x.quality!.score < WEAK);
  const count = (k: TabKey) => (k === "all" ? rows?.length ?? 0 : k === "weak" ? weak.length : (rows?.length ?? 0) - checked.length);
  const shown = useMemo(() => (rows ?? []).filter((x) => tab === "all" || (tab === "weak" ? !!x.quality && x.quality.score < WEAK : !x.quality)), [rows, tab]);

  async function check(r: Row) {
    setBusy(r.id);
    toast(`Checking ${r.business} — about a minute…`, "info");
    const x = await adminApi<{ quality: SiteQuality }>("/api/admin/v2/site-quality", { method: "POST", json: { id: r.id } });
    setBusy("");
    if (!x.ok) { toast(x.data.error || "Could not check.", "err"); return; }
    toast(`${r.business}: ${x.data.quality.score} / 100`);
    setRows((rs) => (rs ?? []).map((y) => (y.id === r.id ? { ...y, quality: x.data.quality } : y)));
    setOpen(r.id);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Website quality" sub="Every website is checked on the server's browser after it is built — home and three pages, on a phone and a computer. Worst first." />
      {!gate && <ErrorBox>This server has no browser (CHROME_PATH), so no website is checked here. The live server checks every new website.</ErrorBox>}
      {rows && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Stat label="Average score" value={checked.length ? avg(checked.map((x) => x.quality!.score)) : "—"} icon={Gauge} />
          <Stat label="📱 Phone" value={checked.length ? avg(checked.map((x) => x.quality!.phone)) : "—"} tone="neutral" />
          <Stat label={`Weak (below ${WEAK})`} value={weak.length} tone={weak.length ? "danger" : "good"} />
          <Stat label="Not checked yet" value={(rows.length - checked.length)} tone="neutral" />
        </div>
      )}
      <Tabs tabs={[{ key: "all", label: "All", count: count("all") }, { key: "weak", label: "Weak", count: count("weak") }, { key: "unchecked", label: "Not checked", count: count("unchecked") }]} value={tab} onChange={setTab} />
      {err && <ErrorBox>{err}</ErrorBox>}
      {!rows ? <Spinner /> : shown.length === 0 ? <Empty icon={Gauge} title={tab === "weak" ? "No weak website" : "Nothing here"} sub="A website gets its score a minute or two after it is built." /> : (
        <Card pad={false}>
          <Table head={["", "Business", "Score", "📱 / 💻", "Checked", ""]} minW={760}>
            {shown.map((r) => {
              const q = r.quality;
              const isOpen = open === r.id && !!q;
              return (
                <Fragment key={r.id}>
                  <tr className="hover:bg-surface2/50">
                    <td className={`${td} w-8`}>{q && q.issues.length > 0 && (
                      <button type="button" onClick={() => setOpen(isOpen ? null : r.id)} className="rounded p-1 text-muted hover:bg-surface2" aria-label={isOpen ? "Hide issues" : "Show issues"}>
                        {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                    )}</td>
                    <td className={td}>
                      <span className="font-semibold">{r.business}</span>{r.premium && <Badge tone="violet">Premium</Badge>}{r.status === "waiting" && <Badge tone="warn">Waiting</Badge>}
                      <span className="block font-mono text-[11px] text-faint">/{r.username} · <Link href={`/admin/users/${r.ownerId}`} className="hover:text-brand-ink">{r.owner || "User"}</Link></span>
                    </td>
                    <td className={td}>{q ? <Badge tone={tone(q.score)} dot>{q.score}</Badge> : <span className="text-faint">—</span>}</td>
                    <td className={`${td} text-muted`}>{q ? `${q.phone} / ${q.computer}` : "—"}</td>
                    <td className={`${td} text-muted`}>{q ? <>{fmtDate(q.at, true)}<span className="block text-[11px] text-faint">{q.pages} pages · {q.issues.length ? `${q.issues.length} issue${q.issues.length > 1 ? "s" : ""} kept` : "no issues"}</span></> : "never"}</td>
                    <td className={`${td} text-right`}>
                      <span className="inline-flex items-center justify-end gap-1.5">
                        {gate && <Btn size="sm" icon={RefreshCw} loading={busy === r.id} disabled={!!busy && busy !== r.id} onClick={() => check(r)}>{q ? "Check again" : "Check"}</Btn>}
                        <a href={`/c/${r.username}?view=site`} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-muted hover:bg-surface2 hover:text-ink" title="Open the website"><ExternalLink className="h-4 w-4" /></a>
                      </span>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-surface2/40">
                      <td />
                      <td colSpan={5} className="px-3 pb-3 pt-1">
                        <ul className="space-y-1 text-sm">
                          {q!.issues.map((i, n) => (
                            <li key={n} className="flex flex-wrap items-baseline gap-x-2">
                              <span className="font-medium">{RULES[i.rule]?.en ?? i.rule}</span>
                              <span className="text-[12px] text-muted">{RULES[i.rule]?.hi}</span>
                              <span className="text-[12px] text-faint">· {i.page} · {i.where}{i.detail ? ` — “${i.detail}”` : ""} · {[i.phone && "📱", i.computer && "💻"].filter(Boolean).join("")}{i.n > 1 ? ` ×${i.n}` : ""}</span>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </Table>
        </Card>
      )}
    </div>
  );
}
