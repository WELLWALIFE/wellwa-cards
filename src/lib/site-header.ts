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
 *  bar = logo left, pages right · split = logo in the middle, pages on both sides · center = logo on top, pages under it ·
 *  strip = a thin line with the phone and hours over the bar · lean = logo and button only, the pages in the full-screen menu. */
export const HEADER_LAYOUTS = ["bar", "split", "center", "strip", "lean"] as const;
export type HeaderLayout = (typeof HEADER_LAYOUTS)[number];

export const HEADER_CTA_KINDS = ["whatsapp", "call", "page", "none"] as const;
export type HeaderCtaKind = (typeof HEADER_CTA_KINDS)[number];

/** One line of the menu: a page, or a dropdown (a name with pages under it; one level only). */
export type HeaderMenuItem =
  | { page: string; /** Shown in the menu instead of the page's own name. */ label?: string; /** Kept as a page, left out of the menu. */ off?: true }
  | { id: string; group: string; items: { page: string; label?: string }[] };

export type SiteHeader = {
  layout?: HeaderLayout;
  menu?: HeaderMenuItem[];
  /** The header's button. `page` opens a page of the website (by CardPage.id). */
  cta?: { kind: HeaderCtaKind; label?: string; page?: string };
  /** false: the header scrolls away with the page. Unset: it stays on top (as before). */
  sticky?: false;
};

export const HEADER_LIMITS = { items: 40, children: 8, label: 30, cta: 24 } as const;
const ID = /^[\w-]{1,60}$/;
const text = (v: unknown, max: number) => (typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("").trim() : "");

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
    const leaf = (v: unknown): { page: string; label?: string } | null => {
      if (!v || typeof v !== "object") return null;
      const p = (v as { page?: unknown }).page;
      if (typeof p !== "string" || !ID.test(p) || seen.has(p)) return null;
      seen.add(p);
      const label = text((v as { label?: unknown }).label, HEADER_LIMITS.label);
      return { page: p, ...(label ? { label } : {}) };
    };
    for (const it of o.menu.slice(0, 60)) {
      if (menu.length >= HEADER_LIMITS.items) break;
      if (!it || typeof it !== "object") continue;
      const g = it as { id?: unknown; group?: unknown; items?: unknown; off?: unknown };
      if (typeof g.group === "string" || Array.isArray(g.items)) {
        const name = text(g.group, HEADER_LIMITS.label) || "More";
        const id = typeof g.id === "string" && ID.test(g.id) && !groupIds.has(g.id) ? g.id : "";
        if (!name || !id) continue;
        const items = (Array.isArray(g.items) ? g.items : []).slice(0, 20).map(leaf).filter((x): x is { page: string; label?: string } => !!x).slice(0, HEADER_LIMITS.children);
        // A dropdown with no page yet is kept: the owner makes the name first and puts pages in it next.
        groupIds.add(id);
        menu.push({ id, group: name, items });
        continue;
      }
      const l = leaf(it);
      if (l) menu.push({ ...l, ...(g.off === true ? { off: true as const } : {}) });
    }
    if (menu.length) out.menu = menu;
  }
  if (o.cta && typeof o.cta === "object" && !Array.isArray(o.cta)) {
    const c = o.cta as { kind?: unknown; label?: unknown; page?: unknown };
    if (typeof c.kind === "string" && (HEADER_CTA_KINDS as readonly string[]).includes(c.kind)) {
      const label = text(c.label, HEADER_LIMITS.cta);
      const page = typeof c.page === "string" && ID.test(c.page) ? c.page : "";
      // A "page" button with no page is no setting at all.
      if (c.kind !== "page" || page) out.cta = { kind: c.kind as HeaderCtaKind, ...(label ? { label } : {}), ...(c.kind === "page" ? { page } : {}) };
    }
  }
  if (o.sticky === false) out.sticky = false;
  return Object.keys(out).length ? out : null;
}

/** A page as a header knows it. `id` is CardPage.id ("updates" for the Updates page). */
export type MenuPage = { id: string; home?: boolean };
export type MenuNode<T> =
  | { kind: "page"; entry: T; /** The owner's menu name for it, when set. */ label?: string }
  | { kind: "group"; id: string; label: string; items: { entry: T; label?: string }[] };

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
    if (e && !it.off) out.push({ kind: "page", entry: e, ...(it.label ? { label: it.label } : {}) });
  }
  for (const e of rest) if (!used.has(e.id)) out.push({ kind: "page", entry: e });
  return out;
}

