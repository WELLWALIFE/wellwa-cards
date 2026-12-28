// The owner's list of products (table poster_products: posters, the WhatsApp AI, the CRM and the ads read it) and the products on the
// website (items of the card's product blocks) are one thing kept in two places. By code alone, this file keeps the two in step
// (review, 28 Dec 2026; the owner's rule: "same data jaha bhi jarurat ho auto add ho jaaye, ek jagah dalte hi"):
//
//   applyProducts()  the list onto the website: what the owner changed in the list, and nothing else
//   evenOut()        a save of the website itself: a price changed in one place of the page goes to the other places that repeat it
//   productEdits()   the website into the list: a price typed on the website, a product taken off it or put back
//   siteOnly()       what stands on the website and is in no list (it came with the design, or was typed on the page); takeOff() removes such
//   listMark()       the mark for a product the build writes on the website
//
// Every item on the website remembers which product it is and what the list said when it was last written there (`from`, a short mark).
// Before, the two were matched by name only and the whole list was laid over the website at every opening of the Products page: a new
// name made a second product, an MRP or offer taken out of the list stayed on the website, a price typed on the website went back by
// itself, and a product with a brand stood there twice ("OKINAWA OKHI-90" from the build, "OKHI-90" from the list).
// The mark never reaches a visitor's page (lib/site-ready.ts publicCard). Pure: no network, no React; used by the app and the server.
import type { Card, CardBlock, ProductItem, SpecRow } from "@/lib/types";
import { currentNotes } from "../../bridge/card-digest.mjs";
import { cut } from "@/lib/cut";

/** A product row as the Products page keeps it (the fields the website shows). */
export type ProductSync = {
  id?: string; name: string; brand?: string | null; price?: string | null; mrp?: string | null; photo_url?: string | null; photos?: { url: string }[] | null;
  benefits?: unknown; offer?: string | null; active?: boolean; category?: string | null; cta_label?: string | null; variants?: unknown;
  /** Deleted from the list (the caller passes the row it had, with `active: false`): nothing of it waits for another day. */ gone?: boolean;
  /** Only on `was`, for a product just taken over from the website (takenOver): what the owner left as it stood there. */ taken?: string[];
};
type ProductBlock = Extract<CardBlock, { kind: "product" }>;
type TableBlock = Extract<CardBlock, { kind: "table" }>;

/** The page with Shubhora's own plans (lib/shubhora-page.ts SHUBHORA_PAGE_SLUG, which pulls every template along: written out here). */
const SHUBHORA_PAGE = "shubhora";
/** New products written on the website in one go; a list longer than this gets the rest the next time. */
const MOST_NEW = 60;
/** Products switched off that keep their place and their words for the day they are switched on again. */
const MOST_SHELVED = 60;

const text = (v: unknown) => String(v ?? "").trim();
const key = (n: unknown) => text(n).toLowerCase().replace(/\s+/g, " ");
/** The end of an id, not its start: ids made one after the other can begin alike. */
const shortId = (id: string) => id.replace(/[^0-9a-z]/gi, "").slice(-8).toLowerCase();
const uid = () => Math.random().toString(36).slice(2, 10);

/** "Kent" + "Grand Plus" → "Kent Grand Plus"; the brand is not repeated when the name already has it. */
export function productName(p: { name?: string | null; brand?: string | null }): string {
  const name = text(p.name), brand = text(p.brand);
  return brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name;
}

/** A price as the website writes it: ₹ in front of a number ("900/kg"), words as they are ("On request"). */
const priced = (v: unknown) => { const s = text(v); return /^[\d.,]/.test(s) ? `₹${s}` : s; };
/** Two prices are the same whatever stands around the number: "₹1,200" and "1200". */
const money = (v: unknown) => text(v).replace(/^(?:₹|rs\.?|inr)\s*/i, "").replace(/[,\s]/g, "").toLowerCase();

/** A benefit line written "Label: value" is a detail of the product (the form's Details), as the build reads it (lib/card-compose.ts). */
export const DETAIL = /^([^:\n]{1,32}):\s*(\S.{0,54})$/;
export const DETAIL_LABEL = 32;
/** How long the value beside this label can be: the list keeps 80 characters of a line (api/poster/products). */
export const detailRoom = (label: string) => Math.min(54, 78 - label.length);
export const detailLine = (label: string, value: string) => { const l = label.trim().slice(0, DETAIL_LABEL).trim(); return `${l}: ${value.trim().slice(0, detailRoom(l))}`; };

/** What the website shows of one product. */
type Shown = { name: string; price: string; mrp: string; badge: string; images: string[]; features: string[]; specs: SpecRow[]; cta: string; variants: string[]; category: string };

