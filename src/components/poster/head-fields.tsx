"use client";

// The three heading lines of one section (small label, heading, line under it) — Website edit → a tap on that section.
// Stored in site.heads (lib/site-heads.ts); an empty field = the design's own words.
import type { ReactNode } from "react";
import { HEAD_LIMITS, type HeadWords } from "@/lib/site-heads";

export const HEAD_GROUP = "block rounded-xl border border-border bg-surface2/70 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]";
export const HEAD_CAP = "flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink before:h-3.5 before:w-1 before:shrink-0 before:rounded-full before:bg-brand before:content-['']";
export const headChip = (on: boolean) => `rounded-lg border px-3 py-2 text-[13px] font-semibold transition ${on ? "border-brand bg-brand text-white shadow-sm" : "border-border bg-surface text-ink hover:border-brand/60"}`;

const GROUP = "block rounded-xl border border-border bg-surface2/70 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]";
const CAP = "flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink before:h-3.5 before:w-1 before:shrink-0 before:rounded-full before:bg-brand before:content-['']";
const FIELD = "mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand";

export function HeadFields({ hi, value, onChange, lineOnly = false, lineName, note, extra }: { hi: boolean; value: HeadWords | undefined; onChange: (patch: HeadWords) => void;
  /** The footer: one line only. */ lineOnly?: boolean; lineName?: string; note?: string; /** the section's own switch, under the words */ extra?: ReactNode }) {
  const T = (en: string, hin: string) => (hi ? hin : en);
  const v = value ?? {};
  const own = T("Empty = the design's own words", "खाली = design के अपने शब्द");
  return (
    <div className="space-y-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{T("Heading of this section", "इस हिस्से की heading")}</p>
      {!lineOnly && <label className={GROUP}><span className={CAP}>{T("Small label on top", "ऊपर का छोटा label")}</span>
        <input className={FIELD} maxLength={HEAD_LIMITS.kicker} value={v.kicker ?? ""} placeholder={own} onChange={(e) => onChange({ kicker: e.target.value })} /></label>}
      {!lineOnly && <label className={GROUP}><span className={CAP}>{T("Heading", "Heading")}</span>
        <input className={FIELD} maxLength={HEAD_LIMITS.title} value={v.title ?? ""} placeholder={own} onChange={(e) => onChange({ title: e.target.value })} /></label>}
      <label className={GROUP}><span className={CAP}>{lineName ?? T("Line under the heading", "Heading के नीचे की line")}</span>
        <textarea className={FIELD} rows={2} maxLength={HEAD_LIMITS.line} value={v.line ?? ""} placeholder={own} onChange={(e) => onChange({ line: e.target.value })} /></label>
      {extra}
      <p className="text-[11.5px] text-muted">{note ?? T("Shows in the preview at once; press Save on top to keep it. It is for the Home page; a second section of the same kind on Home takes the same words. A few designs draw their own heading and do not use these.", "यह Home page के लिए है; Home पर उसी तरह का दूसरा हिस्सा भी यही शब्द लेता है। Preview में तुरंत दिखता है; रखने के लिए ऊपर Save दबाएँ। कुछ designs अपनी heading खुद बनाते हैं, वहाँ ये नहीं लगते।")}</p>
    </div>
  );
}
