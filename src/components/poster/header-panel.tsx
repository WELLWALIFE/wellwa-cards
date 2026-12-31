"use client";
// Editor → Header (owner, 15 Dec 2026: "top ki patti ke saare options ek hi jagah; design select kiya to apne aap next aa jaye, kuch
// chhoote na; back aur selection ka option ho" … "page add ka option bhi yahin; ek kaam ek jagah complete ho; jahan zaroorat ho wahan
// simple '?' guide"). Everything about the strip at the top of the website in ONE panel: its design, the logo and name, the menu
// (order, names, hidden lines, dropdowns, a NEW PAGE), the announcement line, the button.
//
// Two ways through the same steps: the first visit walks them one by one (Step 2 of 5 · Back · Skip · Next — nothing is missed);
// after that they are an open list, so a small change is one tap away. Header settings go to the editor (`onChange` →
// card.site.header), show in the window at once and reach the website with Save, like the rest of the editor. Two things are kept at
// once, and say so: a new page, and the announcement line (its own box, components/poster/notice-box.tsx).
// The rules live in lib/site-header.ts (menuDraft / menuOps); this file only draws them.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { ChevronDown, HelpCircle, ListOrdered, Plus } from "lucide-react";
import { HEADER_PICKER, HEADER_LIMITS, drawnLayout, menuDraft, menuUrl, type NewPageKind, type HeaderCta, type HeaderCtaKind, type HeaderLayout, type HeaderMenuItem, type SiteHeader } from "@/lib/site-header";
import { MenuList, type HomePart } from "@/components/poster/menu-list";

/** A page of the website as the panel lists it. `state`: why the website does not show it right now — "hidden" (switched off in
 *  "Pages shown"), "empty" (nothing written on it yet), "updates" (the daily-posters page: there once a poster is made). */
export type PanelPage = { id: string; label: string; state?: "hidden" | "empty" | "updates"; /** The owner's own page: it can be renamed and removed here. */ own?: boolean };
export type HeaderPanelProps = {
  hi: boolean;
  header: SiteHeader | undefined;
  onChange: (next: SiteHeader | undefined) => void;
  /** The website's pages other than home, in their own order (CardPage.id and the name shown today). */
  pages: PanelPage[];
  /** The parts of the home page a menu line can lead to. */
  homeParts: HomePart[];
  /** A line's part → the one that stands for it in the design on show (lib/home-parts.ts partOnShow); "" = not on the home page now. */
  partNow?: (sec: string) => string;
  /** The design draws pages under a page as a dropdown (every Premium design does; the basic website's header lists them flat). */
  dropdowns: boolean;
  /** The design's header shows a logo picture (one store design writes the name only). */
  logoShown: boolean;
  /** The standard Premium header: it has the layouts and the button. A design that draws its own header (a whole-page design, a store)
   *  and the basic website take the logo, the menu and the announcement line. */
  full: boolean;
  /** Every Premium design takes the owner's logo size, header buttons, "stays on top" and folded menu; only the look of a header that a
   *  whole-page design draws itself is not chosen here. */
  premium?: boolean;
  /** What the design's own button does while the owner has chosen none (lib/design-parts.ts headerButtonOf). */
  autoCta?: "book" | "call" | "";
  /** The layout the design picked for itself (shown as "now" while the owner has chosen none). */
  autoLayout?: HeaderLayout;
  name: string;
  onName: (v: string) => void;
  logoUrl?: string;
  onLogo: (file: File | null) => void;
  onLogoClear: () => void;
  logoBusy?: boolean;
  logoNote?: ReactNode;
  /** The announcement line's own box, drawn inside its step (it keeps its words by itself). */
  lineSlot: ReactNode;
  hasWa: boolean;
  hasPhone: boolean;
  /** What the "phone and address" design writes in its line ("" = the card has neither yet). */
  stripText: string;
  /** Business info → numbers / address, for the one thing this panel cannot hold: the business's own phone and address. */
  onNumbers: () => void;
  /** A new page, kept at once; `under` puts it under that page in the menu. Resolves to what went wrong, or "". */
  onAddPage: (label: string, under: string, kind: NewPageKind) => Promise<string>;
  /** A page's own name changed, kept at once. Resolves to what went wrong, or "". */
  onRenamePage: (id: string, label: string) => Promise<string>;
  /** A page removed from the website with its words and photos, kept at once (asked first). Resolves to what went wrong, or "". */
  onDeletePage: (id: string) => Promise<string>;
  /** The business has a Maps link or an address (the Directions button needs one). */
  hasMap: boolean;
  /** Open a page's own words and photos. */
  onEditPage: (id: string) => void;
  /** Switch a page hidden from the whole website back on. */
  onShowPage: (id: string) => void;
  /** The editor holds a change that is not on the website yet. */
  unsaved: boolean;
  /** A step of the guide was opened: the editor moves the window to the header. */
  onStep?: () => void;
};

