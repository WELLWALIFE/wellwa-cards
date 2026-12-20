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
import { ArrowDown, ArrowUp, ChevronDown, CornerDownRight, Eye, EyeOff, HelpCircle, ListOrdered, Pencil, Plus, Trash2 } from "lucide-react";
import { HEADER_PICKER, HEADER_LIMITS, drawnLayout, menuDraft, menuOps, type NewPageKind, type HeaderCtaKind, type HeaderLayout, type HeaderMenuItem, type SiteHeader } from "@/lib/site-header";

/** A page of the website as the panel lists it. `state`: why the website does not show it right now — "hidden" (switched off in
 *  "Pages shown"), "empty" (nothing written on it yet), "updates" (the daily-posters page: there once a poster is made). */
export type PanelPage = { id: string; label: string; state?: "hidden" | "empty" | "updates"; /** The owner's own page: it can be renamed and removed here. */ own?: boolean };
export type HeaderPanelProps = {
  hi: boolean;
  header: SiteHeader | undefined;
  onChange: (next: SiteHeader | undefined) => void;
  /** The website's pages other than home, in their own order (CardPage.id and the name shown today). */
  pages: PanelPage[];
  /** The design draws pages under a page as a dropdown (every Premium design does; the basic website's header lists them flat). */
  dropdowns: boolean;
  /** The design's header shows a logo picture (one store design writes the name only). */
  logoShown: boolean;
  /** The standard Premium header: it has the layouts and the button. A design that draws its own header (a whole-page design, a store)
   *  and the basic website take the logo, the menu and the announcement line. */
  full: boolean;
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
const IB = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-ink hover:bg-brand-soft/40 disabled:opacity-30";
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
    { k: "menu", name: T("Menu & pages", "Menu और pages"), sub: T("Add a page, change the order and the names", "Page जोड़ें, क्रम और नाम बदलें") },
    { k: "line", name: T("Announcement line", "सूचना की लाइन"), sub: T("One line of news or an offer at the top", "ऊपर offer या ख़बर की एक लाइन") },
    ...(full ? [{ k: "button", name: T("Button", "बटन"), sub: T("The button at the right of the header", "Header के दाएँ का बटन") }] : []),
  ];
  const [guided, setGuided] = useState(false);
  const [at, setAtRaw] = useState(0);
  const setAt = (n: number) => { setAtRaw(n); try { sessionStorage.setItem(GUIDE_AT, String(n)); } catch { /* ignore */ } };
  const [openK, setOpenK] = useState(steps[0].k);
  // The first visit to this panel on a website whose header was never set walks the steps one by one.
  useEffect(() => {
    let done = false, was = -1;
    try { done = !!localStorage.getItem(GUIDE_KEY); const v = sessionStorage.getItem(GUIDE_AT); if (v !== null) was = Math.max(0, Math.min(steps.length - 1, Number(v) || 0)); } catch { /* private window */ }
    /* eslint-disable react-hooks/set-state-in-effect -- read once from the browser after the first paint */
    if (!done && (was >= 0 || !header)) { setGuided(true); if (was > 0) setAtRaw(was); }
    /* eslint-enable react-hooks/set-state-in-effect */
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
  const pageOf = (id: string) => pages.find((x) => x.id === id);
  const nameOf = (id: string) => pageOf(id)?.label ?? id;
  const livePages = pages.filter((x) => !x.state);

  // ---- a new page, made right here: as a line of its own (`at` "top") or under a page (`at` = that page) ----
  const [at2, setAt2] = useState("");
  const [newName, setNewName] = useState("");
  const [pick, setPick] = useState("");
  const [kind, setKind] = useState<NewPageKind>("text");
  const [addBusy, setAddBusy] = useState(false);
  const [addErr, setAddErr] = useState("");
  const [added, setAdded] = useState("");
  const openAdd = (where: string) => { setAt2(where); setNewName(""); setPick(""); setKind("text"); setAddErr(""); setAdded(""); };
  const addPage = async () => {
    const under = at2 === "top" ? "" : at2;
    if (under && pick) { menu(menuOps.under(draft, pick, under)); setAt2(""); return; }
    const label = newName.replace(/\s+/g, " ").trim();
    if (!label) { setAddErr(under ? T("Type a name for the new page, or choose a page you already have.", "नए page का नाम लिखें, या पहले से बना page चुनें।") : T("Type a name for the page.", "Page का नाम लिखें।")); return; }
    if (pages.some((x) => x.label.toLowerCase() === label.toLowerCase())) { setAddErr(T("A page with this name is already there.", "इस नाम का page पहले से है।")); return; }
    setAddBusy(true); setAddErr(""); setAdded("");
    const bad = await p.onAddPage(label, under, kind).catch(() => T("Could not add the page. Try again.", "Page नहीं जुड़ा। दोबारा कोशिश करें।"));
    if (bad) setAddErr(bad); else { setAdded(label); setAt2(""); setNewName(""); }
    setAddBusy(false);
  };
  const addedPage = added ? pages.find((x) => x.label === added) : undefined;
  // ---- a page's own name, or the page removed ----
  const [renaming, setRenaming] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [pageBusy, setPageBusy] = useState("");
  const [pageErr, setPageErr] = useState<{ id: string; text: string } | null>(null);
  const rename = async (id: string) => {
    const label = newLabel.replace(/\s+/g, " ").trim();
    if (!label || label === nameOf(id)) { setRenaming(""); return; }
    if (pages.some((x) => x.id !== id && x.label.toLowerCase() === label.toLowerCase())) { setPageErr({ id, text: T("A page with this name is already there.", "इस नाम का page पहले से है।") }); return; }
    setPageBusy(id); setPageErr(null);
    const bad = await p.onRenamePage(id, label).catch(() => T("Could not rename. Try again.", "नाम नहीं बदला। दोबारा कोशिश करें।"));
    setPageBusy("");
    if (bad) setPageErr({ id, text: bad }); else setRenaming("");
  };
  const remove = async (id: string) => {
    if (!window.confirm(T(`Remove the page “${nameOf(id)}” from your website? Its words and photos go with it.`, `“${nameOf(id)}” page website से हटा दें? उसके शब्द और photos भी हट जाएँगे।`))) return;
    setPageBusy(id); setPageErr(null);
    const bad = await p.onDeletePage(id).catch(() => T("Could not remove. Try again.", "नहीं हटा। दोबारा कोशिश करें।"));
    setPageBusy("");
    if (bad) setPageErr({ id, text: bad });
  };
  /** A page's name line: its own name, and for the owner's own pages a pencil (rename) and a bin (remove). */
  const nameLine = (id: string, sub: boolean, extra?: ReactNode) => {
    const pg = pageOf(id);
    if (renaming === id) return (
      <span className="flex basis-full flex-wrap items-center gap-1.5">
        <input autoFocus className={`${FIELD} min-w-0 flex-1 py-1.5`} value={newLabel} maxLength={40} aria-label={T("Page name", "Page का नाम")} onChange={(e) => { setNewLabel(e.target.value); setPageErr(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void rename(id); } if (e.key === "Escape") setRenaming(""); }} />
        <button type="button" disabled={pageBusy === id} className="rounded-lg grad-brand px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-60" onClick={() => void rename(id)}>{pageBusy === id ? T("Saving…", "बदल रहा है…") : T("Rename", "नाम बदलें")}</button>
        <button type="button" className={`${BTN} px-2 py-1.5 text-[12px]`} onClick={() => setRenaming("")}>{T("Cancel", "रहने दें")}</button>
        {pageErr?.id === id && <span role="alert" className="basis-full text-[12px] font-semibold text-danger">{pageErr.text}</span>}
      </span>
    );
    return (
      <span className={`flex basis-full items-center gap-1 px-1 ${sub ? "text-[11.5px]" : "text-[12px]"} font-semibold`}>
        {sub && <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-muted" />}
        <span className="min-w-0 truncate">{extra}</span>
        {pg?.own && <>
          <button type="button" className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-brand-soft hover:text-brand-ink" aria-label={T(`Rename the page “${nameOf(id)}”`, `“${nameOf(id)}” page का नाम बदलें`)} title={T("Rename the page", "Page का नाम बदलें")} onClick={() => { setRenaming(id); setNewLabel(nameOf(id)); setPageErr(null); }}><Pencil className="h-3.5 w-3.5" /></button>
          <button type="button" disabled={pageBusy === id} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-[#fdecec] hover:text-danger disabled:opacity-40" aria-label={T(`Remove the page “${nameOf(id)}”`, `“${nameOf(id)}” page हटाएँ`)} title={T("Remove the page from the website", "Page website से हटाएँ")} onClick={() => void remove(id)}><Trash2 className="h-3.5 w-3.5" /></button>
        </>}
        {pageErr?.id === id && <span role="alert" className="ml-1 text-[11.5px] font-semibold text-danger">{pageErr.text}</span>}
      </span>
    );
  };
  /** The form that adds a page — new, or (under a page) one the website already has. */
  const addForm = (under: string) => {
    const movable = under ? draft.filter((it) => it.page !== under && !it.items?.length) : [];
    return (
      <div className={`space-y-2 rounded-xl border border-brand bg-brand-soft/30 p-2.5 ${under ? "ml-4" : ""}`}>
        <p className="text-[13px] font-semibold text-ink">{under ? T(`Add a page under “${nameOf(under)}”`, `“${nameOf(under)}” के नीचे page जोड़ें`) : T("New page", "नया page")}</p>
        <input autoFocus className={FIELD} value={newName} maxLength={40} disabled={!!pick} placeholder={T("New page name, e.g. Price list", "नए page का नाम, जैसे Price list")} aria-label={T("New page name", "नए page का नाम")} onChange={(e) => { setNewName(e.target.value); setAddErr(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addPage(); } }} />
        {under && movable.length > 0 && (
          <label className="block text-[12px] font-semibold text-muted">{T("Or a page you already have", "या पहले से बना page")}
            <select className={`${FIELD} mt-1`} value={pick} aria-label={T("Or a page you already have", "या पहले से बना page")} onChange={(e) => { setPick(e.target.value); setAddErr(""); }}>
              <option value="">{T("— a new page —", "— नया page —")}</option>
              {movable.map((it) => <option key={it.page} value={it.page}>{nameOf(it.page)}</option>)}
            </select>
          </label>
        )}
        {!pick && (
          <div role="radiogroup" aria-label={T("What goes on it", "इस पर क्या होगा")} className="space-y-1">
            <p className="text-[12px] font-semibold text-muted">{T("What goes on it", "इस पर क्या होगा")}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([["text", T("Text", "Text"), T("Words about it", "शब्द / जानकारी")], ["photos", T("Photos", "Photos"), T("A photo gallery", "Photos की gallery")], ["products", T("Products", "Products"), T("Items with prices", "सामान और दाम")]] as [NewPageKind, string, string][]).map(([k, name, sub]) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`rounded-lg border px-2 py-1.5 text-left ${kind === k ? "border-brand bg-brand-soft/60 ring-1 ring-brand" : "border-border bg-surface hover:bg-brand-soft/30"}`}>
                  <span className="block text-[12.5px] font-semibold text-ink">{name}</span><span className="block text-[10.5px] leading-tight text-muted">{sub}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {addErr && <p role="alert" className="text-[12px] font-semibold text-danger">{addErr}</p>}
        <div className="flex items-center gap-2">
          <button type="button" disabled={addBusy} className="inline-flex items-center justify-center rounded-lg grad-brand px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-60" onClick={() => void addPage()}>{addBusy ? T("Adding…", "जुड़ रहा है…") : pick ? T("Put it here", "यहाँ रखें") : T("Add page", "Page जोड़ें")}</button>
          <button type="button" disabled={addBusy} className={BTN} onClick={() => { setAt2(""); setAddErr(""); }}>{T("Cancel", "रहने दें")}</button>
        </div>
        {!pick && <p className="text-[11px] text-muted">{kind === "photos" ? T("The page is made at once. Add its photos right after — until then it shows its first line.", "Page तुरंत बन जाता है। उसके बाद photos डालें — तब तक उस पर पहली लाइन दिखेगी।")
          : kind === "products" ? T("The page is made at once. Add its items right after — until then it shows its first line.", "Page तुरंत बन जाता है। उसके बाद सामान डालें — तब तक उस पर पहली लाइन दिखेगी।")
          : T("A new page is made at once with one starter line. You can write its text and add photos right after.", "नया page तुरंत बन जाता है, एक शुरुआती लाइन के साथ। उसके बाद उसका text और photo डाल सकते हैं।")}</p>}
      </div>
    );
  };

  /** What a line of the menu says about its page when the website does not show that page right now. */
  const stateNote = (id: string) => {
    const pg = pageOf(id);
    if (!pg?.state) return null;
    return (
      <p className="basis-full text-[11.5px] text-[#8a5a00]">
        {pg.state === "hidden" ? T("This page is switched off, so it is not on the website.", "यह page बंद है, इसलिए website पर नहीं है।")
          : pg.state === "empty" ? T("This page is empty, so it is not on the website yet.", "यह page खाली है, इसलिए अभी website पर नहीं है।")
          : T("Shows by itself once you make a daily poster.", "रोज़ का poster बनते ही यह अपने-आप दिखेगा।")}{" "}
        {pg.state === "hidden" && <button type="button" className="font-semibold text-brand-ink underline" onClick={() => p.onShowPage(id)}>{T("Switch it on", "चालू करें")}</button>}
        {pg.state === "empty" && <button type="button" className="font-semibold text-brand-ink underline" onClick={() => p.onEditPage(id)}>{T("Add its text & photos", "Text और photo डालें")}</button>}
      </p>
    );
  };

  const body: Record<string, ReactNode> = {
    design: (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg border border-border px-3 py-2">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-[13px]">{T("Header stays on top while scrolling", "Scroll करते समय header ऊपर टिका रहे")}
            <Help label={T("What is this?", "यह क्या है?")}>{T("On: the header stays in view while people move down the page. Off: it goes up with the page.", "चालू: नीचे जाने पर भी header दिखता रहता है। बंद: header page के साथ ऊपर चला जाता है।")}</Help></span>
          <input type="checkbox" className="h-5 w-5 shrink-0" aria-label={T("Header stays on top while scrolling", "Scroll करते समय header ऊपर टिका रहे")} checked={header?.sticky !== false} onChange={(e) => put({ sticky: e.target.checked ? undefined : false })} />
        </div>
        <p className="text-[12px] text-muted">{T("Tap a design. The website on the left changes at once.", "कोई design दबाएँ। बाईं तरफ़ website तुरंत बदलती है।")}</p>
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
          : <p className={WARN}>{T("This line needs your phone number or address. You have not added them yet, so it is not shown.", "इस पट्टी के लिए phone number या पता चाहिए। अभी दोनों नहीं हैं, इसलिए पट्टी नहीं दिखेगी।")} <button type="button" className="font-semibold underline" onClick={p.onNumbers}>{T("Add them", "जोड़ें")}</button></p>)}
        <p className="text-[11.5px] text-muted">{T("Each design has its own look on a phone too: the dark band and the pill stay, the big name sits in the middle, Call and WhatsApp show as round buttons.", "हर design phone पर भी अलग दिखता है: गहरी पट्टी और गोल पट्टी वैसी ही रहती हैं, बड़ा नाम बीच में, Call और WhatsApp गोल बटन बनकर दिखते हैं।")}</p>
        {header?.layout === "action" && !p.hasWa && !p.hasPhone && <p className={WARN}>{T("This design shows Call and WhatsApp buttons, but your website has no phone or WhatsApp number yet. Until you add one, it shows the usual button.", "यह design Call और WhatsApp बटन दिखाता है, पर website पर अभी phone या WhatsApp नंबर नहीं है। नंबर जोड़ने तक आम बटन दिखेगा।")} <button type="button" className="font-semibold underline" onClick={p.onNumbers}>{T("Add them", "जोड़ें")}</button></p>}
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
        {p.logoShown && padded && !p.logoBusy && <p className={NOTE}>{T("Your logo picture has empty space around it, so it looks small in the header. “Cut empty edges” fixes it — then press Save.", "आपकी logo photo के चारों तरफ़ खाली जगह है, इसलिए header में logo छोटा दिखता है। “खाली किनारे हटाएँ” दबाएँ — फिर Save करें।")}</p>}
        {trimErr && <p className={NOTE}>{trimErr}</p>}
        {full && p.logoUrl && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-semibold text-muted">{T("Logo size", "Logo का size")}</span>
            {([["s", T("Small", "छोटा")], ["", T("Medium", "मध्यम")], ["l", T("Large", "बड़ा")]] as ["s" | "l" | "", string][]).map(([k, name]) => (
              <button key={k || "m"} type="button" aria-pressed={(header?.logo ?? "") === k} onClick={() => put({ logo: k || undefined })} className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold ${(header?.logo ?? "") === k ? "border-brand bg-brand text-white" : "border-border text-ink hover:bg-brand-soft/40"}`}>{name}</button>
            ))}
          </div>
        )}
        {p.logoNote}
        <label className="block text-[12px] font-semibold text-muted">{T("Business name", "बिज़नेस का नाम")}
          <NameField value={p.name} onCommit={p.onName} />
        </label>
        <p className="text-[11px] text-muted">{T("The name changes everywhere on the website and the card.", "नाम website और card पर हर जगह बदलेगा।")}</p>
      </div>
    ),
    menu: (
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-1 text-[12px] text-muted">{T("Home is always first. Each box is one page in your menu, in this order.", "Home हमेशा पहले रहता है। हर डिब्बा आपके menu का एक page है, इसी क्रम में।")}
          {p.dropdowns && <Help label={T("Pages under a page", "Page के नीचे page")}>{T("Tap “+ Page under this” on a page. The pages you add there open from it like a list (a dropdown); the page itself still opens with a tap on its name.", "किसी page पर “+ इसके नीचे page” दबाएँ। वहाँ जोड़े pages उसी के नीचे list (dropdown) में खुलेंगे; उस page के नाम पर tap करने से वह page खुद खुलेगा।")}</Help>}</p>
        {!p.dropdowns && draft.some((it) => it.items?.length) && <p className={WARN}>{T("This website shows the pages under a page one after another, without a dropdown.", "यह website किसी page के नीचे वाले pages को एक के बाद एक दिखाती है, dropdown नहीं बनता।")}</p>}
        {draft.length === 0 && <p className="rounded-lg border border-dashed border-border px-3 py-3 text-[12.5px] text-muted">{T("Your website has only the home page. Add a page below.", "Website पर अभी सिर्फ़ home page है। नीचे से page जोड़ें।")}</p>}
        {draft.map((it, i) => {
          const subs = it.items ?? [];
          const canHold = p.dropdowns && !it.off && subs.length < HEADER_LIMITS.children;
          return (
            <div key={it.page} className={`space-y-1.5 rounded-xl border p-2 ${subs.length ? "border-brand/40 bg-brand-soft/20" : "border-border"}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                {nameLine(it.page, false, <><span className={it.off ? "text-muted line-through" : "text-ink"}>{nameOf(it.page)}</span>
                  {subs.length > 0 && p.dropdowns && <span className="ml-1.5 rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink">▾ {T(`${subs.length} under it`, `नीचे ${subs.length}`)}</span>}
                  {it.off && <span className="ml-1.5 rounded bg-ink/10 px-1.5 py-0.5 text-[10px] font-semibold text-muted">{T("hidden from menu", "menu से छुपा")}</span>}</>)}
                <input className={`${FIELD} min-w-0 flex-1`} value={it.label ?? ""} maxLength={HEADER_LIMITS.label} placeholder={T("Name in menu (optional)", "Menu में नाम (ज़रूरी नहीं)")} aria-label={`${nameOf(it.page)} — ${T("name in menu", "menu में नाम")}`} onChange={(e) => menu(menuOps.label(draft, it.page, e.target.value))} />
                <button type="button" className={IB} aria-label={T("Move up", "ऊपर")} title={T("Move up", "ऊपर")} disabled={i === 0} onClick={() => menu(menuOps.move(draft, i, -1))}><ArrowUp className="h-4 w-4" /></button>
                <button type="button" className={IB} aria-label={T("Move down", "नीचे")} title={T("Move down", "नीचे")} disabled={i === draft.length - 1} onClick={() => menu(menuOps.move(draft, i, 1))}><ArrowDown className="h-4 w-4" /></button>
                <button type="button" className={IB} aria-pressed={!it.off} aria-label={it.off ? T("Hidden from the menu — tap to show", "Menu से छुपा है — दिखाने के लिए दबाएँ") : T("Shown in the menu — tap to hide", "Menu में दिखता है — छुपाने के लिए दबाएँ")} title={it.off ? T("Hidden from the menu — tap to show", "Menu से छुपा है — दिखाने के लिए दबाएँ") : T("Shown in the menu — tap to hide", "Menu में दिखता है — छुपाने के लिए दबाएँ")} onClick={() => menu(menuOps.off(draft, it.page, !it.off))}>{it.off ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                {stateNote(it.page)}
              </div>
              {subs.map((c, k) => (
                <div key={c.page} className="ml-4 flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-surface p-1.5">
                  {nameLine(c.page, true, <span className="text-ink">{nameOf(c.page)}</span>)}
                  <input className={`${FIELD} min-w-0 flex-1`} value={c.label ?? ""} maxLength={HEADER_LIMITS.label} placeholder={T("Name in menu (optional)", "Menu में नाम (ज़रूरी नहीं)")} aria-label={`${nameOf(c.page)} — ${T("name in menu", "menu में नाम")}`} onChange={(e) => menu(menuOps.label(draft, c.page, e.target.value))} />
                  <button type="button" className={IB} aria-label={T("Move up", "ऊपर")} title={T("Move up", "ऊपर")} disabled={k === 0} onClick={() => menu(menuOps.moveSub(draft, it.page, k, -1))}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className={IB} aria-label={T("Move down", "नीचे")} title={T("Move down", "नीचे")} disabled={k === subs.length - 1} onClick={() => menu(menuOps.moveSub(draft, it.page, k, 1))}><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" className={`${BTN} shrink-0 px-2 py-1.5 text-[11.5px]`} title={T("Make it a line of its own in the menu", "इसे menu में अलग लाइन बनाएँ")} onClick={() => menu(menuOps.under(draft, c.page, ""))}>{T("Take out", "बाहर निकालें")}</button>
                  {stateNote(c.page)}
                </div>
              ))}
              {at2 === it.page ? addForm(it.page)
                : canHold && <button type="button" className="ml-4 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-brand-ink hover:bg-brand-soft/50" onClick={() => openAdd(it.page)}><Plus className="h-3.5 w-3.5" />{T("Page under this", "इसके नीचे page")}</button>}
            </div>
          );
        })}
        {draft.length > 0 && <p className="flex flex-wrap items-center gap-1 text-[11.5px] text-muted">{T("Arrows move a page. The eye hides it from the menu.", "तीर से page आगे-पीछे होता है। आँख से menu में छुपता है।")}
          <Help label={T("More about these buttons", "इन बटनों के बारे में")}>{T("“Name in menu” is a shorter name for the menu only; leave it empty to use the page's own name. The eye hides a page from the menu only — the page stays on your website. The pencil changes the page's own name; the bin removes the page.", "“Menu में नाम” सिर्फ़ menu के लिए छोटा नाम है; खाली छोड़ें तो page का अपना नाम दिखेगा। आँख page को सिर्फ़ menu से छुपाती है — page website पर रहता है। पेंसिल से page का अपना नाम बदलता है; डिब्बे से page हट जाता है।")}</Help></p>}
        {at2 === "top" ? addForm("") : (
          <button type="button" className={`${BTN} border-brand text-brand-ink`} disabled={pages.length >= 29} onClick={() => openAdd("top")}><Plus className="h-4 w-4" />{T("Add a page", "Page जोड़ें")}</button>
        )}
        {added && (
          <p className="rounded-lg border border-good/40 bg-good/10 px-3 py-2 text-[12.5px] text-ink">
            {T(`Page “${added}” is added and is in your menu.`, `Page “${added}” जुड़ गया और menu में आ गया।`)}{" "}
            {addedPage && <button type="button" className="font-semibold text-brand-ink underline" onClick={() => p.onEditPage(addedPage.id)}>{T("Write its text & add photos →", "इसका text और photo डालें →")}</button>}
          </p>
        )}
        {full && draft.some((it) => it.items?.length) && (
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-[12.5px]">
            <span>{T("On a phone, open the pages under a page with a ▾", "Phone पर नीचे वाले pages ▾ दबाकर खुलें")}</span>
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={header?.fold === true} onChange={(e) => put({ fold: e.target.checked ? true : undefined })} />
          </label>
        )}
        {p.dropdowns && <p className="text-[11px] text-muted">{T("If all the lines do not fit in the header, the last ones go under “More” by themselves.", "सारी लाइनें header में न आएँ तो आख़िरी वाली अपने-आप “More” में चली जाती हैं।")}</p>}
        {header?.menu && <button type="button" className="text-[12px] font-semibold text-muted underline" onClick={() => { if (window.confirm(T("Remove your menu order, names and pages under pages? The pages stay.", "Menu का क्रम, नाम और नीचे लगे pages हटा दें? Pages बने रहेंगे।"))) put({ menu: undefined }); }}>{T("Start the menu again (automatic)", "Menu फिर से शुरू करें (अपने-आप)")}</button>}
      </div>
    ),
    line: (
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-1 text-[12px] text-muted">{T("A thin line at the top of the website for an offer or news.", "Website के ऊपर offer या ख़बर की एक पतली लाइन।")}
          <Help label={T("How it works", "यह कैसे चलता है")}>{T("Write the line and press its own Save button here — it is kept at once. Leave it empty for no line.", "लाइन लिखें और यहीं का Save बटन दबाएँ — यह तुरंत लग जाती है। लाइन न चाहिए तो खाली छोड़ें।")}</Help></p>
        {p.lineSlot}
      </div>
    ),
    button: (() => {
      const kind = header?.cta?.kind ?? "";
      const pageOk = livePages.some((x) => x.id === header?.cta?.page);
      const opts: [HeaderCtaKind | "", string, boolean][] = [
        ["", T("Automatic", "अपने-आप"), true],
        ["whatsapp", "WhatsApp", p.hasWa],
        ["call", T("Call", "Call"), p.hasPhone],
        ["page", T("Open a page", "कोई page खोले"), livePages.length > 0],
        ["map", T("Directions", "रास्ता (Map)"), p.hasMap],
        ["none", T("No button", "बटन नहीं"), true],
      ];
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {opts.map(([k, label, ok]) => (
              <button key={k || "auto"} type="button" disabled={!ok} aria-pressed={kind === k}
                onClick={() => put({ cta: k === "" ? undefined : k === "page" ? { kind: "page", page: pageOk ? header!.cta!.page : livePages[0].id, ...(header?.cta?.label ? { label: header.cta.label } : {}) } : { kind: k, ...(header?.cta?.label && k !== "none" ? { label: header.cta.label } : {}) } })}
                className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold disabled:opacity-40 ${kind === k ? "border-brand bg-brand text-white" : "border-border text-ink hover:bg-brand-soft/40"}`}>{label}</button>
            ))}
            <Help label={T("What do these do?", "ये क्या करते हैं?")}>{T("Automatic: WhatsApp (or Call), shown after the visitor scrolls down. Directions opens your shop on Google Maps. The others show your choice from the top of every page.", "अपने-आप: WhatsApp (या Call), नीचे scroll करने पर दिखता है। रास्ता (Map) से Google Maps पर आपकी दुकान का रास्ता खुलता है। बाकी में आपकी पसंद का बटन हर page पर ऊपर से दिखता है।")}</Help>
          </div>
          {!p.hasMap && <p className="text-[11.5px] text-muted">{T("Directions is grey because no address or Maps link is saved.", "रास्ता (Map) बंद है क्योंकि पता या Maps link नहीं है।")} <button type="button" className="font-semibold text-brand-ink underline" onClick={p.onNumbers}>{T("Add address", "पता जोड़ें")}</button></p>}
          {(!p.hasWa || !p.hasPhone) && <p className={WARN}>{!p.hasWa && !p.hasPhone ? T("WhatsApp and Call are grey because no number is saved.", "WhatsApp और Call बंद हैं क्योंकि कोई number नहीं है।") : !p.hasWa ? T("WhatsApp is grey because no WhatsApp number is saved.", "WhatsApp बंद है क्योंकि WhatsApp number नहीं है।") : T("Call is grey because no phone number is saved.", "Call बंद है क्योंकि phone number नहीं है।")} <button type="button" className="font-semibold underline" onClick={p.onNumbers}>{T("Add number", "Number जोड़ें")}</button></p>}
          {kind === "page" && (
            <label className="block text-[12px] font-semibold text-muted">{T("Which page", "कौन सा page")}
              <select className={`${FIELD} mt-1`} value={pageOk ? header!.cta!.page : ""} onChange={(e) => { if (e.target.value) put({ cta: { ...header!.cta!, page: e.target.value } }); }}>
                {!pageOk && <option value="">{T("That page is not on the website — choose a page", "वह page website पर नहीं है — page चुनें")}</option>}
                {livePages.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
            </label>
          )}
          {kind && kind !== "none" && (
            <label className="block text-[12px] font-semibold text-muted">{T("Words on the button (optional)", "बटन पर लिखे शब्द (ज़रूरी नहीं)")}
              <input className={`${FIELD} mt-1`} maxLength={HEADER_LIMITS.cta} value={header?.cta?.label ?? ""} placeholder={kind === "call" ? T("Call", "कॉल") : kind === "map" ? T("Directions", "रास्ता देखें") : kind === "page" ? nameOf(header?.cta?.page ?? "") : T("Enquire", "पूछें")} onChange={(e) => { const { label: _l, ...rest } = header!.cta!; void _l; put({ cta: e.target.value ? { ...rest, label: e.target.value } : rest }); }} />
            </label>
          )}
          <p className="text-[11px] text-muted">{kind === "none" ? T("No button in the header. The phone menu still has WhatsApp and Call.", "Header में बटन नहीं रहेगा। Phone के menu में WhatsApp और Call रहेंगे।")
            : kind ? T("Your button shows from the top of every page; on a phone it is inside the menu.", "आपका बटन हर page पर ऊपर से दिखेगा; phone पर यह menu के अंदर रहता है।")
            : T("Automatic: WhatsApp (or Call), shown once the visitor scrolls past the banner.", "अपने-आप: WhatsApp (या Call), banner के नीचे जाने पर दिखता है।")}</p>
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
    <section className="space-y-2 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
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
      {!full && <p className={NOTE}>{T("This design has its own header: here you set the logo, the name, the menu and the announcement line. Its look and button are part of the design.", "इस design का अपना header है: यहाँ logo, नाम, menu और सूचना की लाइन बदलें। उसका रूप और बटन design का हिस्सा हैं।")}</p>}
      {steps.map((s, i) => {
        const on = openK === s.k;
        return (
          <div key={s.k} className="rounded-xl border border-border">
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
