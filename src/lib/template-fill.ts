// The free website preview without AI (owner, 27 Dec 2026: "jaise hi puri detail bhare… ek template uthaye aur usme uske according changes
// karke preview de de… wahan AI ka use na ho"). A complete template of the owner's own work is taken, and what the owner gave goes into it:
// name, logo, photo, numbers, address, timings, products with prices, photos, offer, approved reviews. The template keeps its design, its
// photographs and its general words; what was only true of the sample (prices, reviews, names, cities, years, counts, promises) is taken off.
//
//   designsFor()    the designs a line of work can be shown in: its complete website in three looks, then the older ones of that trade
//   dressTemplate() template + the owner's facts (a card composed by code, lib/card-compose.ts) → the preview's card
//   applyWords()    after the payment the AI writes better words: they go into the same places of the same design, and only where the
//                   owner has not changed anything meanwhile
// Pure: no network, no AI. Server side in practice (the template list is large).
import type { CardTemplateDef, TemplateCard } from "./templates";
import type { Card, CardBlock, CardPage, GalleryImage, ProductItem } from "./types";
import type { CardFacts, SetupInfo } from "./card-facts";
import { DESIGN_PARTS, DESIGN_TONES, designKey } from "./design-parts";

type Site = NonNullable<TemplateCard["site"]>;
type Adv = { seed: string; palette: { key: string; color?: string; tone: string }; fonts: { heading: string; body: string }; parts?: Record<string, string> };
const advOf = (site: unknown): Adv | undefined => (site as { advanced?: Adv } | undefined)?.advanced;

/* ================= which design ================= */

const LOOKS = 3;
/** Other letters and colours for the second and third look: calm ones that sit well with photographs. */
const ALT_FONT = [null, "Fraunces", "Bricolage Grotesque"] as const;
const ALT_PALETTE = [null, "sage", "clay"] as const;
/** The same complete website in another look: other banner, other list, other colour and letters — the photos and words stay. */
export function lookOf(tpl: CardTemplateDef, n: number): CardTemplateDef {
  const adv = advOf(tpl.data.site), design = designKey(adv?.seed), i = ((n % LOOKS) + LOOKS) % LOOKS;
  if (!i || !adv || !design) return tpl;
  const lists = DESIGN_PARTS[design] as Record<string, readonly string[]>;
  const parts: Record<string, string> = { ...(adv.parts ?? {}) };
  for (const [k, ids] of Object.entries(lists)) parts[k] = ids[(Math.max(0, ids.indexOf(parts[k] ?? ids[0])) + i) % ids.length];
  const tones = DESIGN_TONES[design];
  if (design === "profile" && tones) { const t = tones.slice(1); parts.tone = t[(Math.max(0, t.indexOf(parts.tone ?? "")) + i) % t.length]; }
  const data = structuredClone(tpl.data);
  const a = advOf(data.site)!;
  a.parts = parts;
  const font = ALT_FONT[i]!, pal = ALT_PALETTE[i]!;
  a.fonts = { ...a.fonts, heading: a.fonts.heading === font ? "Newsreader" : font };
  a.palette = { key: a.palette.key === pal ? "ocean" : pal, tone: a.palette.tone };
  return { ...tpl, data };
}

export type Design = { key: string; look: number; tpl: CardTemplateDef };
/** Every design this line of work can be shown in, best first. `all`: the catalogue (lib/template-catalog.ts). An unknown trade → "other". */
export function designsFor(all: CardTemplateDef[], category: string): Design[] {
  const of = (k: string) => all.filter((t) => !t.brand && !t.draft && t.data.seo?.categoryKey === k);
  const mine = of(category).length ? of(category) : of("other");
  const full = mine.filter((t) => t.full), rest = mine.filter((t) => !t.full);
  return [
    ...Array.from({ length: LOOKS }, (_, look) => full.map((t): Design => ({ key: t.key, look, tpl: lookOf(t, look) }))).flat(),
    ...(full.length ? [] : rest.map((t): Design => ({ key: t.key, look: 0, tpl: t }))),
  ];
}

/* ================= words that are true of anybody ================= */