const GUIDE_KEY = "hdr-guide-done";
/** Where the step-by-step walk stands, kept while the owner steps out to another screen and comes back. */
const GUIDE_AT = "hdr-guide-at";
const BTN = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-semibold text-ink hover:bg-brand-soft/40 disabled:opacity-40";
const FIELD = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand";
const NOTE = "rounded-lg bg-brand-soft/40 px-3 py-2 text-[12px] leading-snug text-ink";
const WARN = "rounded-lg border border-[#f0c36d] bg-[#fff8e6] px-3 py-2 text-[12px] leading-snug text-[#6b4a00]";

/** The "?" beside a word: a tap shows two short lines of plain help right there, a second tap puts them away. */
function Help({ label, children }: { label: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={on} aria-label={label} title={label} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOn(!on); }}
        className={`inline-grid h-6 w-6 shrink-0 place-items-center rounded-full align-middle ${on ? "bg-brand text-white" : "text-muted hover:bg-brand-soft hover:text-brand-ink"}`}><HelpCircle className="h-4 w-4" /></button>
      {on && <span role="note" className={`${NOTE} mt-1 block w-full basis-full font-normal normal-case tracking-normal`}>{children}</span>}
    </>
  );
}

/** A header layout drawn small: the logo (a dark block), the pages (thin lines) and the button (a filled pill). */
function Sketch({ id }: { id: HeaderLayout }) {
  const logo = <span className="h-2.5 w-6 shrink-0 rounded-sm bg-ink/80" />;
  const link = (k: number) => <span key={k} className="h-1 w-3.5 rounded-full bg-ink/35" />;
  const links = (n: number) => <span className="flex items-center gap-1">{Array.from({ length: n }, (_, k) => link(k))}</span>;
  const cta = <span className="h-2.5 w-5 shrink-0 rounded-full bg-brand" />;
  const burger = <span className="grid gap-[2px]"><i className="block h-[1.5px] w-3 bg-ink/70" /><i className="block h-[1.5px] w-3 bg-ink/70" /></span>;
  // the four designs of 16 Dec 2026 each have a look of their own: a dark band, a pill over a photo, a big name, two buttons
  if (id === "ink") return (
    <span className="flex h-[38px] w-full items-center justify-between gap-1 overflow-hidden rounded-md border border-border bg-[#23233f] px-1.5" aria-hidden="true">
      <span className="h-2.5 w-6 shrink-0 rounded-sm bg-white/90" />
      <span className="flex items-center gap-1.5"><span className="flex items-center gap-1">{[0, 1, 2, 3].map((k) => <span key={k} className="h-1 w-3.5 rounded-full bg-white/55" />)}</span><span className="h-2.5 w-5 shrink-0 rounded-full bg-white" /></span>
    </span>
  );
  if (id === "float") return (
    <span className="block h-[38px] w-full overflow-hidden rounded-md border border-border bg-gradient-to-br from-[#c9a27a] to-[#6b7f8f] p-1.5" aria-hidden="true">
      <span className="flex h-full items-center justify-between gap-1 rounded-full bg-white/80 px-1.5 shadow-sm">{logo}<span className="flex items-center gap-1.5">{links(3)}{cta}</span></span>
    </span>
  );
  if (id === "name" || id === "split") return (
    <span className="block w-full overflow-hidden rounded-md border border-border bg-white" aria-hidden="true">
      <span className="grid h-6 grid-cols-[1fr_auto_1fr] items-center px-1.5"><span /><span className="h-3.5 w-12 rounded-sm bg-ink/85" /><span className="justify-self-end">{cta}</span></span>
      <span className="flex h-3 items-center justify-center">{links(4)}</span>
    </span>
  );
  if (id === "action") return (
    <span className="flex h-[38px] w-full items-center justify-between gap-1 overflow-hidden rounded-md border border-border bg-white px-1.5" aria-hidden="true">
      {logo}<span className="flex items-center gap-1">{links(3)}<span className="h-2.5 w-4 shrink-0 rounded-full border border-ink/50" /><span className="h-2.5 w-5 shrink-0 rounded-full bg-[#1a8f4c]" /></span>
    </span>
  );
  return (
    <span className="block w-full overflow-hidden rounded-md border border-border bg-white" aria-hidden="true">
      {id === "strip" && <span className="flex h-2 items-center justify-between bg-ink/80 px-1.5"><i className="block h-[2px] w-6 rounded-full bg-white/70" /><i className="block h-[2px] w-4 rounded-full bg-white/70" /></span>}
      {id === "center" ? (
        <>
          <span className="grid h-5 grid-cols-[1fr_auto_1fr] items-center px-1.5"><span />{logo}<span className="justify-self-end">{cta}</span></span>
          <span className="flex h-3.5 items-center justify-center border-t border-border">{links(4)}</span>
        </>
      ) : id === "lean" ? (
        <span className="flex h-7 items-center justify-between px-1.5">{logo}<span className="flex items-center gap-1.5">{cta}{burger}</span></span>
      ) : (
        <span className="flex h-7 items-center justify-between gap-1 px-1.5">{logo}<span className="flex items-center gap-1.5">{links(4)}{cta}</span></span>
      )}
    </span>
  );
}

