// The website's header as the owner set it (editor → Header, owner 15 Dec 2026: "top ki patti ke options ek hi jagah — design, logo,
// pages aage-peeche, dropdown, button"). ONE place holds it (card.site.header) and ONE function turns it into the menu every header
// draws (resolveMenu), so the eleven header renderers cannot disagree.
//
// The rule that keeps live websites as they are: every field is optional and an unset field draws exactly what was drawn before this
// file existed — no `menu` is the pages in their own order, no `layout` is the design's own header, no `cta` is its own button.
//
// Pages are named by CardPage.id (the Updates page, which is no CardPage, by "updates"): a slug changes when the owner renames a page
// in the full editor, an id never does. A stored menu also outlives the pages it names: a page deleted, emptied or taken off the
// website is dropped when the menu is drawn, and a page added later is put at its end, so no page is ever lost from the menu.
//
// Isomorphic and pure: no 'use client', no 'server-only'. Tests: site-header.test.mjs.

/** Header layouts of the standard Premium shell (site-adv/nav.tsx). Ids are stored on cards: add, never rename.
 *  bar = logo left, pages right · split = logo picture in the middle, up to 5 lines on both sides (else drawn as bar) ·
 *  center = logo on top, up to 9 lines under it (the long menu) · strip = a thin line with the address and phone over the bar
 *  (it scrolls away) · lean = retired 16 Dec 2026: drawn as bar, the id stays valid for cards that stored it.
 *  Added 16 Dec 2026 (owner: "jo header sahi hain rakho, baaki ke naye banao"): ink = a dark band in the brand's deep colour ·
 *  float = a rounded pill with room around it, see-through until the page scrolls · name = the business name large in the middle,
 *  pages on a row under it · action = logo and pages, with a Call and a WhatsApp button at the right.
 *  split is retired the same day (with no logo picture it drew exactly like bar): drawn as name, the id stays valid. */
export const HEADER_LAYOUTS = ["bar", "split", "center", "strip", "lean", "ink", "float", "name", "action"] as const;
export type HeaderLayout = (typeof HEADER_LAYOUTS)[number];
/** The layouts the editor offers, in its order (split and lean are retired: a card that stored one sees what it is drawn as). */
export const HEADER_PICKER = ["bar", "strip", "center", "ink", "float", "name", "action"] as const satisfies readonly HeaderLayout[];
/** The layout a stored one is drawn as: lean → bar, split → name, the rest as they are. */
export function drawnLayout(l: HeaderLayout): HeaderLayout {
  return l === "lean" ? "bar" : l === "split" ? "name" : l;
}

/** "map" = Directions: the business's Google Maps link, else a Maps search for its address. "link" = another website (new tab). */
export const HEADER_CTA_KINDS = ["whatsapp", "call", "page", "none", "map", "link"] as const;
export type HeaderCtaKind = (typeof HEADER_CTA_KINDS)[number];
/** A header button. `page` opens a page of the website (by CardPage.id), `url` another website. */
export type HeaderCta = { kind: HeaderCtaKind; label?: string; page?: string; url?: string };

/** One line of the menu: a page — with pages under it, its dropdown (owner, 15 Dec 2026: "jis page ke saath select kare usi page ke
 *  saath add ho jaaye"; one level only) — or, as stored by the first Header panel, a dropdown with a name of its own (still drawn). */
/** A line that is no page of the website (owner, 22 Dec 2026: "ek + jodein button: page, bahar ka link, home ka hissa"): `page` is then an id
 *  of its own ("x-…") and `label` its words. `url`: another website, opened in a new tab. `sec`: a part of the home page, scrolled to —
 *  "blk:<block id>" (Premium), "hk:<key>" (the basic website) or "sec:<name>" (a whole-page design). */
export type MenuTarget = { url?: string; sec?: string };
export type HeaderMenuItem =
  | { page: string; /** Shown in the menu instead of the page's own name. */ label?: string; /** Kept as a page, left out of the menu. */ off?: true; url?: string; sec?: string;
      /** The pages under this one: hover or ▾ opens them; the name itself opens this page. */ items?: ({ page: string; label?: string } & MenuTarget)[] }
  | { id: string; group: string; items: ({ page: string; label?: string } & MenuTarget)[] };

