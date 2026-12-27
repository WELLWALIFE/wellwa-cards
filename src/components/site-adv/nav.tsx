"use client";
// The advanced website's page shell (owner, 16 Oct 2026: "one scrolling page" was not a website): the list of pages and their
// addresses, a header that condenses once the visitor scrolls, a full-screen menu on phones, a scroll-progress hairline, the
// breadcrumb of inner pages and the phone's sticky action bar. Pages themselves are in pages.tsx, the composition in index.tsx.
//
// Everything here reads the spec's seed for its small choices (header layout, masthead style), so two businesses do not share a
// shell any more than they share a hero. No colour, radius or font is written here: the root's tokens (advancedVars) carry them.
import { isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import type { Card, CardPage } from "@/lib/types";
import { hash32, livePages, pageRole, type AdvPageRole, type AdvancedSpec, homeSlugOf } from "@/lib/site-advanced";
import type { AdvCtx } from "@/components/site-adv/shared";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { drawnLayout, fitMenu, headerOf, menuTargets, menuUrl, resolveMenu, secondCta, type HeaderCta, type MenuNode, type MenuTarget, type SiteHeader } from "@/lib/site-header";
import { partOnShow } from "@/lib/home-parts";
import { INDIC } from "@/components/site-adv/theme";

/* ================= the list of pages ================= */

export type AdvPageEntry = {
  /** CardPage.id ("updates" for the Updates page): what a stored menu names a page by (a slug changes on a rename). */
  id: string;
  /** The home page (never a line of the menu: every header draws its own Home link). */
  home?: boolean;
  slug: string;
  role: AdvPageRole | "updates";
  /** The label as stored (the owner's words: run it through `t`) or, for pages made here, an `owner: false` interface string. */
  label: string;
  owner: boolean;
  href: string;
  /** Shown in the header menu (the footer and the phone menu list every page). */
  primary: boolean;
  /** A menu line that is no page: a link, or a part of the home page. Its `slug` is the line's own id; `goto` knows what to do with it. */
  to?: MenuTarget;
};
export type AdvPages = {
  /** Every page of the website in menu order, home first. */
  list: AdvPageEntry[];
  /** The menu as the owner arranged it (editor → Header; lib/site-header.ts): the pages other than home in menu order, some under
   *  dropdowns. With nothing stored it is `list` without home. `list` itself is never reordered — pages are found in it by role. */
  menu: MenuNode<AdvPageEntry>[];
  /** The menu's lines that are no pages (never in `list`). */
  extras: AdvPageEntry[];
  /** The owner's header settings, or null (every header then draws what it always drew). */
  header: SiteHeader | null;
  /** Slug of the home page. */
  home: string;
  /** Slug of the page on screen (an item's own page shows its catalogue as active). */
  active: string;
  byRole: (role: AdvPageEntry["role"]) => AdvPageEntry | undefined;
  /** The page a home-page section belongs to ("services" -> the catalogue, "visit" -> contact...), when the site has one. */
  forSection: (key: string) => AdvPageEntry | undefined;
};
/** What variants receive in `x` beyond AdvCtx: the page list and the address of a section's page. The renderer always passes it,
 *  so a variant may read `(x as AdvCtxPlus).pages` (e.g. a footer listing real pages, a "see all" link to the catalogue). */
export type AdvCtxPlus = AdvCtx & { pages: AdvPages; sectionHref: (key: string) => string };

/** Menu order: what is sold first, then who we are, the photos, any other page, the updates, and contact last. */
const RANK: Record<AdvPageEntry["role"], number> = { home: 0, catalogue: 1, about: 2, gallery: 3, page: 4, faq: 5, updates: 6, contact: 7 };
/** The page a home-page section links to. */
const SECTION_ROLE: Record<string, AdvPageEntry["role"]> = {
  about: "about", process: "about", trust: "about", services: "catalogue", gallery: "gallery", proof: "about", faq: "contact", visit: "contact", cta: "contact",
};

export function buildPages(card: Card, opts: { hrefFor: (slug: string) => string; hasUpdates: boolean; active: string; hi: boolean }): AdvPages {
  const live = livePages(card);
  const first = homeSlugOf(card);
  const rows = live.map((p: CardPage): AdvPageEntry => {
    const role = p.slug === first ? "home" : pageRole(card, p);
    // The About and Gallery pages made for the advanced site (withAdvancedPages) are interface words, said in the visitor's language.
    const made = p.id === "adv-about" ? (opts.hi ? "हमारे बारे में" : "About") : p.id === "adv-gallery" ? (opts.hi ? "फ़ोटो" : "Gallery") : "";
    return { id: p.id, ...(role === "home" ? { home: true } : {}), slug: p.slug, role, label: made || p.label, owner: !made, href: opts.hrefFor(p.slug), primary: false };
  });
  if (opts.hasUpdates) rows.push({ id: "updates", slug: "updates", role: "updates", label: opts.hi ? "अपडेट" : "Updates", owner: false, href: opts.hrefFor("updates"), primary: false });
  // The menu is the owner's order of pages (Home first, Updates last); every one is in the full menu (19 Nov 2026). `primary` is
  // kept for other readers: the header itself puts what does not fit under "More" (AdvHeader).
  const list = [...rows.filter((e) => e.role === "home"), ...rows.filter((e) => e.role !== "home")];
  void RANK;
  list.forEach((e, i) => { e.primary = e.role !== "home" && i <= 6; });
  const home = list.find((e) => e.role === "home")?.slug ?? first;
  const byRole: AdvPages["byRole"] = (role) => list.find((e) => e.role === role);
  const header = headerOf(card);
  // (a part of Home said on one design leads to the section that stands for it in the design on show: lib/home-parts.ts partOnShow)
  const extras = menuTargets(header, (sec) => !!partOnShow(card, sec)).map((l): AdvPageEntry => ({ id: l.id, slug: l.id, role: "page", label: l.label, owner: true, href: l.url ?? opts.hrefFor(home), primary: false, to: l.url ? { url: l.url } : { sec: partOnShow(card, l.sec ?? "") } }));
  return { list, extras, menu: resolveMenu([...list, ...extras], header), header, home, active: opts.active, byRole, forSection: (key) => (SECTION_ROLE[key] ? byRole(SECTION_ROLE[key]) : undefined) };
}

/* ================= small choices from the seed ================= */

export type Chrome = { header: "bar" | "split"; mast: "ink" | "type" | "split" | "poster" };
/** The inner pages' masthead under each banner made for a kind of work (heroes-trade.tsx). */
const TRADE_MAST: [Chrome["mast"], string[]][] = [
  ["ink", ["call-curve", "nameplate", "blueprint", "noticeboard", "speed", "stage"]],
  ["type", ["front-page", "device", "shade-fan", "ticket", "letterhead", "open-book"]],
  ["poster", ["shelf", "photo-columns", "jharokha"]],
  ["split", ["menu-board", "front-desk", "seal", "postcards", "thali", "path"]],
];
export function chromeOf(spec: AdvancedSpec): Chrome {
  const h = hash32(`${spec.seed}|chrome`);
  const hero = spec.hero;
  const mast: Chrome["mast"] = TRADE_MAST.find(([, ids]) => ids.includes(hero))?.[0] ??
    (hero === "editorial-marquee" || hero === "masthead" ? "type"
    : hero === "centered-minimal" || hero === "stacked-poster" ? "poster"
    : hero === "split-frame" || hero === "mosaic" ? (h % 2 ? "split" : "type")
    : hero === "full-bleed" || hero === "glass-card" || hero === "video-first" || hero === "diagonal" ? (h % 3 === 0 ? "split" : "ink")
    : (["ink", "type", "split", "poster"] as const)[h % 4]);
  // Always the bar (16 Dec 2026): the split one only holds a logo picture and a short menu, so it is the owner's choice, never ours.
  return { header: "bar", mast };
}

/* ================= hooks ================= */

/** Scrolled past `at` px: the header condenses. Passive listener, one state flip. */
export function useScrolled(at = 24): boolean {
  const [s, setS] = useState(false);
  useEffect(() => {
    const on = () => setS(window.scrollY > at);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [at]);
  return s;
}

/** The scroll-progress hairline: `--nv-p` (0..1) is written straight to the element, so scrolling never re-renders the page. */
export function ScrollProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let raf = 0;
    const set = () => {
      raf = 0;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      el.style.setProperty("--nv-p", h > 0 ? String(Math.min(1, Math.max(0, window.scrollY / h))) : "0");
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(set); };
    set(); window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return <div ref={ref} className="nv-progress" aria-hidden="true"><i /></div>;
}

/* ================= header + menu ================= */

/** The circle of the phone menu opens from the button, wherever the button is; the links start under the header. */
function placeMenu(m: HTMLElement | null, b: HTMLElement | null, head: HTMLElement | null) {
  if (!m) return;
  const r = b?.getBoundingClientRect();
  if (r && r.width) { m.style.setProperty("--nv-cx", `${Math.round(r.left + r.width / 2)}px`); m.style.setProperty("--nv-cy", `${Math.round(r.top + r.height / 2)}px`); }
  m.style.setProperty("--nv-hb", `${Math.round(head?.getBoundingClientRect().bottom ?? 60)}px`);
}

type HeaderProps = {
  x: AdvCtxPlus;
  name: string;
  logo?: ReactNode;
  scrolled: boolean;
  /** No longer read (16 Dec 2026): on a computer the button always shows, on a phone it is in the menu and the bottom bar. */
  showCta?: boolean;
  lang: ReactNode;
  chrome: Chrome;
  onHome: () => void;
  /** "Log in" and "Get started" (the joining link): a Shubhora partner's website only (site.signupNav). */
  startHref?: string;
};

export function AdvHeader({ x, name, logo, scrolled, lang, chrome, onHome, startHref }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { pages } = x;
  const hd = pages.header;
  // The mark's slot: the owner's logo picture (a Pic with a src) is header.logo; the name set as a wordmark is header.name.
  const hasPic = isValidElement<{ src?: string }>(logo) && !!logo.props.src;
  // The owner's layout (editor → Header) or, with none chosen, the one the design picked for itself. The retired ones are drawn as
  // their stand-in: lean as bar, split as name (16 Dec 2026: with no logo picture split drew exactly like bar).
  const layout = drawnLayout(hd?.layout ?? chrome.header);
  /** The two-row designs: the name on the first row, the pages on the second. */
  const tworow = layout === "center" || layout === "name";
  // "Home" is always the first link (owner, 20 Oct 2026): the logo alone was not read as the way back to the first page.
  const homeEntry = pages.list.find((e) => e.role === "home");
  // The lines after Home: the owner's lines (a dropdown is one line) or, with none stored, the pages in order. What does not fit
  // goes under "More" instead of leaving the bar: 5 on one row (4 in Hindi, its words are wider), 8 on the second row of "center" and
  // "name" (that row also wraps, so no page is ever cut off: 9 left Look_1..3 out of sight on a narrow computer, 16 Dec 2026), 4 beside
  // the two buttons of "action" and in the shorter pill of "float".
  const more = x.ui("More", "और");
  // ---- the buttons at the right: which ones (drawn further down) ----
  // The owner's choice (editor → Header) when there is one; with none: WhatsApp, else Call, as it always was.
  const own0 = hd?.cta;
  const pageOf = (c?: HeaderCta) => (c?.kind === "page" ? pages.list.find((e) => e.id === c.page) : undefined);
  const ctaPage = pageOf(own0);
  const ctaLink = own0?.kind === "link" ? menuUrl(own0.url) : "";
  const own = (own0?.kind === "page" && !ctaPage) || (own0?.kind === "link" && !ctaLink) || (own0?.kind === "map" && !mapOf(x)) ? undefined : own0;
  const wantCall = own?.kind === "call" && !!x.phone;
  const map = own?.kind === "map" ? mapOf(x) : "";
  // The kind of the first button; the phone menu's main button is the same one, the others stand beside it, plain.
  const mainKind = map ? "map" : ctaPage ? "page" : ctaLink ? "link" : wantCall ? "call" : x.wa ? "whatsapp" : "call";
  // The second button, when the owner added one that can work here and is not the first again.
  const own2 = secondCta(hd, { kind: mainKind, page: own?.page, url: own?.url }, (c) => (c.kind === "whatsapp" ? !!x.wa : c.kind === "call" ? !!x.phone : c.kind === "map" ? !!mapOf(x) : c.kind === "page" ? !!pageOf(c) : true));
  const max = tworow ? (x.hi ? 6 : 8) : layout === "action" || layout === "float" || own2 ? (x.hi ? 3 : 4) : (x.hi ? 4 : 5);
  const nodes: MenuNode<AdvPageEntry>[] = fitMenu(pages.menu, max, more);
  const place = () => placeMenu(menuRef.current, burger.current, headRef.current);
  const [dd, setDd] = useState("");
  /** The phone menu's page whose pages under it are shown (when the owner folds them). */
  const [unfold, setUnfold] = useState<string | null>(null);
  useEffect(() => {
    if (!dd) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setDd(""); };
    const out = (e: MouseEvent) => { if (!(e.target as HTMLElement | null)?.closest?.(".nv-dd")) setDd(""); };
    window.addEventListener("keydown", key); document.addEventListener("click", out);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("click", out); };
  }, [dd]);
  const go = (e: React.MouseEvent, slug: string) => {
    e.preventDefault(); setOpen(false); setDd("");
    if (x.goto) x.goto(slug); else x.jump(slug);
  };
  // The menu locks the page behind it, closes on Escape, and hands focus back to the button.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    root.dataset.navOpen = "";
    // The links start under the header, wherever the header is (at the very top of a page it sits below the announcement strips).
    placeMenu(menuRef.current, burger.current, headRef.current);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); burger.current?.focus(); } };
    window.addEventListener("keydown", key);
    const first = document.querySelector<HTMLElement>(".nv-menu a");
    first?.focus({ preventScroll: true });
    return () => { root.style.overflow = prev; delete root.dataset.navOpen; window.removeEventListener("keydown", key); };
  }, [open]);
  // A wide window has no menu: leaving it open across a resize would lock a page with nothing to close it.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1100px)");
    const on = () => { if (mq.matches) setOpen(false); };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const label = (e: AdvPageEntry) => (e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label);
  // A line's words: the owner's menu name for it when set, else the page's own.
  const words = (e: AdvPageEntry, own?: string) => (own ? x.t(own) : label(e));
  const link = (e: AdvPageEntry, own?: string) => (
    <a key={e.slug} href={e.href} className="nv-link" aria-current={pages.active === e.slug ? "page" : undefined} onClick={(ev) => go(ev, e.slug)}>{words(e, own)}</a>
  );
  // A dropdown: a button that opens the pages under it (hover or tap; Escape or a tap elsewhere closes it). Its name is the owner's
  // own words, except "More", which is ours.
  /** The mouse is over an open dropdown: its click must not shut what its hover just opened. */
  const hov = useRef(false);
  const node = (n: MenuNode<AdvPageEntry>) => {
    if (n.kind === "page") return link(n.entry, n.label);
    const on = n.items.some((c) => c.entry.slug === pages.active) || n.parent?.entry.slug === pages.active;
    const isOpen = dd === n.id;
    const toggle = () => setDd(isOpen && !hov.current ? "" : n.id);
    return (
      <div key={`g-${n.id}`} className="nv-dd" data-open={isOpen ? "" : undefined}
        onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setDd(""); }} onPointerEnter={(e) => { if (e.pointerType === "mouse") { hov.current = true; setDd(n.id); } }} onPointerLeave={(e) => { if (e.pointerType === "mouse") { hov.current = false; setDd(""); } }}>
        {n.parent ? (
          // A page with pages under it: its name opens the page, the arrow beside it (or the mouse over it) shows the pages under it.
          <>
            <a href={n.parent.entry.href} className="nv-link nv-dd-btn" aria-current={pages.active === n.parent.entry.slug ? "page" : undefined} data-on={on ? "" : undefined} onClick={(ev) => go(ev, n.parent!.entry.slug)}>{words(n.parent.entry, n.parent.label)}</a>
            <button type="button" className="nv-dd-tog" aria-haspopup="true" aria-expanded={isOpen} aria-label={x.ui("Pages under ", "इसके pages: ") + words(n.parent.entry, n.parent.label)} onClick={toggle}><i aria-hidden="true" /></button>
          </>
        ) : (
          <button type="button" className="nv-link nv-dd-btn" aria-haspopup="true" aria-expanded={isOpen} data-on={on ? "" : undefined} onClick={toggle}>
            {n.id === "more" ? n.label : x.t(n.label)}<i aria-hidden="true" />
          </button>
        )}
        <div className="nv-dd-list" role="group" aria-label={n.parent ? words(n.parent.entry, n.parent.label) : n.label}>
          {n.items.map((c) => <a key={c.entry.slug} href={c.entry.href} aria-current={pages.active === c.entry.slug ? "page" : undefined} tabIndex={isOpen ? undefined : -1} onClick={(ev) => go(ev, c.entry.slug)}>{words(c.entry, c.label)}</a>)}
        </div>
      </div>
    );
  };
  const items: ReactNode[] = [...(homeEntry ? [link(homeEntry)] : []), ...nodes.map(node)];
  // A one-page website has no menu to show: a lone "Home" link to the page already open says nothing.
  const showLinks = items.length > 1;
  // The button. On a computer it shows from the top of the page (16 Dec 2026: hidden on the home banner, the most useful action was
  // missing there). The owner's words go on the button of the kind he chose, never on another (his "Chat on WhatsApp" on a Call button).
  const ownWords = (kind: string) => (own?.kind === kind && own.label) || (own2?.kind === kind && own2.label) || "";
  const ctaWords = (kind: string, en: string, hin: string) => { const w = ownWords(kind); return w ? x.t(w) : x.ui(en, hin); };
  const linkWords = (c?: HeaderCta) => (c?.label ? x.t(c.label) : x.ui("Open link", "Link खोलें"));
  const cta = own?.kind === "none" ? null
    : map ? <a href={map} target="_blank" rel="noreferrer" className="nv-cta btn-primary btn-sm" data-show="" onClick={() => x.track("nav-map")}><Icon name="pin" /> {ctaWords("map", "Directions", "रास्ता देखें")}</a>
    : ctaPage ? <a href={ctaPage.href} className="nv-cta btn-primary btn-sm" data-show="" data-slot="header.cta" onClick={(ev) => { x.track("nav-page"); go(ev, ctaPage.slug); }}>{own?.label ? x.t(own.label) : label(ctaPage)}</a>
    : ctaLink ? <a href={ctaLink} target="_blank" rel="noopener noreferrer" className="nv-cta btn-primary btn-sm" data-show="" data-slot="header.cta" onClick={() => x.track("nav-link")}>{linkWords(own)}</a>
    : x.wa && !wantCall
    ? <a href={x.waHref()} target="_blank" rel="noreferrer" className="nv-cta btn-primary btn-sm" data-show="" data-slot="contact.whatsapp" onClick={() => x.track("nav-whatsapp")}><Icon name="whatsapp" /> {ctaWords("whatsapp", "Enquire", "पूछें")}</a>
    : x.phone ? <a href={linkHref(x.phone.type, x.phone.value)} className="nv-cta btn-primary btn-sm" data-show="" data-slot="contact.phone" onClick={() => x.track("nav-call")}><Icon name="phone" /> {ctaWords("call", "Call", "कॉल")}</a> : null;
  const start = startHref ? (
    <>
      <a href="/login" className="nv-link nv-login" data-ui="">{x.ui("Log in", "लॉग इन")}</a>
      <a href={startHref} className="nv-start btn-ghost btn-sm" data-ui="" onClick={() => x.track("nav-start")}>{x.ui("Get started", "शुरू करें")}</a>
    </>
  ) : null;
  const brandSlot = hasPic ? "header.logo" : "header.name";
  const brand = (
    <a href={pages.list.find((e) => e.role === "home")?.href ?? "#"} className="nv-brand" data-slot={brandSlot} aria-label={`${name} — ${x.ui("home", "होम")}`} onClick={(e) => { e.preventDefault(); onHome(); }}>
      {logo}
      {/* "name" is the big name: with a logo picture the name still stands beside it */}
      {layout === "name" && hasPic && <b className="nv-bigname" data-slot="header.name">{x.t(name)}</b>}
    </a>
  );
  // "action": a Call and a WhatsApp button at the right (only those the card has). The owner's own button (a page, Directions) keeps
  // its place, with the WhatsApp (else Call) one beside it; "no button" is kept too. With neither number: the usual button.
  const tel = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const callBtn = x.phone ? <a key="call" href={tel} className="nv-cta nv-act-call btn-ghost btn-sm" data-slot="contact.phone" onClick={() => x.track("nav-call")}><Icon name="phone" /> {ctaWords("call", "Call", "कॉल")}</a> : null;
  const waBtn = x.wa ? <a key="wa" href={x.waHref()} target="_blank" rel="noreferrer" className="nv-cta nv-act-wa btn-primary btn-sm" data-slot="contact.whatsapp" onClick={() => x.track("nav-whatsapp")}><Icon name="whatsapp" /> {ownWords("whatsapp") ? x.t(ownWords("whatsapp")) : "WhatsApp"}</a> : null;
  // The second button (editor → Header → Buttons): plain, to the left of the first. `cls`: in the header, or in the phone's menu
  // (which always has WhatsApp and Call, so only the other kinds are added there).
  const page2 = pageOf(own2 ?? undefined);
  const second = (cls: string, from: string) => (!own2 ? null
    : own2.kind === "map" ? <a href={mapOf(x)} target="_blank" rel="noreferrer" className={cls} onClick={() => x.track(`${from}-map`)}><Icon name="pin" /> {ctaWords("map", "Directions", "रास्ता देखें")}</a>
    : page2 ? <a href={page2.href} className={cls} data-slot="header.cta" onClick={(ev) => { x.track(`${from}-page`); go(ev, page2.slug); }}>{own2.label ? x.t(own2.label) : label(page2)}</a>
    : own2.kind === "link" ? <a href={menuUrl(own2.url)} target="_blank" rel="noopener noreferrer" className={cls} data-slot="header.cta" onClick={() => x.track(`${from}-link`)}>{linkWords(own2)}</a>
    : from === "menu" ? null
    : own2.kind === "call" ? <a href={tel} className={cls} data-slot="contact.phone" onClick={() => x.track("nav-call")}><Icon name="phone" /> {ctaWords("call", "Call", "कॉल")}</a>
    : <a href={x.waHref()} target="_blank" rel="noreferrer" className={cls} data-slot="contact.whatsapp" onClick={() => x.track("nav-whatsapp")}><Icon name="whatsapp" /> {ownWords("whatsapp") ? x.t(ownWords("whatsapp")) : "WhatsApp"}</a>);
  const buttons = own2 ? <>{second("nv-cta nv-cta2 btn-ghost btn-sm", "nav")}{layout === "action" && mainKind === "whatsapp" && waBtn ? waBtn : cta}</> : layout !== "action" || own?.kind === "none" || (!callBtn && !waBtn) ? cta
    : map || ctaPage || ctaLink ? <>{cta}{waBtn ?? callBtn}</> : <>{callBtn}{waBtn}</>;
  // The phone's round buttons beside ☰: "action" has WhatsApp and Call, "name" one Call (else WhatsApp) at the right of the name.
  const waIcon = x.wa ? <a key="wa" href={x.waHref()} target="_blank" rel="noreferrer" className="nv-pi nv-pi-wa" aria-label="WhatsApp" data-slot="contact.whatsapp" onClick={() => x.track("nav-whatsapp")}><Icon name="whatsapp" /></a> : null;
  const callIcon = x.phone ? <a key="call" href={tel} className="nv-pi" aria-label={x.ui("Call", "कॉल करें")} data-slot="contact.phone" onClick={() => x.track("nav-call")}><Icon name="phone" /></a> : null;
  const pact = layout === "action" && (waIcon || callIcon) ? <div className="nv-pact">{waIcon}{callIcon}</div>
    : layout === "name" ? <div className="nv-pact">{callIcon ?? waIcon}</div> : null;
  // The strip's line on a phone: the town only (a whole address does not fit beside the number).
  const town = x.card.seo?.city?.trim() ?? "";
  const city = town ? x.t(town) : "";
  return (
    <>
      {/* The address-and-phone line stands over the header, outside it: it scrolls away with the page (no height change, no flicker). */}
      {layout === "strip" && (x.phone || addressOf(x)) ? (
        <div className="nv-strip">
          <div className="adv-wrap adv-wide">
            {/* an empty span keeps the phone at the right */}
            {addressOf(x) ? <span data-slot="visit.address"><Icon name="pin" /> <span className="nv-strip-full">{addressOf(x)}</span>{city && city !== addressOf(x) && <span className="nv-strip-city">{city}</span>}</span> : <span />}
            {x.phone && <a href={linkHref(x.phone.type, x.phone.value)} data-slot="contact.phone" onClick={() => x.track("strip-call")}><Icon name="phone" /> {x.phone.value}</a>}
          </div>
        </div>
      ) : null}
      <header ref={headRef} className="nv-head" data-style={layout} data-static={hd?.sticky === false ? "" : undefined} data-logo={hd?.logo} data-scrolled={scrolled ? "" : undefined} data-open={open ? "" : undefined}>
        <div className="adv-wrap adv-wide nv-row">
          {tworow ? (
            <>
              {brand}
              <div className="nv-right"><div className="nv-lang" data-ui="">{lang}</div>{start}{buttons}</div>
            </>
          ) : (
            <>
              {brand}
              {showLinks && <nav className="nv-links" aria-label={x.ui("Pages", "पेज")}>{items}</nav>}
              <div className="nv-right"><div className="nv-lang" data-ui="">{lang}</div>{start}{buttons}</div>
            </>
          )}
          {pact}
          <button ref={burger} type="button" className="nv-burger" aria-expanded={open} aria-controls="nv-menu" aria-label={open ? x.ui("Close menu", "मेन्यू बंद करें") : x.ui("Menu", "मेन्यू")} onClick={() => { if (!open) place(); setOpen(!open); }}>
            <i /><i />
          </button>
        </div>
        {tworow && showLinks && <div className="adv-wrap adv-wide nv-row2"><nav className="nv-links" aria-label={x.ui("Pages", "पेज")}>{items}</nav></div>}
        <ScrollProgress />
      </header>
      {/* The phone's menu: the whole screen, in the ink field, every page as a large numbered line. */}
      <div id="nv-menu" ref={menuRef} className="nv-menu hero-dark" data-open={open ? "" : undefined} inert={!open} role="dialog" aria-modal="true" aria-label={x.ui("Menu", "मेन्यू")}>
        <nav className="nv-menu-links" aria-label={x.ui("Pages", "पेज")}>
          {hd?.menu?.length
            // The owner's menu: Home, then its lines in order; a dropdown is its name over its pages (no tap needed to open it).
            ? [...(homeEntry ? [{ e: homeEntry, own: undefined as string | undefined, group: "", head: "" }] : []),
               ...pages.menu.flatMap((n) => (n.kind === "page" ? [{ e: n.entry, own: n.label, group: "", head: "" }]
                 // a page with pages under it: the page, then its pages a step in
                 : n.parent ? [{ e: n.parent.entry, own: n.parent.label, group: "", head: "", kids: n.items.length }, ...n.items.map((c) => ({ e: c.entry, own: c.label, group: "sub", head: "", of: n.parent!.entry.slug }))]
                 : n.items.map((c, k) => ({ e: c.entry, own: c.label, group: n.label, head: k === 0 ? n.label : "" }))))]
              // the owner's choice: pages under a page fold behind a ▾ beside it (those of the page being viewed start open)
              .filter((ln: { e: AdvPageEntry; own?: string; group: string; head: string; kids?: number; of?: string }, _k, all) => !(hd.fold && ln.of && (unfold ?? (all as { e: AdvPageEntry; of?: string }[]).find((l) => l.e.slug === pages.active)?.of) !== ln.of))
              .map((ln: { e: AdvPageEntry; own?: string; group: string; head: string; kids?: number; of?: string }, i, all) => {
                const { e, own: mine, group, head } = ln;
                const openNow = unfold ?? (all as { e: AdvPageEntry; of?: string }[]).find((l) => l.e.slug === pages.active)?.of ?? "";
                const a = (
                  <a href={e.href} style={{ ["--i" as string]: i }} data-sub={group ? "" : undefined} aria-current={pages.active === e.slug ? "page" : undefined} onClick={(ev) => go(ev, e.slug)}>
                    <small aria-hidden="true">{String(i + 1).padStart(2, "0")}</small>{e.role === "home" ? x.ui("Home", "होम") : words(e, mine)}
                  </a>
                );
                return (
                  <span key={e.slug} className="nv-menu-line" style={{ display: "contents" }}>
                    {head && <p className="nv-menu-group" style={{ ["--i" as string]: i }}>{x.t(head)}</p>}
                    {hd.fold && ln.kids ? (
                      <span className="nv-menu-pl">{a}<button type="button" className="nv-menu-tog" style={{ ["--i" as string]: i }} aria-expanded={openNow === e.slug} aria-label={x.ui("Pages under ", "इसके pages: ") + words(e, mine)} onClick={() => setUnfold(openNow === e.slug ? "" : e.slug)}><i aria-hidden="true" /></button></span>
                    ) : a}
                  </span>
                );
              })
            // Nothing stored: every page, as it always was.
            : pages.list.map((e, i) => (
              <a key={e.slug} href={e.href} style={{ ["--i" as string]: i }} aria-current={pages.active === e.slug ? "page" : undefined} onClick={(ev) => go(ev, e.slug)}>
                <small aria-hidden="true">{String(i + 1).padStart(2, "0")}</small>{label(e)}
              </a>
            ))}
        </nav>
        <div className="nv-menu-foot" style={{ ["--i" as string]: pages.list.length }}>
          {addressOf(x) ? <p className="nv-menu-addr" data-slot="visit.address"><Icon name="pin" /> {addressOf(x)}</p> : null}
          <div className="nv-menu-act">
            {startHref && <a className="btn-ghost" data-ui="" href={startHref} onClick={() => x.track("menu-start")}>{x.ui("Get started", "शुरू करें")}</a>}
            {map && <a className="btn-primary" href={map} target="_blank" rel="noreferrer" onClick={() => x.track("menu-map")}><Icon name="pin" /> {ctaWords("map", "Directions", "रास्ता देखें")}</a>}
            {ctaPage && <a className="btn-primary" data-slot="header.cta" href={ctaPage.href} onClick={(ev) => { x.track("menu-page"); go(ev, ctaPage.slug); }}>{own?.label ? x.t(own.label) : label(ctaPage)}</a>}
            {ctaLink && <a className="btn-primary" data-slot="header.cta" href={ctaLink} target="_blank" rel="noopener noreferrer" onClick={() => x.track("menu-link")}>{linkWords(own)}</a>}
            {second("btn-ghost", "menu")}
            {x.phone && mainKind === "call" && <a className="btn-primary" data-slot="contact.phone" href={linkHref(x.phone.type, x.phone.value)} onClick={() => x.track("menu-call")}><Icon name="phone" /> {ctaWords("call", "Call", "कॉल")}</a>}
            {x.wa && <a className={mainKind === "whatsapp" ? "btn-primary" : "btn-ghost"} data-slot="contact.whatsapp" href={x.waHref()} target="_blank" rel="noreferrer" onClick={() => x.track("menu-whatsapp")}><Icon name="whatsapp" /> {ownWords("whatsapp") ? x.t(ownWords("whatsapp")) : "WhatsApp"}</a>}
            {x.phone && mainKind !== "call" && <a className="btn-ghost" data-slot="contact.phone" href={linkHref(x.phone.type, x.phone.value)} onClick={() => x.track("menu-call")}><Icon name="phone" /> {ctaWords("call", "Call", "कॉल")}</a>}
          </div>
          <div className="nv-menu-lang" data-ui="">{lang}</div>
        </div>
      </div>
    </>
  );
}