const sentences = (s: string) => (s ?? "").replace(/\s+/g, " ").match(/[^.!?।]+[.!?।]+["')]*|[^.!?।]+$/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
/** A promise, a standing or a number the owner has not told us: never said for them. */
const CLAIM = /\d|₹|%|\b(free|guarantee\w*|warrant\w*|refund\w*|licen[sc]\w*|registered|certified|authori[sz]ed|approved|award\w*|hallmark\w*|bis|iso|fssai|government|govt|cbse|icse|ayush|rera|irda\w*|sebi|qualified|experienced|expert\w*|oldest|largest|only one|no\.? ?1|number one|years?|decades?|generation\w*|same[- ]day|next day|home delivery|cash on delivery|cod|emi|loan approval|insured|insurance claim|24x7|always open|since)\b/i;
const FREEISH = (s: string) => !CLAIM.test(s);
/** The sentences of a sample text that hold for anybody of the trade; `also`: names and places of the sample. */
const general = (s: string, also: RegExp | null) => sentences(s).filter((x) => FREEISH(x) && !(also && also.test(x))).join(" ");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The sample's own names (person, firm, city), as one expression. */
function sampleNames(tpl: CardTemplateDef): RegExp | null {
  const d = tpl.data;
  const words = [d.name, d.company, tpl.demo?.city].flatMap((x) => { const v = (x ?? "").trim(); return v ? [v] : []; });
  return words.length ? new RegExp(words.map(esc).join("|"), "i") : null;
}
const isStock = (u?: string) => !!u && u.startsWith("/art/");
const hoursRows = (text: string) => (text ?? "").split(/\n|;/).map((x) => x.trim()).filter(Boolean).slice(0, 7).map((line) => {
  const m = /^(.*?[^\d\s:,–-])\s*[:,–-]?\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|AM|PM|बजे)?.*)$/.exec(line);
  return m ? { day: m[1].trim(), time: m[2].trim() } : { day: line, time: "" };
});

/* ================= the filling ================= */

export type Owner = { setup: SetupInfo; facts: CardFacts; /** The card composed by code from the owner's own facts: links, address, products, reviews, search words. */ own: TemplateCard; logoColor?: string | null };

const blocksOf = (c: Pick<Card, "pages">, kind: CardBlock["kind"]) => c.pages.flatMap((p) => p.blocks).filter((b) => b.kind === kind);
const words = (s: string) => new Set((s ?? "").toLowerCase().split(/[^a-z\u0900-\u097f]+/).filter((w) => w.length > 3));
const alike = (a: string, b: string) => { const x = words(a); return [...words(b)].filter((w) => x.has(w)).length; };

/** The owner's products as the template draws them; one without a photo borrows the template's photo of the same thing, if there is one. */
function ownItems(o: Owner, stock: ProductItem[]): ProductItem[] {
  const list = blocksOf(o.own, "product").flatMap((b) => (b.kind === "product" ? b.items : []));
  const seen = new Set<string>();
  return list.filter((p) => { const k = p.name.trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; }).map((p) => {
    if (p.images?.length || p.imageUrl) return p;
    const twin = stock.map((s) => ({ s, n: alike(p.name, s.name) })).sort((a, b) => b.n - a.n)[0];
    return twin && twin.n > 0 && twin.s.images?.length ? { ...p, images: twin.s.images } : p;
  });
}
/** The sample's own size or model at the end of a name ("Double Door Refrigerator 340 L"). */
const SIZE = /[\s,–—-]+\d[\d.,/]*\s*(?:l|ltr|litres?|kg|g|gm|ml|inch(?:es)?|ton|w|hp|gb|tb|mm|cm|ft|sq\.?\s?ft|yards?|pcs|pieces|nights?|days?|months?|people|guests|seater)\.?$/i;
/** An item's name without the sample's place, size or price; the whole name when too little would be left ("2 – 3 BHK House Shifting"). */
const plainName = (name: string) => {
  const x = name.replace(/\s*[—–,(]\s*(?=[^—–,(]*(\d|₹|\bnear\b|\bNagar\b|\bRoad\b|\bLines\b))[^)]*\)?/g, "").replace(SIZE, "").replace(/\s*₹\s*[\d,]+/g, "").trim();
  return (x.match(/[a-z\u0900-\u097f]/gi) ?? []).length >= 4 ? x : name;
};
/** A sample item as anybody's: its name, photo and general description; no price, badge, figures or promises. */
const cleanItem = (p: ProductItem, bad: RegExp | null): ProductItem => ({
  name: plainName(p.name), ...(p.images ? { images: p.images } : {}), ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
  ...(p.category ? { category: p.category } : {}), desc: general(p.desc ?? "", bad), features: (p.features ?? []).filter((x) => FREEISH(x) && !(bad && bad.test(x))), specs: [], ...(p.ctaLabel ? { ctaLabel: p.ctaLabel } : {}),
});