export type SiteHeader = {
  layout?: HeaderLayout;
  menu?: HeaderMenuItem[];
  /** The header's button. Unset: WhatsApp, else Call (as before). */
  cta?: HeaderCta;
  /** A second, plainer button beside it (owner, 22 Dec 2026: "do button tak"). Unset: none (as before). */
  cta2?: HeaderCta;
  /** false: the header scrolls away with the page. Unset: it stays on top (as before). */
  sticky?: false;
  /** The logo picture's size: small or large. Unset: as before (medium). */
  logo?: "s" | "l";
  /** The phone menu folds the pages under a page behind a ▾. Unset: they show a step in (as before). */
  fold?: true;
};

export const HEADER_LIMITS = { items: 40, children: 8, label: 30, cta: 24 } as const;
const ID = /^[\w-]{1,60}$/;
/** A web address as typed ("mysite.com/book") made whole, or "" when it is not one. Only http(s): never javascript:, data: or a bare word. */
export function menuUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > 400 || /\s/.test(s)) return "";
  const full = /^https?:\/\//i.test(s) ? s : /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(s) ? "" : `https://${s}`;
  try { const u = new URL(full); return /^https?:$/.test(u.protocol) && !u.username && /^[^.]+(\.[^.]+)+$/.test(u.hostname) ? full : ""; } catch { return ""; }
}
const SEC = /^(blk|hk|sec):[\w.:-]{1,80}$/;
/** The line is a link or a part of the home page, not a page. */
export const isTarget = (l: MenuTarget | null | undefined): boolean => !!(l && (l.url || l.sec));
const target = (l: MenuTarget): MenuTarget => (l.url ? { url: l.url } : l.sec ? { sec: l.sec } : {});
const text = (v: unknown, max: number) => (typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("").trim() : "");

/** One button made safe to store. A "page" button with no page, or a link with no real address, is no setting at all. */
function cleanCta(v: unknown): HeaderCta | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const c = v as { kind?: unknown; label?: unknown; page?: unknown; url?: unknown };
  if (typeof c.kind !== "string" || !(HEADER_CTA_KINDS as readonly string[]).includes(c.kind)) return null;
  const label = text(c.label, HEADER_LIMITS.cta);
  const page = typeof c.page === "string" && ID.test(c.page) ? c.page : "";
  const url = menuUrl(c.url);
  if ((c.kind === "page" && !page) || (c.kind === "link" && !url)) return null;
  return { kind: c.kind as HeaderCtaKind, ...(label ? { label } : {}), ...(c.kind === "page" ? { page } : {}), ...(c.kind === "link" ? { url } : {}) };
}

/**
 * The second button to draw, or null: none is set, the owner wants no buttons, the business lacks what it needs (`can`), or it would
 * repeat the first. `first` is the first button as drawn (its kind, page and address).
 */
export function secondCta(header: SiteHeader | null | undefined, first: HeaderCta | null, can: (c: HeaderCta) => boolean): HeaderCta | null {
  const c = header?.cta2;
  if (!c || c.kind === "none" || header?.cta?.kind === "none" || !can(c)) return null;
  if (c.kind === "link" && !menuUrl(c.url)) return null;
  const same = first?.kind === c.kind && (c.kind === "page" ? first.page === c.page : c.kind === "link" ? menuUrl(first.url) === menuUrl(c.url) : true);
  return same ? null : c;
}

/**
 * What came from the phone, made safe to store: listed layouts and button kinds only, ids by pattern, sizes capped, one level of
 * dropdowns, a page in one place only (its first). Returns null when nothing valid is left (the caller then stores no header).
 */
