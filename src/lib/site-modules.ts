// Website modules B (round 7 of docs/website-framework.md, 5 Dec 2026): what the OWNER switched on in the website editor
// (Settings → "Website modules", components/poster/site-modules.tsx) — the order cart, the quote request, packages and the team.
// Stored as `card.site.modules` through the whitelisted save (api/site/status → patchSite → cleanModules), drawn on the Premium
// website (components/site-adv/modules.tsx). A website that has none — every existing one — draws exactly what it drew before.
// Only the owner's own words, names and photos; nothing here is made up. Pure module.
import type { ProductItem } from "@/lib/types";
import { batchesLive, cleanBatches, type BatchesModule } from "@/lib/module-batches";
import { cleanPortfolio, type PortfolioModule } from "@/lib/module-portfolio";

export type TeamPerson = { name: string; role?: string; photo?: string; line?: string };
export type SiteModules = {
  /** "+" on every priced item, a small cart, the order sent on WhatsApp (needs the card's WhatsApp). */
  cart?: { on: boolean };
  /** A short "Get a quote" form: to the owner's WhatsApp and saved as a lead. */
  quote?: { on: boolean };
  /** The items (by name) shown as package cards: what is included, price, duration, Enquire / Book. */
  packages?: { on: boolean; items: string[] };
  /** The people: name, role, a photo, one line. */
  team?: { on: boolean; people: TeamPerson[] };
  /** Modules C: the batches / timetable, rows the owner typed (lib/module-batches.ts). */
  batches?: BatchesModule;
  /** Modules C: the owner's items whose Details say Type / BHK / Area / Locality / Status, as filterable listings (lib/module-property.ts). */
  property?: { on: boolean };
  /** Modules C: the gallery's albums as projects, with the owner's words per album (lib/module-portfolio.ts). */
  portfolio?: PortfolioModule;
};
export type ModuleKey = keyof SiteModules;

export const TEAM_MAX = 12;
export const PACKAGES_MAX = 6;

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
/** An uploaded photo (https) or one of the site's own pictures (/art/…); never a data: or javascript: address. */
const photoOf = (v: unknown) => { const s = typeof v === "string" ? v.trim() : ""; return s.length <= 600 && /^(https:\/\/|\/(?!\/))[^\s"'<>]+$/.test(s) ? s : ""; };
const onOf = (o: unknown) => !!o && typeof o === "object" && (o as { on?: unknown }).on === true;

/** One person as a card may store them: a name is required; role 60, line 160 characters; photo only a safe address. */
export function cleanPerson(input: unknown): TeamPerson | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const name = str(o.name, 60);
  if (!name) return null;
  const role = str(o.role, 60), line = str(o.line, 160), photo = photoOf(o.photo);
  return { name, ...(role ? { role } : {}), ...(photo ? { photo } : {}), ...(line ? { line } : {}) };
}

/**
 * Whatever the editor sends (or an old row holds) → what a card may store, or null when nothing is left. Never throws.
 * Only the four keys; each keeps its switch; a list kept while switched off (so turning it on again brings it back).
 * Packages: names, each once, at most 6. Team: people with a name, at most 12.
 */
export function cleanModules(input: unknown): SiteModules | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const o = input as Record<string, unknown>;
  const out: SiteModules = {};
  if (onOf(o.cart)) out.cart = { on: true };
  if (onOf(o.quote)) out.quote = { on: true };
  if (onOf(o.property)) out.property = { on: true };
  const pk = o.packages as { items?: unknown } | undefined;
  if (pk && typeof pk === "object") {
    const items = [...new Set((Array.isArray(pk.items) ? pk.items : []).map((v) => str(v, 120)).filter(Boolean))].slice(0, PACKAGES_MAX);
    if (items.length || onOf(pk)) out.packages = { on: onOf(pk), items };
  }
  const tm = o.team as { people?: unknown } | undefined;
  if (tm && typeof tm === "object") {
    const people = (Array.isArray(tm.people) ? tm.people : []).map(cleanPerson).filter((p): p is TeamPerson => !!p).slice(0, TEAM_MAX);
    if (people.length || onOf(tm)) out.team = { on: onOf(tm), people };
  }
  const bt = cleanBatches(o.batches); if (bt) out.batches = bt;
  const pf = cleanPortfolio(o.portfolio); if (pf) out.portfolio = pf;
  return Object.keys(out).length ? out : null;
}

/** The modules of a card as the page reads them (cleaned again: a stored row is not trusted either). */
export const modulesOf = (card: { site?: { modules?: unknown } | null }): SiteModules => cleanModules(card.site?.modules) ?? {};

/** Is this module on AND has it something to draw? (a team with nobody, packages with no item found, are off). */
export function moduleLive(m: SiteModules, key: ModuleKey): boolean {
  if (key === "cart" || key === "quote") return m[key]?.on === true;
  if (key === "property") return m.property?.on === true;
  if (key === "packages") return m.packages?.on === true && m.packages.items.length > 0;
  if (key === "batches") return batchesLive(m.batches);
  if (key === "portfolio") return m.portfolio?.on === true; // drawn only when an album has 2+ photos (module-portfolio projectsOf)
  return m.team?.on === true && m.team.people.length > 0;
}

/* ---------------- packages ---------------- */

