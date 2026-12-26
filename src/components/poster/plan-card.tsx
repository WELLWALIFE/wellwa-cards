"use client";
// One plan that can be taken, short: name, price, one line, three things it gives; the rest opens in place (My plan, 27 Dec 2026).
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { Fold } from "@/components/poster/line-box";

export function PlanCard({ title, tag, price, per, lead, items, show = 3, strong = false, children }: { title: string; tag?: string; price: string; per: string; lead: string; items: string[]; /** how many are seen at once */ show?: number; strong?: boolean; children: ReactNode }) {
  const { lang } = useT(); const hi = lang !== "en";
  const li = (f: string) => <li key={f} className="flex items-start gap-1.5 text-[13px] text-ink"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />{f}</li>;
  const rest = items.slice(show);
  return (
    <div className={`flex h-full flex-col rounded-3xl bg-surface p-4 shadow-card ${strong ? "border-2 border-brand" : "border border-border"}`}>
      <div className="flex items-start justify-between gap-2"><p className="font-bold">{title}</p>{tag ? <span className="shrink-0 rounded-full bg-good/10 px-2.5 py-0.5 text-[11px] font-semibold text-good">{tag}</span> : null}</div>
      <p className="mt-0.5"><b className="text-2xl font-extrabold tracking-tight">{price}</b> <span className="text-xs text-muted">{per}</span></p>
      {lead && <p className="mt-1 text-[13px] text-muted">{lead}</p>}
      <ul className="mt-2 space-y-1">{items.slice(0, show).map(li)}</ul>
      {rest.length > 0 && <Fold label={hi ? `और ${rest.length} चीज़ें` : `${rest.length} more`}><ul className="space-y-1 pb-1">{rest.map(li)}</ul></Fold>}
      <div className="mt-auto pt-3">{children}</div>
    </div>
  );
}