export function cleanHeader(raw: unknown): SiteHeader | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const out: SiteHeader = {};
  if (typeof o.layout === "string" && (HEADER_LAYOUTS as readonly string[]).includes(o.layout)) out.layout = o.layout as HeaderLayout;
  if (Array.isArray(o.menu)) {
    const seen = new Set<string>(), groupIds = new Set<string>();
    const menu: HeaderMenuItem[] = [];
    const leaf = (v: unknown): ({ page: string; label?: string } & MenuTarget) | null => {
      if (!v || typeof v !== "object") return null;
      const p = (v as { page?: unknown }).page;
      if (typeof p !== "string" || !ID.test(p) || seen.has(p)) return null;
      const label = text((v as { label?: unknown }).label, HEADER_LIMITS.label);
      const { url, sec } = v as { url?: unknown; sec?: unknown };
      if (url !== undefined || sec !== undefined) {
        // a link or a part of the home page: it needs its own words, an id that is no page's, and a place to go
        const to: MenuTarget = menuUrl(url) ? { url: menuUrl(url) } : typeof sec === "string" && SEC.test(sec) ? { sec } : {};
        if (!label || !p.startsWith("x-") || !isTarget(to)) return null;
        seen.add(p);
        return { page: p, label, ...to };
      }
      seen.add(p);
      return { page: p, ...(label ? { label } : {}) };
    };
    for (const it of o.menu.slice(0, 60)) {
      if (menu.length >= HEADER_LIMITS.items) break;
      if (!it || typeof it !== "object") continue;
      const g = it as { id?: unknown; group?: unknown; items?: unknown; off?: unknown };
      if (typeof g.group === "string") {
        const name = text(g.group, HEADER_LIMITS.label) || "More";
        const id = typeof g.id === "string" && ID.test(g.id) && !groupIds.has(g.id) ? g.id : "";
        if (!name || !id) continue;
        const items = (Array.isArray(g.items) ? g.items : []).slice(0, 20).map(leaf).filter((x): x is Sub => !!x).slice(0, HEADER_LIMITS.children);
        // A dropdown with no page yet is kept: the owner makes the name first and puts pages in it next.
        groupIds.add(id);
        menu.push({ id, group: name, items });
        continue;
      }
      const l = leaf(it);
      if (!l) continue;
      const subs = (Array.isArray(g.items) ? g.items : []).slice(0, 20).map(leaf).filter((x): x is Sub => !!x).slice(0, HEADER_LIMITS.children);
      menu.push({ ...l, ...(g.off === true ? { off: true as const } : {}), ...(subs.length ? { items: subs } : {}) });
    }
    if (menu.length) out.menu = menu;
  }
  const cta = cleanCta(o.cta), cta2 = cleanCta(o.cta2);
  if (cta) out.cta = cta;
  if (cta2 && cta2.kind !== "none") out.cta2 = cta2;
  if (o.sticky === false) out.sticky = false;
  if (o.logo === "s" || o.logo === "l") out.logo = o.logo;
  if (o.fold === true) out.fold = true;
  return Object.keys(out).length ? out : null;
}

/** A page as a header knows it. `id` is CardPage.id ("updates" for the Updates page). */
export type MenuPage = { id: string; home?: boolean };
export type MenuNode<T> =
  | { kind: "page"; entry: T; /** The owner's menu name for it, when set. */ label?: string }
  | { kind: "group"; id: string; label: string; items: { entry: T; label?: string }[];
      /** The page the dropdown hangs from: its name opens it (a dropdown with a name of its own has none). */ parent?: { entry: T; label?: string } };

/**
 * The menu to draw: `entries` are the website's live pages in their own order (home among them, marked). Home is never part of the
 * menu (every header draws its own Home link and the logo). With no stored menu: every other page, in order — what was drawn before.
 * With one: its order, names and dropdowns; names of pages that are gone are dropped (a dropdown left empty with them), a page
 * switched `off` is left out, and live pages the menu does not name follow at the end.
 */
