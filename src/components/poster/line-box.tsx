"use client";
// One box of thin lines with a small title over it: the look of the Set-up and Me screens, for the screens that follow them (My plan).
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function LineBox({ title, id, order = "", ring = false, children }: { title: string; id?: string; order?: string; ring?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`${order} min-w-0 scroll-mt-20 space-y-1.5`} aria-label={title}>
      <h2 className="px-1.5 text-xs font-bold uppercase tracking-wide text-muted">{title}</h2>
      <div className={`divide-y divide-border overflow-hidden rounded-3xl border bg-surface shadow-card ${ring ? "border-brand ring-2 ring-brand/40" : "border-border"}`}>{children}</div>
    </section>
  );
}
/** A line that opens in place: rarely needed things stay one tap away and take no room. */
export function Fold({ label, children, open = false, className = "" }: { label: ReactNode; children: ReactNode; open?: boolean; className?: string }) {
  return (
    <details open={open} className={`group ${className}`}>
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1 text-[13px] font-bold text-brand-ink [&::-webkit-details-marker]:hidden">{label} <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" /></summary>
      {children}
    </details>
  );
}