/** Directions: the business's own Maps link, else the first address's, else a Maps search for the address (never invented). */
const mapOf = (x: AdvCtxPlus): string => {
  const own = x.mapLink?.value?.trim() ?? "";
  if (/^https?:\/\//i.test(own)) return own;
  for (const p of x.card.pages) for (const b of p.blocks) if (b.kind === "location") {
    if (/^https?:\/\//i.test((b.mapUrl ?? "").trim())) return b.mapUrl!.trim();
    if ((b.address ?? "").trim()) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address.trim())}`;
  }
  return "";
};
const addressOf = (x: AdvCtxPlus): string => {
  for (const p of x.card.pages) for (const b of p.blocks) if (b.kind === "location" && (b.address ?? "").trim()) return x.t(b.address.trim());
  return x.card.seo?.city ?? "";
};

/* ================= the owner's header buttons for a design that draws its own header ================= */

type CtaDraw = { kind: string; href: string; words: string; icon?: "whatsapp" | "phone" | "pin"; page?: string; out?: boolean };
/** One of the owner's header buttons, ready to draw; null = none is set, or it cannot work here (no number, the page is gone). */
function ctaOf(x: AdvCtxPlus, c: HeaderCta | null | undefined): CtaDraw | null {
  if (!c || c.kind === "none") return null;
  const say = (auto: string) => (c.label ? x.t(c.label) : auto);
  if (c.kind === "whatsapp") return x.wa ? { kind: c.kind, href: x.waHref(), words: say(x.ui("Enquire", "पूछें")), icon: "whatsapp", out: true } : null;
  if (c.kind === "call") return x.phone ? { kind: c.kind, href: linkHref(x.phone.type, x.phone.value), words: say(x.ui("Call", "कॉल")), icon: "phone" } : null;
  if (c.kind === "map") { const m = mapOf(x); return m ? { kind: c.kind, href: m, words: say(x.ui("Directions", "रास्ता देखें")), icon: "pin", out: true } : null; }
  if (c.kind === "page") { const e = x.pages.list.find((q) => q.id === c.page); return e ? { kind: c.kind, href: e.href, words: say(e.owner ? x.t(e.label) : e.label), page: e.slug } : null; }
  const url = menuUrl(c.url);
  return url ? { kind: c.kind, href: url, words: say(x.ui("Open link", "Link खोलें")), out: true } : null;
}
/** The same two settings as in AdvHeader above (site.header.cta / cta2). `base`: what the design's own button does; the owner's same choice
 *  without words of his own keeps that button ("auto"). */
function headCtas(x: AdvCtxPlus, base = ""): { first: CtaDraw | "auto" | null; second: CtaDraw | null } {
  const hd = x.pages.header, set = hd?.cta;
  const mine = ctaOf(x, set);
  const first = set?.kind === "none" ? null : mine && !(mine.kind === base && !set?.label) ? mine : "auto";
  const auto = base === "call" && x.phone ? "call" : base === "book" ? "none" : x.wa ? "whatsapp" : "call";
  const second = ctaOf(x, secondCta(hd, mine && set ? set : { kind: auto }, (c) => !!ctaOf(x, c)));
  return { first, second };
}
const CtaLink = ({ x, b, cls, go, from }: { x: AdvCtxPlus; b: CtaDraw; cls: string; go: (slug: string) => (ev: React.MouseEvent) => void; from: string }) => (
  <a className={cls} data-slot="header.cta" href={b.href} {...(b.out ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    onClick={(ev) => { x.track(`${from}-${b.kind}`); if (b.page) go(b.page)(ev); }}>{b.icon && <Icon name={b.icon} />}{b.words}</a>
);
/**
 * The button in the header of a whole-page design or of a bridal store: `children` is the design's own; the owner's button (editor →
 * Header → Buttons, the same setting as in the designs made of sections) stands in its place in the design's button style, the second one
 * plain at its left. With nothing set the header is what it always was. On a phone they are lines of the ☰ menu (MenuLinks).
 */
export function HeadCta({ x, go, base, cls, cls2, children }: {
  x: AdvCtxPlus; go: (slug: string) => (ev: React.MouseEvent) => void; base: "whatsapp" | "call" | "book"; cls: string; cls2: string; children?: ReactNode;
}): ReactNode {
  const { first, second } = headCtas(x, base);
  if (first === "auto" && !second) return children;
  return <span className="hm-cta">{second && <CtaLink x={x} b={second} cls={cls2} go={go} from="head2" />}{first === "auto" ? children : first && <CtaLink x={x} b={first} cls={cls} go={go} from="head" />}</span>;
}

/* ================= the owner's menu for a design that draws its own header ================= */

/**
 * The whole-page designs (campus, care, desk, estate, food, profile, showroom, the stores) each draw their own header. This gives
 * them the owner's menu (editor → Header) without each one learning its rules: the lines in his order, under his names, the
 * dropdowns he made. `link` is the design's own way of drawing a page (so a line looks as it always did); a dropdown's button is
 * an <a> too, so the design's "nav a" rules dress it like its neighbours, and its list is a small panel of its own (MENU_CSS).
 * With no menu stored it returns exactly what these headers drew before: the pages other than home, the first `max` on the bar.
 * `all`: the open (phone) menu — every line, a dropdown as its name over its pages.
 */
export function MenuLinks(p: MenuLinksProps) {
  const { first, second } = headCtas(p.x);
  // The owner's header buttons as lines of the menu on a phone, where the header has no room for them.
  const own = p.all || p.flatNarrow ? [first !== "auto" && first, second].filter((b): b is CtaDraw => !!b) : [];
  return <><MenuLines {...p} max={p.max && second ? p.max - 1 : p.max} />{own.length > 0 && <span className="hm-phone">{own.map((b, i) => <CtaLink key={i} x={p.x} b={b} cls="hm-line" go={p.go} from="menu" />)}</span>}</>;
}
type MenuLinksProps = {
  x: AdvCtxPlus; max?: number; all?: boolean;
  /** The strip scrolls sideways at 1024px and under (the stores): a list hung under it would be cut off, so there the dropdown's pages stand flat. */
  flatNarrow?: boolean;
  link: (e: AdvPageEntry, own?: string) => ReactNode;
  go: (slug: string) => (ev: React.MouseEvent) => void;
};
function MenuLines({ x, max, all, flatNarrow, link, go }: MenuLinksProps) {
  const [open, setOpen] = useState("");
  const hov = useRef(false);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(""); };
    const out = (e: MouseEvent) => { if (!(e.target as HTMLElement | null)?.closest?.(".hm-dd,.hm-fold")) setOpen(""); };
    window.addEventListener("keydown", key); document.addEventListener("click", out);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("click", out); };
  }, [open]);
  const rest = x.pages.list.filter((e) => e.role !== "home");
  if (!x.pages.header?.menu?.length) return <>{(all || !max ? rest : rest.slice(0, max)).map((e) => link(e))}</>;
  if (all) {
    // (the owner may fold them: editor → Header → Menu, "open the pages under a page with a ▾")
    const fold = x.pages.header?.fold === true;
    return <>{x.pages.menu.map((n) => {
      if (n.kind === "page") return link(n.entry, n.label);
      const isOpen = open === n.id, name = n.parent ? link(n.parent.entry, n.parent.label) : <span className="hm-head">{x.t(n.label)}</span>;
      return (
        <span key={`g-${n.id}`} className="hm-group" style={{ display: "contents" }}>
          {fold ? <span className="hm-fold" data-open={isOpen ? "" : undefined}>{name}<button type="button" aria-expanded={isOpen} aria-label={x.ui("Pages under it", "इसके pages")} onClick={() => setOpen(isOpen ? "" : n.id)}><i aria-hidden="true" /></button></span> : name}
          {(!fold || isOpen) && n.items.map((c) => link(c.entry, c.label))}
        </span>
      );
    })}</>;
  }
  const nodes = max ? fitMenu(x.pages.menu, max, x.ui("More", "और")) : x.pages.menu;
  return <>{nodes.map((n) => {
    if (n.kind === "page") return link(n.entry, n.label);
    const isOpen = open === n.id;
    const on = n.items.some((c) => c.entry.slug === x.pages.active) || n.parent?.entry.slug === x.pages.active;
    const toggle = (ev: React.MouseEvent) => { ev.preventDefault(); setOpen(isOpen && !hov.current ? "" : n.id); };
    const nm = (c: { entry: AdvPageEntry; label?: string }) => (c.label ? x.t(c.label) : c.entry.owner ? x.t(c.entry.label) : c.entry.label);
    return (
      <span key={`g-${n.id}`} style={{ display: "contents" }}>
      {flatNarrow && <span className="hm-narrow">{n.parent && link(n.parent.entry, n.parent.label)}{n.items.map((c) => link(c.entry, c.label))}</span>}
      <span className={flatNarrow ? "hm-dd hm-wide" : "hm-dd"} data-open={isOpen ? "" : undefined}
        onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(""); }} onPointerEnter={(e) => { if (e.pointerType === "mouse") { hov.current = true; setOpen(n.id); } }} onPointerLeave={(e) => { if (e.pointerType === "mouse") { hov.current = false; setOpen(""); } }}>
        {n.parent ? (
          <>
            <a href={n.parent.entry.href} className="hm-dd-btn" aria-current={x.pages.active === n.parent.entry.slug ? "page" : undefined} data-on={on ? "" : undefined} onClick={(ev) => { setOpen(""); go(n.parent!.entry.slug)(ev); }}>{nm(n.parent)}</a>
            <button type="button" className="hm-dd-tog" aria-haspopup="true" aria-expanded={isOpen} aria-label={x.ui("Pages under ", "इसके pages: ") + nm(n.parent)} onClick={toggle}><i aria-hidden="true" /></button>
          </>
        ) : (
          <a href="#" role="button" className="hm-dd-btn" aria-haspopup="true" aria-expanded={isOpen} data-on={on ? "" : undefined} onClick={toggle}>
            {n.id === "more" ? n.label : x.t(n.label)}<i aria-hidden="true" />
          </a>
        )}
        <span className="hm-dd-list" role="group" aria-label={n.parent ? nm(n.parent) : n.label}>
          {n.items.map((c) => (
            <a key={c.entry.slug} className="hm-dd-a" href={c.entry.href} tabIndex={isOpen ? undefined : -1} aria-current={x.pages.active === c.entry.slug ? "page" : undefined} onClick={(ev) => { setOpen(""); go(c.entry.slug)(ev); }}>
              {nm(c)}
            </a>
          ))}
        </span>
      </span>
      </span>
    );
  })}</>;
}

/** The dropdown of MenuLinks: a plain panel in its own colours (it sits in headers of every colour), loaded with the page tops. */
export const MENU_CSS = `
.hm-dd{position:relative;display:inline-flex;align-items:center}
.hm-dd-btn{display:inline-flex!important;align-items:center;gap:.4em;cursor:pointer}
.hm-dd-btn i{flex:none;width:.42em;height:.42em;margin-top:-.2em;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg)}
.hm-dd-list{position:absolute;top:100%;left:0;z-index:70;display:grid;min-width:210px;max-width:300px;padding:6px;border:1px solid rgba(0,0,0,.1);border-radius:12px;background:#fff;box-shadow:0 18px 40px -18px rgba(0,0,0,.45);opacity:0;visibility:hidden;transform:translateY(6px);transition:opacity .2s,transform .2s,visibility 0s .2s}
.hm-dd[data-open] .hm-dd-list{opacity:1;visibility:visible;transform:none;transition:opacity .2s,transform .2s}
.hm-dd:last-child .hm-dd-list{left:auto;right:0}
.hm-dd-tog{display:inline-flex;align-items:center;justify-content:center;width:1.5em;height:1.8em;margin:0 0 0 -.3em;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;opacity:.75}
.hm-dd-tog i{flex:none;width:.42em;height:.42em;margin-top:-.2em;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg)}
.hm-dd-list a.hm-dd-a{display:block;height:auto;min-height:0;margin:0;padding:.6rem .8rem;border:0;border-radius:8px;background:none;box-shadow:none;font-size:14.5px;font-weight:500;line-height:1.3;letter-spacing:0;text-transform:none;text-align:left;white-space:normal;color:#3a3a3a;opacity:1;text-decoration:none}
.hm-dd-list a.hm-dd-a::before,.hm-dd-list a.hm-dd-a::after{display:none}
.hm-dd-list a.hm-dd-a:hover,.hm-dd-list a.hm-dd-a[aria-current=page]{color:#111;background:rgba(0,0,0,.06)}
.hm-narrow{display:none}
@media (max-width:1024px){.hm-narrow{display:contents}.hm-dd.hm-wide{display:none}}
.hm-head{display:block;margin-top:.9em;font-size:.72em;font-weight:600;letter-spacing:.1em;text-transform:uppercase;opacity:.6}
.hm-fold{display:flex;align-items:center;justify-content:space-between;gap:8px}
.hm-fold>:first-child{flex:1;min-width:0}
.hm-fold>button{display:grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border:0;background:none;color:inherit;cursor:pointer}
.hm-fold i{width:.55em;height:.55em;margin-top:-.25em;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);transition:transform .2s}
.hm-fold[data-open] i{margin-top:.2em;transform:rotate(-135deg)}
/* the owner's header buttons: beside the design's own from a small tablet up, lines of the menu on a phone */
.hm-cta{display:contents}
.hm-phone{display:none}
.hm-line svg{display:inline-block;width:1.1em;height:1.1em;margin-right:.45em;vertical-align:-.18em}
@media (max-width:639px){.hm-cta>a[data-slot="header.cta"][data-slot]{display:none}.hm-phone{display:contents}}
/* the header scrolls away with the page, and the logo's size: the owner's settings, in every design that draws its own header */
.site[data-hd-static] header:is(.kt-hd,.cp-hd,.cr-hd,.dk-hd,.ets-hd,.pf-hd,.sr-hd,.s1-hd,.s2-hd){position:relative}
.site[data-hd-logo=s] header [data-slot="header.logo"] img{zoom:.78}
.site[data-hd-logo=l] header [data-slot="header.logo"] img{zoom:1.26}
`;

/* ================= breadcrumb ================= */

export function Crumbs({ x, trail }: { x: AdvCtxPlus; trail: { label: string; slug?: string }[] }) {
  const home = x.pages.list.find((e) => e.role === "home");
  const all = [{ label: x.ui("Home", "होम"), slug: home?.slug }, ...trail];
  return (
    <nav className="nv-crumbs" aria-label={x.ui("Breadcrumb", "आप यहाँ हैं")}>
      <ol>
        {all.map((c, i) => {
          const last = i === all.length - 1;
          const href = c.slug ? x.pages.list.find((e) => e.slug === c.slug)?.href ?? x.hrefFor(c.slug) : undefined;
          return (
            <li key={i} aria-current={last ? "page" : undefined}>
              {href && !last
                ? <a href={href} onClick={(e) => { e.preventDefault(); if (x.goto) x.goto(c.slug!); }}>{c.label}</a>
                : <span>{c.label}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ================= the phone's sticky action bar ================= */

export function MobileBar({ x, shown, lead }: { x: AdvCtxPlus; shown: boolean; /** On an item's page: what it is and what it costs, with the enquiry as the one big button. */ lead?: { title: string; price?: string; waText: string } }) {
  const { wa, phone, mapLink } = x;
  if (!wa && !phone) return null;
  const n = [phone, wa, mapLink].filter(Boolean).length;
  return (
    <div className="nv-bar" data-shown={shown ? "" : undefined} data-lead={lead ? "" : undefined} style={{ ["--n" as string]: lead ? 2 : n }}>
      {lead ? (
        <>
          <div className="nv-bar-lead"><b>{lead.title}</b>{lead.price && <span>{lead.price}</span>}</div>
          {wa
            ? <a className="nv-bar-wa" href={x.waHref(lead.waText)} target="_blank" rel="noreferrer" onClick={() => x.track("bar-enquire")}><Icon name="whatsapp" /> {x.ui("Enquire", "पूछें")}</a>
            : <a className="nv-bar-wa" href={linkHref(phone!.type, phone!.value)} onClick={() => x.track("bar-call")}><Icon name="phone" /> {x.ui("Call", "कॉल")}</a>}
        </>
      ) : (
        <>
          {phone && <a href={linkHref(phone.type, phone.value)} data-slot="contact.phone" onClick={() => x.track("bar-phone")}><Icon name="phone" /> {x.ui("Call", "कॉल")}</a>}
          {wa && <a className="nv-bar-wa" href={x.waHref()} target="_blank" rel="noreferrer" data-slot="contact.whatsapp" onClick={() => x.track("bar-whatsapp")}><Icon name="whatsapp" /> WhatsApp</a>}
          {mapLink && <a href={linkHref(mapLink.type, mapLink.value)} target="_blank" rel="noreferrer" data-slot="visit.map" onClick={() => x.track("bar-map")}><Icon name="directions" /> {x.ui("Directions", "रास्ता")}</a>}
        </>
      )}
    </div>
  );
}

/* ================= CSS ================= */

/** The breadcrumb's own rules: also drawn by the whole-page designs (campus, store…), which bring their own header and do not load NAV_CSS —
 *  there it stood as a bare list, one crumb under the other (15 Dec 2026). Loaded with the page tops (PARTS_CSS). */
export const CRUMBS_CSS = `
.nv-crumbs ol{display:flex;flex-wrap:wrap;align-items:center;gap:.15rem .5rem;margin:0;padding:0;list-style:none;font-size:var(--t-meta);color:var(--muted)}
.nv-crumbs li{display:inline-flex;align-items:center;gap:.5rem;min-width:0}
.nv-crumbs li+li::before{content:"";width:5px;height:5px;border-top:1.5px solid currentColor;border-right:1.5px solid currentColor;transform:rotate(45deg);opacity:.5}
.nv-crumbs a{display:inline-flex;align-items:center;min-height:36px;color:inherit;text-decoration:none;background:linear-gradient(currentColor,currentColor) 0 100%/0 1px no-repeat;transition:background-size .3s,color .2s}
.nv-crumbs a:hover{color:var(--ink);background-size:100% 1px}
.nv-crumbs [aria-current=page]{color:var(--ink);font-weight:500;max-width:34ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
`;

export const NAV_CSS = `
.nv-skip{position:fixed;left:12px;top:-60px;z-index:100;padding:.7em 1.1em;border-radius:var(--r-ctl);background:var(--ink);color:var(--paper);font-size:14px;font-weight:600;text-decoration:none;transition:top .2s}
.nv-skip:focus{top:12px}
#adv-main:focus{outline:none}
/* ---- header: tall on arrival, condensed once the visitor scrolls ---- */
.nv-head{position:sticky;top:0;z-index:40;background:color-mix(in srgb,var(--paper) 90%,transparent);backdrop-filter:saturate(1.4) blur(14px);-webkit-backdrop-filter:saturate(1.4) blur(14px);box-shadow:0 1px 0 transparent;transition:box-shadow .3s,background .3s}
.nv-head[data-scrolled]{box-shadow:0 1px 0 var(--line),0 10px 30px -18px color-mix(in srgb,var(--ink) 45%,transparent);background:color-mix(in srgb,var(--paper) 94%,transparent)}
.nv-row{display:flex;align-items:center;gap:var(--s5);height:72px;transition:height .3s cubic-bezier(.2,.7,.2,1)}
.nv-head[data-scrolled] .nv-row{height:58px}
.nv-brand{display:flex;align-items:center;min-height:44px;min-width:0;max-width:260px;color:inherit;text-decoration:none;border-radius:var(--r-ctl);flex:none}
.nv-brand img{height:40px;width:auto;max-width:170px;object-fit:contain;transition:height .3s cubic-bezier(.2,.7,.2,1)}
.nv-head[data-scrolled] .nv-brand img{height:32px}
.nv-head[data-logo=s] .nv-brand img{height:30px;max-width:130px}.nv-head[data-logo=s][data-scrolled] .nv-brand img{height:26px}
.nv-head[data-logo=l] .nv-brand img{height:56px;max-width:240px}.nv-head[data-logo=l][data-scrolled] .nv-brand img{height:42px}
.nv-brand .hero-wordmark b{transition:font-size .3s}
.nv-head[data-scrolled] .nv-brand .hero-wordmark b{font-size:.92em}
.nv-links{display:none;align-items:center;gap:2px}
.nv-link{position:relative;padding:.55rem .85rem;font-size:14.5px;font-weight:500;color:var(--muted);text-decoration:none;border-radius:var(--r-ctl);transition:color .2s;white-space:nowrap}
.nv-link::after{content:"";position:absolute;left:.85rem;right:.85rem;bottom:.25rem;height:1.5px;background:var(--accent);transform:scaleX(0);transform-origin:left;transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.nv-link:hover{color:var(--ink)}.nv-link:hover::after,.nv-link[aria-current=page]::after{transform:scaleX(1)}
.nv-link[aria-current=page]{color:var(--ink)}
.nv-right{display:none;align-items:center;gap:var(--s3);margin-left:auto}
.nv-login,.nv-start{display:none!important}
.nv-start,.nv-login{white-space:nowrap}
@media (min-width:1100px){.nv-start{display:inline-flex!important}}
@media (min-width:1280px){.nv-login{display:inline-flex!important}}
.nv-cta.btn-primary{min-height:40px;padding:0 var(--s4);font-size:14px;white-space:nowrap}
.nv-burger{margin-left:auto;position:relative;display:grid;place-content:center;gap:6px;width:44px;height:44px;border:1px solid var(--line);border-radius:var(--r-ctl);background:none;color:inherit;cursor:pointer}
/* open menu: the header turns transparent over the ink field and its words go light, so the logo and the close button stay */
.nv-head[data-open]{background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none;color:var(--hero-text);transition:none}
.nv-head[data-open] .nv-progress{opacity:0}
/* a dark logo picture would vanish on the ink field: it sits on a light pill while the menu is open */
.nv-head[data-open] .nv-brand img{background:var(--paper);padding:4px 8px;border-radius:8px;box-sizing:content-box}
.nv-head[data-open] .nv-brand .hero-wordmark small{color:var(--hero-muted)}
.nv-burger i{display:block;width:20px;height:1.5px;background:currentColor;transition:transform .4s cubic-bezier(.2,.7,.2,1)}
.nv-burger[aria-expanded=true]{color:var(--hero-text);border-color:var(--hero-line)}
.nv-burger[aria-expanded=true] i:first-child{transform:translateY(3.75px) rotate(45deg)}
.nv-burger[aria-expanded=true] i:last-child{transform:translateY(-3.75px) rotate(-45deg)}
/* links on the row from 1100px only: under it Home + 5 pages, the logo and the button do not fit and the button was cut off */
@media (min-width:1100px){
  .nv-links,.nv-right{display:flex}.nv-burger,.nv-menu{display:none}
  .nv-head[data-style=bar] .nv-links{margin-left:auto}.nv-head[data-style=bar] .nv-right{margin-left:var(--s3)}
  .nv-head:not([data-style=center],[data-style=name]) .nv-brand+.nv-right{margin-left:auto}
}
@media (max-width:1099px){.nv-row{height:60px}.nv-head[data-scrolled] .nv-row{height:54px}.nv-brand img{height:34px}
  .nv-head[data-logo=s] .nv-brand img{height:28px}.nv-head[data-logo=l] .nv-brand img{height:44px;max-width:180px}}
/* ---- the owner's header (editor → Header): dropdowns, three more layouts, a header that scrolls away ---- */
.nv-head[data-static]{position:relative}
.nv-dd{position:relative;display:flex;align-items:center}
.nv-dd-btn{display:inline-flex;align-items:center;gap:.4rem;border:0;background:none;font-family:inherit;cursor:pointer}
.nv-dd-btn i{width:6px;height:6px;margin-top:-3px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform .25s}
.nv-dd[data-open] .nv-dd-btn i{transform:translateY(3px) rotate(-135deg)}
.nv-dd-tog{display:inline-flex;align-items:center;justify-content:center;width:36px;height:44px;margin-left:-.6rem;padding:0;border:0;background:none;color:var(--muted);cursor:pointer}
.nv-dd-tog i{width:6px;height:6px;margin-top:-3px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform .25s}
.nv-dd[data-open] .nv-dd-tog{color:var(--ink)}.nv-dd[data-open] .nv-dd-tog i{transform:translateY(3px) rotate(-135deg)}
.nv-dd-btn[data-on],.nv-dd[data-open] .nv-dd-btn{color:var(--ink)}.nv-dd-btn[data-on]::after{transform:scaleX(1)}
.nv-dd-list{position:absolute;top:100%;left:0;z-index:5;display:grid;min-width:210px;max-width:300px;padding:6px;border:1px solid var(--line);border-radius:var(--r-card,12px);background:var(--paper);box-shadow:0 18px 40px -18px color-mix(in srgb,var(--ink) 50%,transparent);opacity:0;visibility:hidden;transform:translateY(6px);transition:opacity .2s,transform .2s,visibility 0s .2s}
.nv-dd[data-open] .nv-dd-list{opacity:1;visibility:visible;transform:none;transition:opacity .2s,transform .2s}
.nv-dd-list a{padding:.6rem .8rem;border-radius:var(--r-ctl);font-size:14.5px;font-weight:500;line-height:1.3;color:var(--muted);text-decoration:none}
.nv-dd-list a:hover,.nv-dd-list a[aria-current=page]{color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent)}
.nv-rightlinks .nv-dd-list,.nv-links>.nv-dd:last-child .nv-dd-list{left:auto;right:0}
/* the address-and-phone line: over the header, not in it, so it simply scrolls away; its edge shows on a dark site too */
.nv-strip{font-size:13px;color:var(--hero-text);background:var(--hero-ink);border-bottom:1px solid var(--hero-line)}
.nv-strip>div{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);min-height:36px}
.nv-strip span,.nv-strip a{display:inline-flex;align-items:center;gap:.4rem;min-width:0;color:inherit;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nv-strip a{flex:none;min-height:44px;margin-block:-4px;font-weight:600}.nv-strip svg{flex:none;width:14px;height:14px}
.nv-row2{display:none}
.nv-menu-group{margin:var(--s5) 0 0;font-size:12px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--hero-muted);opacity:0;transition:opacity .5s}
.nv-menu[data-open] .nv-menu-group{opacity:1;transition-delay:calc(.28s + var(--i) * 55ms)}
.nv-menu-links a[data-sub]{padding-left:var(--s5);font-size:1.25rem}
.nv-menu-pl{display:flex;align-items:stretch}.nv-menu-pl>a{flex:1;min-width:0}
.nv-menu-tog{flex:none;width:52px;border:0;border-bottom:1px solid var(--hero-line);background:none;color:var(--hero-text);cursor:pointer;opacity:0;transition:opacity .5s}
.nv-menu[data-open] .nv-menu-tog{opacity:1;transition-delay:calc(.28s + var(--i) * 55ms)}
.nv-menu-tog i{display:block;width:12px;height:12px;margin:auto;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);transition:transform .25s}
.nv-menu-tog[aria-expanded=true] i{transform:translateY(4px) rotate(-135deg)}
@media (min-width:1100px){
  .nv-head[data-style=strip] .nv-links{margin-left:auto}.nv-head[data-style=strip] .nv-right{margin-left:var(--s3)}
  .nv-head:is([data-style=ink],[data-style=float],[data-style=action]) .nv-links{margin-left:auto}.nv-head:is([data-style=ink],[data-style=float],[data-style=action]) .nv-right{margin-left:var(--s3)}
  .nv-head[data-style=center] .nv-row{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}
  .nv-head[data-style=center] .nv-brand{grid-column:2;justify-self:center}
  .nv-head[data-style=center] .nv-brand .hero-wordmark{align-items:center;text-align:center}
  .nv-head[data-style=center] .nv-right{grid-column:3;justify-self:end;margin-left:0}
  .nv-head[data-style=center] .nv-row{height:64px}.nv-head[data-style=center][data-scrolled] .nv-row{height:54px}
  .nv-head[data-style=center] .nv-row2{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;min-height:44px;border-top:1px solid var(--line)}
  .nv-head[data-style=center][data-scrolled] .nv-row2{min-height:40px}
  .nv-head[data-style=center] .nv-row{height:76px}.nv-head[data-style=center][data-scrolled] .nv-row{height:58px}
  .nv-head[data-style=center] .nv-brand{max-width:min(460px,40vw)}
}
/* center: the name at a proper display size (it was the 15px of the bar), smaller once scrolled */
.nv-head[data-style=center] .nv-brand .hero-wordmark b{font-size:clamp(1.15rem,.95rem + .7vw,1.65rem);line-height:1.15}
.nv-head[data-style=center][data-scrolled] .nv-brand .hero-wordmark b{font-size:clamp(1.05rem,.95rem + .4vw,1.3rem)}
.nv-head:is([data-style=center],[data-style=name]) .nv-brand .hero-wordmark{align-items:center;text-align:center}
@media (max-width:1099px){
  /* center on a phone: the name in the middle, ☰ at the right */
  .nv-head[data-style=center] .nv-row{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:var(--s3)}
  .nv-head[data-style=center] .nv-brand{grid-column:2;justify-self:center;max-width:100%}
  .nv-head[data-style=center] .nv-burger{grid-column:3;margin-left:0}
}

/* ---- name: the business name large in the display font, centred; pages on the row under it ---- */
.nv-head[data-style=name] .nv-brand{gap:var(--s3)}
.nv-head[data-style=name] .nv-brand .hero-wordmark b,.nv-bigname{display:block;font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.3rem,.9rem + 1.8vw,2.6rem);line-height:1.05;letter-spacing:var(--display-tr);overflow-wrap:anywhere}
.nv-head[data-style=name][data-scrolled] .nv-brand .hero-wordmark b,.nv-head[data-style=name][data-scrolled] .nv-bigname{font-size:clamp(1.15rem,.95rem + .8vw,1.6rem)}
.site${INDIC} .nv-head[data-style=name] :is(.hero-wordmark,.hero-wordmark b,.nv-bigname){letter-spacing:0;line-height:1.3}
.nv-head[data-style=name] .nv-bigname{color:inherit}
@media (min-width:1100px){
  .nv-head[data-style=name] .nv-row{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);height:92px}
  .nv-head[data-style=name][data-scrolled] .nv-row{height:62px}
  .nv-head[data-style=name] .nv-brand{grid-column:2;justify-self:center;max-width:min(680px,52vw)}
  .nv-head[data-style=name] .nv-right{grid-column:3;justify-self:end;margin-left:0}
  .nv-head[data-style=name] .nv-row2{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;min-height:44px;padding-bottom:6px}
  .nv-head[data-style=name][data-scrolled] .nv-row2{min-height:40px;padding-bottom:2px}
}
@media (max-width:1099px){
  /* name on a phone: ☰ at the left, the name in the middle, a round Call button at the right */
  .nv-head[data-style=name] .nv-row{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:var(--s3);height:66px}
  .nv-head[data-style=name][data-scrolled] .nv-row{height:56px}
  .nv-head[data-style=name] .nv-burger{grid-row:1;grid-column:1;margin-left:0}
  .nv-head[data-style=name] .nv-brand{grid-row:1;grid-column:2;justify-self:center;max-width:100%;min-width:0}
  .nv-head[data-style=name] .nv-pact{grid-row:1;grid-column:3;margin-left:0}
  .nv-head[data-style=name] .nv-brand .hero-wordmark small{display:none}
}