export function resolveMenu<T extends MenuPage>(entries: T[], header: SiteHeader | null | undefined): MenuNode<T>[] {
  const rest = entries.filter((e) => !e.home);
  const menu = header?.menu;
  if (!menu?.length) return rest.map((entry) => ({ kind: "page", entry }));
  const byId = new Map(rest.map((e) => [e.id, e]));
  const used = new Set<string>();
  const take = (id: string) => { const e = byId.get(id); if (!e || used.has(id)) return null; used.add(id); return e; };
  const out: MenuNode<T>[] = [];
  for (const it of menu) {
    if ("group" in it) {
      const items = it.items.map((c) => { const e = take(c.page); return e ? { entry: e, ...(c.label ? { label: c.label } : {}) } : null; }).filter((x): x is { entry: T; label?: string } => !!x);
      if (items.length) out.push({ kind: "group", id: it.id, label: it.group, items });
      continue;
    }
    const e = take(it.page);
    const subs = (it.items ?? []).map((c) => { const s = take(c.page); return s ? { entry: s, ...(c.label ? { label: c.label } : {}) } : null; }).filter((x): x is { entry: T; label?: string } => !!x);
    if (e && !it.off) {
      const own = it.label ? { label: it.label } : {};
      out.push(subs.length ? { kind: "group", id: `p-${it.page}`, label: it.label ?? "", items: subs, parent: { entry: e, ...own } } : { kind: "page", entry: e, ...own });
    } else for (const s of subs) out.push({ kind: "page", entry: s.entry, ...(s.label ? { label: s.label } : {}) });
  }
  for (const e of rest) if (!used.has(e.id)) out.push({ kind: "page", entry: e });
  return out;
}

/** The menu's lines that are no pages (links, parts of the home page), to be handed to resolveMenu beside the website's pages. `has` says
 *  whether a part of the home page is still there: a line to a part that was removed or hidden is not drawn. */
export function menuTargets(header: SiteHeader | null | undefined, has: (sec: string) => boolean): ({ id: string; label: string } & MenuTarget)[] {
  return (header?.menu ?? []).flatMap((it) => ("group" in it ? it.items : [it, ...(it.items ?? [])]))
    .filter((l) => l.url || (l.sec && has(l.sec))).map((l) => ({ id: l.page, label: l.label ?? "", ...target(l) }));
}
/** Is this part of the home page still on the website? */
export function homePartLive(card: { pages: { blocks: { id: string }[] }[]; site?: { home?: { hidden?: string[] } } }, sec: string): boolean {
  const key = sec.replace(/^\w+:/, "");
  if ((card.site?.home?.hidden ?? []).includes(key)) return false;
  return !sec.startsWith("blk:") || card.pages.some((p) => p.blocks.some((b) => b.id === key));
}

/** Every page of a menu in drawing order, dropdowns opened flat (a footer, a count). */
export function flatMenu<T>(nodes: MenuNode<T>[]): { entry: T; label?: string; group?: string }[] {
  return nodes.flatMap((n) => (n.kind === "page" ? [{ entry: n.entry, ...(n.label ? { label: n.label } : {}) }]
    : [...(n.parent ? [{ entry: n.parent.entry, ...(n.parent.label ? { label: n.parent.label } : {}) }] : []), ...n.items.map((c) => ({ ...c, ...(n.parent ? {} : { group: n.label }) }))]));
}

/**
 * The first `max` lines stay on the bar; the rest go under one "More" dropdown (id "more", its name is the caller's interface word).
 * A dropdown counts as one line. Lines that are dropdowns themselves are opened flat inside More — one level only.
 */
export function fitMenu<T>(nodes: MenuNode<T>[], max: number, moreLabel: string): MenuNode<T>[] {
  if (nodes.length <= max) return nodes;
  const keep = nodes.slice(0, Math.max(1, max - 1));
  const over = flatMenu(nodes.slice(keep.length)).map(({ entry, label }) => ({ entry, ...(label ? { label } : {}) }));
  return [...keep, { kind: "group", id: "more", label: moreLabel, items: over }];
}

/** The header as stored on a card (cleaned again on the way out: a hand-edited row cannot break a page). */
export function headerOf(card: { site?: unknown } | null | undefined): SiteHeader | null {
  const s = card?.site as { header?: unknown } | undefined;
  return s?.header ? cleanHeader(s.header) : null;
}

/* ================= the editor's working copy of the menu ================= */

export type Sub = { page: string; label?: string } & MenuTarget;
export type Leaf = Sub & { off?: true; items?: Sub[] };
type Group = { id: string; group: string; items: Sub[] };
const isGroup = (it: HeaderMenuItem): it is Group => "group" in it;
const lower = (s: string) => s.trim().toLowerCase();

