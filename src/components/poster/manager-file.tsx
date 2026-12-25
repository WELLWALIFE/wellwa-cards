"use client";

// The AI Manager's file on the business (phase 3, docs/ai-manager-gm.md): how much it knows, and what is still missing, one thing at a
// time. "Tell me" puts the start of the sentence in the manager's box above (the owner finishes it by typing or speaking; the manager
// shows a card and writes it on the owner's yes); the rest opens the screen that keeps it. It only reads.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, MessageSquareText, TriangleAlert } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { FILE_AREAS, type FileArea, type FileItem, type FileView } from "@/lib/gm-file-calc";

/** Puts words into the manager's box (src/components/poster/manager-tell.tsx listens). */
export const tellFill = (text: string) => window.dispatchEvent(new CustomEvent("gm-tell-fill", { detail: text }));

export function ManagerFile({ tick = 0, canTell, onPeople }: { /** changes when something was done through the box: the file is read again */ tick?: number; /** the box is there to be filled */ canTell: boolean; onPeople?: () => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [file, setFile] = useState<FileView | null>(null);
  const [all, setAll] = useState(false);
  const load = useCallback(async () => {
    const r = await api<{ file?: FileView }>("/api/manager/file", { fresh: true }).catch(() => null);
    if (r?.ok && r.data.file) setFile(r.data.file);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), tick ? 1500 : 0); return () => clearTimeout(t); }, [load, tick]);
  if (!file || !file.total) return null;

  const pct = Math.round((file.known / file.total) * 100);
  const go = (i: FileItem) => {
    const cls = "inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand/40 bg-surface px-2.5 py-1.5 text-xs font-semibold text-brand-ink";
    if (i.say && canTell) return <button type="button" className={cls} onClick={() => tellFill(hi ? i.say!.hi : i.say!.en)}><MessageSquareText className="h-3.5 w-3.5" /> {T("Tell me", "बताइए")}</button>;
    if (i.href === "#people") return <button type="button" className={cls} onClick={onPeople}>{T("Open", "खोलें")} <ChevronRight className="h-3.5 w-3.5" /></button>;
    if (i.href?.startsWith("#")) return <button type="button" className={cls} onClick={() => document.getElementById(i.href!.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" })}>{T("Show", "दिखाएँ")} <ChevronRight className="h-3.5 w-3.5" /></button>;
    if (i.href) return <Link href={i.href} className={cls}>{T("Open", "खोलें")} <ChevronRight className="h-3.5 w-3.5" /></Link>;
    return null;
  };
  const row = (i: FileItem) => (
    <li key={i.key} className="flex items-start gap-2 rounded-xl border border-border p-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{hi ? i.hi : i.en}{i.need === "must" && <span className="ml-1.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">{T("needed", "ज़रूरी")}</span>}</p>
        <p className="mt-0.5 text-xs text-muted">{hi ? i.whyHi : i.whyEn}</p>
      </div>
      {go(i)}
    </li>
  );
  const areas = Object.keys(FILE_AREAS) as FileArea[];

  return (
    <section id="gm-file" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{T("What I know about your business", "आपके बिज़नेस के बारे में मुझे क्या पता है")}</h2>
      <p className="mt-0.5 text-xs text-muted">{file.next.length === 0 ? T("I have everything I need. Thank you.", "मुझे जो चाहिए था वह सब मिल गया। धन्यवाद।")
        : T(`${file.known} of ${file.total} things known. The more I know, the less I have to ask and the better I work.`, `${file.total} में से ${file.known} बातें पता हैं। जितना ज़्यादा पता होगा, उतना कम पूछूँगा और उतना अच्छा काम करूँगा।`)}</p>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>

      {file.due.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {file.due.map((d) => (
            <li key={`${d.title}${d.day}`} className="flex items-start gap-2 rounded-xl bg-amber-500/10 p-2.5 text-xs">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span className="min-w-0 flex-1"><b>{d.title}</b>: {d.late ? T(`its date passed on ${d.day}`, `इसकी तारीख़ ${d.day} को निकल चुकी है`) : T(`runs out on ${d.day}`, `${d.day} को ख़त्म हो रहा है`)}</span>
              <Link href="/poster/biz/doc" className="shrink-0 font-semibold text-brand-ink underline">{T("Papers", "काग़ज़")}</Link>
            </li>
          ))}
        </ul>
      )}

      {file.next.length > 0 && <>
        <p className="mt-3 text-xs font-semibold text-muted">{T("Still missing, the most useful first", "अभी बाकी है, सबसे काम की बात पहले")}</p>
        <ul className="mt-1.5 space-y-1.5">{file.next.slice(0, all ? 0 : 3).map(row)}</ul>
      </>}

      {all && (
        <div className="mt-1 space-y-3">
          {areas.map((a) => {
            const list = file.items.filter((i) => i.area === a);
            if (!list.length) return null;
            return (
              <div key={a}>
                <p className="text-xs font-bold">{hi ? FILE_AREAS[a].hi : FILE_AREAS[a].en}</p>
                <ul className="mt-1.5 space-y-1.5">
                  {list.map((i) => (i.have
                    ? <li key={i.key} className="flex items-start gap-2 px-1 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span className="min-w-0 flex-1">{hi ? i.hi : i.en}{i.value && i.value !== "✓" && <span className="block truncate text-xs text-muted">{i.value}</span>}</span></li>
                    : row(i)))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-ink">
        {all ? T("Show less", "कम दिखाएँ") : T(`See the whole file (${file.total})`, `पूरी फ़ाइल देखें (${file.total})`)} <ChevronDown className={`h-4 w-4 transition-transform ${all ? "rotate-180" : ""}`} />
      </button>
    </section>
  );
}