function shownOf(r: ProductSync, category = ""): Shown {
  const lines = Array.isArray(r.benefits) ? (r.benefits as unknown[]).map(text).filter(Boolean) : [];
  return {
    name: productName(r).slice(0, 100), price: priced(r.price), mrp: priced(r.mrp), badge: text(r.offer).slice(0, 30),
    images: [...new Set([...(r.photos ?? []).map((p) => text(p?.url)), text(r.photo_url)].filter(Boolean))].slice(0, 6),
    features: lines.filter((l) => !DETAIL.test(l)).slice(0, 6),
    specs: lines.flatMap((l) => { const m = DETAIL.exec(l); return m ? [{ label: m[1].trim(), value: m[2].trim() }] : []; }).slice(0, 6),
    cta: text(r.cta_label).slice(0, 24), variants: Array.isArray(r.variants) ? [...new Set((r.variants as unknown[]).map(text).filter(Boolean))].slice(0, 8) : [], category,
  };
}
const onSite = (it: ProductItem): Shown => ({
  name: text(it.name), price: text(it.price), mrp: text(it.mrp), badge: text(it.badge), images: it.images?.length ? it.images : it.imageUrl ? [it.imageUrl] : [],
  features: it.features ?? [], specs: it.specs ?? [], cta: text(it.ctaLabel), variants: (it.variants ?? []).map((v) => text(v.name)), category: text(it.category),
});

/* ================= the mark ================= */

const FIELDS = ["name", "price", "mrp", "badge", "images", "features", "specs", "cta", "variants", "category"] as const;
type Field = (typeof FIELDS)[number];
type Sig = Record<Field, string>;

/** Four letters that stand for a value: enough to see that it changed. */
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1679616).toString(36); };
const sigOf = (x: Shown): Sig => ({
  name: hash(x.name), price: hash(money(x.price)), mrp: hash(money(x.mrp)), badge: hash(x.badge), images: hash(x.images.map((u) => u.split("?")[0]).join("\n")),
  features: hash(x.features.map(text).join("\n")), specs: hash(x.specs.map((s) => `${text(s.label)}:${text(s.value)}`).join("\n")), cta: hash(x.cta), variants: hash(x.variants.map((v) => v.toLowerCase()).join("\n")), category: hash(key(x.category)),
});
/** The mark of an item: its product and what the list said. "!" = here the website says something else than the list did when the two first met. */
const markOf = (id: string, now: Sig, there: Sig, had: Partial<Sig>) => [shortId(id), ...FIELDS.map((f) => (f === "category" || had[f] !== undefined || there[f] === now[f] ? now[f] : "!"))].join(".");
function readMark(it: ProductItem): { id: string; had: Partial<Sig> } | null {
  const [id, ...s] = typeof it.from === "string" ? it.from.split(".") : [];
  if (!id || !/^[0-9a-z]{1,8}$/.test(id)) return null;
  return { id, had: Object.fromEntries(FIELDS.flatMap((f, i) => (s[i] && s[i] !== "!" ? [[f, s[i]]] : []))) as Partial<Sig> };
}
/** The mark of a product the build is about to write on the website (lib/card-inputs.ts toSavedProduct → lib/card-compose.ts): what the list says
 *  is known from the first day, so words changed on the new website are not laid over when the Products page is opened. */
export function listMark(r: ProductSync): string | undefined {
  if (!r.id) return undefined;
  const g = shownOf(r), now = sigOf(g);
  // What the build does not write itself (the product's own button words, its colours, a fourth photo) comes with the first meeting.
  return [shortId(r.id), ...FIELDS.map((f) => (f === "category" || f === "cta" || f === "variants" || (f === "images" && g.images.length > 3) ? "!" : now[f]))].join(".");
}
/** The card without the marks: for visitors. The same object when it carries none. */
export function withoutMarks<T extends Pick<Card, "pages">>(card: T): T {
  const marked = (b: CardBlock) => b.kind === "product" && b.items.some((it) => it?.from !== undefined);
  if (!card.pages?.some((p) => p.blocks?.some(marked))) return card;
  return { ...card, pages: card.pages.map((p) => (p.blocks.some(marked) ? { ...p, blocks: p.blocks.map((b) => (b.kind === "product" && marked(b) ? { ...b, items: b.items.map((it) => { const { from: _f, ...rest } = it; void _f; return rest; }) } : b)) } : p)) };
}

/* ================= which item is which product ================= */

/** Shubhora's own plans in a partner's list are not this business's products. */
const isOwn = (r: ProductSync) => !!text(r.name) && !/shubhora/i.test(`${r.name} ${r.category ?? ""}`);
const seen = (p: Card["pages"][number]) => !p.hidden && p.slug !== SHUBHORA_PAGE;
const blocksSeen = (card: Card): ProductBlock[] => card.pages.filter(seen).flatMap((p) => p.blocks.filter((b): b is ProductBlock => b.kind === "product"));