/**
 * The menu as the Header panel edits it: EVERY page of the website other than home is named in it, as a line of its own (hidden or
 * not) or under another page, in the order drawn. Pages the stored menu names and the website no longer has are dropped. A dropdown
 * stored by the first Header panel (a name of its own) becomes a page with pages under it: the page with the dropdown's name, else its
 * first page, which keeps the dropdown's name as its menu name; an empty one goes. With nothing stored: the pages in their own order.
 */
export function menuDraft(pages: (MenuPage & { label?: string })[], header: SiteHeader | null | undefined): Leaf[] {
  const live = new Map(pages.filter((p) => !p.home).map((p) => [p.id, p]));
  const used = new Set<string>();
  const ok = (l: Sub) => { if ((!live.has(l.page) && !isTarget(l)) || used.has(l.page)) return false; used.add(l.page); return true; };
  const out: Leaf[] = [];
  for (const it of header?.menu ?? []) {
    if (isGroup(it)) {
      const items = it.items.filter(ok);
      if (!items.length) continue;
      const at = Math.max(0, items.findIndex((c) => lower(live.get(c.page)?.label ?? "") === lower(it.group)));
      const head = items[at], name = lower(live.get(head.page)?.label ?? "") === lower(it.group) ? "" : it.group.trim();
      const subs = items.filter((_, k) => k !== at);
      const own = name || head.label;
      out.push({ page: head.page, ...(own ? { label: own } : {}), ...target(head), ...(subs.length ? { items: subs } : {}) });
      continue;
    }
    // a page gone from the website: the pages under it stand in its place as lines of their own, as the headers draw them
    if (!ok(it)) { for (const c of it.items ?? []) if (ok(c)) out.push({ ...c }); continue; }
    const subs = (it.items ?? []).filter(ok);
    const { items: _i, ...rest } = it; void _i;
    out.push(subs.length ? { ...rest, items: subs } : rest);
  }
  for (const p of pages) if (!p.home && !used.has(p.id)) out.push({ page: p.id });
  return out;
}

const swap = <T,>(xs: T[], i: number, j: number): T[] => { if (i < 0 || j < 0 || i >= xs.length || j >= xs.length) return xs; const c = xs.slice(); [c[i], c[j]] = [c[j], c[i]]; return c; };
const bare = (l: Leaf): Sub => ({ page: l.page, ...(l.label ? { label: l.label } : {}), ...target(l) });
const shift = <T,>(xs: T[], from: number, to: number): T[] => { if (from === to || from < 0 || to < 0 || from >= xs.length || to >= xs.length) return xs; const c = xs.slice(); const [x] = c.splice(from, 1); c.splice(to, 0, x); return c; };