export function HeaderPanel(p: HeaderPanelProps) {
  const { hi, header, onChange, pages, full } = p;
  const T = (en: string, hin: string) => (hi ? hin : en);
  // A logo with wide empty edges looks tiny in the header whatever size is picked (editor test, 20 Dec 2026): say so, and offer to
  // cut them — the same logo sent again, the upload trims it (api/poster/upload logoTrim).
  const [padded, setPadded] = useState(false);
  const [trimErr, setTrimErr] = useState("");
  useEffect(() => { setPadded(false); setTrimErr(""); if (p.logoUrl) logoHasMargin(p.logoUrl).then(setPadded); }, [p.logoUrl]);
  const trimLogo = async () => {
    setTrimErr("");
    try {
      const b = await fetch(p.logoUrl!, { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(); return r.blob(); });
      p.onLogo(new File([b], "logo.png", { type: b.type || "image/png" }));
    } catch { setTrimErr(T("Could not do it now. Please try again.", "अभी नहीं हो पाया। फिर से कोशिश करें।")); }
  };
  const LAYOUT: Record<HeaderLayout, [string, string]> = {
    bar: [T("Logo left, pages right", "Logo बाएँ, pages दाएँ"), T("The usual header", "सबसे आम header")],
    split: [T("Logo in the middle", "Logo बीच में"), T("Needs a logo picture and up to 4 pages", "Logo फ़ोटो और 4 pages तक के लिए")],
    center: [T("Logo on top, pages below", "Logo ऊपर, pages नीचे"), T("Two rows, for a long menu (up to 9)", "दो लाइन, लंबे menu के लिए (9 तक)")],
    strip: [T("With a line for phone and address", "Phone और पते की पट्टी के साथ"), T("A thin dark line above the header", "Header के ऊपर पतली गहरी पट्टी")],
    lean: [T("Logo and button only", "सिर्फ़ logo और बटन"), T("Pages open from the menu button", "Pages menu बटन से खुलें")],
    ink: [T("Dark band", "गहरी पट्टी"), T("Your brand's deep colour, white letters", "आपके brand का गहरा रंग, सफ़ेद अक्षर")],
    float: [T("Floating pill", "तैरती गोल पट्टी"), T("A rounded bar with space around it", "चारों ओर जगह वाली गोल पट्टी")],
    name: [T("Big name", "बड़ा नाम"), T("Your name large in the middle, pages below", "आपका नाम बीच में बड़ा, pages नीचे")],
    action: [T("Call and WhatsApp", "Call और WhatsApp"), T("Two buttons at the right, on the phone too", "दाएँ दो बटन, phone पर भी")],
  };
  const steps = [
    ...(full ? [{ k: "design", name: T("Design", "Design"), sub: T("How the header looks", "Header कैसा दिखे") }] : []),
    { k: "logo", name: T("Logo & name", "Logo और नाम"), sub: T("What stands first in the header", "Header में सबसे पहले क्या दिखे") },
    { k: "menu", name: T("Menu & pages", "Menu और pages"), sub: T("Add, move and rename pages", "Page जोड़ें, क्रम और नाम बदलें") },
    { k: "line", name: T("Announcement line", "सूचना की लाइन"), sub: T("One line of news or an offer at the top", "ऊपर offer या ख़बर की एक लाइन") },
    ...(full || p.premium ? [{ k: "button", name: T("Buttons", "बटन"), sub: T("One or two, at the right", "दाईं तरफ़ एक या दो बटन") }] : []),
  ];
  const [guided, setGuided] = useState(false);
  const [at, setAtRaw] = useState(0);
  const setAt = (n: number) => { setAtRaw(n); try { sessionStorage.setItem(GUIDE_AT, String(n)); } catch { /* ignore */ } };
  const [openK, setOpenK] = useState(steps[0].k);
  // The first visit to this panel on a website whose header was never set walks the steps one by one.
  useEffect(() => {
    let done = false, was = -1;
    try { done = !!localStorage.getItem(GUIDE_KEY); const v = sessionStorage.getItem(GUIDE_AT); if (v !== null) was = Math.max(0, Math.min(steps.length - 1, Number(v) || 0)); } catch { /* private window */ }
    if (!done && (was >= 0 || !header)) { setGuided(true); if (was > 0) setAtRaw(was); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- decided once, when the panel opens
  }, []);
  // "Next" / "Back" / starting the guide: the panel comes to the start of that step, and the window to the part it changes (owner,
  // 15 Dec 2026: "Next dabane par page sahi position par open hona chahiye"). Before, the screen stayed where the last step ended.
  const topRef = useRef<HTMLElement>(null);
  const stepSeen = useRef(false);
  useEffect(() => {
    if (!stepSeen.current) { stepSeen.current = true; if (!guided) return; }
    if (!guided) return;
    const el = topRef.current;
    if (el) { const y = el.getBoundingClientRect().top; if (y < 90 || y > window.innerHeight * 0.45) window.scrollTo({ top: Math.max(0, window.scrollY + y - 96), behavior: "smooth" }); }
    p.onStep?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the step changes
  }, [at, guided]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  // A row tapped in the list: the row that opened is what shows. When an open row above it closes, everything below moves up, and the
  // tapped row used to slide off the screen (owner, 23 Dec 2026: "jis portion pe click kare wahi portion khule").
  const listRef = useRef<HTMLElement>(null);
  const openSeen = useRef(false);
  useEffect(() => {
    if (!openSeen.current) { openSeen.current = true; return; }
    if (guided || !openK) return;
    const t = setTimeout(() => {
      const el = listRef.current?.querySelector(`[data-step="${openK}"]`);
      if (el) { const y = el.getBoundingClientRect().top; if (y < 90 || y > window.innerHeight * 0.45) window.scrollTo({ top: Math.max(0, window.scrollY + y - 96), behavior: "smooth" }); }
    }, 60);
    return () => clearTimeout(t);
  }, [openK, guided]);
  const endGuide = () => { stopTimer(); try { localStorage.setItem(GUIDE_KEY, "1"); sessionStorage.removeItem(GUIDE_AT); } catch { /* ignore */ } setGuided(false); setOpenK(""); };
  const next = () => { stopTimer(); if (at >= steps.length - 1) endGuide(); else setAt(at + 1); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // One place every change goes through: a setting put back to "automatic" leaves the header, and a header with nothing set is none.
  const put = (patch: Partial<SiteHeader>) => {
    const n: SiteHeader = { ...(header ?? {}), ...patch };
    (Object.keys(n) as (keyof SiteHeader)[]).forEach((k) => { if (n[k] === undefined) delete n[k]; });
    onChange(Object.keys(n).length ? n : undefined);
  };
  const draft = menuDraft(pages, header);
  const menu = (m: HeaderMenuItem[]) => put({ menu: m });
  const livePages = pages.filter((x) => !x.state);
  const stays = (
    <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg border border-border px-3 py-2">
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-[13px]">{T("Header stays on top while scrolling", "Scroll करते समय header ऊपर टिका रहे")}
        <Help label={T("What is this?", "यह क्या है?")}>{T("On: the header stays in view while people move down the page. Off: it goes up with the page.", "चालू: नीचे जाने पर भी header दिखता रहता है। बंद: header page के साथ ऊपर चला जाता है।")}</Help></span>
      <input type="checkbox" className="h-5 w-5 shrink-0" aria-label={T("Header stays on top while scrolling", "Scroll करते समय header ऊपर टिका रहे")} checked={header?.sticky !== false} onChange={(e) => put({ sticky: e.target.checked ? undefined : false })} />
    </div>
  );

  const body: Record<string, ReactNode> = {
    design: (
      <div className="space-y-2.5">
        {stays}
        <p className="flex flex-wrap items-center gap-1 text-[12.5px] text-muted">{T("Tap a design to see it.", "कोई design दबाकर देखें।")}
          <Help label={T("And on a phone?", "Phone पर कैसा दिखेगा?")}>{T("Each design has its own look on a phone too: the dark band and the pill stay, the big name sits in the middle, Call and WhatsApp show as round buttons.", "हर design phone पर भी अलग दिखता है: गहरी पट्टी और गोल पट्टी वैसी ही रहती हैं, बड़ा नाम बीच में, Call और WhatsApp गोल बटन बनकर दिखते हैं।")}</Help></p>
        <div className="grid grid-cols-2 gap-2">
          {/* "lean" and "split" are retired (drawn as bar / name): not offered, and a card that stored one shows what it is drawn as */}
          {HEADER_PICKER.map((id) => {
            const on = (header?.layout ? drawnLayout(header.layout) : "") === id;
            const now = !header?.layout && !!p.autoLayout && drawnLayout(p.autoLayout) === id;
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => { put({ layout: id }); if (guided && at === 0 && !(id === "strip" && !p.stripText)) { stopTimer(); timer.current = setTimeout(() => { timer.current = null; setAt(1); }, 900); } }}
                className={`grid gap-1.5 rounded-xl border p-2 text-left ${on ? "border-brand bg-brand-soft/50 ring-1 ring-brand" : "border-border hover:bg-brand-soft/30"}`}>
                <Sketch id={id} />
                <span className="text-[12.5px] font-semibold leading-tight text-ink">{LAYOUT[id][0]}{now && <span className="ml-1 rounded bg-ink/10 px-1 text-[10px] font-semibold text-muted">{T("now", "अभी")}</span>}</span>
                <span className="text-[11px] leading-tight text-muted">{LAYOUT[id][1]}</span>
              </button>
            );
          })}
        </div>
        {header?.layout === "strip" && (p.stripText
          ? <p className={NOTE}>{T("The line shows: ", "पट्टी में दिखेगा: ")}<b>{p.stripText}</b> <button type="button" className="font-semibold text-brand-ink underline" onClick={p.onNumbers}>{T("Change", "बदलें")}</button></p>
          : <p className={WARN}>{T("This line needs your phone number or address.", "इस पट्टी के लिए phone number या पता चाहिए।")} <button type="button" className="font-semibold underline" onClick={p.onNumbers}>{T("Add them", "जोड़ें")}</button></p>)}
        {header?.layout === "action" && !p.hasWa && !p.hasPhone && <p className={WARN}>{T("These buttons need your phone or WhatsApp number.", "इन बटनों के लिए phone या WhatsApp number चाहिए।")} <button type="button" className="font-semibold underline" onClick={p.onNumbers}>{T("Add them", "जोड़ें")}</button></p>}
        {header?.layout && <button type="button" className="text-[12px] font-semibold text-brand-ink hover:underline" onClick={() => put({ layout: undefined })}>{T("Use the design's own header again", "Design का अपना header वापस लगाएँ")}</button>}
      </div>
    ),
    logo: (
      <div className="space-y-2.5">
        {!p.logoShown ? <p className={NOTE}>{T("This design writes your business name in its header, not a logo picture.", "यह design header में logo की जगह आपका नाम लिखता है।")}</p> : (
          <div className="flex items-center gap-3">
            <span className="grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small preview of the owner's own upload */}
              {p.logoUrl ? <img src={p.logoUrl} alt="" className="max-h-full max-w-full object-contain" /> : <span className="px-1 text-center text-[10px] text-muted">{T("No logo: the name is shown", "Logo नहीं: नाम दिखता है")}</span>}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className={`${BTN} cursor-pointer ${p.logoBusy ? "pointer-events-none opacity-60" : ""}`}>{p.logoBusy ? T("Uploading…", "Upload हो रहा है…") : p.logoUrl ? T("Change logo", "Logo बदलें") : T("Upload logo", "Logo डालें")}
                <input type="file" accept="image/*" className="sr-only" disabled={p.logoBusy} onChange={(e) => { p.onLogo(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              </label>
              {p.logoUrl && !p.logoBusy && padded && <button type="button" className={`${BTN} border-brand/50 bg-brand-soft text-brand-ink`} onClick={trimLogo}>{T("Cut empty edges", "खाली किनारे हटाएँ")}</button>}
              {p.logoUrl && !p.logoBusy && <button type="button" className={BTN} onClick={p.onLogoClear}>{T("Remove logo", "Logo हटाएँ")}</button>}
              <Help label={T("Which picture?", "कौन सी photo?")}>{T("A wide logo on a white or clear background looks best. With a logo, the name is not written beside it.", "सफ़ेद या पारदर्शी background वाला चौड़ा logo सबसे अच्छा दिखता है। Logo लगाने पर नाम साथ में नहीं लिखा जाता।")}</Help>
            </div>
          </div>
        )}
        {p.logoShown && padded && !p.logoBusy && <p className={NOTE}>{T("Your logo has empty space around it, so it looks small. Press “Cut empty edges”.", "Logo के चारों तरफ़ खाली जगह है, इसलिए छोटा दिखता है। “खाली किनारे हटाएँ” दबाएँ।")}</p>}
        {trimErr && <p className={NOTE}>{trimErr}</p>}
        {(full || (p.premium && p.logoShown)) && p.logoUrl && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-semibold text-muted">{T("Logo size", "Logo का size")}</span>
            {([["s", T("Small", "छोटा")], ["", T("Medium", "मध्यम")], ["l", T("Large", "बड़ा")]] as ["s" | "l" | "", string][]).map(([k, name]) => (
              <button key={k || "m"} type="button" aria-pressed={(header?.logo ?? "") === k} onClick={() => put({ logo: k || undefined })} className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold ${(header?.logo ?? "") === k ? "border-brand bg-brand text-white" : "border-border text-ink hover:bg-brand-soft/40"}`}>{name}</button>
            ))}
          </div>
        )}
        {p.logoNote}
        {!full && p.premium && stays}
        <label className="block text-[12px] font-semibold text-muted">{T("Business name (changes everywhere)", "बिज़नेस का नाम (हर जगह बदलेगा)")}
          <NameField value={p.name} onCommit={p.onName} />
        </label>
      </div>
    ),
    menu: (
      <div className="space-y-2.5">
        <MenuList hi={hi} draft={draft} onMenu={menu} pages={pages} homeParts={p.homeParts} partNow={p.partNow} dropdowns={p.dropdowns} onAddPage={p.onAddPage} onRenamePage={p.onRenamePage} onDeletePage={p.onDeletePage} onEditPage={p.onEditPage} onShowPage={p.onShowPage} />
        {!p.dropdowns && draft.some((it) => it.items?.length) && <p className={WARN}>{T("This website shows the pages under a page one after another, without a dropdown.", "यह website किसी page के नीचे वाले pages को एक के बाद एक दिखाती है, dropdown नहीं बनता।")}</p>}
        {(full || p.premium) && draft.some((it) => it.items?.length) && (
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-[12.5px]">
            <span>{T("On a phone, open the pages under a page with a ▾", "Phone पर नीचे वाले pages ▾ दबाकर खुलें")}</span>
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={header?.fold === true} onChange={(e) => put({ fold: e.target.checked ? true : undefined })} />
          </label>
        )}
        {header?.menu && <button type="button" className="text-[12px] font-semibold text-muted underline" onClick={async () => { if (await confirmSheet({ title: T("Remove your menu order, names, links and pages under pages?", "Menu का क्रम, नाम, links और नीचे लगे pages हटा दें?"), body: T("The pages stay.", "Pages बने रहेंगे।"), ok: T("Remove", "हटाएँ"), danger: true, hi })) put({ menu: undefined }); }}>{T("Start the menu again (automatic)", "Menu फिर से शुरू करें (अपने-आप)")}</button>}
      </div>
    ),
    line: (
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-1 text-[12px] text-muted">{T("For an offer or news.", "Offer या ख़बर के लिए।")}
          <Help label={T("How it works", "यह कैसे चलता है")}>{T("Write the line and press its own Save button here — it is kept at once. Leave it empty for no line.", "लाइन लिखें और यहीं का Save बटन दबाएँ — यह तुरंत लग जाती है। लाइन न चाहिए तो खाली छोड़ें।")}</Help></p>
        {p.lineSlot}
      </div>
    ),
    button: (() => {
      const set = (k: "cta" | "cta2", c: HeaderCta | undefined) => {
        // the first button turned into what the second already is: the second goes, one of a kind is enough
        const other = k === "cta" ? header?.cta2 : undefined;
        const now = c?.kind ?? (p.hasWa ? "whatsapp" : "call");
        put({ [k]: c, ...(k === "cta" && (now === "none" || (other && other.kind === now && now !== "page" && now !== "link")) ? { cta2: undefined } : {}) });
      };
      const first = header?.cta?.kind ?? (p.autoCta || (p.hasWa ? "whatsapp" : "call"));
      const can: Record<string, boolean> = { whatsapp: p.hasWa, call: p.hasPhone, map: p.hasMap, page: livePages.length > 0, link: true };
      const free = (["call", "whatsapp", "map", "page", "link"] as const).find((k) => can[k] && k !== first);
      const missing = [!p.hasWa && "WhatsApp", !p.hasPhone && "Call", !p.hasMap && T("Directions", "रास्ता (Map)")].filter(Boolean).join(", ");
      return (
        <div className="space-y-3">
          <CtaPick T={T} cta={header?.cta} main can={can} pages={livePages} onChange={(c) => set("cta", c)} />
          {header?.cta?.kind !== "none" && (header?.cta2 ? (
            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-ink">{T("Second button", "दूसरा बटन")}</p>
                <button type="button" className="text-[12.5px] font-semibold text-muted underline" onClick={() => set("cta2", undefined)}>{T("Remove", "हटाएँ")}</button>
              </div>
              <CtaPick T={T} cta={header.cta2} can={{ ...can, ...(first !== "page" && first !== "link" ? { [first]: false } : {}) }} pages={livePages} onChange={(c) => set("cta2", c)} />
            </div>
          ) : free && (
            <button type="button" onClick={() => set("cta2", free === "page" ? { kind: "page", page: (livePages.find((x) => x.id !== header?.cta?.page) ?? livePages[0]).id } : { kind: free })}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border px-3 py-2.5 text-[13.5px] font-semibold text-brand-ink hover:bg-brand-soft/40"><Plus className="h-4 w-4" /> {header?.layout === "action" && (first === "call" || first === "whatsapp") ? T("Change the second button", "दूसरा बटन बदलें") : T("Add a second button", "दूसरा बटन जोड़ें")}</button>
          ))}
          {missing && <p className="text-[11.5px] text-muted">{T(`Not available yet: ${missing}.`, `अभी नहीं चुन सकते: ${missing}।`)} <button type="button" className="font-semibold text-brand-ink underline" onClick={p.onNumbers}>{T("Add number or address", "Number या पता जोड़ें")}</button></p>}
        </div>
      );
    })(),
  };

  const saveLine = p.unsaved ? <p className={`${WARN} font-semibold`}>{T("Looks right? Press Save on top — then it is on your website.", "ठीक लगे तो ऊपर Save दबाएँ — तभी website पर जाएगा।")}</p> : null;

  if (guided) {
    const st = steps[Math.min(at, steps.length - 1)];
    return (
      <section ref={topRef} className="space-y-3 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
        {at === 0 && <p className={NOTE}>{T("Header = the strip at the very top of your website: logo, menu and button. A few easy steps.", "Header = website की सबसे ऊपर की पट्टी: logo, menu और बटन। कुछ आसान चरण।")}</p>}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] font-semibold text-brand-ink">{T(`Step ${at + 1} of ${steps.length}`, `चरण ${at + 1} / ${steps.length}`)}</p>
          <button type="button" className="text-[12px] font-semibold text-muted hover:underline" onClick={endGuide}>{T("See all at once", "सब एक साथ देखें")}</button>
        </div>
        <div className="flex gap-1" aria-hidden="true">{steps.map((s, i) => <span key={s.k} className={`h-1 flex-1 rounded-full ${i <= at ? "bg-brand" : "bg-border"}`} />)}</div>
        <div><p className="text-[15px] font-semibold text-ink">{st.name}</p><p className="text-[12px] text-muted">{st.sub}</p></div>
        {body[st.k]}
        {at >= steps.length - 1 && saveLine}
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <button type="button" className={BTN} disabled={at === 0} onClick={() => { stopTimer(); setAt(at - 1); }}>{T("← Back", "← पीछे")}</button>
          <div className="flex items-center gap-2">
            {at < steps.length - 1 && <button type="button" className="text-[12.5px] font-semibold text-muted hover:underline" onClick={next}>{T("Skip", "छोड़ें")}</button>}
            <button type="button" className="inline-flex items-center justify-center rounded-lg grad-brand px-4 py-2 text-[13px] font-semibold text-white" onClick={next}>{at >= steps.length - 1 ? T("Done", "हो गया") : T("Next →", "आगे →")}</button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section ref={listRef} className="space-y-2 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-1 text-sm font-semibold">{T("Header — the strip at the top", "Header — सबसे ऊपर की पट्टी")}
          <Help label={T("How this screen works", "यह screen कैसे चलती है")}>{T("Tap a row to open it. A change shows on the left at once; press Save on top to put it on your website.", "कोई लाइन दबाकर खोलें। बदलाव बाईं तरफ़ तुरंत दिखता है; website पर लगाने के लिए ऊपर Save दबाएँ।")}</Help></p>
      </div>
      {/* The guide is a button one cannot miss, the same as on the Banner panel (owner, 15 Dec 2026). */}
      <button type="button" onClick={() => { try { localStorage.removeItem(GUIDE_KEY); } catch { /* ignore */ } setAt(0); setGuided(true); }} className="flex w-full items-center gap-3 rounded-xl border-2 border-brand bg-brand-soft px-3 py-2.5 text-left shadow-[0_6px_16px_-8px_rgba(79,70,229,0.55)] transition hover:brightness-[0.97]">
        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full grad-brand text-white"><ListOrdered className="h-[18px] w-[18px]" /><span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-brand" /><span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold text-brand-ink">{T("Guide me step by step", "मुझे एक-एक चरण में बताइए")}</span><span className="block text-[12px] text-ink">{T(`${steps.length} easy steps, one at a time — nothing is missed`, `${steps.length} आसान चरण, एक-एक करके — कुछ छूटता नहीं`)}</span></span>
        <span className="shrink-0 rounded-lg grad-brand px-3 py-1.5 text-[12.5px] font-semibold text-white">{T("Start →", "शुरू करें →")}</span>
      </button>
      {!full && <p className={NOTE}>{p.premium ? T("The look of this header comes with your design. The logo, the menu and the buttons are yours to change.", "इस header का रूप आपके design के साथ आता है। Logo, menu और बटन आप बदल सकते हैं।") : T("The look and the button of this header come with your design.", "इस header का रूप और बटन आपके design के साथ आते हैं।")}</p>}
      {steps.map((s, i) => {
        const on = openK === s.k;
        return (
          <div key={s.k} data-step={s.k} className="rounded-xl border border-border">
            <button type="button" aria-expanded={on} onClick={() => setOpenK(on ? "" : s.k)} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-bold text-brand-ink">{i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold text-ink">{s.name}</span><span className="block truncate text-[11.5px] text-muted">{s.sub}</span></span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${on ? "rotate-180" : ""}`} />
            </button>
            {on && <div className="border-t border-border p-3">{body[s.k]}</div>}
          </div>
        );
      })}
      {saveLine}
    </section>
  );
}

/** One header button: what it does (one tap), then only what that choice needs: the page or the address, and its words. */
function CtaPick({ T, cta, main, can, pages, onChange }: { T: (en: string, hin: string) => string; cta?: HeaderCta; main?: boolean; can: Record<string, boolean>; pages: PanelPage[]; onChange: (c: HeaderCta | undefined) => void }) {
  const kind = cta?.kind ?? "";
  const pageOk = pages.some((x) => x.id === cta?.page);
  const opts: [HeaderCtaKind | "", string][] = [
    ...(main ? [["", T("Automatic", "अपने-आप")] as [HeaderCtaKind | "", string]] : []),
    ["whatsapp", "WhatsApp"], ["call", "Call"], ["page", T("Open a page", "कोई page खोले")], ["map", T("Directions", "रास्ता (Map)")], ["link", T("A link", "कोई link")],
    ...(main ? [["none", T("No button", "बटन नहीं")] as [HeaderCtaKind | "", string]] : []),
  ];
  const pick = (k: HeaderCtaKind | "") => {
    if (k === kind) return;
    if (!k) return onChange(undefined);
    onChange({ kind: k, ...(k === "page" ? { page: pageOk ? cta!.page : pages[0].id } : {}), ...(k === "link" ? { url: "" } : {}) });
  };
  const patch = (v: Partial<HeaderCta>) => { const n = { ...cta!, ...v }; if (!n.label) delete n.label; onChange(n); };
  const bad = kind === "link" && !menuUrl(cta?.url);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {opts.map(([k, name]) => (
          <button key={k || "auto"} type="button" disabled={k in can && !can[k]} aria-pressed={kind === k} onClick={() => pick(k)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold disabled:opacity-40 ${kind === k ? "border-brand bg-brand text-white" : "border-border text-ink hover:bg-brand-soft/40"}`}>{name}</button>
        ))}
        {main && <Help label={T("What do these do?", "ये क्या करते हैं?")}>{T("Automatic: the button your design comes with (WhatsApp, else Call). Directions opens your shop on Google Maps. A link opens another website. On a phone the buttons are inside the menu.", "अपने-आप: design का अपना बटन (WhatsApp, नहीं तो Call)। रास्ता (Map) से Google Maps पर दुकान का रास्ता खुलता है। Link से दूसरी website खुलती है। Phone पर बटन menu के अंदर रहते हैं।")}</Help>}
      </div>
      {kind === "page" && (
        <label className="block text-[12px] font-semibold text-muted">{T("Which page", "कौन सा page")}
          <select className={`${FIELD} mt-1`} value={pageOk ? cta!.page : ""} onChange={(e) => { if (e.target.value) patch({ page: e.target.value }); }}>
            {!pageOk && <option value="">{T("That page is not on the website — choose a page", "वह page website पर नहीं है — page चुनें")}</option>}
            {pages.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
      )}
      {kind === "link" && (
        <label className="block text-[12px] font-semibold text-muted">{T("Website address", "Website का address")}
          <input className={`${FIELD} mt-1`} inputMode="url" autoCapitalize="none" maxLength={400} value={cta?.url ?? ""} placeholder="www.example.com" onChange={(e) => patch({ url: e.target.value })} />
          {bad && <span className="mt-1 block font-normal text-[#8a5a00]">{T("The button shows once the address is complete, like www.mysite.com", "पूरा address लिखने पर बटन दिखेगा, जैसे www.mysite.com")}</span>}
        </label>
      )}
      {kind && kind !== "none" && (
        <label className="block text-[12px] font-semibold text-muted">{T("Words on the button (optional)", "बटन पर लिखे शब्द (ज़रूरी नहीं)")}
          <input className={`${FIELD} mt-1`} maxLength={HEADER_LIMITS.cta} value={cta?.label ?? ""} onChange={(e) => patch({ label: e.target.value })}
            placeholder={kind === "call" ? T("Call", "कॉल") : kind === "map" ? T("Directions", "रास्ता देखें") : kind === "page" ? pages.find((x) => x.id === cta?.page)?.label ?? "" : kind === "link" ? T("Book now", "अभी book करें") : main ? T("Enquire", "पूछें") : "WhatsApp"} />
        </label>
      )}
    </div>
  );
}

/** The business name: typed freely, kept when the field is left (a name is not written letter by letter into the whole website). */
function NameField({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setV(value); }
  return <input className={`${FIELD} mt-1`} maxLength={60} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() && v.trim() !== value) onCommit(v.trim()); else setV(value); }} />;
}

/** True when a logo picture has wide plain edges: what differs from its corner colour fills less than 60% of it. Any failure = false. */
function logoHasMargin(url: string): Promise<boolean> {
  return new Promise((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = () => done(false);
    img.onload = () => {
      try {
        const W = Math.min(200, img.naturalWidth), H = Math.round((img.naturalHeight / img.naturalWidth) * W);
        if (!W || !H) return done(false);
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const g = c.getContext("2d"); if (!g) return done(false);
        g.drawImage(img, 0, 0, W, H);
        const d = g.getImageData(0, 0, W, H).data;
        const k = [d[0], d[1], d[2], d[3]];
        let x0 = W, y0 = H, x1 = -1, y1 = -1;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const diff = Math.abs(d[i] - k[0]) + Math.abs(d[i + 1] - k[1]) + Math.abs(d[i + 2] - k[2]) + Math.abs(d[i + 3] - k[3]) * 2;
          if (diff > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return done(false);
        done(((x1 - x0 + 1) * (y1 - y0 + 1)) / (W * H) < 0.6);
      } catch { done(false); }
    };
    img.src = url;
  });
}
