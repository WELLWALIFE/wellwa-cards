"use client";
// Renders the card saved in localStorage "vcard-preview" (written by /poster/card/build) with the real
// website renderer. Nothing is sent anywhere; the page follows the preview live when the owner changes it.
import { withoutBlockedStock, withoutSampleBadge } from "@/lib/stock-block";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { SiteView } from "@/components/site-view";
import { CardView, type EditTarget } from "@/components/card-view";
import { PlanProvider, usePlan } from "@/lib/plan";
import { SITE_URL } from "@/lib/site-url";
import type { Card } from "@/lib/types";
import { isShubhoraSellerCard, sellerDrawsPremium, withoutFreeCard, withoutShubhoraLeaks } from "@/lib/shubhora-page";
import { withQuality } from "@/lib/site-quality";
import { activeAdvanced, advancedItemStubs, livePages, withAdvancedPages } from "@/lib/site-advanced";
import { photoSlotTarget, textSlotTarget } from "@/lib/slot-target";
import { slideSlot, slotDef } from "@/lib/site-slots";
import { slotPart } from "@/lib/edit-status";
import { isMainList } from "@/lib/home-parts";
import { placeBannerMove } from "./banner-move";

const KEY = "vcard-preview";
/** The website editor (/poster/website/edit) previews under its own key, passed as ?k=, so it never
 *  collides with a V-Card build in another tab. Only letters, digits and dashes are accepted. */
function storageKey(): string {
  try { const k = new URLSearchParams(window.location.search).get("k") ?? ""; return /^[a-z0-9-]{1,40}$/i.test(k) ? k : KEY; } catch { return KEY; }
}
/** `?shot=1` (scripts/trade-check/look-shots.mjs): a screenshot of the website alone, no upgrade strip over it. */
function isShot(): boolean {
  try { return new URLSearchParams(window.location.search).get("shot") === "1"; } catch { return false; }
}
/** `?lang=hi|en` forces the visitor language the page opens in (the look audit shoots English cards in both). */
function forcedLang(): "hi" | "en" | null {
  try { const l = new URLSearchParams(window.location.search).get("lang"); return l === "hi" || l === "en" ? l : null; } catch { return null; }
}

/** `?page=<slug>` opens a page of the website: a card page ("products", "visit"), "updates", an about / gallery page the advanced site adds,
 *  or an item's own address ("p-kaju-katli"). The QA tooling and the editor's iframe use it; unset = the home page. */
/** `?view=card`: the phone card instead of the website (the edit screens' live window for a card-only change). */
function cardParam(): boolean {
  try { return new URLSearchParams(window.location.search).get("view") === "card"; } catch { return false; }
}

/** Which section a part of the editor changes, by its heading (lib/edit-status.ts has the same parts). */
const PART_RX: Record<string, RegExp> = {
  products: /product|price|menu|treatment|catalog|shop|दाम|सामान/i,
  reviews: /review|testimonial|customers say|tell others|rating|राय|समीक्षा/i,
  about: /about|story|who we are|परिचय|हमारे बारे/i,
  details: /offer|why|promise|choose|what we do|service|आप क्या|क्यों/i,
  where: /visit|find us|locat|address|timing|hours|contact|पता|समय/i,
  photos: /photo|gallery|तस्वीर|फ़ोटो/i,
};
/** `?tap=1`: the edit screens' window — every part carries a small ✏️ Edit that tells the editor which part to open. */
function tapParam(): boolean {
  try { return new URLSearchParams(window.location.search).get("tap") === "1"; } catch { return false; }
}
/** One section's moves, sent by the editor ("preview-bar"): `id` is `sec:<part>` (a whole-page design), `blk:<block id>` (the owner's
 *  own section on a Premium home page) or `hk:<home key>` (the basic website's home). */
type BarItem = { id: string; label?: string; up: boolean; down: boolean; hide: boolean; hidden?: boolean; looks?: boolean; /** A small tag on the bar, in the editor only ("New" on a drafted section, `draft:<n>`). */ tag?: string };
type PreviewBar = { items: Map<string, BarItem>; hidden: BarItem[] };
const tellEdit = (key: string, target: unknown) => { try { window.parent.postMessage({ type: "preview-edit", key, target }, window.location.origin); } catch { /* ignore */ } };

function pageParam(): string | undefined {
  try { const p = new URLSearchParams(window.location.search).get("page") ?? ""; return /^[\w%-]{1,80}$/.test(p) ? decodeURIComponent(p) : undefined; } catch { return undefined; }
}

function readCard(): Card | null {
  try {
    const raw = localStorage.getItem(storageKey());
    const c = raw ? (JSON.parse(raw) as Card) : null;
    return c && Array.isArray(c.pages) && Array.isArray(c.links) ? withQuality(withoutSampleBadge(withoutBlockedStock(c))) : null;
  } catch {
    return null;
  }
}

export function PreviewSite() {
  return <PlanProvider><PreviewInner /></PlanProvider>;
}

