"use client";
// The lines of CRM Settings (owner, 27 Dec 2026: the CRM redesigned): every setting is one thin line under one of four headings; a line with
// something to fill in opens in its place, the others open their own sheet or page.
import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, type LucideIcon } from "lucide-react";

export const LINE = "flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm font-semibold text-ink transition hover:bg-surface2/50 disabled:opacity-60";

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
      <h3 className="px-3.5 pb-1 pt-3 text-xs font-bold text-muted">{title}</h3>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

export function Line({ I, title, onClick }: { I: LucideIcon; title: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={LINE}><I className="h-[18px] w-[18px] shrink-0 text-brand" /><span className="min-w-0 flex-1">{title}</span><ChevronRight className="h-4 w-4 shrink-0 text-faint" /></button>;
}

export function Fold({ I, title, note, onOpen, children }: { I: LucideIcon; title: string; /** its state, at the right */ note?: string; onOpen?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => { if (!open) onOpen?.(); setOpen(!open); }} className={LINE}>
        <I className="h-[18px] w-[18px] shrink-0 text-brand" /><span className="min-w-0 flex-1">{title}</span>
        {note && <span className="shrink-0 text-xs font-medium text-muted">{note}</span>}<ChevronDown className={`h-4 w-4 shrink-0 text-faint transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="space-y-2.5 px-3.5 pb-4 pt-1 text-sm">{children}</div>}
    </div>
  );
}
