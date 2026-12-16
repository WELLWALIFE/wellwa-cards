"use client";
// Phase 7 round 2 (docs/kit-grows.md): the group "More sections" in the website editor's Add section. It lists the kit's extra sections
// this card can show (lib/kit-sections-client.ts — the kit's own list, and the built-in examples while NEXT_PUBLIC_KIT_EXAMPLES=1) and,
// while the server has it switched on (KIT_OWNER_DRAFTS=1), a small box "Ask AI to make one".
//
// Every section here is a recipe — data, never code (lib/kit-recipe.ts). Adding one only changes `site.drafts` in the editor through
// `onDrafts` (the editor's own set()): the window shows it at once, Undo takes it back, and it reaches the website only with Save.
// With nothing to offer and the AI box off, this draws NOTHING — the Add section sheet is exactly as it was.
import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, Plus, Sparkles } from "lucide-react";
import { api } from "@/lib/poster-client";
import { buildContent } from "@/components/site-adv/content";
import { RECIPE_LIMITS, type DraftAt, type SiteDraft } from "@/lib/kit-recipe";
import { addDraft, addProblem, cleanNeed, dropDraft, fitsContent } from "@/lib/site-drafts";
import { askKitDraft, exampleItems, fetchKitSections, kitDraftOn, offerable, type ApiLike, type KitItem } from "@/lib/kit-sections-client";
import type { Card } from "@/lib/types";

const call = api as unknown as ApiLike;
const KIN: Record<string, [string, string]> = {
  trust: ["Trust", "भरोसा"], about: ["About", "परिचय"], services: ["Products & services", "सामान और सेवाएँ"], gallery: ["Photos", "फ़ोटो"], proof: ["Reviews", "राय"],
  process: ["How it works", "काम का तरीका"], faq: ["Questions", "सवाल"], visit: ["Visit", "पता और समय"], cta: ["Contact", "संपर्क"],
};

