// A complete website for every line of work (28 Dec 2026, owner: "sabhi category ke perfect template… site puri complete bhari hui"). The
// eight in template-sites.ts are written by hand; these are put together the same way (same kit, same builder) from the trade's sample
// (trade-templates/data.json, or samples.ts here for the trades that had none), its look and banner words (looks.ts) and its own fourteen
// AI photographs (public/art/tpl/f-<trade>: hero, card, p1–p8 = the eight items in the order of the sample, s1–s4 = the place and people).
// What is only true of the sample (prices, reviews, offer, questions, names) leaves with the owner's own details, as with the eight.
import type { CardTemplateDef } from "../templates";
import type { CardBlock } from "../types";
import type { AdvancedSpec } from "../site-advanced";
import type { TradeSample } from "../template-gen";
import { categoryOf } from "../poster-categories";
import { DESIGN_PARTS, type DesignKey } from "../design-parts";
import { buildSite, formField as f, type Kit, type Site } from "../template-sites";
import { FULL_FOCUS, FULL_LOOKS, type FullLook } from "./looks";
import { NEW_SAMPLES, WHO } from "./samples";

type Fonts = AdvancedSpec["fonts"];
/** The seed's mark, letters and corners of each whole-page design. */
const DESIGN: Record<string, { fix: string; fonts: Fonts; shape: AdvancedSpec["shape"]; look: Site["look"]; count: Site["homeItems"] }> = {
  showroom: { fix: "shop-showroom", fonts: { heading: "Space Grotesk", body: "DM Sans" }, shape: "soft", look: "bold", count: 6 },
  kitchen: { fix: "food-kitchen", fonts: { heading: "Fraunces", body: "DM Sans" }, shape: "soft", look: "earthy", count: 8 },
  care: { fix: "clinic-care", fonts: { heading: "Newsreader", body: "DM Sans" }, shape: "soft", look: "glass", count: 6 },
  campus: { fix: "study-campus", fonts: { heading: "Bricolage Grotesque", body: "DM Sans" }, shape: "soft", look: "bold", count: 6 },
  desk: { fix: "work-desk", fonts: { heading: "Bricolage Grotesque", body: "DM Sans" }, shape: "sharp", look: "classic", count: 6 },
  estate: { fix: "place-estate", fonts: { heading: "Newsreader", body: "DM Sans" }, shape: "soft", look: "minimal", count: 6 },
  profile: { fix: "person-profile", fonts: { heading: "Fraunces", body: "DM Sans" }, shape: "soft", look: "classic", count: 6 },
};
const EMOJI: Record<string, string> = { showroom: "🛍️", kitchen: "🍽️", care: "🌿", campus: "🎓", desk: "🧾", estate: "🏡", profile: "👤" };

/** How it goes, by kind of work: true of anybody who does it. */
const STEPS: Record<string, [string, string][]> = {
  shop: [["Tell us what you need", "Send a message or a photo on WhatsApp, or simply walk in."], ["See the choices", "We show what fits your need and your budget, with the price."], ["Choose and confirm", "Take your time. Ask anything before you decide."], ["Take it home", "Collect it here, or ask us about delivery."]],
  food: [["See the menu", "Pick your favourites here."], ["Order or book", "Send the order on WhatsApp, or tell us how many are coming."], ["Freshly made", "We start cooking when your order is confirmed."], ["Eat well", "At our place, or at yours."]],
  care: [["Book a time", "Choose a day here or on WhatsApp."], ["Talk first", "Tell us what you need and ask everything on your mind."], ["Know the plan", "What will be done and what it costs, told before we begin."], ["Follow-up", "We stay in touch after your visit."]],
  study: [["Ask about the course", "Tell us the class, the subject or the goal."], ["Visit and meet", "See the place and talk to the teachers."], ["Choose the batch", "Timing and fee explained clearly."], ["Begin", "Join the class and start learning."]],
  work: [["Tell us the need", "A message, a call or a photo is enough to start."], ["Clear estimate", "What will be done, by when and for how much."], ["Work begins", "You know who is doing it and how it is going."], ["Check and hand over", "You look at it first. Then it is done."]],
  place: [["Share your idea", "Tell us the place, the dates and the budget."], ["See the options", "We show what fits, with photos and details."], ["Plan together", "Everything is written down before you say yes."], ["We take care", "One person stays with you till the end."]],
  person: [["Send a message", "Tell me in a few lines what it is about."], ["We talk", "On the phone or in person, at a time that suits both."], ["Fix the details", "Date, place and what is needed."], ["Stay in touch", "This page always has my latest work."]],
  people: [["Write to us", "Tell us who you are and how we can help."], ["Meet us", "Come to the office at the timings given here."], ["Take part", "Join an event, a camp or a meeting."], ["Stay connected", "New dates and photos are shared on this page."]],
};
const COMMUNITY = new Set(["mla", "samaj", "temple", "club", "housing"]);
const FOOD = new Set(["restaurant", "cafe", "tiffin", "catering", "sweets"]);
const BOOK = new Set(["hospital", "ayurveda", "salon", "spa", "mehndi"]);
const stepsOf = (l: FullLook): [string, string][] => STEPS[COMMUNITY.has(l.trade) ? "people" : FOOD.has(l.trade) ? "food" : l.design === "profile" ? "person" : ({ showroom: "shop", kitchen: "shop", care: "care", campus: "study", desk: "work", estate: "place" } as Record<string, string>)[l.design]];