/** Every page of a menu in drawing order, dropdowns opened flat (a footer, a count). */
export function flatMenu<T>(nodes: MenuNode<T>[]): { entry: T; label?: string; group?: string }[] {
  return nodes.flatMap((n) => (n.kind === "page" ? [{ entry: n.entry, ...(n.label ? { label: n.label } : {}) }] : n.items.map((c) => ({ ...c, group: n.label }))));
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

type Leaf = { page: string; label?: string; off?: true };
type Group = { id: string; group: string; items: { page: string; label?: string }[] };
const isGroup = (it: HeaderMenuItem): it is Group => "group" in it;

/**
 * The menu as the Header panel edits it: EVERY page of the website other than home is named in it (a line of its own, hidden or not,
 * or inside a dropdown), in the order drawn, and a dropdown with no page yet is kept. Pages the stored menu names and the website no
 * longer has are dropped. With nothing stored: the pages in their own order.
 */
export function menuDraft(pages: MenuPage[], header: SiteHeader | null | undefined): HeaderMenuItem[] {
  const live = new Set(pages.filter((p) => !p.home).map((p) => p.id));
  const used = new Set<string>();
  const ok = (id: string) => { if (!live.has(id) || used.has(id)) return false; used.add(id); return true; };
  const out: HeaderMenuItem[] = [];
  for (const it of header?.menu ?? []) {
    if (isGroup(it)) out.push({ id: it.id, group: it.group, items: it.items.filter((c) => ok(c.page)) });
    else if (ok(it.page)) out.push(it);
  }
  for (const p of pages) if (!p.home && !used.has(p.id)) out.push({ page: p.id });
  return out;
}

const swap = <T,>(xs: T[], i: number, j: number): T[] => { if (i < 0 || j < 0 || i >= xs.length || j >= xs.length) return xs; const c = xs.slice(); [c[i], c[j]] = [c[j], c[i]]; return c; };

/** The panel's changes, each a new list (the stored menu is never changed in place). `top` is a line's place in the list. */
export const menuOps = {
  /** A line (a page or a whole dropdown) one place up (-1) or down (+1). */
  move: (m: HeaderMenuItem[], top: number, dir: -1 | 1) => swap(m, top, top + dir),
  /** A page inside a dropdown one place up or down. */
  moveChild: (m: HeaderMenuItem[], groupId: string, at: number, dir: -1 | 1) => m.map((it) => (isGroup(it) && it.id === groupId ? { ...it, items: swap(it.items, at, at + dir) } : it)),
  /** The menu name of a page ("" = its own name again), wherever it sits. */
  label: (m: HeaderMenuItem[], page: string, label: string): HeaderMenuItem[] => {
    const set = <T extends { page: string; label?: string }>(c: T): T => { if (c.page !== page) return c; const { label: _l, ...rest } = c; void _l; return (label ? { ...rest, label } : rest) as T; };
    return m.map((it) => (isGroup(it) ? { ...it, items: it.items.map(set) } : set(it)));
  },
  /** A page shown in the menu or left out of it (the page itself stays on the website). */
  off: (m: HeaderMenuItem[], page: string, off: boolean): HeaderMenuItem[] => m.map((it) => { if (isGroup(it) || it.page !== page) return it; const { off: _o, ...rest } = it; void _o; return off ? { ...rest, off: true as const } : rest; }),
  /** A new, empty dropdown at the end, under a name not used yet. */
  addGroup: (m: HeaderMenuItem[], name: string): HeaderMenuItem[] => {
    if (m.filter(isGroup).length >= 6 || m.length >= HEADER_LIMITS.items) return m;
    const ids = new Set(m.filter(isGroup).map((g) => g.id));
    let n = 1; while (ids.has(`g${n}`)) n++;
    return [...m, { id: `g${n}`, group: text(name, HEADER_LIMITS.label) || "More", items: [] }];
  },
  renameGroup: (m: HeaderMenuItem[], groupId: string, name: string): HeaderMenuItem[] => m.map((it) => (isGroup(it) && it.id === groupId ? { ...it, group: name } : it)),
  /** A dropdown taken away: its pages stand in its place as lines of their own. */
  removeGroup: (m: HeaderMenuItem[], groupId: string): HeaderMenuItem[] => m.flatMap((it) => (isGroup(it) && it.id === groupId ? it.items.map((c): HeaderMenuItem => ({ ...c })) : [it])),
  /** A page put into a dropdown (at its end) or, with "", taken out of its dropdown (it then stands right after that dropdown). */
  place: (m: HeaderMenuItem[], page: string, groupId: string): HeaderMenuItem[] => {
    let found: Leaf | null = null;
    const out: HeaderMenuItem[] = [];
    for (const it of m) {
      if (isGroup(it)) {
        const c = it.items.find((x) => x.page === page);
        if (!c) { out.push(it); continue; }
        if (it.id === groupId) return m;
        found = { ...c };
        out.push({ ...it, items: it.items.filter((x) => x.page !== page) });
        if (!groupId) out.push(found);
      } else if (it.page === page) { const { off: _o, ...rest } = it; void _o; found = rest; if (!groupId) return m; } else out.push(it);
    }
    if (!found) return m;
    if (!groupId) return out;
    const g = out.find((it): it is Group => isGroup(it) && it.id === groupId);
    if (!g || g.items.length >= HEADER_LIMITS.children) return m;
    return out.map((it) => (it === g ? { ...g, items: [...g.items, found as { page: string; label?: string }] } : it));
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
export type NewPage = { id: string; blockId: string; label: string; body: string };
/** A new page as asked for by the editor, checked: a name, two plain ids, a first line. Null when it is not usable. */
export function cleanNewPage(raw: unknown): NewPage | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const label = text(o.label, 40);
  const id = typeof o.id === "string" && ID.test(o.id) ? o.id : "";
  const blockId = typeof o.blockId === "string" && ID.test(o.blockId) ? o.blockId : "";
  if (!label || !id || !blockId || id === blockId || id === "updates" || id.startsWith("adv-")) return null;
  return { id, blockId, label, body: typeof o.body === "string" ? o.body.replace(/\s+/g, " ").trim().slice(0, 300) : "" };
}
/** The pages with the new one at the end: its name as its heading and one first line, so it shows on the website at once.
 *  Unchanged when the page is already there or the website has its 30 pages. */
export function withNewPage<P extends { id: string; slug: string; label: string; blocks: unknown[] }>(pages: P[], np: NewPage, firstLine: string): P[] {
  if (pages.length >= 30 || pages.some((p) => p.id === np.id || p.blocks.some((b) => (b as { id?: string }).id === np.blockId))) return pages;
  const page = { id: np.id, slug: newPageSlug(np.label, pages.map((p) => p.slug)), label: np.label, blocks: [{ id: np.blockId, kind: "about", title: np.label, body: np.body || firstLine }] };
  return [...pages, page as unknown as P];
}