type Tie = { row: ProductSync; had: Partial<Sig> };
/** For each item on the website the product it is: by its mark, else by its name (with or without the brand in front). */
function tieItems(items: ProductItem[], rows: ProductSync[], was?: ProductSync | null): Map<ProductItem, Tie> {
  const own = rows.filter(isOwn), on = own.filter((r) => r.active !== false), off = own.filter((r) => r.active === false);
  const byId = new Map<string, ProductSync>(), twice = new Set<string>();
  for (const r of own) if (r.id) { const k = shortId(r.id); if (byId.has(k)) twice.add(k); else byId.set(k, r); }
  for (const k of twice) byId.delete(k);   // (two ids that end alike: those go by their names)
  const byName = new Map<string, ProductSync>();
  // Of two rows with one name the one that is switched on speaks, and a whole name before a name without its brand.
  for (const [list, name] of [[on, productName], [on, (r: ProductSync) => r.name], [off, productName], [off, (r: ProductSync) => r.name]] as const) for (const r of list) { const k = key(name(r)); if (!byName.has(k)) byName.set(k, r); }
  const before = was?.id ? byId.get(shortId(was.id)) : undefined, old = before && was ? [key(productName(was)), key(was.name)] : [];
  // Taken over from the website: what was left as it stood there is settled, "-" (never a real mark) = changed in the form.
  const settled: Partial<Sig> = before && was?.taken ? Object.fromEntries(Object.entries(sigOf(shownOf(before))).flatMap(([f, v]) => (f === "category" ? [] : [[f, was.taken!.includes(f) ? v : "-"]]))) : {};
  const marks = new Map(items.map((it) => [it, readMark(it)]));
  const named = (it: ProductItem) => { const m = marks.get(it); return !!m && (m.had.name === undefined || m.had.name === hash(text(it.name))); };
  const out = new Map<ProductItem, Tie>();
  for (const it of items) {
    const m = marks.get(it), mine = m ? byId.get(m.id) : undefined, same = byName.get(key(it.name));
    if (m && mine) {
      // Switched off or deleted, while another row of the same name is on: it is that one now.
      if (mine.active === false && same && same !== mine && same.active !== false) { out.set(it, { row: same, had: {} }); continue; }
      if (named(it)) { out.set(it, { row: mine, had: m.had }); continue; }
      // Another name was typed on the website: the product itself under a name of its own, unless it is a copy of an item that still has the name.
      if (same && same !== mine) { out.set(it, { row: same, had: {} }); continue; }
      if (!items.some((x) => x !== it && marks.get(x)?.id === m.id && named(x))) out.set(it, { row: mine, had: m.had });
      continue;
    }
    if (before && was?.taken && old.includes(key(it.name))) out.set(it, { row: before, had: settled });
    else if (same) out.set(it, { row: same, had: {} });
    else if (before && old.includes(key(it.name))) out.set(it, { row: before, had: {} });   // just renamed in the list
  }
  return out;
}

/* ================= the other places that repeat a product ================= */

/** A product before and after a change (null = no longer on the website) and its whole offer line. `shelf`: switched off, not deleted; what
 *  goes from the page along with it is kept there. */
type Told = { was: ProductItem; now: ProductItem | null; offer?: string; shelf?: Shelved };

/** The price list the build writes under the products (lib/trade-pages.ts priceTable), known by its note. */
const isPriceList = (b: TableBlock) => /^(?:Prices may change; message us|दाम बदल सकते)/.test(text(b.note));
const priceCol = (b: TableBlock) => b.columns.findIndex((c, i) => i > 0 && /^(?:price|दाम)$/i.test(text(c)));
/** Its third column, "Includes": the first two points, else how the description begins. */
export const includesOf = (it: ProductItem) => (it.features ?? []).slice(0, 2).join(", ") || cut(text(it.desc), 60);
/** The same as it was written up to 28 Dec 2026, when the description stopped in the middle of a word ("for everyday wat"). */
const includesOld = (it: ProductItem) => (it.desc ?? "").slice(0, 60);
const photoOf = (it: ProductItem) => text(it.imageUrl) || text(it.images?.[0]);
const plainNumber = (v: unknown) => /^\d+(?:\.\d+)?$/.test(money(v));
/** One amount for another in a sentence, written the way it was written there: "priced at ₹11,800" → "priced at ₹12,500". */
const reprice = (s: string, was: unknown, now: unknown) => s.replace(/((?:₹|\bRs\.?|\bINR)\s*)(\d(?:[\d,]*\d)?(?:\.\d+)?)/gi, (all, sign: string, n: string) =>
  (n.replace(/,/g, "") !== money(was) ? all : sign + (n.includes(",") ? Number(money(now)).toLocaleString("en-IN") : money(now))));

/**
 * What changed about a product, told to the places that repeat it: the price list under the products, the photo strip on Home ("Kent Grand —
 * ₹15,000"), the offer line that names it, and sentences that name it with its price. Seen on the owner's own website on 28 Dec 2026: ₹80,000
 * on the product, ₹90,000 for the same product in the price list below it and on Home. Changes `next` in place.
 *
 * `heal`: a price list and a photo strip that say another price than the product are put right even when nothing changed now.
 * `leave`: rows of a price list the owner has just typed. `known`: only sentences that stood there before are touched, not one just typed.
 */
