"use client";
// "My rules" on the AI Manager's work page (owner, 27 Dec 2026): what it does by itself at its time, told once ("हर सोमवार उधार की list
// दो"). Made by telling the manager; here they are seen, run once, paused and removed. Shown only when there is one, or when a rule's
// message was tapped (?rules=1). API: /api/manager/rules.
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Repeat, RotateCw, Trash2 } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { ruleWhen, type Rule } from "@/lib/gm-rules-calc";

const icon = "grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface2 disabled:opacity-50";
export function ManagerRules({ tick = 0 }: { tick?: number }) {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [open, setOpen] = useState("");                 // whose last answer is read
  const [want, setWant] = useState(false);              // came from a rule's own message
  const top = useRef<HTMLElement | null>(null), moved = useRef(false);
  const load = useCallback(async () => { const r = await api<{ rules?: Rule[] }>("/api/manager/rules", { fresh: true }).catch(() => null); if (r?.ok) setRules(r.data.rules ?? []); }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, tick]);
  useEffect(() => { const t = setTimeout(() => setWant(new URLSearchParams(window.location.search).get("rules") === "1"), 0); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!want || !rules || moved.current) return;
    moved.current = true;
    const newest = [...rules].filter((r) => r.last_at).sort((a, b) => Date.parse(b.last_at!) - Date.parse(a.last_at!))[0];
    const t = setTimeout(() => { if (newest) setOpen(newest.id); top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, 100);
    return () => clearTimeout(t);
  }, [want, rules]);

  async function act(r: Rule, action: "pause" | "resume" | "delete" | "run") {
    if (action === "delete" && !(await confirmSheet({ title: T("Remove this rule?", "यह नियम हटाएँ?"), body: r.title, ok: T("Remove", "हटाएँ"), danger: true }))) return;
    setBusy(`${action}:${r.id}`); setErr("");
    const x = await api<{ rules?: Rule[]; error?: string }>("/api/manager/rules", { method: "POST", json: { action, id: r.id } }).catch(() => null);
    setBusy("");
    if (x?.ok && x.data.rules) { setRules(x.data.rules); if (action === "run") setOpen(r.id); } else setErr(T("This did not go through. Try again.", "नहीं हुआ। फिर करें।"));
  }
  const at = (iso: string) => new Date(iso).toLocaleString(hi ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  if (!rules || (!rules.length && !want)) return null;
  return (
    <section ref={top} className="scroll-mt-20 rounded-2xl border border-border bg-surface">
      <h2 className="flex items-center gap-2 px-4 pt-4 text-sm font-bold"><Repeat className="h-4 w-4 text-brand" />{T("My rules", "मेरे नियम")}</h2>
      {!rules.length ? <p className="px-4 pb-4 pt-2 text-sm text-muted">{T("No rule yet. Tell the AI Manager: “give me the list of dues every Monday”.", "अभी कोई नियम नहीं है। AI Manager को बोलें: “हर सोमवार उधार की list दो”।")}</p> : (
        <ul className="divide-y divide-border">
          {rules.map((r) => (
            <li key={r.id} className={`px-4 py-3 ${r.paused ? "opacity-70" : ""}`}>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setOpen(open === r.id ? "" : r.id)} aria-expanded={open === r.id} className="min-w-0 flex-1 text-left"><b className="block truncate text-sm">{r.title}</b><span className="block text-xs text-muted">{r.paused ? T("Stopped", "बंद है") : ruleWhen(r, hi)}{r.source === "web" && ` · ${T("from websites", "websites से")}`}</span></button>
                <button type="button" onClick={() => void act(r, "run")} disabled={!!busy} aria-label={T("Tell me now", "अभी बताओ")} title={T("Tell me now", "अभी बताओ")} className={icon}>{busy === `run:${r.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" />}</button>
                <button type="button" onClick={() => void act(r, r.paused ? "resume" : "pause")} disabled={!!busy} aria-label={r.paused ? T("Start again", "फिर चालू करें") : T("Stop", "बंद करें")} title={r.paused ? T("Start again", "फिर चालू करें") : T("Stop", "बंद करें")} className={icon}>{r.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>
                <button type="button" onClick={() => void act(r, "delete")} disabled={!!busy} aria-label={T("Remove", "हटाएँ")} title={T("Remove", "हटाएँ")} className={icon}><Trash2 className="h-4 w-4" /></button>
              </div>
              {open === r.id && <div className="mt-2 rounded-xl bg-surface2 p-3 text-sm">
                {r.last_text ? <><p className="whitespace-pre-wrap break-words">{r.last_text.replace(/\*/g, "")}</p>{r.last_at && <p className="mt-2 text-[11px] text-muted">{at(r.last_at)}</p>}</> : <p className="text-muted">“{r.ask}”</p>}
                {!r.paused && r.next_at && <p className="mt-1 text-[11px] text-muted">{T("Next: ", "अगली बार: ")}{at(r.next_at)}</p>}
              </div>}
            </li>
          ))}
        </ul>
      )}
      {err && <p role="alert" className="px-4 pb-3 text-xs font-semibold text-danger">{err}</p>}
    </section>
  );
}