// Free plan: the website is a preview only (visitors get the card) — say so, with the upgrade link.
// Growth / Pro (or a card plan set by admin): the website as visitors will see it.
// Shown only under the website editor's own key: the build preview (the default key) is a 390 px frame showing the
// three looks, and the bar ate a third of it (owner's call, 5 Oct 2026). One 40 px line fixed at the BOTTOM, above
// the phone's sticky action bar like ShubhoraBar's `aboveBar` (docs/premium-look.md §4.10) — never over the hero.
function UpgradeBar({ aboveBar }: { aboveBar: boolean }) {
  const { plan, loading } = usePlan();
  if (loading || plan !== "free") return null;
  return (
    <>
      <div aria-hidden style={{ height: 40 }} />
      <div className={`fixed inset-x-0 z-50 flex items-center justify-center gap-3 bg-[#12144a] px-4 text-[13px] text-white ${aboveBar ? "bottom-[calc(52px+env(safe-area-inset-bottom))] md:bottom-0" : "bottom-0"}`} style={{ height: 40 }}>
        <span className="truncate"><b>Preview only</b> — Free plan: visitors see your card, not this website.</span>
        <a href="/poster/plan" target="_top" className="shrink-0 font-semibold underline underline-offset-2">Upgrade</a>
      </div>
    </>
  );
}