/** The panel's changes, each a new list (the stored menu is never changed in place). `top` is a line's place in the list. */
export const menuOps = {
  /** A line (with the pages under it) one place up (-1) or down (+1). */
  move: (m: Leaf[], top: number, dir: -1 | 1) => swap(m, top, top + dir),
  /** A page under another one place up or down. */
  moveSub: (m: Leaf[], parent: string, at: number, dir: -1 | 1) => m.map((it) => (it.page === parent && it.items ? { ...it, items: swap(it.items, at, at + dir) } : it)),
  /** A line dragged to another place: among the lines ("" ) or among the pages under `parent`. */
  drag: (m: Leaf[], parent: string, from: number, to: number) => (parent ? m.map((it) => (it.page === parent && it.items ? { ...it, items: shift(it.items, from, to) } : it)) : shift(m, from, to)),
  /** A link or a part of the home page added at the end of the menu, or under a page (a full list takes no more). */
  add: (m: Leaf[], line: Sub, parent: string): Leaf[] => {
    if (m.some((it) => it.page === line.page || it.items?.some((c) => c.page === line.page))) return m;
    if (!parent) return [...m, line];
    return m.map((it) => (it.page === parent && (it.items?.length ?? 0) < HEADER_LIMITS.children ? { ...it, items: [...(it.items ?? []), line] } : it));
  },
  /** A link's words and address (or a home part's words and place) changed. */
  retarget: (m: Leaf[], page: string, label: string, to: MenuTarget): Leaf[] => {
    const set = <T extends Sub>(c: T): T => { if (c.page !== page || !isTarget(c)) return c; const { url: _u, sec: _s, ...rest } = c; void _u; void _s; return { ...rest, label, ...target(to) } as T; };
    return m.map((it) => (it.items ? { ...set(it), items: it.items.map(set) } : set(it)));
  },
  /** A link or a home part taken out of the menu for good; what stood under it becomes lines of their own. A page is never removed here. */
  drop: (m: Leaf[], page: string): Leaf[] => m.flatMap((it) => {
    if (it.page === page && isTarget(it)) return (it.items ?? []).map((c) => ({ ...c }));
    if (!it.items?.some((c) => c.page === page && isTarget(c))) return [it];
    const rest = it.items.filter((c) => c.page !== page); const { items: _i, ...h } = it; void _i;
    return [rest.length ? { ...h, items: rest } : h];
  }),
  /** The menu name of a page ("" = its own name again), wherever it sits. */
  label: (m: Leaf[], page: string, label: string): Leaf[] => {
    const set = <T extends Sub>(c: T): T => { if (c.page !== page) return c; const { label: _l, ...rest } = c; void _l; return (label ? { ...rest, label } : rest) as T; };
    return m.map((it) => (it.items ? { ...set(it), items: it.items.map(set) } : set(it)));
  },
  /** A page shown in the menu or left out of it (the page itself stays on the website). Only a line of its own can be hidden. */
  off: (m: Leaf[], page: string, off: boolean): Leaf[] => m.map((it) => { if (it.page !== page) return it; const { off: _o, ...rest } = it; void _o; return off ? { ...rest, off: true as const } : rest; }),
  /**
   * A page put under another (at the end of its list), or with "" taken out from under one (it then stands right after it). A page
   * with pages under it stays a line of its own (one level only); a full list (8) takes no more.
   */
  under: (m: Leaf[], page: string, parent: string): Leaf[] => {
    if (page === parent) return m;
    const line = m.find((it) => it.page === page);
    const host = m.find((it) => (it.items ?? []).some((c) => c.page === page));
    if (!parent) {
      if (!host) return m;
      const c = host.items!.find((x) => x.page === page)!;
      return m.flatMap((it) => { if (it !== host) return [it]; const rest = it.items!.filter((x) => x.page !== page); const { items: _i, ...h } = it; void _i; return [rest.length ? { ...h, items: rest } : h, { ...c }]; });
    }
    const to = m.find((it) => it.page === parent);
    if (!to || host === to || (line?.items?.length ?? 0) > 0 || (to.items?.length ?? 0) >= HEADER_LIMITS.children) return m;
    const moved: Sub = line ? bare(line) : { ...host!.items!.find((x) => x.page === page)! };
    return m.filter((it) => it !== line).map((it) => {
      let n = it;
      if (n === host) { const rest = n.items!.filter((x) => x.page !== page); const { items: _i, ...h } = n; void _i; n = rest.length ? { ...h, items: rest } : h; }
      if (it === to) n = { ...n, items: [...(n.items ?? []), moved] };
      return n;
    });
  },
};

/* ================= a page made from the Header panel ================= */