/** Names of real companies never stand on a sample. */
const RENAME: Record<string, string> = { "Kent Grand Plus RO + UV + UF, 9 L": "RO + UV + UF Purifier, 9 L", "Aquaguard Aura RO + UV + UF, 7 L": "Slim RO + UV Purifier, 7 L" };
const HOURS: [string, string][] = [["Mon – Sat", "10:00 AM – 7:00 PM"], ["Sunday", "By appointment"]];
const sentences = (s: string) => s.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g)?.map((x) => x.trim()).filter(Boolean) ?? [];

type Whole = {
  jobTitle: string; lead: "business" | "person"; about: string; highlights: string[]; page: string; cta: string;
  items: { name: string; price?: string; mrp?: string; badge?: string; category?: string; desc: string; features: string[]; specs: [string, string][] }[];
  services: [string, string][]; faq: [string, string][]; reviews: [string, string][]; offer?: [string, string]; hours: [string, string][]; address: string; persona: string; knowledge: string;
};
function wholeOf(trade: string, samples: Record<string, TradeSample>): Whole | null {
  const n = NEW_SAMPLES[trade];
  if (n) return {
    jobTitle: n.jobTitle, lead: n.lead, about: n.about, highlights: n.highlights, page: n.catalogPage, cta: n.productCta,
    items: n.products.map(([name, price, desc, features]) => ({ name, ...(price ? { price } : {}), desc, features: features.split(";"), specs: [] })),
    services: n.services, faq: n.faq, reviews: n.reviews, hours: HOURS, address: n.lead === "person" ? "Civil Lines, near the Town Hall" : "Shop 12, Main Market, Station Road",
    persona: "You are the assistant on this website. Be warm and brief, answer in the visitor's language, and offer to pass on their name and number. Never promise a price or a date that is not written here.",
    knowledge: n.products.map((p) => `${p[0]}: ${p[2]}`).join(" "),
  };
  // The old sample called "other" is an anchor's: it speaks for that trade now, and "other" has its own in samples.ts.
  const s = samples[trade === "anchor" ? "other" : trade];
  if (!s) return null;
  return {
    jobTitle: s.jobTitle, lead: s.lead, about: s.about, highlights: s.highlights, page: s.catalogPage, cta: s.productCta,
    items: s.products.slice(0, 8).map((p) => ({ name: RENAME[p.name] ?? p.name, price: p.price, mrp: p.mrp, badge: p.badge, category: p.category, desc: p.desc, features: p.features, specs: p.specs.map((x): [string, string] => [x.label, x.value]) })),
    services: s.services.map((x) => [x.name, x.desc]), faq: s.faq.map((x) => [x.q, x.a]), reviews: s.reviews.map((x) => [x.name, x.text]),
    offer: [s.offer.title, s.offer.text], hours: s.hours.map((h) => [h.day, h.time]), address: s.address, persona: s.botPersona, knowledge: s.botKnowledge,
  };
}