const SAFE_POINTS = ["Clear answers before you decide", "Easy to reach on call and WhatsApp", "Friendly, respectful service", "Every request looked at personally", "Prices told on asking", "Your questions are welcome"];
/** Questions answered only with what the owner told us. */
function ownFaq(o: Owner, who: string, address: string): { q: string; a: string }[] {
  const { facts, setup } = o, out: { q: string; a: string }[] = [];
  const reach = o.own.links.some((l) => l.type === "whatsapp" || l.type === "phone");
  if (reach) out.push({ q: `How do I contact ${who}?`, a: "Tap WhatsApp or Call on this page. You can also send your question with the enquiry form." });
  if (address) out.push({ q: "Where are you?", a: `${address}.${o.own.links.some((l) => l.type === "location") ? " Tap Directions to open the map." : ""}` });
  if (facts.hours.trim()) out.push({ q: "What are the timings?", a: `${facts.hours.trim().split(/\n/).map((x) => x.trim()).filter(Boolean).join(", ")}.` });
  if (facts.payments.length) out.push({ q: "How can I pay?", a: `${facts.payments.join(", ")}.` });
  if (facts.homeService === "yes") out.push({ q: "Do you come to our place?", a: "Yes. Send your address on WhatsApp and we fix a time." });
  if (facts.areas.trim()) out.push({ q: "Which areas do you serve?", a: `${facts.areas.trim()}.` });
  else if (setup.reach === "india") out.push({ q: "Do you serve other cities?", a: "Yes, all over India. Message us with your city." });
  return out.length >= 3 ? out.slice(0, 6) : [];
}