function tell(next: Card, told: Told[], o: { fresh?: ProductItem[]; heal?: boolean; leave?: Set<string[]>; known?: Set<string> } = {}) {
  const by = new Map<string, Told>();
  for (const t of told) for (const n of [t.was.name, t.now?.name]) if (key(n) && !by.has(key(n))) by.set(key(n), t);
  const names = [...by.keys()].sort((a, b) => b.length - a.length);
  const changed = (t: Told) => !!t.now && money(t.was.price) !== money(t.now.price);
  const along = (t: Told, x: Along) => { if (t.shelf) (t.shelf.with ??= []).push(x); };
  // A new product joins the price list and the strip; so does one that gets its first price, or its first photo.
  const first = (has: (it: ProductItem) => string) => [...new Set([...(o.fresh ?? []), ...told.flatMap((t) => (t.now && !has(t.was) ? [t.now] : []))])].filter(has);
  const priceOf = (it: ProductItem) => text(it.price);
  const amounts = told.filter((t) => changed(t) && plainNumber(t.was.price) && plainNumber(t.now!.price));
  const say = (s: string) => (o.known && !o.known.has(s) ? s : amounts.reduce((x, t) => (key(x).includes(key(t.was.name)) || key(x).includes(key(t.now!.name)) ? reprice(x, t.was.price, t.now!.price) : x), s));

  for (const t of amounts) if (t.now!.desc && t.now!.desc === t.was.desc) t.now!.desc = reprice(t.now!.desc, t.was.price, t.now!.price);
  if (amounts.length && next.about) next.about = say(next.about);
  if (amounts.length && next.seoDescription) next.seoDescription = say(next.seoDescription);

  for (const pg of next.pages) if (seen(pg)) pg.blocks = pg.blocks.filter((b, place) => {
    if (b.kind === "table") {
      const at = priceCol(b), ours = isPriceList(b);
      if (at < 1 || !b.rows.some((r) => by.has(key(r[0])))) return true;
      b.rows = b.rows.flatMap((r, i) => {
        const t = by.get(key(r[0]));
        if (!t || o.leave?.has(r)) return [r];
        if (!t.now) { along(t, { b: b.id, i, row: r }); return []; }
        const out = [...r];
        if (key(r[0]) === key(t.was.name)) out[0] = t.now.name;
        if (changed(t) && !text(t.now.price)) { if (ours) return []; if (money(r[at]) === money(t.was.price)) out[at] = ""; }
        else if (text(t.now.price) && money(r[at]) !== money(t.now.price) && (changed(t) ? ours || money(r[at]) === money(t.was.price) : ours && o.heal)) out[at] = text(t.now.price);
        if (ours && r.length > 2 && (r[2] === includesOf(t.was) || r[2] === includesOld(t.was))) out[2] = includesOf(t.now);
        return [out];
      });
      if (ours) for (const f of first(priceOf)) if (b.rows.length < 20 && !b.rows.some((r) => key(r[0]) === key(f.name))) b.rows.push([f.name, priceOf(f), includesOf(f)].slice(0, b.columns.length));
    }
    if (b.kind === "carousel" || b.kind === "image") {
      const nameIn = (c: string) => names.find((n) => key(c) === n || key(c).startsWith(`${n} — `));
      // Every picture of it is a product's: the strip the build makes, which new products join.
      const strip = b.kind === "carousel" && b.images.length > 1 && b.images.every((im) => nameIn(text(im.caption)));
      b.images = b.images.flatMap((im, i) => {
        const c = text(im.caption).replace(/\s+/g, " "), n = c ? nameIn(c) : undefined, t = n ? by.get(n) : undefined;
        if (!n || !t) return [im];
        if (!t.now) { along(t, { b: b.id, i, im }); return []; }
        const now = text(t.now.price), rest = c.slice(n.length), amount = /^ — (?:₹|rs\.?|inr)?\s*\d[\d,.]*(?:\/\S+)?$/i.test(rest) || (!!text(t.was.price) && rest === ` — ${text(t.was.price)}`);
        const tail = amount ? (changed(t) || (o.heal && now) ? (!now ? "" : money(rest.slice(3)) === money(now) ? rest : ` — ${now}`) : rest) : !rest && changed(t) && !text(t.was.price) ? ` — ${now}` : rest;
        const caption = (n === key(t.was.name) ? t.now.name : c.slice(0, n.length)) + tail, was = photoOf(t.was), photo = photoOf(t.now);
        return [{ ...im, ...(caption !== c ? { caption } : {}), ...(was && photo && im.url.split("?")[0] === was.split("?")[0] ? { url: photo } : {}) }];
      });
      if (strip) for (const f of first(photoOf)) if (b.images.length < 6 && !b.images.some((im) => key(im.caption) === key(f.name) || key(im.caption).startsWith(`${key(f.name)} — `))) b.images.push({ url: photoOf(f), caption: f.name + (text(f.price) ? ` — ${text(f.price)}` : "") });
    }
    if (b.kind === "faq" && amounts.length) b.items = b.items.map((x) => {
      // The question names it, the answer has the price ("What does the Aura cost?" "₹90,000 with installation.").
      const about = amounts.filter((t) => [t.was.name, t.now!.name].some((n) => key(`${x.q} ${x.a}`).includes(key(n)))), put = (s: string) => (o.known && !o.known.has(s) ? s : about.reduce((y, t) => reprice(y, t.was.price, t.now!.price), s));
      return about.length ? { ...x, q: put(x.q), a: put(x.a) } : x;
    });
    if (b.kind === "about" && amounts.length && b.body) b.body = say(b.body);
    if (b.kind === "offer") {
      // "Kent Grand: 10% off", made from the product's own offer.
      const n = names.find((x) => key(b.text).startsWith(`${x}: `)), t = n ? by.get(n) : undefined, line = n ? text(b.text).replace(/\s+/g, " ").slice(n.length + 2) : "";
      if (n && t && (!t.was.badge || line.startsWith(text(t.was.badge).slice(0, 20)))) {
        if (!t.now) { along(t, { b: pg.id, i: place, offer: b }); return false; }
        if (text(t.was.badge) && !text(t.now.badge)) return false;
        if (text(t.was.badge) !== text(t.now.badge)) b.text = `${t.now.name}: ${text(t.offer) || text(t.now.badge)}`;
        else if (n === key(t.was.name) && key(t.now.name) !== n) b.text = `${t.now.name}: ${line}`;
      }
    }
    return true;
  });
}