function PreviewInner() {
  const { plan, loading } = usePlan();
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [qr, setQr] = useState("");

  const [editor, setEditor] = useState(false);
  const [shot, setShot] = useState(false);
  const [lang, setLang] = useState<"hi" | "en" | null>(null);
  const [startPage, setStartPage] = useState<string | undefined>(undefined);
  const [asCard, setAsCard] = useState(false);
  const [tap, setTap] = useState(false);
  // The advanced website is several pages: the About and Gallery pages it adds, and a hidden page per item so every item opens
  // in place (the public route does the same, src/app/c/[username]/render.tsx). A basic card is passed through as it is.
  const shown = useMemo(() => {
    if (!card) return card;
    const seller = isShubhoraSellerCard(card);
    // The same rule as the public page (src/app/c/[username]/render.tsx): what the preview shows is what goes live.
    // A partner's Shubhora site is redrawn when it goes live (the company's banners, headline and home order — lib/shubhora-page.ts
    // withoutFreeCard). The editor's preview skipped that, so the partner saw his old home here and another on his domain
    // (owner, 24 Nov 2026: "main website par home alag hai aur edit me kuch aur — same hona chahiye").
    const drawn = withoutFreeCard(seller ? card : withoutShubhoraLeaks(card), seller);
    const base = seller && drawn.site?.advanced && !sellerDrawsPremium(drawn.site) ? { ...drawn, site: { ...drawn.site, advancedOn: false } } : drawn;
    if (!activeAdvanced(base.site, base.username)) return base;
    const withPages = withAdvancedPages(base);
    return { ...withPages, pages: [...withPages.pages, ...advancedItemStubs(withPages)] };
  }, [card]);
  useEffect(() => {
    const key = storageKey();
    setEditor(key !== KEY);
    setShot(isShot());
    const l = forcedLang();
    setLang(l);
    setStartPage(pageParam());
    setAsCard(cardParam());
    setTap(tapParam());
    // useCardLang (card-view.tsx) opens in the language it last saved: the forced one is written there first, so
    // the renderer's very first paint is already in it.
    if (l) { try { localStorage.setItem("ne-card-lang", l); } catch { /* ignore */ } }
    setCard(readCard());
    QRCode.toDataURL(SITE_URL, { width: 320, margin: 1 }).then(setQr).catch(() => setQr(""));
    const onStorage = (e: StorageEvent) => { if (e.key === key) setCard(readCard()); };
    // The editor sits in the parent window and posts after every change as well (storage events can lag).
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data === `preview:${key}`) { setCard(readCard()); return; }
      // The editor asks to show the part just changed (owner, 24 Oct 2026: "jo change hua wo hi portion apne aap window me dikhe"):
      // after the new paint, find it (the top, or a heading / line with that text), tell the editor where it is and mark it for a moment.
      const d = e.data as { type?: string; key?: string; top?: boolean; text?: string; body?: boolean; part?: string; quiet?: boolean; /** A Premium section by its key (about, services…): the row tapped in "Order of your home page". */ sec?: string; /** Other words to look for when the heading is not on the page. */ alt?: string[]; /** The owner's section by its id (flow.tsx data-blk): the surest. */ blk?: string; /** A whole-page design's section by its own name (data-wsec). */ wsec?: string } | null;
      // The editor asks for one of the sliding banners (the one whose words are being placed): hero-slides.tsx shows it and stays on it.
      if (d && d.key === key && (d.type as string) === "preview-slide") { window.dispatchEvent(new CustomEvent("adv-slide", { detail: Number((d as { i?: number }).i) || 0 })); return; }
      if (!d || d.type !== "preview-focus" || d.key !== key) return;
      setTimeout(() => {
        let el: HTMLElement | null = null;
        const want = (d.text ?? "").trim().toLowerCase();
        if (!d.top && d.wsec && /^[\w-]{1,64}$/.test(d.wsec)) { const w = document.querySelector<HTMLElement>(`[data-wsec="${d.wsec}"]`); el = w?.querySelector<HTMLElement>("section") ?? (w?.firstElementChild as HTMLElement | null) ?? null; }
        if (!el && !d.top && d.blk && /^[\w-]{1,64}$/.test(d.blk)) { const w = document.querySelector<HTMLElement>(`[data-blk="${d.blk}"]`); el = (w?.firstElementChild as HTMLElement | null) ?? null; }
        if (!el && !d.top && d.sec && /^[a-z]{2,12}$/.test(d.sec)) el = document.querySelector<HTMLElement>(`[data-sec="${d.sec}"]`);
        if (!el && !d.top && want) {
          const all = Array.from(document.querySelectorAll<HTMLElement>("h1,h2,h3,h4,b,strong,dt,dd,p,span"));
          el = all.find((x) => /^H[1-4]$/.test(x.tagName) && (x.textContent ?? "").trim().toLowerCase().includes(want))
            ?? all.find((x) => (x.textContent ?? "").trim().toLowerCase() === want)
            // The line that holds it (an address shown with its city): the shortest element whose text contains it.
            ?? all.filter((x) => (x.textContent ?? "").toLowerCase().includes(want)).sort((a, b) => (a.textContent ?? "").length - (b.textContent ?? "").length)[0] ?? null;
          el = (el?.closest("section") as HTMLElement | null) ?? el;
        }
        if (!el && !d.top && Array.isArray(d.alt)) {
          const all = Array.from(document.querySelectorAll<HTMLElement>("h1,h2,h3,h4,b,strong,dt,dd,p,span,summary,button"));
          for (const raw of d.alt) {
            const w = String(raw ?? "").trim().toLowerCase(); if (w.length < 3) continue;
            const hit = all.filter((x) => (x.textContent ?? "").toLowerCase().includes(w)).sort((a, b) => (a.textContent ?? "").length - (b.textContent ?? "").length)[0];
            if (hit) { el = (hit.closest("section") as HTMLElement | null) ?? hit; break; }
          }
        }
        // A part of the editor opened, or its words were not found (owner, 26 Oct 2026: "niche edit karne par screen me wahi space dikhe"): the section it changes.
        if (!el && d.part && !d.top) {
          const rx = PART_RX[d.part];
          if (rx) {
            const heads = Array.from(document.querySelectorAll<HTMLElement>("h1,h2,h3,.look-title"));
            const h = heads.find((x) => rx.test((x.textContent ?? "").trim()));
            el = (h?.closest("section") as HTMLElement | null) ?? h ?? null;
          } else if (d.part === "links" || d.part === "you" && !document.querySelector("[data-look]")) el = document.querySelector<HTMLElement>("footer");
        }
        // The look picker: a look is mostly the header's edge, the fonts and the boxes, so show the end of the header with the first boxes under it.
        if (d.body) { el = null; const first = document.querySelector<HTMLElement>(".look-sec"); if (first) { const y0 = Math.max(0, first.getBoundingClientRect().top + window.scrollY - 230); try { window.scrollTo({ top: y0, behavior: "smooth" }); } catch { window.scrollTo(0, y0); } return; } }
        const y = el ? Math.max(0, el.getBoundingClientRect().top + window.scrollY - 12) : 0;
        // The editor's window is one screen of this page: the page itself scrolls to the part.
        try { window.scrollTo({ top: y, behavior: "smooth" }); } catch { window.scrollTo(0, y); }
        // A re-render of the page right after (a new copy of the card, a page change) can put it back on top: go again, once,
        // to wherever the part is by then (live check 26 Oct 2026: the window stayed on the header).
        if (el) setTimeout(() => {
          const y2 = Math.max(0, el!.getBoundingClientRect().top + window.scrollY - 12);
          if (el!.isConnected && Math.abs(window.scrollY - y2) > 40) window.scrollTo(0, y2);
        }, 900);
        if (el && !d.quiet) { const o = el.style.outline, off = el.style.outlineOffset; el.style.outline = "4px solid #ffb400"; el.style.outlineOffset = "-4px"; setTimeout(() => { el!.style.outline = o; el!.style.outlineOffset = off; }, 1400); }
      }, 260);
    };
    window.addEventListener("storage", onStorage); window.addEventListener("message", onMessage);
    // The page's own height, told to the screen that frames it (the advanced-website page sizes its frame to it: no blank space under
    // the footer, no second scrollbar inside). Posted whenever the page grows or shrinks.
    let lastH = 0;
    const tell = () => { const h = document.documentElement.scrollHeight; if (h !== lastH && window.parent !== window) { lastH = h; try { window.parent.postMessage({ type: "preview-height", key, h }, window.location.origin); } catch { /* ignore */ } } };
    const ro = "ResizeObserver" in window ? new ResizeObserver(tell) : null;
    ro?.observe(document.documentElement); if (document.body) ro?.observe(document.body);
    const tick = setInterval(tell, 1500);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("message", onMessage); ro?.disconnect(); clearInterval(tick); };
  }, []);

  // What each section may do from the page (Phase 4 round 1, docs/on-page-editor.md): the editor sends it — which sections can move
  // up / down, be hidden, and which are hidden now — and the page draws the bar from it. Asked for once the page is up.
  const [bar, setBar] = useState<PreviewBar | null>(null);
  useEffect(() => {
    if (!tap || asCard) return;
    const key = storageKey();
    const on = (e: MessageEvent) => {
      const d = e.data as { type?: string; key?: string; items?: BarItem[] } | null;
      if (e.origin !== window.location.origin || d?.type !== "preview-bar" || d.key !== key || !Array.isArray(d.items)) return;
      setBar({ items: new Map(d.items.filter((x) => !x.hidden).map((x) => [x.id, x])), hidden: d.items.filter((x) => x.hidden) });
    };
    window.addEventListener("message", on);
    try { window.parent.postMessage({ type: "preview-bar-ask", key }, window.location.origin); } catch { /* ignore */ }
    return () => window.removeEventListener("message", on);
  }, [tap, asCard]);

  // Round 2 (docs/on-page-editor.md): a tap on the owner's own words in the edit window types them in place. The slot the words sit in
  // (data-slot) finds their card field (lib/slot-target.ts); the shop's data and design words are not typed here (✏️ opens those).
  // Enter (or a tap elsewhere) keeps the words and tells the editor, Esc puts the old ones back; the editor writes them into the card.
  useEffect(() => {
    if (!tap || asCard || !card) return;
    const key = storageKey();
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-slot]");
      if (!el || el.isContentEditable || el.closest("[data-pv-chip], #pv-hidden, [data-ui]")) return;
      // Inside one of the owner's sliding banners the words are that banner's own (data-slide = its place in the owner's list).
      const name = slideSlot(el.dataset.slot ?? "", Number(el.closest<HTMLElement>("[data-slide]")?.dataset.slide) || 0);
      const blockId = el.closest<HTMLElement>("[data-blk]")?.dataset.blk ?? el.closest<HTMLElement>("[data-hk]")?.dataset.hk;
      const page = pageParam() ?? "";
      // The language on show: a drafted section's own words (draft.<n>.title) are kept per language, the editor writes the one typed.
      const lang = el.closest<HTMLElement>("[lang]")?.lang === "hi" ? "hi" : "en";
      // A photo kept in a place of its own: the editor opens the phone's photos / camera and puts the new one there.
      if (photoSlotTarget(card, name, page || undefined, blockId)) {
        e.preventDefault(); e.stopPropagation();
        try { window.parent.postMessage({ type: "preview-photo", key, slot: name, page, blockId }, window.location.origin); } catch { /* ignore */ }
        return;
      }
      const target = textSlotTarget(card, name, page || undefined, blockId, { hi: lang === "hi" });
      if (!target) {
        // Words the page does not keep as the owner's own (a price, a phone number, a review, a button): the tap opens the form that
        // holds them, the same one in every design (lib/edit-status.ts slotPart) — a tap on words is never dead (owner, 15 Dec 2026:
        // "edit me kaafi galtiyan hain"; 27 Dec 2026: "एडिट का ऑप्शन सभी का सिमिलर रहना चाहिए"). A menu line still opens its page.
        if (!slotDef(name) || !slotPart(name)) return;
        e.preventDefault(); e.stopPropagation();
        const sec = el.closest<HTMLElement>("[data-sec]")?.dataset.sec, wsec = el.closest<HTMLElement>("[data-wsec]")?.dataset.wsec;
        // A button in the list of products (Order, Ask, Book): its words and what it does are set with the products, in every design.
        const onItem = !!wsec && isMainList(wsec) && /^(?:contact\.(?:whatsapp|phone)|cta\.action|book\.action)$/.test(name);
        tellEdit(key, { kind: "slot", slot: onItem ? "item.1.button" : name, text: el.innerText.trim().slice(0, 80), ...(blockId ? { blockId } : {}), ...(sec ? { sec } : {}), ...(wsec ? { wsec } : {}) });
        return;
      }
      e.preventDefault(); e.stopPropagation();
      const shown = el.innerText;
      // The words as stored (not a translation or a fallback line the website wrote) when there are some.
      if (target.value.trim() && target.value.trim() !== shown.trim()) el.innerText = target.value;
      const start = el.innerText;
      const max = slotDef(name)?.max;
      const multi = (max ?? 0) > 300;
      el.contentEditable = "true"; el.spellcheck = true;
      const o = el.style.outline, off = el.style.outlineOffset;
      el.style.outline = "4px solid #ffb400"; el.style.outlineOffset = "4px";
      el.focus();
      try { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r); } catch { /* ignore */ }
      // 🪄 beside the line while it is open (round 3): the editor asks the AI for three versions of this line only.
      const wand = document.createElement("button");
      wand.type = "button"; wand.textContent = "✨ AI"; wand.setAttribute("data-ui", ""); wand.title = "AI versions of this line / AI से बदलें";
      const r0 = el.getBoundingClientRect();
      wand.style.cssText = `position:absolute;z-index:90;left:${Math.max(8, r0.right + window.scrollX - 150)}px;top:${Math.max(8, r0.top + window.scrollY - 62)}px;font:600 26px/1 system-ui,sans-serif;padding:12px 20px;border-radius:999px;border:0;background:#6d28d9;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.25);cursor:pointer`;
      // Pressed before the line loses focus: the line closes unchanged and the editor opens the AI for it.
      wand.onmousedown = (ev) => { ev.preventDefault(); ev.stopPropagation(); finish(false); try { window.parent.postMessage({ type: "preview-ai", key, slot: name, page, blockId, lang, text: target.value || shown }, window.location.origin); } catch { /* ignore */ } };
      document.body.appendChild(wand);
      const finish = (keep: boolean) => {
        wand.remove();
        el.removeEventListener("blur", onBlur); el.removeEventListener("keydown", onKey);
        el.contentEditable = "false"; el.style.outline = o; el.style.outlineOffset = off;
        const text = el.innerText.trim();
        // Words too long, or emptied where something must stand, are kept as the card keeps them; when that is what was there already,
        // nothing has changed and the page shows the old words again.
        const next = textSlotTarget(target.write(card, text), name, page || undefined, blockId, { hi: lang === "hi" })?.value ?? "";
        if (keep && text !== start.trim() && next !== target.value) { try { window.parent.postMessage({ type: "preview-text", key, slot: name, page, blockId, lang, text }, window.location.origin); } catch { /* ignore */ } }
        else el.innerText = shown;
      };
      const onBlur = () => finish(true);
      const onKey = (k: KeyboardEvent) => {
        if (k.key === "Escape") { k.preventDefault(); finish(false); }
        // Enter keeps the words; in a long text (About) Shift+Enter starts a new line.
        else if (k.key === "Enter" && !(multi && k.shiftKey)) { k.preventDefault(); el.blur(); }
        else if (max && k.key.length === 1 && Array.from(el.innerText).length >= max && !window.getSelection()?.toString()) k.preventDefault();
      };
      el.addEventListener("blur", onBlur); el.addEventListener("keydown", onKey);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [tap, asCard, card]);

  // The website in the edit window: on each section a bar — ✏️ Edit, ⬆️ ⬇️ to move it, 👁️ to hide it (owner, 30 Nov 2026: "jahan
  // edit karna hai wahin edit ka button, upar le jana, neeche le jana") — sized for the scaled-down window. ✏️ names the section (by its
  // id, its part or its heading) and the editor opens it; the other three go to the editor, which changes the order / hidden list it
  // keeps (the same as its own list, so Undo, Draft and Save work as always).
  useEffect(() => {
    if (!tap || asCard || !card) return;
    const key = storageKey();
    // The bar is drawn at its on-screen size and scaled back up by how much the editor shrinks this window (owner, 1 Dec 2026: "edit
    // wali black patti me icon clear nahi hai" — in the Computer view the window is drawn at about half size, and the thin ‹ › and the
    // small emoji could not be read). `--pv-k` = 1 / the window's scale; plain bold arrows and words instead of thin glyphs.
    const btn = "font:700 15px/1 system-ui,sans-serif;height:40px;padding:0 13px;border:0;background:transparent;color:#fff;cursor:pointer;min-width:42px;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap";
    const fit = () => {
      let k = 1;
      try { const f = window.frameElement as HTMLElement | null; const w = f?.getBoundingClientRect().width ?? 0; if (f && w > 0 && f.offsetWidth > 0) k = f.offsetWidth / w; } catch { /* another origin: drawn as it is */ }
      document.documentElement.style.setProperty("--pv-k", String(Math.min(3, Math.max(1, Math.round(k * 100) / 100))));
    };
    fit();
    const fitTimer = window.setInterval(fit, 1500);
    // Small, and only on the section the pointer is over (final review, 24 Nov 2026): the website stays in view. Always shown on touch.
    if (!document.getElementById("pv-chip-css")) {
      const st = document.createElement("style"); st.id = "pv-chip-css";
      st.textContent = "[data-pv-chip]{opacity:0;transition:opacity .15s}section:hover>[data-pv-chip],header:hover>[data-pv-chip],footer:hover>[data-pv-chip],[data-pv-chip]:focus-within{opacity:1}@media (hover:none){[data-pv-chip]{opacity:1}}[data-pv-chip] button:disabled{opacity:.35;cursor:default}[data-pv-chip] button+button,[data-pv-chip] span+button{border-left:1px solid rgba(255,255,255,.3)}[data-pv-chip] button:not(:disabled):hover{background:rgba(255,255,255,.16)}[data-pv-bar]{transform:scale(var(--pv-k,1));transform-origin:top right}[data-pv-add]{transform:translateX(-50%) scale(var(--pv-k,1));transform-origin:center}";
      document.head.appendChild(st);
    }
    const act = (id: string, a: "up" | "down" | "hide" | "show" | "look+" | "look-") => { try { window.parent.postMessage({ type: "preview-act", key, id, act: a }, window.location.origin); } catch { /* ignore */ } };
    let drawnSig = "";
    // The website's own header (the strip with the logo and the pages), not a page top that happens to be a <header>.
    const siteHead = (el: HTMLElement) => el.tagName === "HEADER" && !!el.querySelector('nav, [data-slot^="header."]');
    const add = () => {
      const secs = Array.from(document.querySelectorAll<HTMLElement>("section, header, footer")).filter((el) => !el.parentElement?.closest("section") && el.offsetHeight > 120);
      secs.forEach((el, i) => {
        if (el.querySelector(":scope > [data-pv-bar]") || (el.tagName !== "HEADER" && el.querySelector(":scope > [data-pv-chip]"))) return;
        el.querySelector(":scope > [data-pv-head]")?.remove();   // a header grown tall (its menu open) takes the full bar in place of its small button
        if (getComputedStyle(el).position === "static") el.style.position = "relative";
        const isTop = el.tagName === "HEADER" || el.id === "adv-hero" || el.dataset.sec === "hero" || (i === 0 && !!el.querySelector("h1"));
        // The owner's own section (flow.tsx): opened by its id, whatever its heading says.
        const blk = el.parentElement?.closest<HTMLElement>("[data-blk]")?.dataset.blk ?? "";
        // `sec`: which part of a Premium home page this is (data-sec) — the editor opens that part's own sheet (layout, words, photo).
        const sec = el.tagName === "FOOTER" ? "footer" : isTop ? "hero" : el.dataset.sec ?? "";
        // The basic website's home sections carry their key (site-view.tsx data-hk).
        const hk = el.closest<HTMLElement>("[data-hk]")?.dataset.hk ?? "";
        // A whole-page design's section: its own name (the bridal store wraps each in data-wsec; the Showroom's carry data-sec).
        const wsec = el.closest<HTMLElement>("[data-wsec]")?.dataset.wsec ?? el.dataset.sec ?? "";
        // A drafted section (Phase 7, site-adv/draft.tsx: data-draft, id adv-draft-<n>): its own row `draft:<n>` — ↑ ↓ among the drafted
        // sections, 👁 takes it off the page, a "New" tag. Never ✏️ (it has no sheet) and never 🎨 (it has no other looks).
        const draftN = el.dataset.draft ? /^adv-draft-(\d+)$/.exec(el.id)?.[1] ?? "0" : "";
        const item = draftN ? bar?.items.get(`draft:${draftN}`) : bar?.items.get(`blk:${blk}`) ?? bar?.items.get(`hk:${hk}`) ?? bar?.items.get(`sec:${wsec}`);
        if (draftN && !item) return;
        const box = document.createElement("div");
        box.dataset.pvChip = "1"; box.setAttribute("role", "toolbar"); box.setAttribute("aria-label", "Section");
        box.dataset.pvBar = "1";
        box.style.cssText = "position:absolute;top:18px;right:18px;z-index:60;display:flex;align-items:center;border-radius:12px;background:#12144a;box-shadow:0 6px 18px rgba(0,0,0,.3);overflow:hidden";
        const mk = (label: string, title: string, on: (() => void) | null) => {
          const b = document.createElement("button");
          b.type = "button"; b.textContent = label; b.title = title; b.setAttribute("aria-label", title); b.style.cssText = btn;
          if (!on) b.disabled = true; else b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); on(); };
          box.appendChild(b);
        };
        if (draftN) { const tag = document.createElement("span"); tag.textContent = item?.tag || "New"; tag.title = item?.label ?? ""; tag.style.cssText = "align-self:center;margin:0 6px 0 10px;padding:4px 9px;border-radius:999px;background:#ffb400;color:#12144a;font:700 13px/1 system-ui,sans-serif;white-space:nowrap"; box.appendChild(tag); }
        else mk("✏️ Edit", "Edit this section", () => {
          const head = el.querySelector("h2, h3")?.textContent?.trim() ?? "";
          // A whole-page design's section by its own name (data-wsec: "campus-timings", "talk"): two of them can carry the same data-sec
          // ("Batch timings" and "Visit" are both "visit"), so the editor could not tell which one was tapped (owner, 14 Dec 2026).
          const ws = el.closest<HTMLElement>("[data-wsec]")?.dataset.wsec ?? "";
          tellEdit(key, { ...(el.tagName === "FOOTER" ? { kind: "footer" } : siteHead(el) ? { kind: "header" } : isTop ? { kind: "hero" } : blk ? { kind: "block", blockId: blk } : { kind: "text", text: head }), ...(sec ? { sec } : {}), ...(ws && !isTop && el.tagName !== "FOOTER" ? { wsec: ws } : {}) });
        });
        if (item) {
          mk("▲", "Move up / ऊपर", item.up ? () => act(item.id, "up") : null);
          mk("▼", "Move down / नीचे", item.down ? () => act(item.id, "down") : null);
          if (item.hide) mk("👁 Hide", "Hide / छिपाएँ", () => act(item.id, "hide"));
        }
        // Round 4: ‹ 🎨 › — the previous / next look of this part, drawn at once (Undo brings the old one back).
        const part = el.tagName === "HEADER" ? "header" : el.dataset.sec ?? "";
        // A whole-page design's part is named by the section's own key (data-wsec: "menu", "care-treat" — lib/design-parts.ts); the
        // Showroom's models carry data-sec "services" and the part "models".
        const look = part ? bar?.items.get(`part:${part}`) ?? (wsec && wsec !== part ? bar?.items.get(`part:${wsec}`) : undefined) ?? (part === "services" ? bar?.items.get("part:models") : undefined) : undefined;
        if (look?.looks) {
          mk("◀", "Previous look / पिछला रूप", () => act(look.id, "look-"));
          const tag = document.createElement("span");
          tag.textContent = "🎨 Look"; tag.style.cssText = "font:700 14px/1 system-ui,sans-serif;color:#fff;padding:0 4px;white-space:nowrap;border-left:1px solid rgba(255,255,255,.3);height:40px;display:inline-flex;align-items:center;padding:0 10px";
          box.appendChild(tag);
          mk("▶", "Next look / अगला रूप", () => act(look.id, "look+"));
        }
        el.appendChild(box);
        // Round 5: ➕ under a home section — "add a section here" (the editor's own Add section opens).
        if (!el.querySelector(":scope > [data-pv-add]") && el.tagName !== "HEADER" && el.tagName !== "FOOTER" && !pageParam()) {
          const plus = document.createElement("button");
          plus.type = "button"; plus.dataset.pvAdd = "1"; plus.dataset.pvChip = "1"; plus.textContent = "➕"; plus.title = "Add a section here / यहाँ नया हिस्सा";
          plus.textContent = "+"; plus.style.cssText = "position:absolute;left:50%;bottom:-18px;z-index:61;font:700 24px/1 system-ui,sans-serif;width:36px;height:36px;border-radius:999px;border:2px solid #fff;background:#12144a;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.25);cursor:pointer;display:grid;place-items:center;padding:0";
          // A tap opens the list right here, at the + (owner, 16 Dec 2026: "wahin se dekh ke insaan apna plus kar paye"): what to add;
          // a pick adds that section after this one and opens it in the editor. "More…" = the editor's full list.
          plus.onclick = (e) => {
            e.preventDefault(); e.stopPropagation();
            const old = document.getElementById("pv-add-menu");
            const mine = old?.dataset.for === String(i);
            old?.remove();
            if (mine) return;
            // (a section of the Home list by its own name in that list, else the page's own section, else the design's)
            const after = el.closest<HTMLElement>("[data-wsec]")?.dataset.wsec || blk || hk || el.dataset.sec || "";
            const send = (kind?: string) => { try { window.parent.postMessage({ type: "preview-add", key, after, ...(kind ? { kind } : {}) }, window.location.origin); } catch { /* ignore */ } };
            // The holder is placed in the page's own pixels; the list inside is enlarged like the other chips (zoom would also move a placed box).
            const hold = document.createElement("div");
            hold.id = "pv-add-menu"; hold.dataset.for = String(i); hold.dataset.ui = "1";
            const m = document.createElement("div"); m.setAttribute("role", "menu");
            const r = plus.getBoundingClientRect();
            const k = Number(getComputedStyle(document.documentElement).getPropertyValue("--pv-k")) || 1;
            const below = window.innerHeight - r.bottom > 350 * k || r.top < 350 * k;
            hold.style.cssText = `position:absolute;z-index:2147483000;left:${Math.round(Math.min(Math.max(r.left + r.width / 2, 160 * k), window.innerWidth - 160 * k) + window.scrollX)}px;top:${Math.round((below ? r.bottom + 8 : r.top - 8) + window.scrollY)}px;transform:translate(-50%,${below ? "0" : "-100%"})`;
            hold.appendChild(m);
            m.style.cssText = `zoom:var(--pv-k,1);width:300px;background:#fff;color:#12144a;border-radius:16px;box-shadow:0 18px 48px rgba(2,6,23,.35),0 0 0 2px #12144a;padding:10px;font:600 14px/1.2 system-ui,sans-serif;text-align:left`;
            const h = document.createElement("div");
            h.textContent = "What do you want to add here? · यहाँ क्या जोड़ना है?"; h.style.cssText = "font:700 13.5px/1.3 system-ui,sans-serif;padding:4px 6px 8px;color:#12144a";
            m.appendChild(h);
            const grid = document.createElement("div"); grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:6px";
            ([["about", "📝", "Text"], ["highlights", "✅", "Key points"], ["services", "🧰", "Services"], ["product", "📦", "Products"], ["gallery", "🖼️", "Gallery"], ["image", "📷", "Photos"], ["video", "🎬", "Video"], ["testimonials", "⭐", "Reviews"], ["faq", "❓", "Questions"], ["offer", "🏷️", "Offer"], ["contact", "📞", "Contact"], ["form", "🧾", "Form"]] as const).forEach(([kind, ic, label]) => {
              const b = document.createElement("button");
              b.type = "button"; b.setAttribute("role", "menuitem"); b.textContent = `${ic}  ${label}`;
              b.style.cssText = "font:600 14px/1 system-ui,sans-serif;height:42px;padding:0 10px;border:1.5px solid #d9def0;border-radius:10px;background:#f5f7ff;color:#12144a;cursor:pointer;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
              b.onmouseenter = () => { b.style.background = "#e8edff"; b.style.borderColor = "#2f5bf5"; }; b.onmouseleave = () => { b.style.background = "#f5f7ff"; b.style.borderColor = "#d9def0"; };
              b.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); hold.remove(); send(kind); };
              grid.appendChild(b);
            });
            m.appendChild(grid);
            const more = document.createElement("button");
            more.type = "button"; more.textContent = "More… (all sections, or ask AI) →";
            more.style.cssText = "margin-top:8px;width:100%;height:38px;border:0;border-radius:10px;background:#12144a;color:#fff;font:600 13.5px/1 system-ui,sans-serif;cursor:pointer";
            more.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); hold.remove(); send(); };
            m.appendChild(more);
            document.body.appendChild(hold);
            const shut = (ev: Event) => { if (!hold.contains(ev.target as Node)) { hold.remove(); document.removeEventListener("pointerdown", shut, true); } };
            setTimeout(() => document.addEventListener("pointerdown", shut, true), 0);
          };
          el.appendChild(plus);
        }
      });
      // The header is too short for the bar above (120px rule), so it carries one small button of its own, hung just under it: a tap
      // opens the editor's Header panel — design, logo, menu, dropdowns, button, all in one place (owner, 15 Dec 2026).
      document.querySelectorAll<HTMLElement>("header").forEach((el) => {
        if (!el.offsetHeight || el.offsetHeight > 120 || el.parentElement?.closest("section") || !siteHead(el) || el.querySelector(":scope > [data-pv-chip]")) return;
        if (getComputedStyle(el).position === "static") el.style.position = "relative";
        const b = document.createElement("button");
        b.type = "button"; b.dataset.pvChip = "1"; b.dataset.pvHead = "1"; b.textContent = "✏️ Header & menu"; b.title = "Edit the header and menu / Header और menu बदलें"; b.setAttribute("aria-label", b.title);
        b.style.cssText = `${btn};position:absolute;left:12px;top:calc(100% + 6px);z-index:60;height:34px;font-size:13px;border-radius:10px;background:#12144a;box-shadow:0 6px 18px rgba(0,0,0,.3)`;
        b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); tellEdit(key, { kind: "header" }); };
        el.appendChild(b);
      });
      // Round 5: the website's pages in a strip at the foot of the window — a tap shows that page here (the editor follows).
      if (!document.getElementById("pv-pages") && card) {
        const pages = card.pages.filter((p) => !p.hidden);
        if (pages.length > 1) {
          const cur = pageParam() ?? "";
          const strip = document.createElement("nav");
          strip.id = "pv-pages"; strip.setAttribute("data-ui", ""); strip.setAttribute("aria-label", "Pages");
          strip.style.cssText = "position:sticky;bottom:0;z-index:70;display:flex;gap:12px;overflow-x:auto;padding:14px 18px;background:rgba(18,20,74,.94);font:600 24px/1 system-ui,sans-serif";
          // Only a page with something on it (and not hidden in the Header panel) is on the website and its menu (site-advanced.ts
          // livePages). The others stay in the strip, marked, and a tap opens what fills them — the strip listed an empty page like any
          // other, so the owner looked for it in the menu (owner, 21 Dec 2026, astroauragurukul.com: "Testimonials ka page add kiya tha, but
          // it not show on header menu").
          const live = new Set(livePages(card).map((p) => p.slug));
          const off = new Set(card.site?.hidden ?? []);
          for (const p of pages) {
            const on = (cur || "home") === p.slug || (!cur && p === pages[0]);
            const b = document.createElement("button");
            const state = live.has(p.slug) ? "" : off.has(p.slug) ? "hidden" : "empty";
            b.type = "button"; b.textContent = state ? `${p.label || p.slug} · ${state === "hidden" ? "hidden" : "empty"}` : p.label || p.slug;
            if (state) b.title = state === "hidden"
              ? "Hidden: not on the website or its menu. Tap to open Header & menu, where its eye shows it again / यह page छिपा है, website और menu में नहीं है। Header & menu में आँख वाला बटन इसे दोबारा दिखाता है"
              : "Empty: not on the website or its menu until something is written on it. Tap to add it / यह page खाली है, इसलिए website और menu में नहीं है। कुछ लिखने के लिए दबाएँ";
            b.style.cssText = `flex:none;padding:12px 20px;border-radius:999px;border:0;cursor:pointer;${state ? "background:transparent;color:rgba(255,255,255,.7);outline:2px dashed rgba(255,255,255,.45);outline-offset:-2px" : on ? "background:#fff;color:#12144a" : "background:rgba(255,255,255,.14);color:#fff"}`;
            b.onclick = (e) => { e.preventDefault(); try { window.parent.postMessage({ type: "preview-page", key, slug: p === pages[0] ? "" : p.slug, ...(state ? { state } : {}) }, window.location.origin); } catch { /* ignore */ } };
            strip.appendChild(b);
          }
          document.body.appendChild(strip);
        }
      }
      // Which sections of the Home list have something to show in this design (the questions with no question written draw nothing): the
      // editor's list marks the others "nothing to show yet" instead of leaving the owner looking for them on the page.
      const seen = Array.from(document.querySelectorAll<HTMLElement>("[data-wsec]")).filter((w) => { const r = document.createRange(); r.selectNodeContents(w); return r.getBoundingClientRect().height > 4; }).map((w) => w.dataset.wsec ?? "");
      if (!pageParam() && seen.length && seen.join("|") !== drawnSig) { drawnSig = seen.join("|"); try { window.parent.postMessage({ type: "preview-drawn", key, list: seen }, window.location.origin); } catch { /* ignore */ } }
      // Hidden sections are not on the page: one strip at the top names them, each with "Show" (they stay stored).
      const strip = document.getElementById("pv-hidden");
      const hidden = bar?.hidden ?? [];
      if (!hidden.length) { strip?.remove(); return; }
      if (strip && strip.dataset.sig === hidden.map((h) => h.id).join("|")) return;
      strip?.remove();
      const s = document.createElement("div");
      s.id = "pv-hidden"; s.dataset.sig = hidden.map((h) => h.id).join("|"); s.setAttribute("data-ui", "");
      s.style.cssText = "position:sticky;top:0;z-index:70;display:flex;flex-wrap:wrap;gap:14px;align-items:center;padding:16px 22px;background:#eef0f6;border-bottom:2px dashed #9aa3c0;font:600 24px/1.3 system-ui,sans-serif;color:#3b4366";
      const lead = document.createElement("span"); lead.textContent = "Hidden · छिपे हुए:"; s.appendChild(lead);
      for (const h of hidden) {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = `${h.label || "Section"} · Show / दिखाएँ`; b.style.cssText = "font:600 24px/1 system-ui,sans-serif;padding:10px 18px;border-radius:999px;border:2px solid #12144a;background:#fff;color:#12144a;cursor:pointer";
        b.onclick = (e) => { e.preventDefault(); act(h.id, "show"); };
        s.appendChild(b);
      }
      document.body.prepend(s);
    };
    add();
    const moveTimer = window.setInterval(() => placeBannerMove(key), 700);
    const t = setTimeout(add, 400);
    const mo = new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(add, 300); });
    let tm = setTimeout(() => undefined, 0);
    mo.observe(document.body, { childList: true, subtree: true });
    // The bars stay through a re-render (they went for a moment after every change, owner's live check 25 Oct 2026); a new `bar` (the
    // order changed, a section hidden) redraws them with the new state.
    return () => { clearInterval(fitTimer); clearInterval(moveTimer); clearTimeout(t); clearTimeout(tm); mo.disconnect(); document.querySelectorAll("[data-pv-chip]").forEach((x) => x.remove()); document.getElementById("pv-hidden")?.remove(); document.getElementById("pv-pages")?.remove(); document.getElementById("pv-move")?.remove(); document.getElementById("pv-move-grid")?.remove(); };
  }, [tap, asCard, card, bar]);

  if (card === undefined) return null;
  if (!card) return <div className="flex-1 grid min-h-screen place-items-center text-center text-muted">Nothing to preview</div>;
  // The key re-mounts the renderer when a new card arrives, so its page and language state start fresh.
  // The editor's preview re-renders in place (the key would reset the page and scroll on every keystroke).
  const links = shown!.links.filter((l) => l.value.trim());
  const hasBar = links.some((l) => l.type === "phone" || l.type === "whatsapp" || l.type === "location");
  if (asCard) return <CardView card={shown!} qr={qr} {...(tap ? { onEdit: (t: EditTarget) => tellEdit(storageKey(), t), editLabel: "Edit" } : {})} />;
  return (
    <>
      <SiteView key={editor ? "editor" : `${card.id}-${card.username}`} card={shown!} qr={qr} free={loading || plan === "free"} initialLang={lang ?? undefined} initialPage={startPage} unlisted={shown!.pages.filter((p) => p.hidden && p.id.startsWith("adv-")).map((p) => p.slug)} />
      {editor && !shot && <UpgradeBar aboveBar={hasBar} />}
    </>
  );
}