/** The template with the owner in it. The result is a complete card, ready to be drawn or saved. */
export function dressTemplate(tpl: CardTemplateDef, o: Owner): TemplateCard {
  const { setup, facts, own } = o;
  const t = structuredClone(tpl.data) as TemplateCard;
  const bad = sampleNames(tpl);
  const who = (setup.business || own.company || own.name || setup.person).trim();
  const person = own.lead === "person" || setup.role === "personal" || setup.role === "professional";
  const city = setup.city.trim();
  const locOwn = blocksOf(own, "location")[0];
  const address = locOwn?.kind === "location" ? locOwn.address : "";
  const trade = own.seo?.category || own.jobTitle;
  const hero0 = t.site?.hero;
  const sub0 = hero0?.sub && FREEISH(hero0.sub) && !(bad && bad.test(hero0.sub)) ? hero0.sub : "";
  const about = setup.about.trim() || [`${who}${city ? `, ${city}` : ""}.`, sub0, general(tpl.full ? "" : t.about ?? "", bad)].filter(Boolean).join(" ");

  /* ---- the lists ---- */
  const stock = blocksOf(t, "product").flatMap((b) => (b.kind === "product" ? b.items : [])).map((p) => cleanItem(p, bad));
  const mine = ownItems(o, stock);
  // A short list of their own is filled up with the template's (no prices): the page looks finished and shows what more can stand there.
  const items = mine.length ? [...mine, ...stock.filter((s) => !mine.some((m) => alike(m.name, s.name) > 0)).slice(0, Math.max(0, 6 - mine.length))] : stock;
  const photos = facts.photos.filter(Boolean);
  const reviews = blocksOf(own, "testimonials").flatMap((b) => (b.kind === "testimonials" ? b.items : [])).filter((r) => !(r as { sample?: boolean }).sample);
  const offer = facts.offer.trim();
  const faq = ownFaq(o, who, address);
  let itemsDone = false;

  const fill = (b: CardBlock): CardBlock[] => {
    if (/-demo$/.test(b.id ?? "")) return [];
    switch (b.kind) {
      case "product": {
        // One full list; a second list block of an older template keeps its own cleaned sample items only when there are none of theirs.
        if (itemsDone) return mine.length ? [] : [{ ...b, items: b.items.map((p) => cleanItem(p, bad)) }];
        itemsDone = true;
        return [{ ...b, items: mine.length ? items : b.items.map((p) => cleanItem(p, bad)) }];
      }
      case "about": return [{ ...b, body: about, ...(photos[0] && b.imageUrl ? { imageUrl: photos[0] } : {}) }];
      case "highlights": {
        const said = [...facts.special, ...facts.specialText.split(/[\n,]/)].map((x) => x.trim()).filter(Boolean);
        // The sample's own points ("pure desi ghee", "old gold exchanged") are promises nobody made here: only the owner's, then plain ones.
        const list = [...new Set([...said, ...SAFE_POINTS])].slice(0, 6);
        return [{ ...b, items: list }];
      }
      case "services": {
        const list = b.items.map((x) => ({ ...x, desc: general(x.desc ?? "", bad) })).filter((x) => FREEISH(x.name.replace(/^\d+\.\s*/, "")) && !(bad && bad.test(x.name)));
        return list.length >= 2 ? [{ ...b, items: list }] : [];
      }
      case "testimonials": return reviews.length ? [{ ...b, items: reviews }] : [];
      case "offer": return offer ? [{ ...b, title: "Offer", text: offer }] : [];
      case "faq": return faq.length ? [{ ...b, items: faq }] : [];
      case "table": case "showcase": return [];
      case "story": { const list = b.items.filter((x) => FREEISH(`${x.title ?? ""} ${x.text ?? ""}`)); return list.length >= 3 ? [{ ...b, ...(b.lede ? { lede: general(b.lede, bad) } : {}), items: list }] : []; }
      case "hours": { const rows = hoursRows(facts.hours); return rows.length ? [{ ...b, rows }] : []; }
      case "location": return address || locOwn ? [{ ...b, address, ...(locOwn?.kind === "location" && locOwn.mapUrl ? { mapUrl: locOwn.mapUrl } : {}) }] : [];
      case "appointment": return [{ ...b, note: general(b.note ?? "", bad) }];
      case "contact": return [{ ...b, note: general(b.note ?? "", bad) }];
      case "form": return [{ ...b, ...(b.note ? { note: general(b.note, bad) } : {}) }];
      case "gallery": {
        const theirs: GalleryImage[] = photos.map((url) => ({ url, color: "#94a3b8", label: "", group: "Our photos" }));
        return [{ ...b, images: [...theirs, ...b.images.map((im) => ({ ...im, label: "" }))] }];
      }
      case "image": case "carousel": return [{ ...b, images: b.images.map((im) => (isStock(im.url) ? { ...im, caption: "" } : im)) } as CardBlock];
      default: return [b];
    }
  };
  const pages: CardPage[] = t.pages.map((p) => ({ ...p, blocks: p.blocks.flatMap(fill) })).filter((p, i) => i === 0 || p.blocks.length > 0);

  /* ---- the banner, the logo, the colours ---- */
  const headOk = !!hero0?.headline && FREEISH(hero0.headline) && !(bad && bad.test(hero0.headline));
  const cover = facts.bannerUrl || t.coverUrl;
  const site = { ...(t.site ?? {}), enabled: true } as Site & { templateKey?: string };
  site.templateKey = tpl.key;
  if (own.site?.logoUrl) site.logoUrl = own.site.logoUrl;
  site.hero = {
    ...(hero0 ?? {}), headline: headOk ? hero0!.headline : who, sub: sub0 || (setup.city.trim() ? `Serving ${city} and nearby. Call, message or visit us.` : "Call or message us any time."),
    ...(cover ? { imageUrl: cover } : {}), ...(facts.bannerUrl ? { focus: "50% 50%" } : {}),
    ...(tpl.full && trade && setup.category === "other" ? { kicker: trade } : {}),
  } as Site["hero"];
  const a = advOf(site);
  if (a) {
    // A seed of its own: the design's mark stays, the rest names the owner's card (the seed also varies small things of the page).
    if (o.logoColor && ["showroom", "desk", "care", "estate"].includes(designKey(a.seed) ?? "")) a.palette = { key: "brand", color: o.logoColor, tone: a.palette.tone };
  }

  return {
    ...own,
    tagline: headOk ? hero0!.headline! : sub0, about,
    themeColor: o.logoColor || t.themeColor, avatarColor: o.logoColor || t.avatarColor, template: t.template,
    coverUrl: cover, lead: person ? "person" : "business",
    seo: { ...(own.seo ?? {}) }, seoTitle: undefined, seoDescription: undefined,
    ...(t.botPersona ? { botPersona: general(t.botPersona, bad) } : {}),
    pages, site,
  } as TemplateCard;
}