/* ================= the list onto the website ================= */

/** The product's own button words and the colours / sizes it comes in (migration 0114): a variant already on the item keeps its colour, price
 *  and photo (set in the pages editor), only the list of names follows. */
const variantsFor = (names: string[], had: ProductItem["variants"]) => names.map((n) => (had ?? []).find((v) => key(v.name) === key(n)) ?? { name: n });
export function syncExtras(r: Pick<ProductSync, "cta_label" | "variants">, it: Pick<ProductItem, "variants">): Pick<ProductItem, "ctaLabel" | "variants"> {
  const g = shownOf({ name: "", ...r });
  return { ...(g.cta ? { ctaLabel: g.cta } : {}), ...(g.variants.length ? { variants: variantsFor(g.variants, it.variants) } : {}) };
}

/** One item brought up to its product. What the list has changed since it was last written here goes on, also when it became empty; what the
 *  list has not touched stays as the website says it. Where the two meet for the first time, what the list has filled in goes on. */
function follow(it: ProductItem, r: ProductSync, had: Partial<Sig>, was: ProductSync | null, category: string, tabs: boolean): ProductItem {
  const g = shownOf(r, category), now = sigOf(g), before = was ? sigOf(shownOf(was)) : null, out: ProductItem = { ...it };
  const moved = (f: Field) => (had[f] !== undefined ? had[f] !== now[f] : !!before && f !== "category" && before[f] !== now[f]);
  const lay = (f: Field, filled: boolean) => moved(f) || (had[f] === undefined && filled);
  const put = (k: "price" | "mrp" | "badge" | "ctaLabel" | "category", v: string) => { if (!v) delete out[k]; else if ((k !== "price" && k !== "mrp") || money(out[k]) !== money(v)) out[k] = v; };
  if (moved("name")) out.name = g.name;
  // The product just saved on the Products page: its price and MRP stand on the website as they stand in the list.
  if (lay("price", !!g.price) || (was && g.price)) put("price", g.price);
  if (lay("mrp", !!g.mrp) || (was && g.price)) put("mrp", g.mrp);
  if (lay("badge", !!g.badge)) put("badge", g.badge);
  if (lay("images", g.images.length > 0)) { if (g.images.length) { out.images = g.images; out.imageUrl = g.images[0]; } else { delete out.images; delete out.imageUrl; } }
  // Until 28 Dec 2026 the details ("Size: 20 litre") were written among the points: found there, they move to the item's own table. A table
  // the website has and the list does not know stays.
  const details = new Set((Array.isArray(r.benefits) ? (r.benefits as unknown[]).map(text) : []).filter((l) => DETAIL.test(l)));
  const among = (it.features ?? []).some((x) => details.has(text(x)));
  if (lay("specs", g.specs.length > 0 && (among || !it.specs?.length))) out.specs = g.specs;
  if (lay("features", g.features.length > 0)) out.features = g.features;
  else if (among) out.features = it.features.filter((x) => !details.has(text(x)));
  if (lay("cta", !!g.cta)) put("ctaLabel", g.cta);
  if (lay("variants", g.variants.length > 0)) { if (g.variants.length) out.variants = variantsFor(g.variants, it.variants); else delete out.variants; }
  if (moved("category") || (tabs && category && !text(it.category))) put("category", category);
  delete out.sample;   // it is a product of their own now
  if (r.id) out.from = markOf(r.id, now, sigOf(onSite(out)), had);
  return out;
}

/** The kinds the products are sorted by on the website, as the build does it (lib/card-compose.ts groupOf): only when the owner's own
 *  categories make two to six groups of two or more. */
function groupsOf(rows: ProductSync[]): (r: ProductSync) => string {
  const n = new Map<string, number>();
  for (const r of rows) { const c = key(r.category); if (c) n.set(c, (n.get(c) ?? 0) + 1); }
  const good = new Set([...n].filter(([, x]) => x >= 2).map(([k]) => k));
  return good.size >= 2 && good.size <= 6 ? (r) => (good.has(key(r.category)) ? text(r.category).slice(0, 28) : "") : () => "";
}

type Site = NonNullable<Card["site"]>;
type Shelved = NonNullable<Site["shelved"]>[number];
type Along = NonNullable<Shelved["with"]>[number];
/** A product that is switched on again: its row of the price list, its picture in the strip and the offer line that named it stand in their
 *  places again, as they were; tell() then puts in what changed meanwhile. */
function backAlong(next: Card, s: Shelved) {
  const into = <T,>(list: T[], i: number, x: T) => list.splice(Math.min(Math.max(0, i), list.length), 0, x);
  for (const w of Array.isArray(s.with) ? s.with : []) for (const pg of next.pages) {
    if (w.offer && pg.id === w.b) { if (!pg.blocks.some((b) => b.kind === "offer")) into(pg.blocks, w.i, w.offer); continue; }
    for (const b of pg.blocks) if (b.id === w.b) {
      if (b.kind === "table" && w.row && !b.rows.some((r) => key(r[0]) === key(w.row![0]))) into(b.rows, w.i, b.columns.map((_, i) => w.row![i] ?? ""));
      if ((b.kind === "carousel" || b.kind === "image") && w.im && !b.images.some((im) => key(im.caption) === key(w.im!.caption))) into(b.images, w.i, w.im);
    }
  }
}