/* two buttons beside a name in the middle: the right column is as wide as they are, so the name makes room instead of going under them */
@media (min-width:1100px){.site .nv-head:is([data-style=center],[data-style=name]) .nv-row:has(.nv-cta2){grid-template-columns:minmax(0,1fr) auto minmax(max-content,1fr);gap:var(--s3)}}

/* ---- the phone's round buttons beside ☰ (name, action); a computer has its own buttons at the right ---- */
.nv-pact{display:flex;align-items:center;gap:8px;margin-left:auto}
.nv-pact+.nv-burger{margin-left:0}
.nv-pi{display:grid;place-items:center;flex:none;width:44px;height:44px;border:1px solid var(--line);border-radius:50%;color:inherit;text-decoration:none}
.nv-pi svg{width:19px;height:19px}
.nv-pi.nv-pi-wa{border-color:transparent;background:color-mix(in srgb,var(--wa) 68%,#000);color:#fff}
@media (min-width:1100px){.nv-pact{display:none}}

/* ---- action: Call and WhatsApp side by side at the right; on a phone two round buttons beside ☰ ---- */
.site .nv-head a:is(.nv-act-call,.nv-act-wa,.nv-cta2,.nv-cta2+.nv-cta){min-height:40px;padding:0 var(--s4);font-size:14px;white-space:nowrap}
.site .nv-head a.nv-act-wa{background:color-mix(in srgb,var(--wa) 68%,#000);color:#fff;box-shadow:none}
.site .nv-head a.nv-act-wa:hover{background:color-mix(in srgb,var(--wa) 56%,#000);color:#fff}
@media (max-width:1099px){
  .nv-head[data-style=action] .nv-row{gap:var(--s3)}
  .nv-head[data-style=action] .nv-brand{flex:0 1 auto;min-width:0;overflow:hidden}
}

/* ---- ink: a dark band in the website's own deep colour (the footer's), white letters; a light edge shows it over a dark banner ---- */
.nv-head[data-style=ink]:not([data-open]){background:var(--hero-ink);background:oklch(.27 .085 var(--h,260));backdrop-filter:none;-webkit-backdrop-filter:none;color:#fff;box-shadow:inset 0 -1px 0 rgb(255 255 255/.16)}
.nv-head[data-style=ink][data-scrolled]:not([data-open]){box-shadow:inset 0 -1px 0 rgb(255 255 255/.16),0 12px 30px -14px rgb(0 0 0/.55)}
.nv-head[data-style=ink] .nv-links :is(.nv-link,.nv-dd-tog){color:rgb(255 255 255/.78)}
.nv-head[data-style=ink] .nv-links :is(.nv-link:hover,.nv-link[aria-current=page],.nv-link[data-on],.nv-dd[data-open] .nv-link,.nv-dd[data-open] .nv-dd-tog){color:#fff}
.nv-head[data-style=ink] .nv-link::after{background:var(--accent-ink,#fff)}
.nv-head[data-style=ink] .hero-wordmark small{color:rgb(255 255 255/.7)}
.nv-head[data-style=ink] .nv-burger{border-color:rgb(255 255 255/.3)}
/* the language button on the dark band: see-through with white words (it kept its light fill, so white on white) */
.nv-head[data-style=ink] .nv-lang :is(button,select){background:rgb(255 255 255/.1);border-color:rgb(255 255 255/.3);color:#fff}
.nv-head[data-style=ink] .nv-lang :is(button,select) svg{color:#fff}
/* a dark logo picture would vanish on the band: it sits on a light pill */
.nv-head[data-style=ink] .nv-brand img{background:#fff;padding:4px 8px;border-radius:8px;box-sizing:content-box}
.site .nv-head[data-style=ink] .nv-cta.btn-primary{background:#fff;color:oklch(.27 .085 var(--h,260));box-shadow:none}
.site .nv-head[data-style=ink] .nv-cta.btn-primary:hover{background:rgb(255 255 255/.88)}
.site .nv-head[data-style=ink] a.nv-cta2{background:transparent;border-color:rgb(255 255 255/.45);color:#fff}
.site .nv-head[data-style=ink] a.nv-cta2:hover{background:rgb(255 255 255/.12);color:#fff}

/* ---- float: a rounded pill with room around it, see-through (blurred) at the top, solid with a shadow once scrolled ---- */
.nv-head[data-style=float]{padding-top:10px;pointer-events:none}
.nv-head[data-style=float]:not([data-open]){background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}
.nv-head[data-style=float] .nv-row{pointer-events:auto;width:calc(100% - 24px);max-width:1360px;height:62px;padding-inline:clamp(14px,2.2vw,28px);border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:999px;background:color-mix(in srgb,var(--paper) 76%,transparent);backdrop-filter:saturate(1.5) blur(16px);-webkit-backdrop-filter:saturate(1.5) blur(16px);box-shadow:0 8px 28px -18px rgb(0 0 0/.4);transition:height .3s cubic-bezier(.2,.7,.2,1),background .3s,box-shadow .3s}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.nv-head[data-style=float] .nv-row{background:var(--paper)}}
.nv-head[data-style=float][data-scrolled] .nv-row{height:54px;background:var(--paper);box-shadow:0 14px 34px -14px color-mix(in srgb,var(--ink) 50%,transparent)}
.nv-head[data-style=float][data-open] .nv-row{background:transparent;border-color:transparent;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}
.nv-head[data-style=float] .nv-progress{display:none}
@media (max-width:1099px){.nv-head[data-style=float]{padding-top:8px}.nv-head[data-style=float] .nv-row{width:calc(100% - 16px);height:56px;padding-inline:14px 6px}.nv-head[data-style=float][data-scrolled] .nv-row{height:52px}.nv-head[data-style=float] .nv-burger{border:0}}

/* ---- strip on a phone: smaller, the town instead of the whole address ---- */
.nv-strip .nv-strip-city{display:none}
@media (max-width:1099px){
  .nv-strip{font-size:12px}.nv-strip>div{min-height:32px}
  .nv-strip .nv-strip-full:has(+.nv-strip-city){display:none}.nv-strip .nv-strip-city{display:inline}
}
.nv-progress{position:absolute;left:0;right:0;bottom:-1px;height:2px;pointer-events:none}
.nv-progress i{display:block;height:100%;background:var(--accent);transform-origin:0 50%;transform:scaleX(var(--nv-p,0))}
/* ---- the phone's menu: the whole screen, opened with a circle from the button ---- */
.nv-menu{position:fixed;inset:0;z-index:39;display:flex;flex-direction:column;justify-content:space-between;padding:calc(var(--nv-hb,60px) + 28px) var(--gutter) max(24px,env(safe-area-inset-bottom));overflow-y:auto;background:var(--hero-ink);color:var(--hero-text);clip-path:circle(0 at var(--nv-cx,calc(100% - 42px)) var(--nv-cy,38px));visibility:hidden;transition:clip-path .7s cubic-bezier(.7,0,.2,1),visibility 0s .7s}
.nv-menu[data-open]{clip-path:circle(150% at var(--nv-cx,calc(100% - 42px)) var(--nv-cy,38px));visibility:visible;transition:clip-path .7s cubic-bezier(.7,0,.2,1),visibility 0s}
.nv-menu-links{display:flex;flex-direction:column}
.nv-menu-links a{display:flex;align-items:baseline;gap:var(--s4);padding:.55rem 0;border-bottom:1px solid var(--hero-line);font-family:var(--font-display);font-size:clamp(1.5rem,7vw,2.2rem);line-height:1.15;overflow-wrap:anywhere;letter-spacing:var(--display-tr);color:var(--hero-text);text-decoration:none;opacity:0;transform:translateY(22px);transition:opacity .5s,transform .6s cubic-bezier(.2,.7,.2,1);transition-delay:0s}
.site:lang(hi) .nv-menu-links a{line-height:1.35;letter-spacing:0}
.nv-menu[data-open] .nv-menu-links a{opacity:1;transform:none;transition-delay:calc(.28s + var(--i) * 55ms)}
.nv-menu-links a small{font-family:var(--font-text);font-size:12px;letter-spacing:.08em;color:var(--hero-muted);min-width:1.8em}
.nv-menu-links a[aria-current=page]{color:var(--accent)}
.nv-menu-foot{display:grid;gap:var(--s4);padding-top:var(--s6);opacity:0;transform:translateY(14px);transition:opacity .5s,transform .5s;transition-delay:0s}
.nv-menu[data-open] .nv-menu-foot{opacity:1;transform:none;transition-delay:calc(.28s + var(--i) * 55ms)}
.nv-menu-addr{display:flex;align-items:flex-start;gap:var(--s3);margin:0;font-size:var(--t-meta);line-height:1.5;color:var(--hero-muted)}.nv-menu-addr svg{flex:none;margin-top:3px}
.nv-menu-act{display:grid;grid-template-columns:1fr 1fr;gap:var(--s3)}.nv-menu-act:has(>:only-child){grid-template-columns:1fr}
.nv-menu .btn-ghost{border-color:var(--hero-line);color:var(--hero-text)}
.nv-menu .btn-primary{background:var(--hero-text);color:var(--hero-ink)}
/* ---- breadcrumb ---- */
/* ---- the phone's sticky bar ---- */
.nv-bar{position:fixed;left:0;right:0;bottom:0;z-index:45;display:grid;grid-template-columns:repeat(var(--n,2),1fr);gap:1px;background:var(--line);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom);transform:translateY(110%);transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.nv-bar[data-shown]{transform:none}
body[data-sheet] .nv-bar,html[data-nav-open] .nv-bar{transform:translateY(110%)}
.nv-bar a{display:flex;align-items:center;justify-content:center;gap:.5rem;min-height:52px;background:var(--paper);color:var(--ink);font-size:14.5px;font-weight:600;text-decoration:none}
/* white on the bright WhatsApp green is about 2:1: the bar's green is mixed down to read at 4.5:1 (16 Oct 2026 QA) */
.nv-bar a.nv-bar-wa{background:color-mix(in srgb,var(--wa) 68%,#000);color:#fff}
.nv-bar[data-lead]{grid-template-columns:1fr auto}
.nv-bar-lead{display:grid;align-content:center;gap:1px;padding:6px var(--gutter);background:var(--paper);min-width:0}
.nv-bar-lead b{font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nv-bar-lead span{font-size:13px;color:var(--accent);font-weight:600}
.nv-bar[data-lead] a.nv-bar-wa{padding:0 var(--s6)}
/* shown up to 1099px: below that the header has no button of its own (a tablet had no contact action at all) */
@media (min-width:1100px){.nv-bar{display:none}}
/* ---- one page leaves, the next arrives (CSS only: the page's wrapper is re-keyed by its slug) ---- */
.nv-page{animation:nv-in .6s cubic-bezier(.2,.7,.2,1) both}
@keyframes nv-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.nv-page.nv-curtain::before{content:"";position:fixed;inset:0;z-index:38;background:var(--hero-ink);pointer-events:none;animation:nv-lift .75s cubic-bezier(.7,0,.2,1) .05s both}
@keyframes nv-lift{from{clip-path:inset(0 0 0 0)}to{clip-path:inset(0 0 100% 0)}}
.nv-page.nv-curtain{animation-delay:.25s}
@media (prefers-reduced-motion:reduce){.nv-page.nv-curtain::before{display:none}.nv-page{animation:none}.nv-menu,.nv-menu *{transition-duration:.01ms!important;transition-delay:0s!important}}
.site[data-adv][data-motion=none] .nv-page{animation:none}.site[data-adv][data-motion=none] .nv-page.nv-curtain::before{display:none}
`;