/** Addresses a new page may not take: the website's own. */
const TAKEN = new Set(["home", "updates", "about", "gallery", "p", "book", "cart"]);
/** The address of a new page from its name ("Look 1" → "look-1"), never one the website already has. */
export function newPageSlug(label: string, taken: Iterable<string>): string {
  const have = new Set([...taken, ...TAKEN]);
  const base = label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "page";
  if (!have.has(base)) return base;
  for (let n = 2; n < 200; n++) if (!have.has(`${base}-${n}`)) return `${base}-${n}`;
  return `${base}-${have.size + 1}`;
}
/** The first line of a page made from the Header panel, until the owner writes its own. */
export const NEW_PAGE_LINE = "Details coming soon.";
/** What a new page starts as: words only, words over photos, or words over products (the owner fills them in next). */
export const NEW_PAGE_KINDS = ["text", "photos", "products"] as const;
export type NewPageKind = (typeof NEW_PAGE_KINDS)[number];
export type NewPage = { id: string; blockId: string; label: string; body: string; kind?: NewPageKind };
/** A new page as asked for by the editor, checked: a name, two plain ids, a first line. Null when it is not usable. */
export function cleanNewPage(raw: unknown): NewPage | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const label = text(o.label, 40);
  const id = typeof o.id === "string" && ID.test(o.id) ? o.id : "";
  const blockId = typeof o.blockId === "string" && ID.test(o.blockId) ? o.blockId : "";
  if (!label || !id || !blockId || id === blockId || id === "updates" || id.startsWith("adv-")) return null;
  const kind = (NEW_PAGE_KINDS as readonly string[]).includes(o.kind as string) && o.kind !== "text" ? (o.kind as NewPageKind) : undefined;
  return { id, blockId, label, body: typeof o.body === "string" ? o.body.replace(/\s+/g, " ").trim().slice(0, 300) : "", ...(kind ? { kind } : {}) };
}
/** The pages with the new one at the end: its name as its heading and one first line, so it shows on the website at once.
 *  Unchanged when the page is already there or the website has its 30 pages. */
export function withNewPage<P extends { id: string; slug: string; label: string; blocks: unknown[] }>(pages: P[], np: NewPage, firstLine: string): P[] {
  if (pages.length >= 30 || pages.some((p) => p.id === np.id || p.blocks.some((b) => (b as { id?: string }).id === np.blockId))) return pages;
  // a photos or products page: its first line, then an empty photos / products section to fill (an empty one is not drawn)
  const more = np.kind === "photos" ? [{ id: `${np.blockId}-2`, kind: "gallery", title: "", images: [] }]
    : np.kind === "products" ? [{ id: `${np.blockId}-2`, kind: "product", title: "", items: [] }] : [];
  const page = { id: np.id, slug: newPageSlug(np.label, pages.map((p) => p.slug)), label: np.label, blocks: [{ id: np.blockId, kind: "about", title: np.label, body: np.body || firstLine }, ...more] };
  return [...pages, page as unknown as P];
}

/* ================= a page renamed or removed from the Header panel ================= */

/** Pages the panel may rename or remove: the owner's own (never home, the Updates page or a page the design makes for itself). */
export const ownPage = (p: { id: string; slug: string }, homeSlug: string) => p.slug !== homeSlug && p.id !== "updates" && !p.id.startsWith("adv-");
export type PageOps = { rename?: { id: string; label: string }[]; drop?: string[] };
/** The renames and removals as sent, checked: plain ids, names of 1–40 letters; at most 5 of each. Null when nothing usable. */
export function cleanPageOps(raw: unknown): PageOps | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as { rename?: unknown; drop?: unknown };
  const rename = (Array.isArray(o.rename) ? o.rename : []).slice(0, 5).map((r) => {
    const x = (r ?? {}) as { id?: unknown; label?: unknown };
    const id = typeof x.id === "string" && ID.test(x.id) ? x.id : "", label = text(x.label, 40);
    return id && label ? { id, label } : null;
  }).filter((x): x is { id: string; label: string } => !!x);
  const drop = (Array.isArray(o.drop) ? o.drop : []).slice(0, 5).filter((x): x is string => typeof x === "string" && ID.test(x));
  return rename.length || drop.length ? { ...(rename.length ? { rename } : {}), ...(drop.length ? { drop } : {}) } : null;
}
/** The pages with the renames and removals made; home, Updates and the design's own pages are never touched. */
export function withPageOps<P extends { id: string; slug: string; label: string }>(pages: P[], ops: PageOps, homeSlug: string): P[] {
  const names = new Map((ops.rename ?? []).map((r) => [r.id, r.label]));
  const gone = new Set(ops.drop ?? []);
  return pages.filter((p) => !(gone.has(p.id) && ownPage(p, homeSlug))).map((p) => (names.has(p.id) && ownPage(p, homeSlug) ? { ...p, label: names.get(p.id)! } : p));
}