/**
 * The Products page's rows onto the website. An item whose product was changed takes the change; one whose product was switched off (or
 * deleted: the caller passes that row with `active: false`) goes; an active product that stands nowhere yet joins the list. A row that is
 * simply missing says nothing: a list that could not be read never empties a website. Words the AI wrote (desc) stay.
 *
 * `was`: the product just saved, as it stood in the list before. The same card comes back when nothing changes.
 */
export function applyProducts(c: Card, rows: ProductSync[], was?: ProductSync | null): Card {
  const own = rows.filter(isOwn);
  if (!own.length) return c;
  const next = structuredClone(c), site = next.site;
  const names = new Set(own.flatMap((r) => [key(r.name), key(productName(r))]));
  // The hidden Shubhora page holds Shubhora's own plans only: products of the owner that an earlier sync put there are taken off it.
  for (const pg of next.pages) if (pg.slug === SHUBHORA_PAGE) for (const b of pg.blocks) if (b.kind === "product") b.items = b.items.filter((it) => !names.has(key(it.name)));

  const blocks = blocksSeen(next), ties = tieItems(blocks.flatMap((b) => b.items), own, was);
  const on = own.filter((r) => r.active !== false), kind = groupsOf(on);
  const placed = new Set([...ties.values()].map((t) => t.row));
  const free = on.filter((r) => !placed.has(r));
  const tabs = blocks.some((b) => b.items.some((it) => text(it.category))) || free.some((r) => kind(r));
  // The product stands under its whole name already ("Kent Grand Plus"): the plain one beside it was added by the sync before 28 Dec 2026.
  const whole = new Set([...ties].filter(([it, t]) => key(it.name) === key(productName(t.row))).map(([, t]) => t.row));
  const double = (it: ProductItem, r: ProductSync) => whole.has(r) && key(it.name) !== key(productName(r)) && key(it.name) === key(r.name) && !text(it.desc);

  const shelf: Shelved[] = Array.isArray(site?.shelved) ? site.shelved.filter((s) => s?.it?.name) : [];
  const told: Told[] = [], added: ProductItem[] = [];
  for (const b of blocks) {
    b.items = b.items.flatMap((it, i) => {
      const t = ties.get(it);
      // Not from the Products page (the design's, the AI's own, typed on the page): untouched. A sample goes now that there is a product of their own.
      if (!t) return it.sample ? [] : [it];
      if (double(it, t.row)) return [];
      const saved = was?.id && !was.taken && t.row.id === was.id ? was : null;
      if (t.row.active === false) {
        // Switched off, not deleted: its place, its words and its details wait for the day it is switched on again.
        const kept: Shelved | undefined = t.row.id && !t.row.gone && site ? { b: b.id, i, it: { ...it, from: it.from ?? markOf(t.row.id, sigOf(shownOf(t.row)), sigOf(onSite(it)), {}) } } : undefined;
        if (kept) shelf.push(kept);
        told.push({ was: it, now: null, shelf: kept });
        return [];
      }
      const out = follow(it, t.row, t.had, saved, kind(t.row), tabs);
      told.push({ was: it, now: out, offer: text(t.row.offer) });
      return [out];
    });
  }

  // New products go on a page the visitor can see (owner, 16 Oct 2026: 12 bulk-added products "did not come on the site"): the Products page's
  // list, else the first list there is.
  const onPage = (slug: string) => next.pages.filter((p) => seen(p) && p.slug === slug).flatMap((p) => p.blocks.filter((b): b is ProductBlock => b.kind === "product"));
  let main: ProductBlock | undefined = onPage("products").at(-1) ?? blocks[0];
  const there = () => new Set(blocksSeen(next).flatMap((b) => b.items.map((it) => key(it.name))));
  const have = there();
  const fresh = free.filter((r) => !have.has(key(r.name)) && !have.has(key(productName(r)))).slice(0, MOST_NEW);
  if (fresh.length && !main) {
    // A website written without any product block (services only) still gets its first product: a block is made.
    const host = next.pages.find((pg) => pg.slug === "products") ?? next.pages.find(seen) ?? next.pages[0];
    if (host) { main = { id: uid(), kind: "product", title: "Products", items: [] }; host.blocks.push(main); }
  }
  for (const r of fresh) {
    // Switched on again: back in its own place, with what the list changed meanwhile.
    let back = false;
    for (const s of r.id ? shelf.filter((x) => readMark(x.it)?.id === shortId(r.id!)) : []) {
      const list = blocks.find((b) => b.id === s.b) ?? main, it = follow(s.it, r, readMark(s.it)?.had ?? {}, null, kind(r), tabs);
      if (!list || list.items.some((x) => key(x.name) === key(it.name))) continue;
      list.items.splice(Math.min(Math.max(0, s.i), list.items.length), 0, it); added.push(it); back = true;
      backAlong(next, s); told.push({ was: s.it, now: it, offer: text(r.offer) });
    }
    if (back) continue;
    const it = follow({ name: productName(r).slice(0, 100), features: [], specs: [] }, r, {}, null, kind(r), tabs);
    main?.items.push(it); added.push(it);
  }
  tell(next, told, { fresh: added, heal: true });
  withNotes(next, told);
  // What is on the website again, or deleted, leaves the shelf; of a product put there twice from one list the latest is kept.
  const live = new Set(blocksSeen(next).flatMap((b) => b.items.map((it) => readMark(it)?.id ?? "")));
  const gone = new Set(own.filter((r) => r.gone && r.id).map((r) => shortId(r.id!)));
  const rest = shelf.filter((s, i) => { const id = readMark(s.it)?.id; return !!id && !live.has(id) && !gone.has(id) && !shelf.slice(i + 1).some((x) => x.b === s.b && readMark(x.it)?.id === id); }).slice(-MOST_SHELVED);
  if (site) { if (rest.length) site.shelved = rest; else delete site.shelved; }

  ownPage(next);
  return JSON.stringify(next) === JSON.stringify(c) ? c : next;
}

