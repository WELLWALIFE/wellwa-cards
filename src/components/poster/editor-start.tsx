"use client";
// The website editor's first screen (owner, 22 Dec 2026: "edit itna easy … naya banda bhi kar paaye"): six big names a new owner knows,
// and one "More options" button. Everything else — the four tabs, the list of sections, the library, settings — is behind that button
// exactly as it was; the search box on top finds all of it either way.
import { ChevronDown, FileText, Image as ImageIcon, Images, Menu, Package, Phone } from "lucide-react";

/** The six, in the order of a website from top to bottom. `key` is the editor's part (its Tab). */
export const START_PARTS = [
  { key: "header", Icon: Menu, en: "Header", hi: "Header", subEn: "Logo, menu, buttons", subHi: "Logo, menu, बटन" },
  { key: "hero", Icon: ImageIcon, en: "Banner", hi: "Banner", subEn: "Big photo and heading", subHi: "बड़ी photo और heading" },
  { key: "text", Icon: FileText, en: "Pages", hi: "Pages", subEn: "Words, a new page", subHi: "लिखाई, नया page" },
  { key: "products", Icon: Package, en: "Products", hi: "Products", subEn: "List and prices", subHi: "सूची और दाम" },
  { key: "gallery", Icon: Images, en: "Photos", hi: "Photos", subEn: "Albums and videos", subHi: "Albums और videos" },
  { key: "you", Icon: Phone, en: "Contact", hi: "संपर्क", subEn: "Phone, WhatsApp", subHi: "Phone, WhatsApp" },
] as const;

export function EditorStart({ hi, names, empty, onPick, onMore }: {
  hi: boolean;
  /** The business's own word for a part ("Courses" for Products). */
  names?: Partial<Record<string, string>>;
  /** The part has nothing in it yet. */
  empty: (key: string) => boolean;
  onPick: (key: string) => void;
  onMore: () => void;
}) {
  return (
    <section className="space-y-3">
      <div className="px-1">
        <p className="text-base font-bold text-ink">{hi ? "क्या बदलना है?" : "What do you want to change?"}</p>
        <p className="text-[12.5px] text-muted">{hi ? "नीचे से चुनें, या website पर उसी चीज़ को दबाएँ।" : "Pick below, or tap the thing itself on the website."}</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {START_PARTS.map((p) => (
          <button key={p.key} type="button" onClick={() => onPick(p.key)}
            className="relative flex min-h-[104px] flex-col items-start gap-2 rounded-2xl border border-border bg-surface p-3.5 text-left shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)] transition hover:border-brand/60 hover:bg-brand-soft/30">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand-ink"><p.Icon className="h-5 w-5" /></span>
            <span className="min-w-0 max-w-full"><span className="block truncate text-[15px] font-bold text-ink">{names?.[p.key] || (hi ? p.hi : p.en)}</span><span className="block text-[12px] leading-snug text-muted">{hi ? p.subHi : p.subEn}</span></span>
            {empty(p.key) && <span className="absolute right-3 top-3 rounded-full bg-[#fff7ed] px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">{hi ? "खाली" : "Empty"}</span>}
          </button>
        ))}
      </div>
      <button type="button" onClick={onMore} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface py-3 text-sm font-semibold text-ink hover:bg-surface2">
        {hi ? "और options: रंग, sections, reviews, settings" : "More options: colours, sections, reviews, settings"} <ChevronDown className="h-4 w-4" />
      </button>
    </section>
  );
}
