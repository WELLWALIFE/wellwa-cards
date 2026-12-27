"use client";
// The first screen of the business set-up (owner, 27 Dec 2026): who are you (six boxes, the same as on the poster profile), then the work.
// The work decides the website's template, the questions and the words, so it comes before every other detail. Someone whose work is not in
// the box types it in their own words (the picker under the boxes), or takes "Other" and writes it.
import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { CategoryPicker } from "@/components/category-picker";
import { CATEGORIES, categoryOf } from "@/lib/poster-categories";
import { PERSONAS, type Persona } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";

/** Kinds that also belong in another box: people look for a leader under Personal too, a tailor or a coaching under Shop. */
const ALSO: Partial<Record<Persona, string[]>> = {
  business: ["salon", "tailor", "coaching", "electrician", "school", "mehndi"],
  personal: ["student", "guru", "political", "singer", "artist", "influencer", "writer", "sports"],
  home: ["sweets", "gift", "craftartist", "teacher", "freelancer", "grocery-online"],
  professional: ["it", "teacher"],
};
/** The line under two boxes: the profile's own lines are about greetings, this screen is about a website. */
const LINE: Partial<Record<Persona, [string, string]>> = {
  personal: ["Family, leader, artist, singer, sports", "परिवार, नेता, कलाकार, गायक, खिलाड़ी"],
  student: ["School, college, my projects", "School, college, मेरे projects"],
};
export const kindsOf = (p: Persona) => {
  const own = CATEGORIES.filter((c) => c.persona === p && c.key !== "other").map((c) => c.key);
  return [...new Set([...own, ...(ALSO[p] ?? [])])].map((k) => categoryOf(k)!).filter(Boolean);
};

export function KindStep({ hi, value, custom, onPick, onWords, otherWords }: {
  hi: boolean; value: string; custom: string; onPick: (key: string) => void; onWords: (text: string) => void; otherWords: (text: string) => void;
}) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { t } = useT();
  const [box, setBox] = useState<Persona | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const cat = categoryOf(value);
  const open: Persona | null = box ?? (cat ? cat.persona : null);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {PERSONAS.map((p) => (
          <button type="button" key={p.key} onClick={() => { setBox(p.key); setTimeout(() => list.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }} aria-pressed={open === p.key}
            className={`rounded-2xl border-2 p-3 text-left transition-colors ${open === p.key ? "border-brand bg-brand-soft" : "border-border bg-surface"}`}>
            <span className="text-2xl" aria-hidden>{p.emoji}</span>
            <span className="mt-1 block text-sm font-bold leading-tight">{t.personas[p.key][0]}</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted">{LINE[p.key]?.[hi ? 1 : 0] ?? t.personas[p.key][1]}</span>
          </button>
        ))}
      </div>
      {open && (
        <div ref={list} className="space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
          <p className="text-sm font-bold">{T("What do you do?", "आप क्या करते हैं?")}</p>
          <div className="flex flex-wrap gap-2">
            {[...kindsOf(open), categoryOf("other")!].map((c) => {
              const on = value === c.key;
              return (
                <button type="button" key={c.key} onClick={() => onPick(c.key)} aria-pressed={on}
                  className={`inline-flex min-h-[40px] items-center gap-1 rounded-full border px-3.5 py-2 text-left text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>
                  {on && <Check className="h-4 w-4 shrink-0" />}{hi ? c.hi : c.en}
                </button>
              );
            })}
          </div>
          {value === "other" ? (
            <label className="block text-sm font-semibold">{T("Write your work", "अपना काम लिखें")} <span className="text-danger">*</span>
              <input id="ob-in-trade" value={custom} onChange={(e) => otherWords(e.target.value)} placeholder={T("e.g. drone repair", "जैसे drone repair")} className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-base font-normal outline-none focus:border-brand" />
            </label>
          ) : (
            <div className="text-xs font-semibold text-muted">{T("Not here? Search or type it", "यहाँ नहीं है? खोजें या लिखें")}
              <CategoryPicker value={value} lang={hi ? "hi" : "en"} onChange={onPick} placeholder={T("Type your work", "अपना काम लिखें")} custom={custom} onCustom={onWords} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