/** The assistant's notes name every product with its price: that line is kept as the website stands. */
function withNotes(next: Card, told: Told[]) {
  if (next.kb === "shubhora" || !next.botKnowledge) return;
  const notes = currentNotes(next, new Map(told.flatMap((t) => (!t.now || key(t.now.name) !== key(t.was.name) ? [[key(t.was.name), text(t.now?.name)] as const] : []))));
  if (notes !== text(next.botKnowledge)) next.botKnowledge = notes;
}

/** The products have a page of their own, as they have when the card is built with products (owner, 14 Oct 2026): a card written without any
 *  gets a "Products" page in the menu the first time products are added, and the list moves there from Home. Not when another page is the
 *  list already ("Treatments", "Menu", "Our work"), and a "Services" page keeps its list unless it has lists of services beside it: a ready
 *  website's Services page was left empty next to a new "Products" (28 Dec 2026). */
function ownPage(next: Card) {
  if (next.pages.some((pg) => pg.slug === "products")) return;
  const list = (b: CardBlock): b is ProductBlock => b.kind === "product" && b.items.length > 0;
  const from = next.pages.find((pg) => !pg.hidden && (pg.slug === "home" || pg.slug === "services" || pg === next.pages[0]) && pg.blocks.some(list));
  if (!from || next.pages.some((pg) => pg !== from && seen(pg) && pg !== next.pages[0] && pg.blocks.some(list))) return;
  if (from.slug === "services" && from !== next.pages[0] && !from.blocks.some((b) => b.kind === "services" && b.items.length)) return;
  const bi = from.blocks.findIndex(list), block = from.blocks[bi] as ProductBlock;
  from.blocks.splice(bi, 1);
  next.pages.splice(1, 0, { id: uid(), slug: "products", label: next.language === "hi" ? "प्रोडक्ट" : "Products", blocks: [{ ...block, title: block.title || (next.language === "hi" ? "हमारे प्रोडक्ट" : "Products") }] });
}

/* ================= a save of the website itself ================= */

/** Each product of the website before a save with what it became: by its mark, by its name, or as the one renamed in its place. */
function pairs(before: Card, after: Card): Told[] {
  const now = blocksSeen(after), items = now.flatMap((b) => b.items);
  return blocksSeen(before).flatMap((b) => {
    const list = now.find((x) => x.id === b.id);
    return b.items.flatMap((was, i): Told[] => {
      const id = readMark(was)?.id, k = key(was.name), here = list?.items ?? [];
      const same = here.find((x) => key(x.name) === k) ?? items.find((x) => key(x.name) === k) ?? (id ? here.find((x) => readMark(x)?.id === id) : undefined);
      if (same) return [{ was, now: same }];
      const renamed = here.length === b.items.length ? here[i] : undefined;
      if (renamed && !b.items.some((x) => key(x.name) === key(renamed.name))) return [{ was, now: renamed }];
      return list ? [{ was, now: null }] : [];   // (a list or a page that went says nothing about each product)
    });
  });
}

/** The website as it is about to be saved, the same product told the same way everywhere on it: a price changed on the product goes to its
 *  copy on another page, the price list, the photo strip and the sentences that name it; a price typed into the price list goes onto the
 *  product. `before`: the website as it stands. The same card when there is nothing to do. */
export function evenOut(before: Card, after: Card): Card {
  const next = structuredClone(after), told = pairs(before, next);
  if (!told.length) return after;
  const tables = (c: Card) => c.pages.filter(seen).flatMap((p) => p.blocks.filter((b): b is TableBlock => b.kind === "table"));
  const old = new Map(tables(before).map((b) => [b.id, b])), leave = new Set<string[]>();
  for (const b of tables(next)) {
    const was = old.get(b.id), at = priceCol(b);
    if (was && at > 0) for (const r of b.rows) {
      const x = was.rows.find((y) => key(y[0]) === key(r[0]));
      if (!x || money(x[at]) === money(r[at])) continue;
      leave.add(r);
      if (text(r[at])) for (const t of told) if (t.now && key(t.now.name) === key(r[0]) && money(t.was.price) === money(t.now.price) && (isPriceList(b) || money(x[at]) === money(t.was.price))) t.now.price = priced(r[at]);
    }
  }
  // The same product on two pages: the copy that was not touched takes what was typed on the other.
  for (const f of ["price", "mrp"] as const) for (const t of told) if (t.now && money(t.was[f]) !== money(t.now[f])) for (const u of told) {
    if (u.now && u.now !== t.now && key(u.was.name) === key(t.was.name) && money(u.was[f]) === money(t.was[f]) && money(u.now[f]) === money(u.was[f])) { if (text(t.now[f])) u.now[f] = t.now[f]; else delete u.now[f]; }
  }
  const known = new Set([before.about ?? "", before.seoDescription ?? "", ...before.pages.flatMap((p) => p.blocks.flatMap((b) => (b.kind === "faq" ? b.items.flatMap((x) => [x.q, x.a]) : b.kind === "about" ? [b.body] : [])))]);
  tell(next, told, { leave, known });
  withNotes(next, told);
  return JSON.stringify(next) === JSON.stringify(after) ? after : next;
}