function siteOf(l: FullLook, w: Whole): Site {
  const cat = categoryOf(l.trade)!;
  const design = l.design as DesignKey, d = DESIGN[l.design];
  const [business, city, person] = WHO[l.trade];
  const partKeys = Object.keys(DESIGN_PARTS[design]);
  const parts: Record<string, string> = Object.fromEntries(partKeys.map((k, i) => [k, (DESIGN_PARTS[design] as Record<string, readonly string[]>)[k][l.looks[i] ?? 0]]));
  if (l.tone) parts.tone = l.tone;
  const isPerson = !!person && w.lead === "person";
  const about = sentences(w.about);
  const half = Math.max(2, Math.ceil(about.length / 2));
  const slug = w.page.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "products";
  const pages = (k: Kit): [string, string, CardBlock[]][] => [
    ["home", "Home", [
      k.about(isPerson ? "Welcome" : "About us", about.slice(0, half).join(" "), "s1"),
      k.points(isPerson || COMMUNITY.has(l.trade) ? "Good to know" : "What you can count on", w.highlights),
      k.steps("How it works", stepsOf(l)),
      k.reviews(isPerson || COMMUNITY.has(l.trade) ? "What people say" : "What customers say", w.reviews),
      ...(w.offer ? [k.offer(w.offer[0], w.offer[1])] : []),
      k.faq("Questions people ask", w.faq),
    ]],
    [slug, w.page, [k.items(w.page, w.items.map((p, i) => ({ ...p, pic: `p${i + 1}`, cta: w.cta })))]],
    ["about", isPerson ? "About me" : "About us", [
      k.about(isPerson ? "My story" : "Our story", w.about, "s2"),
      k.plain(isPerson ? "I can also help with" : COMMUNITY.has(l.trade) ? "What else we do" : "More from us", w.services),
    ]],
    ["gallery", "Gallery", [k.gallery("Photos", {
      [COMMUNITY.has(l.trade) || isPerson ? "People and moments" : "Our place"]: [["hero", ""], ["s1", ""], ["s2", ""], ["s3", ""], ["s4", ""]],
      [w.page]: w.items.map((p, i): [string, string] => [`p${i + 1}`, p.name]),
    })]],
    ["contact", "Contact", [
      ...(BOOK.has(l.trade)
        ? [k.book("Book your visit", "Choose a day and a time. We confirm on WhatsApp."), k.contact("Talk to us", "Ask anything before you come.")]
        : [k.form(isPerson ? "Write to me" : "Send an enquiry", [f("name", "Your name", "text", true), f("phone", "Mobile / WhatsApp", "phone", true), f("message", "What do you need?", "textarea")], "Send", isPerson ? "I reply on WhatsApp." : "We reply on WhatsApp.")]),
      k.hours(w.hours), k.place("Find us", w.address),
    ]],
  ];
  return {
    key: `full-${l.trade}`, folder: `f-${l.trade}`, trade: cat.en, plain: cat.en, design: l.name, emoji: EMOJI[l.design], group: cat.group,
    description: `A complete website for ${cat.en.toLowerCase()}: ${w.page.toLowerCase()} with photos, about, gallery, timings and enquiry.`,
    categoryKey: l.trade, category: cat.en, city,
    name: person ?? business, jobTitle: w.jobTitle, company: business, lead: w.lead, tagline: l.headline, about: w.about,
    color: cat.accent, look: d.look, cover: "hero", focus: FULL_FOCUS[l.trade] ?? "50% 35%", kicker: l.kicker, headline: l.headline, sub: l.sub,
    fix: d.fix, palette: { key: l.palette, tone: "light" }, fonts: d.fonts, shape: d.shape, hero: "split-frame", parts, homeItems: d.count,
    persona: w.persona, knowledge: w.knowledge, pages,
  };
}

/** The full websites of every trade that has a look, a sample and its photographs (`FULL_READY`). */
export function fullTemplates(samples: Record<string, TradeSample>): CardTemplateDef[] {
  return FULL_LOOKS.flatMap((l) => { const w = wholeOf(l.trade, samples); return w && WHO[l.trade] && categoryOf(l.trade) ? [buildSite(siteOf(l, w))] : []; });
}
