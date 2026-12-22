"use client";
// The website editor's first screen (owner, 22 Dec 2026: "ek perfect list — easy to operate, koi confusion na ho"; list approved the same
// day: "haan, yahi pakki"). Ten names in two groups: the parts of the website in the order a visitor sees them, top to bottom, and the
// three jobs that belong to the whole website. One line under the parts opens the full list (add a section, change the order, hide),
// where every other option still is, exactly as before; the search box on top finds all of it either way.
import { ChevronRight, Image as ImageIcon, Images, Megaphone, Menu, Package, Palette, Phone, Plus, Settings, Star, BookUser, Check } from "lucide-react";

type Part = { key: string; Icon: typeof Menu; en: string; hi: string; subEn: string; subHi: string };
/** The parts of the website, top to bottom. `key` is the editor's part (its Tab). */
export const START_PARTS: readonly Part[] = [
  { key: "header", Icon: Menu, en: "Header", hi: "Header", subEn: "Logo, menu, pages, buttons", subHi: "Logo, menu, pages, बटन" },
  { key: "hero", Icon: ImageIcon, en: "Banner", hi: "Banner", subEn: "Big photo and heading", subHi: "बड़ी photo और heading" },
  { key: "products", Icon: Package, en: "Products", hi: "Products", subEn: "List, prices, photos", subHi: "सूची, दाम, photo" },
  { key: "about", Icon: BookUser, en: "About us", hi: "हमारे बारे में", subEn: "Your story, logo, why choose us", subHi: "परिचय, logo, लोग आपको क्यों चुनें" },
  { key: "gallery", Icon: Images, en: "Photos & videos", hi: "Photos और videos", subEn: "Albums, YouTube videos", subHi: "Albums, YouTube videos" },
  { key: "reviews", Icon: Star, en: "Reviews", hi: "Reviews", subEn: "What customers say, Google link", subHi: "ग्राहकों की राय, Google link" },
  { key: "you", Icon: Phone, en: "Contact", hi: "संपर्क", subEn: "Phone, address, hours, UPI, social", subHi: "Phone, पता, समय, UPI, social" },
];
/** The jobs of the whole website. "settings" is not a part: it opens the Settings list. */
export const START_SITE: readonly Part[] = [
  { key: "offer", Icon: Megaphone, en: "Offer / notice", hi: "Offer / सूचना", subEn: "Top line, pop-up, banner offer tag", subHi: "ऊपर की लाइन, pop-up, banner का tag" },
  { key: "look", Icon: Palette, en: "Colours & design", hi: "रंग और design", subEn: "Colours, letters, the whole design", subHi: "रंग, अक्षर, पूरा design" },
  { key: "settings", Icon: Settings, en: "Settings", hi: "Settings", subEn: "Name, Google search, domain, on / off", subHi: "नाम, Google search, domain, चालू / बंद" },
];

export function EditorStart({ hi, names, state, onPick, onSections, onSettings }: {
  hi: boolean;
  /** The business's own word for a part ("Courses" for Products). */
  names?: Partial<Record<string, string>>;
  /** Is the part filled in? Nothing for a part with no such idea (Header, Banner …). */
  state: (key: string) => "ok" | "empty" | undefined;
  onPick: (key: string) => void;
  /** The full list of sections: add one, change the order, hide. */
  onSections: () => void;
  onSettings: () => void;
}) {
  const row = (p: Part, n: number) => {
    const st = p.key === "settings" ? undefined : state(p.key);
    return (
      <button key={p.key} type="button" onClick={() => (p.key === "settings" ? onSettings() : onPick(p.key))}
        className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-brand-soft/30">
        <span className="w-5 shrink-0 text-center text-[13px] font-bold text-muted" aria-hidden="true">{n}</span>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink"><p.Icon className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold text-ink">{names?.[p.key] || (hi ? p.hi : p.en)}</span><span className="block truncate text-[12px] text-muted">{hi ? p.subHi : p.subEn}</span></span>
        {st === "empty" && <span className="shrink-0 rounded-full bg-[#fff7ed] px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">{hi ? "खाली" : "Empty"}</span>}
        {st === "ok" && <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-good/15 text-good" title={hi ? "भरा है" : "Filled in"}><Check className="h-3.5 w-3.5" /><span className="sr-only">{hi ? "भरा है" : "Filled in"}</span></span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      </button>
    );
  };
  const BOX = "divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]";
  const HEAD = "px-1 text-[11px] font-semibold uppercase tracking-wide text-muted";
  return (
    <section className="space-y-3">
      <div className="px-1">
        <p className="text-base font-bold text-ink">{hi ? "क्या बदलना है?" : "What do you want to change?"}</p>
        <p className="text-[12.5px] text-muted">{hi ? "नीचे से चुनें, या website पर उसी चीज़ को दबाएँ।" : "Pick below, or tap the thing itself on the website."}</p>
      </div>
      <p className={HEAD}>{hi ? "Website के हिस्से · ऊपर से नीचे" : "Parts of the website · top to bottom"}</p>
      <div className={BOX}>{START_PARTS.map((p, i) => row(p, i + 1))}</div>
      <button type="button" onClick={onSections} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border py-3 text-sm font-semibold text-brand-ink hover:bg-surface2">
        <Plus className="h-4 w-4" /> {hi ? "नया हिस्सा जोड़ें · क्रम बदलें · छिपाएँ" : "Add a section · change the order · hide"}
      </button>
      <p className={`${HEAD} pt-1`}>{hi ? "पूरी website" : "The whole website"}</p>
      <div className={BOX}>{START_SITE.map((p, i) => row(p, START_PARTS.length + i + 1))}</div>
    </section>
  );
}