/** The owner's own items (not the build's samples), each name once, in the card's order: what packages are picked from. */
export function cardItems(card: { pages?: { blocks?: { kind: string; items?: unknown }[] }[] }): ProductItem[] {
  const out: ProductItem[] = [];
  for (const p of card.pages ?? []) for (const b of p.blocks ?? []) {
    if (b.kind !== "product" || !Array.isArray(b.items)) continue;
    for (const it of b.items as ProductItem[]) if (it && !it.sample && it.name?.trim() && !out.some((o) => o.name.trim() === it.name.trim())) out.push(it);
  }
  return out;
}

export type PackageCard = { name: string; price: string; mrp: string; duration: string; included: string[]; desc: string; badge: string };

/** A spec row that says how long ("Duration", "3 Nights / 4 Days", "Sessions", "अवधि"): the package's duration, as the owner wrote it. */
const DURATION_RE = /^(duration|days?|nights?|time|length|sessions?|validity|period|अवधि|समय|दिन|रातें?|सेशन|वैधता)$/i;
const DURATION_IN_NAME = /\b(\d{1,2}\s*(?:N|nights?)\s*[/,&-]?\s*\d{1,2}\s*(?:D|days?)|\d{1,3}\s*(?:days?|nights?|months?|weeks?|hours?|hrs?|sessions?))\b/i;

/** The owner's items picked as packages, in the order picked, each as a card: what is included (its `features`), price, MRP above
 *  it, duration (a spec row that says so, else a duration in the name, else none). A picked name no longer in the card is skipped. */
export function packagesOf(items: ProductItem[], names: string[]): PackageCard[] {
  const out: PackageCard[] = [];
  for (const n of names) {
    const it = items.find((p) => p.name.trim() === n.trim());
    if (!it || out.some((o) => o.name === it.name.trim())) continue;
    const spec = (it.specs ?? []).find((s) => DURATION_RE.test((s.label ?? "").trim()) && (s.value ?? "").trim());
    const duration = spec ? spec.value.trim() : (DURATION_IN_NAME.exec(it.name)?.[1] ?? "").trim();
    const price = (it.price ?? "").trim(), mrp = (it.mrp ?? "").trim();
    out.push({
      name: it.name.trim(), price: price || mrp, mrp: price && mrp && mrp !== price ? mrp : "", duration,
      included: (it.features ?? []).map((f) => f.trim()).filter(Boolean).slice(0, 8), desc: (it.desc ?? "").trim(), badge: (it.badge ?? "").trim(),
    });
  }
  return out;
}

/* ---------------- quote ---------------- */

export type QuoteForm = { what: string; where: string; when: string; budget: string; name: string; phone: string };

/** Budget chips: the visitor's own range, never a claim of the business. Big-ticket trades (property, building, interiors) in lakhs. */
export function budgetChips(trade: string | undefined, hi: boolean): string[] {
  const big = /^(realestate|builder|interior|architect|construction|contractor|property)/.test(trade ?? "");
  const t = (en: string, h: string) => (hi ? h : en);
  return big
    ? [t("Under ₹10 lakh", "₹10 लाख से कम"), "₹10–25 " + t("lakh", "लाख"), "₹25–50 " + t("lakh", "लाख"), t("₹50 lakh +", "₹50 लाख +"), t("Not sure yet", "अभी तय नहीं")]
    : [t("Under ₹5,000", "₹5,000 से कम"), "₹5,000–20,000", t("₹20,000–1 lakh", "₹20,000–1 लाख"), t("₹1 lakh +", "₹1 लाख +"), t("Not sure yet", "अभी तय नहीं")];
}

/** A 10-digit Indian mobile number from what was typed (+91 / 0 in front allowed), or "" when it is not one. */
export function mobileOf(v: string): string {
  const d = (v ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}

/** What is missing before a quote can be sent: "what", "name", "phone" (in that order); [] = ready. */
export function quoteMissing(f: QuoteForm): ("what" | "name" | "phone")[] {
  return [...(f.what.trim() ? [] : ["what" as const]), ...(f.name.trim() ? [] : ["name" as const]), ...(mobileOf(f.phone) ? [] : ["phone" as const])];
}

/** The request typed out: for the owner's WhatsApp (with a greeting) or as the lead's message (no greeting). Only filled lines. */
export function quoteText(f: QuoteForm, biz: string, hi: boolean, forLead = false): string {
  const t = (en: string, h: string) => (hi ? h : en);
  const one = (v: string, n: number) => v.replace(/\s+/g, " ").trim().slice(0, n);
  const rows: [string, string][] = [
    [t("Need", "काम"), one(f.what, 300)], [t("Where", "कहाँ"), one(f.where, 120)], [t("When", "कब"), one(f.when, 80)],
    [t("Budget", "बजट"), one(f.budget, 40)], [t("Name", "नाम"), one(f.name, 80)], [t("Phone", "फ़ोन"), mobileOf(f.phone)],
  ];
  const body = rows.filter(([, v]) => v).filter(([k]) => !forLead || (k !== t("Name", "नाम") && k !== t("Phone", "फ़ोन"))).map(([k, v]) => `${k}: ${v}`);
  return forLead
    ? [`🧾 ${t("Quote request", "कोटेशन की माँग")}`, ...body].join("\n")
    : [t(`Hi ${biz}, I'd like a quote (from your website):`, `नमस्ते ${biz}, मुझे कोटेशन चाहिए (आपकी website से):`), ...body].join("\n");
}