/* ================= the website into the list ================= */

/** What one save of the website itself changed that the list keeps too: a price or MRP typed there, a product taken off the page or put
 *  back on it. `before`, `after`: the website before and after that save. A name typed on the website stays the website's own. */
export function productEdits(before: Card, after: Card, rows: ProductSync[]): { id: string; price?: string; mrp?: string; active?: boolean }[] {
  const own = rows.filter((r) => isOwn(r) && r.id);
  const read = (c: Card) => {
    const bl = blocksSeen(c), items = bl.flatMap((b) => b.items), ties = tieItems(items, own), by = new Map<ProductSync, { it: ProductItem; b: string }[]>();
    for (const b of bl) for (const it of b.items) { const r = ties.get(it)?.row; if (r) by.set(r, [...(by.get(r) ?? []), { it, b: b.id }]); }
    return { by, count: new Map(bl.map((b) => [b.id, b.items.length])) };
  };
  const a = read(before), b = read(after);
  return own.flatMap((r) => {
    const was = a.by.get(r) ?? [], now = b.by.get(r) ?? [], p: { price?: string; mrp?: string; active?: boolean } = {};
    if (was.length && now.length) for (const f of ["price", "mrp"] as const) {
      const old = new Set(was.map((x) => money(x.it[f]))), typed = now.find((x) => !old.has(money(x.it[f])));
      if (typed && money(typed.it[f]) !== money(r[f])) p[f] = text(typed.it[f]);
    }
    // Taken off a list that is still there (a whole page or list that went says nothing about each product). An item without a mark is only
    // known by its name: with as many items as before it was given another name, not taken off.
    if (was.length && !now.length && r.active !== false && was.some((x) => b.count.has(x.b) && (readMark(x.it) || b.count.get(x.b)! < a.count.get(x.b)!))) p.active = false;
    if (!was.length && now.length && r.active === false && now.some((x) => a.count.has(x.b))) p.active = true;
    return Object.keys(p).length ? [{ id: r.id!, ...p }] : [];
  });
}

/** The products a visitor sees that are in no list of the owner's, each once: they cannot be changed on the Products page. */
export function siteOnly(card: Card, rows: ProductSync[]): ProductItem[] {
  const items = blocksSeen(card).flatMap((b) => b.items), ties = tieItems(items, rows), done = new Set<string>();
  return items.filter((it) => { const k = key(it.name); if (!k || it.sample || ties.has(it) || done.has(k)) return false; done.add(k); return true; });
}
/** The website without them. */
export function takeOff(card: Card, gone: ProductItem[]): Card {
  const next = structuredClone(card), names = new Set(gone.map((x) => key(x.name))), told: Told[] = [];
  for (const b of blocksSeen(next)) b.items = b.items.filter((it) => { if (!names.has(key(it.name))) return true; told.push({ was: it, now: null }); return false; });
  if (!told.length) return card;
  tell(next, told);
  withNotes(next, told);
  return next;
}
/** Did a save of the website change anything the list keeps? (No call to the server is made when it did not.) */
export const sameProducts = (a: Card, b: Card) => { const of = (c: Card) => JSON.stringify(blocksSeen(c).map((x) => [x.id, x.items.map((it) => [it.name, it.price ?? "", it.mrp ?? "", it.from?.split(".")[0] ?? ""])])); return of(a) === of(b); };
/** Such a product was saved as a new row (`id`): `filled` = the form as rowOfItem() filled it, `typed` = as it was saved. What the owner left as
 *  it was stays on the website as it stands there (a list keeps shorter lines than a page); only what they changed goes over. */
export function takenOver(it: ProductItem, filled: ProductSync, typed: ProductSync, id: string): ProductSync {
  const a = sigOf(shownOf(filled)), b = sigOf(shownOf(typed));
  return { id, name: text(it.name), taken: FIELDS.filter((f) => a[f] === b[f]) };
}
/** Such a product as a new row of the list: what the website says of it, ready to be looked over and saved. */
export function rowOfItem(it: ProductItem): { name: string; price: string; mrp: string; offer: string; category: string; benefits: string[]; photos: string[] } {
  const bare = (v?: string) => text(v).replace(/^(?:₹|rs\.?|inr)\s*/i, "");
  return {
    name: text(it.name).slice(0, 60), price: bare(it.price), mrp: bare(it.mrp), offer: text(it.badge).slice(0, 60), category: text(it.category).slice(0, 30), photos: onSite(it).images.slice(0, 6),
    benefits: [...(it.features ?? []).map((x) => text(x).slice(0, 80)).filter(Boolean).slice(0, 6), ...(it.specs ?? []).filter((s) => text(s.label) && text(s.value)).slice(0, 6).map((s) => detailLine(text(s.label), text(s.value)))],
  };
}
