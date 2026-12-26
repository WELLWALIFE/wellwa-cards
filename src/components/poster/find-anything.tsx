"use client";
// "Find anything" (owner, 27 Dec 2026): one search over every tool, setting and page, one tap from every screen: the round button at the top
// on a phone, the field over the sidebar's list on a computer, the line in Home's shortcuts. The list and the matching: lib/find-anything.ts.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search, X } from "lucide-react";
import { findAnything } from "@/lib/find-anything";
import { useAccountKind, showsPartnerUi } from "@/lib/use-account-kind";
import { useT } from "@/lib/poster-i18n";

export function FindButton({ look }: { /** round: the phone's top bar · side: the sidebar · line: Home */ look: "round" | "side" | "line" }) {
  const { lang } = useT(); const hi = lang !== "en";
  const [open, setOpen] = useState(false);
  const label = hi ? "कुछ भी खोजें" : "Find anything";
  return (
    <>
      {look === "round"
        ? <button type="button" onClick={() => setOpen(true)} aria-label={label} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-surface text-ink shadow-sm"><Search className="h-4 w-4" /></button>
        : <button type="button" onClick={() => setOpen(true)} className={`flex w-full items-center gap-2.5 rounded-xl border border-border text-left text-muted ${look === "side" ? "mb-2 bg-bg px-3 py-2 text-[13px] hover:text-ink" : "min-h-11 bg-bg px-3 text-sm"}`}>
            <Search className="h-4 w-4 shrink-0" /><span className="min-w-0 truncate">{look === "side" ? label : hi ? "कुछ भी खोजें: बिल, logo, password…" : "Find anything: bill, logo, password…"}</span>
          </button>}
      {open && <FindSheet hi={hi} onClose={() => setOpen(false)} />}
    </>
  );
}

function FindSheet({ hi, onClose }: { hi: boolean; onClose: () => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const partner = showsPartnerUi(useAccountKind());
  const [q, setQ] = useState("");
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const typed = !!q.trim();
  const rows = useMemo(() => findAnything(q, { partner }).slice(0, 12), [q, partner]);
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/50 sm:p-4 sm:pt-[8vh]" onClick={onClose}>
      {/* From the top, so the phone's keyboard never covers what was found. */}
      <div role="dialog" aria-modal="true" aria-label={T("Find anything", "कुछ भी खोजें")} onClick={(e) => e.stopPropagation()} className="flex max-h-[100dvh] w-full max-w-lg flex-col rounded-b-3xl bg-surface p-3 text-ink shadow-float sm:max-h-[80vh] sm:rounded-3xl" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <div className="flex items-center gap-1">
          <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-brand/50 px-3">
            <Search className="h-5 w-5 shrink-0 text-brand" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" autoComplete="off" placeholder={T("bill, logo, password, staff…", "बिल, logo, password, staff…")} aria-label={T("Find anything", "कुछ भी खोजें")} className="min-w-0 flex-1 bg-transparent text-base outline-none" />
          </label>
          <button type="button" onClick={onClose} aria-label={T("Close", "बंद करें")} className="grid h-11 w-11 shrink-0 place-items-center text-muted"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {!typed && <p className="px-2 pb-1 text-xs font-bold uppercase tracking-wide text-muted">{T("Often looked for", "अक्सर खोजे जाते हैं")}</p>}
          {rows.map((x) => (
            <Link key={x.href} href={x.href} onClick={onClose} className="flex min-h-[52px] items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface2 active:bg-surface2">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-xl">{x.emoji}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-bold leading-snug">{hi ? x.hi : x.en}</span><span className="block truncate text-xs text-muted">{hi ? x.noteHi : x.noteEn}</span></span>
              <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
            </Link>
          ))}
          {!rows.length && <p className="px-2 py-6 text-center text-sm text-muted">{T("Nothing with that name. Try another word, or ask support.", "इस नाम से कुछ नहीं मिला। दूसरा शब्द लिखें, या support से पूछें।")}</p>}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-2 border-t border-border pt-2 text-sm font-semibold">
          <Link href="/poster/tools" onClick={onClose} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border">{T("All tools", "सारे tools")}</Link>
          <Link href="/poster/setup/all" onClick={onClose} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border">{T("All settings", "सारी settings")}</Link>
        </div>
      </div>
    </div>
  );
}
