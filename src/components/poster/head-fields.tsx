"use client";

// The three heading lines of one section (small label, heading, line under it) — Website edit → a tap on that section.
// Stored in site.heads (lib/site-heads.ts); an empty field = the design's own words.
import { useState, type ReactNode } from "react";
import { HEAD_LIMITS, type HeadWords } from "@/lib/site-heads";

export const HEAD_GROUP = "block rounded-xl border border-border bg-surface2/70 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]";
export const HEAD_CAP = "flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink before:h-3.5 before:w-1 before:shrink-0 before:rounded-full before:bg-brand before:content-['']";
export const headChip = (on: boolean) => `rounded-lg border px-3 py-2 text-[13px] font-semibold transition ${on ? "border-brand bg-brand text-white shadow-sm" : "border-border bg-surface text-ink hover:border-brand/60"}`;

const GROUP = "block rounded-xl border border-border bg-surface2/70 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]";
const CAP = "flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink before:h-3.5 before:w-1 before:shrink-0 before:rounded-full before:bg-brand before:content-['']";
const FIELD = "mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand";

export function HeadFields({ hi, value, onChange, lineOnly = false, noKicker = false, noTitle = false, noLine = false, lineName, note, extra }: { hi: boolean; value: HeadWords | undefined; onChange: (patch: HeadWords) => void;
  /** The footer: one line only. */ lineOnly?: boolean; /** a section with no small label / no line of its own (the About; a section the owner added) */ noKicker?: boolean; noTitle?: boolean; noLine?: boolean;
  lineName?: string; note?: string; /** the section's own switch, under the words */ extra?: ReactNode }) {
  const T = (en: string, hin: string) => (hi ? hin : en);
  const v = value ?? {};
  const own = T("Empty = the design's own words", "खाली = design के अपने शब्द");
  return (
    <div className="space-y-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{T("Heading of this section", "इस हिस्से की heading")}</p>
      {!lineOnly && !noKicker && <label className={GROUP}><span className={CAP}>{T("Small label on top", "ऊपर का छोटा label")}</span>
        <Words max={HEAD_LIMITS.kicker} value={v.kicker ?? ""} placeholder={own} onWords={(w) => onChange({ kicker: w })} /></label>}
      {!lineOnly && !noTitle && <label className={GROUP}><span className={CAP}>{T("Heading", "Heading")}</span>
        <Words max={HEAD_LIMITS.title} value={v.title ?? ""} placeholder={own} onWords={(w) => onChange({ title: w })} /></label>}
      {!noLine && <label className={GROUP}><span className={CAP}>{lineName ?? T("Line under the heading", "Heading के नीचे की line")}</span>
        <Words rows={2} max={HEAD_LIMITS.line} value={v.line ?? ""} placeholder={own} onWords={(w) => onChange({ line: w })} /></label>}
      {extra}
      <p className="text-[11.5px] text-muted">{note ?? T("Shows in the preview at once; press Save on top to keep it. These words are for the Home page and stay when you change the design.", "Preview में तुरंत दिखता है; रखने के लिए ऊपर Save दबाएँ। ये शब्द Home page के लिए हैं और design बदलने पर भी बने रहते हैं।")}</p>
    </div>
  );
}

/** One field. Its words are typed into a draft of its own: a stored heading is tidied on every key (spaces joined, ends trimmed), and a
 *  field showing that eats the space the owner has just typed. */
function Words({ value, onWords, max, placeholder, rows }: { value: string; onWords: (w: string) => void; max: number; placeholder: string; rows?: number }) {
  const [mine, setMine] = useState<string | null>(null);
  const all = { className: FIELD, maxLength: max, placeholder, value: mine ?? value, onBlur: () => setMine(null) };
  return rows ? <textarea {...all} rows={rows} onChange={(e) => { setMine(e.target.value); onWords(e.target.value); }} />
    : <input {...all} onChange={(e) => { setMine(e.target.value); onWords(e.target.value); }} />;
}