export function KitSections({ card, cardId, hi, onDrafts, at, pageName = "", afterName = "", role = "home" }: {
  card: Card; cardId: string; hi: boolean; onDrafts: (next: SiteDraft[]) => void;
  /** The page the Add section was opened on (its slug) and the section the "+" was under: what is added here stands there (16 Dec 2026). */
  at?: DraftAt;
  /** That page's name ("" = the home page), the name of the section it follows ("" = none: above the closing strip), the page's role. */
  pageName?: string; afterName?: string; role?: string;
}) {
  const [items, setItems] = useState<KitItem[]>([]);
  const [aiOn, setAiOn] = useState(false);
  const [need, setNeed] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  /** The section the AI just made (its recipe id): in the window already, waiting for ✓ Keep or ✕ Drop. */
  const [fresh, setFresh] = useState("");

  useEffect(() => {
    let off = false;
    void fetchKitSections(call, cardId).then((l) => { if (!off) setItems(l); });
    void kitDraftOn(call).then((on) => { if (!off) setAiOn(on); });
    return () => { off = true; };
  }, [cardId]);

  const drafts = card.site?.drafts;
  const content = useMemo(() => buildContent(card, "en"), [card]);
  const offer = useMemo(() => offerable([...items, ...exampleItems()], content, drafts), [items, content, drafts]);
  const count = Array.isArray(drafts) ? drafts.length : 0;
  const full = count >= RECIPE_LIMITS.perPage;
  const freshOne = fresh ? (drafts ?? []).find((d) => d?.recipe?.id === fresh) : undefined;
  if (!offer.length && !aiOn && !freshOne && !msg) return null;

  const t = (en: string, h: string) => (hi ? h : en);
  const nameOf = (n: { en: string; hi?: string }) => (hi && n.hi) || n.en;
  const fullText = t("A page carries three of these at most — take one off the page first (👁 on it).", "एक पेज पर ऐसे तीन ही हिस्से रहते हैं — पहले एक हटाएँ (उस पर 👁)।");
  // Where it is now, in the owner's words: this page (or the home page) and after which section (or above the closing strip).
  const page = pageName ? t(`on this page (“${pageName}”)`, `इस पेज (“${pageName}”) पर`) : t("on your home page", "आपके होम पेज पर");
  const spot = afterName ? t(`after “${afterName}”`, `“${afterName}” के बाद`) : t("above the closing strip", "आख़िरी पट्टी के ऊपर");
  const add = (it: KitItem) => {
    const next = addDraft(drafts, it.recipe, it.row, at);
    if (!next) { setMsg({ text: fullText, bad: true }); return; }
    onDrafts(next);
    setMsg({ text: t(`“${nameOf(it.name)}” is ${page} now, ${spot}. Save to put it on your website; Undo takes it back.`, `“${nameOf(it.name)}” अब ${page} है, ${spot}। वेबसाइट पर लाने के लिए Save करें; Undo से वापस।`), bad: false });
  };
  async function ask() {
    const words = cleanNeed(need);
    if (!words) { setMsg({ text: t("Write what your website needs, in a few words.", "कुछ शब्दों में लिखें कि वेबसाइट पर क्या चाहिए।"), bad: true }); return; }
    if (full) { setMsg({ text: fullText, bad: true }); return; }
    setBusy(true); setMsg(null);
    const r = await askKitDraft(call, cardId, words, role);
    setBusy(false);
    if (!r.ok) { setMsg({ text: r.error || t("The AI could not make it now. Please try again.", "AI अभी नहीं बना पाया। दोबारा try करें।"), bad: true }); return; }
    // It stands on the page where Add was pressed, at that place (`at`) — never a page the AI picks (owner, 16 Dec 2026: the AI put
    // "new arrivals" on the Collection page and the owner could not find it). So its `place` is dropped.
    if (r.recipe && typeof r.recipe === "object") delete (r.recipe as { place?: unknown }).place;
    const why = addProblem(drafts, r.recipe);
    if (why === "there") { setMsg({ text: t("That section is already on your page.", "यह हिस्सा पहले से आपके पेज पर है।"), bad: true }); return; }
    // A recipe can only arrange what the card already has: with too little behind it, it would draw nothing.
    if (!fitsContent(r.recipe, content)) { setMsg({ text: t("The AI's section has nothing to show from your details yet — add those details first, or ask in other words.", "AI के हिस्से के लिए आपकी जानकारी में अभी कुछ नहीं है — पहले वह जानकारी जोड़ें, या दूसरे शब्दों में पूछें।"), bad: true }); return; }
    const next = addDraft(drafts, r.recipe, r.row, at);
    if (!next) { setMsg({ text: fullText, bad: true }); return; }
    onDrafts(next); setFresh(r.recipe.id); setNeed("");
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]" data-kit-sections="">
      <p className="mb-2 text-[13px] font-semibold text-ink">{t("More sections", "और हिस्से")} <span className="font-normal text-muted">· {t("made from your own details", "आपकी अपनी जानकारी से बने")}</span></p>
      {offer.length > 0 && (
        <ul className="mb-2 grid gap-1.5">
          {offer.map((it) => (
            <li key={it.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{nameOf(it.name)}</span>
                <span className="block text-[11px] text-muted">{(KIN[it.kin] ?? [it.kin, it.kin])[hi ? 1 : 0]}</span>
              </span>
              <button type="button" disabled={full} onClick={() => add(it)} title={full ? fullText : undefined} className="inline-flex shrink-0 items-center gap-1 rounded-lg grad-brand px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><Plus className="h-3.5 w-3.5" /> {t("Add", "जोड़ें")}</button>
            </li>
          ))}
        </ul>
      )}
      {aiOn && !freshOne && (
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
          <label className="text-[12px] font-semibold text-ink" htmlFor="kit-need"><Sparkles className="mr-1 inline h-3.5 w-3.5" />{t("Ask AI to make one", "AI से नया हिस्सा बनवाएँ")}</label>
          <div className="flex gap-2">
            <input id="kit-need" value={need} onChange={(e) => setNeed(e.target.value)} maxLength={300} disabled={busy} placeholder={t("e.g. brands we stock, our team", "जैसे: हमारे पास कौन-से brand, हमारी टीम")} className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand" />
            <button type="submit" disabled={busy || full} className="shrink-0 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : t("Make", "बनाएँ")}</button>
          </div>
          <p className="text-[11px] text-muted">{t("It arranges what your card already has — it never writes prices, numbers or claims.", "यह आपके card की मौजूदा जानकारी को सजाता है — दाम, नंबर या दावे कभी नहीं लिखता।")}</p>
        </form>
      )}
      {freshOne && (
        <div className="grid gap-2 rounded-xl border border-brand/40 bg-surface2 px-3 py-2.5">
          <p className="text-sm text-ink"><b>{nameOf(freshOne.recipe.name)}</b> — {t(`the AI's new section is ${page} now, ${spot}. Keep it?`, `AI का नया हिस्सा अब ${page} है, ${spot}। रखें?`)}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setFresh(""); setMsg({ text: t("Kept. Save to put it on your website.", "रख लिया। वेबसाइट पर लाने के लिए Save करें।"), bad: false }); }} className="rounded-lg grad-brand px-3 py-1.5 text-xs font-semibold text-white">✓ {t("Keep it", "रखें")}</button>
            <button type="button" onClick={() => { onDrafts(dropDraft(drafts, fresh)); setFresh(""); setMsg(null); }} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-ink">✕ {t("Drop it", "हटाएँ")}</button>
          </div>
        </div>
      )}
      {msg && <p role={msg.bad ? "alert" : "status"} className={`mt-2 rounded-lg border px-3 py-2 text-xs font-semibold ${msg.bad ? "border-danger/40 bg-danger/10 text-danger" : "border-good/40 bg-good/10 text-good"}`}>{msg.text}</p>}
    </section>
  );
}