/* ================= after the payment: better words, the same design ================= */

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** `now` = the saved website, `base` = the preview as it was made, `ai` = the card the AI wrote from the same facts. A place takes the
 *  AI's words only while it still says what the preview said: a word the owner has changed since is theirs. */
export function applyWords<T extends TemplateCard>(now: T, base: TemplateCard, ai: TemplateCard): T {
  const out = structuredClone(now);
  if (ai.tagline?.trim() && same(now.tagline, base.tagline)) out.tagline = ai.tagline;
  if (ai.about?.trim() && same(now.about, base.about)) out.about = ai.about;
  for (const k of ["seoTitle", "seoDescription", "botKnowledge"] as const) if (ai[k] && (!now[k] || same(now[k], base[k]))) out[k] = ai[k];
  const h = out.site?.hero, hb = base.site?.hero, ha = ai.site?.hero;
  if (h && ha) {
    // A headline of the design is six words at most; a longer one does not fit its banner.
    if (ha.headline && ha.headline !== ai.company && ha.headline !== ai.name && ha.headline.split(/\s+/).length <= 7 && same(h.headline, hb?.headline)) h.headline = ha.headline;
    if (ha.sub && ha.sub.length <= 110 && same(h.sub, hb?.sub)) h.sub = ha.sub;
  }
  const baseOf = new Map(base.pages.flatMap((p) => p.blocks).map((b) => [b.id, b]));
  const aiAbout = blocksOf(ai, "about").find((b) => b.kind === "about" && b.body.trim());
  const aiFaq = blocksOf(ai, "faq")[0], aiPoints = blocksOf(ai, "highlights").at(-1);
  const stepsOf = (b: CardBlock) => b.kind === "services" && b.items.length >= 3 && /^1\.\s/.test(b.items[0].name);
  const aiSteps = ai.pages.flatMap((p) => p.blocks).find(stepsOf);
  const aiItems = new Map(blocksOf(ai, "product").flatMap((b) => (b.kind === "product" ? b.items : [])).map((p) => [p.name.trim().toLowerCase(), p]));
  let hadFaq = false;
  out.pages = out.pages.map((p) => ({ ...p, blocks: p.blocks.map((b): CardBlock => {
    if (b.kind === "faq") hadFaq = true;
    if (!same(b, baseOf.get(b.id))) return b;
    if (b.kind === "about" && aiAbout?.kind === "about") return { ...b, title: aiAbout.title || b.title, body: aiAbout.body };
    if (b.kind === "faq" && aiFaq?.kind === "faq" && aiFaq.items.length >= 3) return { ...b, title: aiFaq.title || b.title, items: aiFaq.items };
    if (b.kind === "highlights" && aiPoints?.kind === "highlights" && aiPoints.items.length >= 3) return { ...b, title: aiPoints.title || b.title, items: aiPoints.items };
    if (stepsOf(b) && b.kind === "services" && aiSteps?.kind === "services") return { ...b, title: aiSteps.title || b.title, items: aiSteps.items };
    if (b.kind === "product") return { ...b, items: b.items.map((x) => { const y = aiItems.get(x.name.trim().toLowerCase()); return y ? { ...x, ...(y.desc ? { desc: y.desc } : {}), ...(y.features?.length ? { features: y.features } : {}), ...(y.specs?.length ? { specs: y.specs } : {}) } : x; }) };
    return b;
  }) }));
  // The preview had no questions (too few facts): the AI's stand at the end of the first page — unless the owner took them off.
  if (!hadFaq && !blocksOf(base, "faq").length && aiFaq?.kind === "faq" && aiFaq.items.length >= 3 && out.pages[0]) out.pages[0] = { ...out.pages[0], blocks: [...out.pages[0].blocks, aiFaq] };
  return out;
}

/** No words at all for composeCard(): the owner's facts alone, placed by code. */
export const NO_COPY = {
  jobTitle: "", tagline: "", about: "", color: "", highlights: [], services: [], offer: null, hours: [], faq: [], contactNote: "", promise: [], steps: [], more: "",
  titles: {}, cta: "", hero: { sub: "" }, productLines: {}, productGroups: {}, seoTitle: "", seoDescription: "",
};
