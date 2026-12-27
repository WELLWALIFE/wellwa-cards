// The small shape of a template for the public pages (gallery, home): no sample content, so the page stays light
// (owner, 25 Oct 2026: show the templates of every trade on the main site).
import type { CardTemplateDef } from "./templates";

export type TemplateLite = { key: string; name: string; /** The line of work ("Salon / beauty"). */ trade: string; /** Its family ("Services"). */ group: string; category: string; description: string; emoji: string; accent: string; cover: string; pages: number; blocks: number; /** A complete website (lib/template-sites.ts): the plain name of the work. */ full?: string; };

/** A picture of the sample website itself, its first screen on a computer (720 × 450, made from the live page). Only a complete website has one. */
export const shotOf = (key: string) => `/art/tpl/shots/${key}.webp`;
/** Three cards from before the list of trades: each goes under the trade it belongs to, not under a family of its own. */
const OLD_PLACE: Record<string, [string, string]> = { "real-estate": ["Real estate / property", "Services"], "fitness-trainer": ["Gym / fitness / yoga", "Health"], "consultant-coach": ["Freelancer / consultant", "Personal"] };
type Placed = Pick<CardTemplateDef, "key" | "name" | "category">;
export const tradeOf = (t: Placed) => OLD_PLACE[t.key]?.[0] ?? t.name.split(" — ")[0].trim();
const groupOf = (t: Placed) => OLD_PLACE[t.key]?.[1] ?? t.category.split(" · ")[0].trim();
/** The complete website of a card's line of work, if there is one: a card's own page leads to it. */
export const siteForCard = <T extends Placed & { full?: string; draft?: boolean; brand?: unknown }>(t: Placed & { full?: string }, all: T[]): string | null =>
  t.full ? t.key : all.find((x) => x.full && !x.draft && !x.brand && tradeOf(x) === tradeOf(t))?.key ?? null;

export const toLite = (t: CardTemplateDef): TemplateLite => ({
  key: t.key, name: t.name, category: t.category, trade: tradeOf(t), group: groupOf(t), description: t.description, emoji: t.emoji,
  accent: t.data?.themeColor ?? "#0e9e90", cover: t.data?.coverUrl ?? "",
  pages: t.data?.pages?.length ?? 0,
  ...(t.full ? { full: t.full } : {}),
  blocks: (t.data?.pages ?? []).reduce((n, p) => n + p.blocks.length, 0),
});

/** Lines of work (or families) with how many designs each has, biggest first. */
export const countBy = (list: TemplateLite[], by: "trade" | "group"): { name: string; count: number }[] =>
  Object.entries(list.reduce<Record<string, number>>((m, t) => { m[t[by]] = (m[t[by]] ?? 0) + 1; return m; }, {}))
    .map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

/** The mark of a line of work. A complete website carries only its design's own sign (a gym shares one with a school), so each has its own here. */
const SIGN: Record<string, string> = Object.fromEntries((
  "garments 👗,jewellery 💍,furniture 🛋️,hardware 🧰,kirana 🛒,medical 💊,sweets 🍬,grocery-online 🧺,gift 🎁,optical 👓,footwear 👟,restaurant 🍽️,cafe ☕,tiffin 🍱,catering 🍛,hotel 🏨," +
  "hospital 🏥,ayurveda 🌿,pharma 💊,gym 💪,salon 💇,spa 🪷,water 💧,wellness 🧘,ca 🧾,lawyer ⚖️,insurance ☂️,finance 💰,realestate 🏠,builder 🏗️,interior 🛋️,travel ✈️,transport 🚚,auto 🚗," +
  "electrician 🔌,photography 📷,event 🎉,printing 🖨️,it 💻,security 🛡️,cleaning 🧹,tailor 🧵,mehndi 🌸,courier 📦,school 🏫,playschool 🧸,coaching 📚,college 🎓,computer 🖥️,teacher 📖,dance 💃,student 🎒," +
  "mlm 🤝,distributor 🚛,sales 📈,agent 📋,agri 🌾,dairy 🥛,manufacturer 🏭,wholesale 📦,cleanprod 🧴,textile 🧶,mla 🏛️,samaj 👥,temple 🛕,club 🏆,housing 🏘️,employee 💼,govt 🏢,army 🎖️," +
  "influencer 📱,honoured 🏅,sports 🏃,coach 🎯,singer 🎤,artist 🎨,writer ✍️,speaker 🎙️,craftartist 🏺,anchor 🎤,journalist 📰,freelancer 💼,other 🏪"
).split(",").map((x) => { const [k, e] = x.split(" "); return ["full-" + k, e]; }));
export const emojiOf = (t: { key: string; emoji: string }): string => SIGN[t.key] ?? t.emoji;

/** The lines of work a visitor meets first, on the home page and on /templates; the rest follow in the order of the list. */
export const FIRST_SITES = ["full-restaurant", "doctor-family-clinic", "full-jewellery", "full-school", "full-gym", "full-realestate", "full-salon", "full-lawyer", "full-hotel", "full-garments", "dentist-smile-studio", "full-interior", "full-sweets", "full-travel", "full-coaching", "mobile-electronics-showroom", "full-photography", "full-builder", "full-cafe", "full-ca", "full-furniture", "full-event", "astro-tara-jyotish", "full-manufacturer"];
export const sitesFirst = (list: TemplateLite[]): TemplateLite[] => {
  const at = (t: TemplateLite) => { const i = FIRST_SITES.indexOf(t.key); return i < 0 ? FIRST_SITES.length : i; };
  return [...list].sort((a, b) => at(a) - at(b));
};
