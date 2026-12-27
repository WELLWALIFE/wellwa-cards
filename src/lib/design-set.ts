// ONE set of twelve website designs for every line of work (owner, 27 Dec 2026: "ये तीन डिजाइन भी 12 में मिक्स हो जाए … 12 डिजाइन
// डिफरेंट लुक के ही रहे"; "जो 12 डिजाइन है वो कैटेगरी के हिसाब से बने … कैटेगरी चेंज होती है तो डिजाइन भी चेंज होते हैं").
//
//   Design 1      the complete website of the trade (template-full / template-sites), exactly as it is
//   Design 2–12   eleven pages with eleven different tops, written out for THIS trade in LINES below. The first two of them are the ones
//                 least like Design 1: the free preview shows designs 1, 2 and 3; after the payment the owner sees all twelve, with the
//                 same numbers, and can change and come back any time.
//
// The set belongs to the category, not to the person: the same number is the same design before and after the payment. What is written by
// hand is the choice and the order of the tops (a sweet shop gets the thali, an electrician the big phone number); the colours (the
// trade's own, trade-colours.ts), the letters, the corners, the order of the sections and each section's layout are shared out by the
// rules below, so that no two of the twelve look alike and the same top in a sister trade is another page.
// Pure: no React, no network, no AI.
import {
  ADV_HERO_NAMES, HERO_IDS, STRONG_IDS, VARIANT_IDS, isRetired, validateSpec,
  type AdvancedSpec, type SectionKey,
} from "./site-advanced";
import { TRADE_GROUP, tradeAllows } from "./site-advanced-archetypes";
import { DESIGN_PARTS, designKey, type DesignKey } from "./design-parts";
import { SITE_PALETTES, brandPalette, hexToOklch } from "./site-style";
import { tradeColours } from "./trade-colours";
import { notTrade } from "./who-kind";

/** How many designs a line of work has, and how many of them the free preview shows. */
export const SET_SIZE = 12;
export const PREVIEW_DESIGNS = 3;

/* ================= the eleven tops of every trade, in their order ================= */
// "@showroom" … = a second whole-page design (design-parts.ts), only where its words fit the trade; "@profile:maroon" = in that colour.
const LINES = `
sweets|thali jharokha menu-board shelf split-frame seal @showroom photo-columns stacked-poster product-spotlight editorial-marquee
catering|photo-columns thali menu-board @desk seal glass-card mosaic jharokha diagonal stacked-poster centered-minimal
tiffin|menu-board thali seal shelf centered-minimal full-bleed mosaic product-spotlight photo-columns glass-card editorial-marquee
restaurant|thali menu-board photo-columns diagonal split-frame seal ticket glass-card mosaic masthead stacked-poster
cafe|postcards menu-board seal centered-minimal mosaic editorial-marquee photo-columns full-bleed ticket stacked-poster product-spotlight
hotel|jharokha postcards front-desk photo-columns split-frame glass-card editorial-marquee ticket mosaic masthead stacked-poster
jewellery|jharokha shelf photo-columns editorial-marquee split-frame shade-fan glass-card front-desk product-spotlight stacked-poster masthead
garments|photo-columns shade-fan shelf stacked-poster mosaic split-frame seal editorial-marquee diagonal product-spotlight glass-card
textile|shade-fan jharokha photo-columns seal masthead shelf split-frame product-spotlight editorial-marquee mosaic centered-minimal
tailor|seal shade-fan full-bleed jharokha photo-columns centered-minimal shelf editorial-marquee stacked-poster diagonal masthead
footwear|shelf diagonal product-spotlight photo-columns full-bleed mosaic seal stacked-poster shade-fan glass-card centered-minimal
furniture|blueprint shelf photo-columns split-frame shade-fan mosaic product-spotlight editorial-marquee call-curve glass-card stacked-poster
interior|photo-columns blueprint path @showroom shade-fan mosaic full-bleed jharokha masthead stacked-poster editorial-marquee
grocery-online|device shelf seal product-spotlight call-curve mosaic stacked-poster full-bleed front-desk centered-minimal glass-card
mobile|device call-curve shelf product-spotlight front-desk split-frame diagonal mosaic stacked-poster glass-card centered-minimal
optical|front-desk shade-fan shelf product-spotlight split-frame mosaic centered-minimal device editorial-marquee stacked-poster diagonal
kirana|menu-board shelf thali call-curve seal split-frame product-spotlight stacked-poster mosaic centered-minimal glass-card
gift|postcards shelf ticket photo-columns seal stacked-poster mosaic product-spotlight centered-minimal shade-fan full-bleed
hardware|blueprint shade-fan call-curve shelf menu-board split-frame diagonal mosaic product-spotlight stacked-poster photo-columns
wholesale|letterhead menu-board call-curve shelf path @desk seal split-frame mosaic masthead stacked-poster
cleanprod|shelf seal path product-spotlight call-curve mosaic shade-fan split-frame diagonal menu-board centered-minimal
distributor|path letterhead shelf call-curve @desk split-frame masthead product-spotlight mosaic glass-card menu-board
doctor|front-desk nameplate letterhead path split-frame @profile:teal call-curve mosaic centered-minimal diagonal photo-columns
dentist|nameplate path photo-columns front-desk split-frame diagonal centered-minimal call-curve mosaic editorial-marquee stacked-poster
ayurveda|seal photo-columns letterhead path nameplate split-frame front-desk masthead centered-minimal mosaic glass-card
hospital|call-curve front-desk path letterhead photo-columns mosaic split-frame glass-card diagonal masthead stacked-poster
medical|front-desk call-curve shelf menu-board seal split-frame product-spotlight centered-minimal mosaic diagonal stacked-poster
pharma|letterhead shelf seal @desk call-curve product-spotlight split-frame mosaic masthead front-desk glass-card
gym|speed photo-columns stage path diagonal menu-board nameplate call-curve stacked-poster ticket split-frame
salon|photo-columns menu-board front-desk shade-fan nameplate stacked-poster split-frame seal editorial-marquee mosaic glass-card
spa|jharokha menu-board photo-columns centered-minimal split-frame seal masthead path mosaic glass-card editorial-marquee
mehndi|jharokha nameplate photo-columns shade-fan seal mosaic stacked-poster front-desk split-frame editorial-marquee diagonal
water|path call-curve product-spotlight seal split-frame shelf front-desk diagonal centered-minimal mosaic stacked-poster
wellness|seal thali shelf path centered-minimal product-spotlight split-frame mosaic front-desk editorial-marquee glass-card
mlm|path shelf seal @profile:teal product-spotlight split-frame mosaic front-desk stacked-poster diagonal masthead
ca|letterhead path front-desk nameplate device split-frame masthead open-book centered-minimal mosaic glass-card
lawyer|open-book letterhead nameplate @profile:maroon front-page split-frame masthead path front-desk centered-minimal diagonal
insurance|path nameplate call-curve front-desk split-frame device diagonal letterhead centered-minimal mosaic stacked-poster
finance|device path front-desk letterhead call-curve split-frame nameplate stacked-poster centered-minimal mosaic diagonal
realestate|photo-columns call-curve postcards nameplate blueprint split-frame device diagonal mosaic front-desk stacked-poster
builder|blueprint path photo-columns letterhead call-curve @showroom split-frame diagonal masthead mosaic glass-card
electrician|call-curve menu-board blueprint path ticket split-frame diagonal mosaic front-desk stacked-poster full-bleed
cleaning|path menu-board call-curve ticket split-frame centered-minimal mosaic front-desk stacked-poster glass-card diagonal
security|call-curve path front-desk diagonal blueprint masthead split-frame mosaic stacked-poster glass-card centered-minimal
courier|ticket path call-curve front-desk menu-board split-frame stacked-poster diagonal mosaic centered-minimal glass-card
printing|shade-fan ticket menu-board stacked-poster @desk full-bleed mosaic path call-curve editorial-marquee product-spotlight
auto|speed menu-board call-curve blueprint diagonal product-spotlight ticket split-frame path mosaic stacked-poster
transport|ticket path call-curve speed split-frame menu-board diagonal mosaic stacked-poster glass-card masthead
photography|photo-columns postcards editorial-marquee mosaic open-book split-frame stacked-poster masthead path glass-card diagonal
event|stage ticket photo-columns postcards diagonal path stacked-poster mosaic split-frame glass-card editorial-marquee
it|device blueprint path letterhead split-frame front-desk diagonal centered-minimal call-curve mosaic stacked-poster
travel|ticket postcards photo-columns path jharokha diagonal mosaic call-curve split-frame stacked-poster glass-card
school|noticeboard photo-columns open-book path front-desk split-frame postcards letterhead diagonal mosaic masthead
dance|stage postcards ticket photo-columns diagonal nameplate path stacked-poster split-frame mosaic speed
playschool|postcards noticeboard open-book path photo-columns centered-minimal mosaic split-frame stacked-poster diagonal glass-card
college|front-page photo-columns path noticeboard letterhead device split-frame masthead diagonal open-book mosaic
coaching|speed noticeboard open-book path front-page ticket menu-board split-frame diagonal stacked-poster full-bleed
computer|device path noticeboard menu-board ticket front-desk diagonal split-frame centered-minimal mosaic stacked-poster
teacher|nameplate open-book noticeboard @profile:green letterhead path split-frame front-page centered-minimal menu-board mosaic
student|open-book noticeboard device front-page path split-frame letterhead centered-minimal mosaic masthead ticket
agri|seal call-curve menu-board photo-columns path shelf split-frame diagonal mosaic product-spotlight stacked-poster
dairy|thali seal shelf menu-board path full-bleed call-curve centered-minimal product-spotlight mosaic photo-columns
manufacturer|blueprint letterhead path shelf @desk photo-columns product-spotlight split-frame masthead seal diagonal
temple|jharokha noticeboard photo-columns open-book front-desk masthead split-frame postcards letterhead mosaic centered-minimal
ngo|photo-columns path front-page postcards noticeboard letterhead split-frame mosaic diagonal stacked-poster open-book
samaj|noticeboard jharokha front-page path letterhead photo-columns stage masthead split-frame mosaic ticket
club|postcards ticket noticeboard photo-columns stage path split-frame front-page diagonal mosaic stacked-poster
union|front-page letterhead noticeboard path stage photo-columns split-frame masthead full-bleed mosaic front-desk
housing|noticeboard front-desk path letterhead photo-columns split-frame front-page centered-minimal mosaic postcards diagonal
political|front-page call-curve photo-columns stage path full-bleed letterhead split-frame diagonal postcards mosaic
mla|nameplate front-page path letterhead call-curve photo-columns front-desk split-frame stage masthead diagonal
astro|jharokha open-book nameplate letterhead front-desk centered-minimal split-frame masthead stacked-poster @profile:saffron mosaic
personal|postcards open-book photo-columns jharokha centered-minimal mosaic split-frame noticeboard masthead stacked-poster editorial-marquee
employee|letterhead path nameplate device split-frame open-book centered-minimal masthead front-page mosaic diagonal
govt|front-desk letterhead noticeboard nameplate path split-frame front-page masthead centered-minimal mosaic photo-columns
army|nameplate path photo-columns front-page letterhead stage diagonal split-frame masthead mosaic open-book
influencer|photo-columns device postcards stacked-poster mosaic ticket diagonal shade-fan split-frame editorial-marquee glass-card
honoured|open-book front-page path photo-columns letterhead seal masthead jharokha full-bleed split-frame editorial-marquee
sports|speed nameplate stage path photo-columns diagonal ticket stacked-poster front-page split-frame mosaic
coach|speed nameplate path noticeboard photo-columns @profile:green diagonal stage split-frame ticket stacked-poster
singer|stage postcards ticket photo-columns editorial-marquee nameplate stacked-poster seal split-frame diagonal mosaic
artist|photo-columns editorial-marquee stage mosaic ticket postcards nameplate masthead split-frame stacked-poster glass-card
writer|open-book front-page letterhead seal editorial-marquee centered-minimal path masthead split-frame postcards mosaic
speaker|stage nameplate path ticket front-page letterhead diagonal split-frame photo-columns stacked-poster open-book
guru|jharokha open-book nameplate stage photo-columns letterhead centered-minimal noticeboard masthead split-frame mosaic
craftartist|seal photo-columns shade-fan @showroom jharokha postcards mosaic split-frame product-spotlight editorial-marquee stacked-poster
anchor|ticket stage photo-columns nameplate device diagonal stacked-poster path split-frame postcards glass-card
journalist|front-page nameplate letterhead path editorial-marquee photo-columns open-book diagonal masthead split-frame mosaic
freelancer|device path letterhead @profile:maroon nameplate mosaic split-frame stacked-poster centered-minimal ticket diagonal
sales|nameplate device front-desk path @profile:blue product-spotlight split-frame letterhead seal diagonal mosaic
agent|nameplate path front-desk letterhead @profile:teal split-frame device mosaic diagonal stacked-poster ticket
other|front-desk path call-curve @showroom shelf split-frame letterhead device mosaic stacked-poster diagonal`;

export const SET_LINES: Record<string, string[]> = Object.fromEntries(LINES.trim().split("\n").map((l) => { const [k, v] = l.split("|"); return [k, v.trim().split(/\s+/)]; }));

/* ================= what follows each top ================= */

/** One top's page: letters, corners, the order of what comes under the banner and the layouts that suit its idea, best first.
 *  Order letters: t facts · a about · s products or work · g photos · p steps · r reviews. Questions, address and the last band follow. */
type Page = { faces: string[]; shape: AdvancedSpec["shape"]; /** Printed-paper tops stay on a light page. */ paper: boolean; rich: boolean; order: string; want: Partial<Record<SectionKey, string[]>> };
const FACE: Record<string, string> = { FR: "Fraunces", PL: "Playfair Display", IS: "Instrument Serif", NR: "Newsreader", DS: "DM Serif Display", LO: "Lora", BR: "Bricolage Grotesque", SG: "Space Grotesk", MA: "Manrope", DM: "DM Sans", IN: "Inter" };
const BODY: Record<string, string> = { Fraunces: "DM Sans", "Playfair Display": "Inter", "Instrument Serif": "Inter", Newsreader: "DM Sans", "DM Serif Display": "Manrope", Lora: "Inter", "Bricolage Grotesque": "Inter", "Space Grotesk": "Inter", Manrope: "Inter", "DM Sans": "Inter", Inter: "Inter" };
// top | letters | corners | paper / rich | order | facts | about | products | photos | steps | last band | footer
const PAGES = `
menu-board|DS FR BR LO|soft|paper|agstpr|strip ticker|story-columns overlap-card|index-rows feature-cards|filmstrip masonry|icon-cards steps|sticky-ribbon band|hotline minimal
shelf|DM MA PL BR|soft|-|tasgpr|usp-bar icon-row|banner-columns overlap-card|shop-grid magazine|lightbox-grid mosaic|steps icon-cards|band floating-card|mega link-grid
thali|FR LO DS|soft|paper|atsgpr|ticker icon-row|photo-collage story-columns|menu-leaders feature-cards|mosaic masonry|icon-cards steps|floating-card band|mega minimal
call-curve|BR MA SG|pill|-|tspagr|icon-row usp-bar|overlap-card banner-columns|price-list listing-rows|mosaic lightbox-grid|numbered-list steps|callback sticky-ribbon|hotline mega
front-desk|MA NR DM LO|soft|paper|satgpr|hairline strip|founder-letter overlap-card|grid price-list|masonry lightbox-grid|numbered-list timeline-h|band split-qr|link-grid mega
photo-columns|IS PL MA|sharp|rich|saptgr|hairline strip|editorial-split pull-quote|lookbook edit-tiles|stage filmstrip|timeline-h atelier-band|wide-band band|big-wordmark minimal
nameplate|PL NR SG DS|sharp|-|asgtpr|strip hairline|founder-letter pull-quote|index-rows listing-rows|filmstrip stage|numbered-list timeline-h|wide-band callback|big-wordmark hotline
front-page|PL NR DS|sharp|paper|sagtpr|hairline strip|story-columns chapters|magazine index-rows|rooms mosaic|numbered-list steps|band wide-band|mega minimal
blueprint|SG IN MA|sharp|-|psatgr|split-cards hairline|chapters editorial-split|listing-rows price-list|rooms lightbox-grid|timeline-h stack-cards|callback band|link-grid hotline
jharokha|DS PL LO|soft|rich|gsatpr|ticker strip|overlap-card founder-letter|edit-tiles lookbook|album-tabs mosaic|atelier-band steps|floating-card band|mega big-wordmark
noticeboard|BR LO DM|soft|paper|sagtpr|split-cards icon-row|banner-columns photo-collage|feature-cards tiers|scrapbook masonry|icon-cards steps|sticky-ribbon floating-card|link-grid mega
device|SG MA IN|soft|-|spatgr|bento split-cards|banner-columns chapters|scroller grid|lightbox-grid rooms|stack-cards icon-cards|split-qr band|minimal link-grid
seal|FR LO DS BR|pill|-|gatspr|icon-row usp-bar|photo-collage story-columns|feature-cards shop-grid|masonry scrapbook|icon-cards steps|floating-card sticky-ribbon|mega link-grid
speed|SG BR IN|sharp|rich|tsgapr|ticker split-cards|manifesto banner-columns|tiers listing-rows|filmstrip stage|stack-cards timeline-h|wide-band callback|hotline big-wordmark
postcards|IS FR DM|soft|rich|asptgr|strip ticker|photo-collage editorial-split|scroller edit-tiles|scrapbook album-tabs|timeline-h steps|band floating-card|minimal mega
shade-fan|MA IS DM|soft|-|atsgpr|hairline icon-row|editorial-split overlap-card|lookbook shop-grid|portrait-row masonry|numbered-list steps|split-qr band|minimal big-wordmark
ticket|SG DM BR|soft|paper|psagtr|usp-bar strip|story-columns banner-columns|listing-rows price-list|filmstrip mosaic|steps timeline-h|sticky-ribbon band|hotline minimal
letterhead|NR LO IS PL|sharp|paper|sptagr|hairline strip|pull-quote founder-letter|index-rows price-list|rooms lightbox-grid|numbered-list timeline-h|band split-qr|minimal link-grid
stage|DS BR PL|soft|rich|gastpr|ticker hairline|manifesto pull-quote|scroller edit-tiles|stage portrait-row|timeline-h stack-cards|wide-band sticky-ribbon|big-wordmark mega
path|DM MA LO|pill|paper|sgatrp|bento icon-row|overlap-card story-columns|grid feature-cards|mosaic masonry|steps icon-cards|floating-card callback|mega link-grid
open-book|LO NR FR|soft|paper|sgaptr|strip hairline|chapters founder-letter|price-list index-rows|scrapbook album-tabs|numbered-list steps|band split-qr|minimal link-grid
split-frame|NR MA DM FR|soft|-|tsagpr|split-cards icon-row|story-columns overlap-card|grid shop-grid|mosaic lightbox-grid|steps icon-cards|band floating-card|mega minimal
full-bleed|PL BR IS|sharp|rich|asgptr|strip ticker|overlap-card pull-quote|magazine edit-tiles|filmstrip stage|timeline-h numbered-list|wide-band band|big-wordmark mega
editorial-marquee|IS PL NR|sharp|rich|gsatpr|ticker hairline|pull-quote editorial-split|index-rows magazine|portrait-row masonry|numbered-list timeline-h|wide-band split-qr|big-wordmark minimal
glass-card|MA DS SG|pill|rich|tagspr|bento usp-bar|banner-columns overlap-card|feature-cards scroller|lightbox-grid mosaic|icon-cards stack-cards|floating-card split-qr|link-grid mega
stacked-poster|BR DS SG|pill|-|sgatpr|icon-row ticker|photo-collage banner-columns|shop-grid scroller|masonry mosaic|steps icon-cards|sticky-ribbon floating-card|link-grid hotline
mosaic|DM FR MA|soft|-|satpgr|usp-bar bento|founder-letter story-columns|price-list grid|album-tabs lightbox-grid|stack-cards numbered-list|callback split-qr|mega hotline
centered-minimal|IS IN NR DM|pill|-|gtaspr|strip hairline|pull-quote manifesto|grid lookbook|portrait-row filmstrip|steps timeline-h|split-qr band|minimal link-grid
diagonal|SG BR DS|sharp|rich|tspgar|split-cards ticker|manifesto banner-columns|edit-tiles listing-rows|stage filmstrip|stack-cards timeline-h|callback wide-band|hotline mega
masthead|PL DS LO|sharp|-|asgptr|hairline strip|chapters story-columns|magazine menu-leaders|rooms stage|numbered-list timeline-h|wide-band band|big-wordmark mega
product-spotlight|IN MA FR|soft|-|agtspr|usp-bar icon-row|editorial-split photo-collage|shop-grid scroller|mosaic lightbox-grid|icon-cards steps|floating-card sticky-ribbon|mega link-grid`;
const COLS: SectionKey[] = ["trust", "about", "services", "gallery", "process", "cta", "footer"];
const PAGE: Record<string, Page> = Object.fromEntries(PAGES.trim().split("\n").map((line) => {
  const [id, faces, shape, mark, order, ...cols] = line.split("|");
  return [id, { faces: faces.split(" ").map((f) => FACE[f]), shape: shape as Page["shape"], paper: mark === "paper", rich: mark === "rich", order, want: Object.fromEntries(COLS.map((k, i) => [k, (cols[i] ?? "").split(" ").filter(Boolean)])) }];
}));

/** The second whole-page design of a set: its seed mark, letters, corners and the look that is least like a full-photo Design 1. */
const WHOLE: Record<DesignKey, { fix: string; faces: string[]; shape: AdvancedSpec["shape"]; looks: Record<string, string>; en: string; hi: string }> = {
  showroom: { fix: "shop-showroom", faces: ["Manrope", "Space Grotesk", "DM Sans"], shape: "soft", looks: { header: "center", hero: "split", models: "rail" }, en: "Showroom", hi: "शोरूम" },
  kitchen: { fix: "food-kitchen", faces: ["Fraunces", "Lora"], shape: "soft", looks: { hero: "split", menu: "board" }, en: "Kitchen menu", hi: "रसोई का मेन्यू" },
  care: { fix: "clinic-care", faces: ["Newsreader", "Lora"], shape: "soft", looks: { hero: "arch", "care-treat": "rail" }, en: "Appointment page", hi: "अपॉइंटमेंट वाला" },
  campus: { fix: "study-campus", faces: ["Bricolage Grotesque", "Manrope"], shape: "soft", looks: { hero: "frame", "campus-courses": "rows" }, en: "Courses page", hi: "कोर्स वाला" },
  desk: { fix: "work-desk", faces: ["Bricolage Grotesque", "Space Grotesk", "Manrope"], shape: "sharp", looks: { hero: "light", "desk-services": "rail" }, en: "Ask for a price", hi: "दाम पूछने वाला" },
  estate: { fix: "place-estate", faces: ["Newsreader", "Lora"], shape: "soft", looks: { hero: "split", "estate-listings": "rows" }, en: "Places page", hi: "जगह दिखाने वाला" },
  profile: { fix: "person-profile", faces: ["Fraunces", "Newsreader", "Lora"], shape: "soft", looks: { hero: "plate", "profile-work": "lines" }, en: "Profile", hi: "प्रोफ़ाइल" },
};
/** The palette that goes with a Profile's own colour (its other pages wear the palette). */
const TONE_PALETTE: Record<string, string> = { blue: "midnight", saffron: "saffron", green: "emerald", maroon: "crimson", teal: "teal" };

/* ================= colours ================= */

type Pal = AdvancedSpec["palette"];
const midOf = (p: Pal): string => SITE_PALETTES.find((x) => x.key === p.key && x.key !== "brand")?.mid ?? brandPalette(p.color ?? "#2f5bf5").mid;
/** How different two pages' colours are to the eye: the hue first, then how dark the colour is, then light page or dark page. */
export function paletteGap(a: Pal, b: Pal): number {
  const x = hexToOklch(midOf(a)), y = hexToOklch(midOf(b));
  const at = (q: { c: number; h: number }) => [q.c * Math.cos((q.h * Math.PI) / 180), q.c * Math.sin((q.h * Math.PI) / 180)];
  const [xa, xb] = at(x), [ya, yb] = at(y);
  return Math.hypot((x.l - y.l) * 0.4, xa - ya, xb - yb) + (a.tone !== b.tone ? 0.09 : 0);
}
const MAX_DARK = 4;

/* ================= the set ================= */

export type SetDesign = { /** 1–12: the number the owner sees, before and after the payment. */ n: number; /** The top ("thali") or the whole-page design ("@showroom"); Design 1 is "own". */ look: string; spec: AdvancedSpec; en: string; hi: string };

const isLight = (key: string) => key === "ivory" || key === "pearl";
/** Trades in the order of their group, so two sister trades never start their rounds of layouts at the same place. */
const seatOf = (category: string): number => { const g = TRADE_GROUP[category] ?? "general"; return Math.max(0, Object.keys(SET_LINES).filter((k) => (TRADE_GROUP[k] ?? "general") === g).indexOf(category)); };

/** Which line of the table a category uses (an unknown one: "other"). */
export const setKey = (category: string | null | undefined): string => { const k = (category ?? "").trim().toLowerCase(); return SET_LINES[k] ? k : "other"; };

/** The twelve designs of a line of work. `own` = the design of its complete website (Design 1). */
export function designSet(category: string | null | undefined, own: AdvancedSpec): SetDesign[] {
  const cat = setKey(category), group = TRADE_GROUP[cat] ?? "general", seat = seatOf(cat);
  const tc = tradeColours(cat, group);
  const first = validateSpec(own, own.seed);
  const out: SetDesign[] = [{ n: 1, look: "own", spec: { ...first, parts: own.parts ?? first.parts }, en: first.archetype, hi: first.archetype }];
  const used: Pal[] = [first.palette], faces = [first.fonts.heading];
  let dark = first.palette.tone === "dark" ? 1 : 0;
  // A Profile in a colour of its own (below) keeps that colour for itself.
  const kept = new Set(SET_LINES[cat].flatMap((t) => { const c = t.split(":")[1]; return c ? [TONE_PALETTE[c]] : []; }));
  const colours: { pal: Pal; dark: boolean }[] = [
    ...tc.hexes.map((h) => ({ pal: { key: "brand", color: h.color, tone: "light" } as Pal, dark: h.tone === "dark" && !tc.lightOnly })),
    ...tc.palettes.filter((p) => p !== first.palette.key && !kept.has(p)).map((p) => ({ pal: { key: p, tone: "light" } as Pal, dark: false })),
  ];
  const count: Record<string, Map<string, number>> = {};
  const rows = SET_LINES[cat].map((token, i) => {
    const whole = token.startsWith("@") ? (token.slice(1).split(":")[0] as DesignKey) : null;
    return { token, whole, tone: token.split(":")[1] ?? "", n: i + 2, page: whole ? null : PAGE[token] };
  });
  const sectionDesigns = rows.filter((r) => !r.whole).length;
  /** A layout this trade may wear, the strong ones first; `turn` starts every trade at another place of the list. */
  const poolOf = (k: SectionKey): string[] => {
    const ok = (id: string) => !isRetired(k, id) && tradeAllows(group, k, id) && !WEAK.has(`${k}:${id}`);
    const strong = STRONG_IDS[k].filter(ok), rest = VARIANT_IDS[k].filter((id) => ok(id) && !strong.includes(id));
    const all = [...strong, ...rest], turn = (seat * 3) % Math.max(1, all.length);
    return [...all.slice(turn), ...all.slice(0, turn)];
  };
  let before: Record<string, string> = {};
  for (const r of rows) {
    const nn = String(r.n).padStart(2, "0");
    /* the colour: the one of the trade farthest from every page already placed */
    const mayDark = !r.whole && !r.page?.paper && !tc.lightOnly && dark < MAX_DARK;
    let palette: Pal;
    if (r.whole === "profile" && r.tone) palette = { key: TONE_PALETTE[r.tone] ?? "midnight", tone: "light" };
    else {
      const free = colours.filter((c) => !used.some((u) => u.key === c.pal.key && (u.color ?? "") === (c.pal.color ?? "")));
      const best = (free.length ? free : colours).map((c, i) => {
        const pal: Pal = { ...c.pal, tone: c.dark && mayDark ? "dark" : "light" };
        // The last page counts double: two neighbours never look like one colour.
        const gap = Math.min(...used.map((u) => paletteGap(pal, u)), paletteGap(pal, used[used.length - 1]) * 0.75);
        return { pal, gap: gap - i * 0.0005 };
      }).sort((a, b) => b.gap - a.gap)[0];
      palette = best.pal;
    }
    if (isLight(palette.key)) palette.tone = "light";
    if (palette.tone === "dark") dark++;
    used.push(palette);
    /* the letters: what suits the top, no face on more than two designs, never the neighbour's */
    const want = r.whole ? WHOLE[r.whole].faces : r.page!.faces;
    const face = want.find((f) => f !== faces[faces.length - 1] && faces.filter((x) => x === f).length < 2)
      ?? Object.values(FACE).filter((f) => f !== faces[faces.length - 1]).sort((a, b) => faces.filter((x) => x === a).length - faces.filter((x) => x === b).length)[0];
    faces.push(face);
    const fonts = { heading: face, body: BODY[face] ?? "Inter" };

    if (r.whole) {
      const w = WHOLE[r.whole];
      const looks: Record<string, string> = { ...w.looks, ...(r.tone ? { tone: r.tone } : {}) };
      // Never the banner look Design 1 already has.
      if (looks.hero === (own.parts as Record<string, string> | undefined)?.hero) looks.hero = (DESIGN_PARTS[r.whole].hero as readonly string[]).find((h) => h !== looks.hero) ?? looks.hero;
      const seed = `set-${cat}-${nn}|fix:${w.fix}`;
      out.push({ n: r.n, look: r.token, en: w.en, hi: w.hi, spec: validateSpec({ v: 1, seed, archetype: w.en, palette, fonts, shape: w.shape, density: "compact", hero: "split-frame", order: [], sections: {}, motion: "subtle", notes: `Design ${r.n} of ${cat}`, parts: looks }, seed) });
      before = {};
      continue;
    }
    const page = r.page!;
    /* the layouts: what suits the top while it has room, else the least worn one; never the neighbour's */
    const sections: Record<string, string> = {};
    for (const k of ["trust", "about", "services", "gallery", "process", "proof", "faq", "visit", "cta", "footer"] as SectionKey[]) {
      const pool = poolOf(k), c = (count[k] ??= new Map());
      const cap = Math.ceil(sectionDesigns / Math.max(1, pool.length));
      const worn = (id: string) => c.get(id) ?? 0;
      const id = (page.want[k] ?? []).find((x) => pool.includes(x) && worn(x) < cap && before[k] !== x)
        ?? [...pool].map((x, i) => ({ x, i })).filter((q) => pool.length < 2 || q.x !== before[k]).sort((a, b) => worn(a.x) - worn(b.x) || a.i - b.i)[0]?.x;
      if (!id) continue;
      sections[k] = id; c.set(id, worn(id) + 1);
    }
    before = sections;
    /* the order: the top's own; a person's or a society's page says who they are before the list; questions and address change places */
    let order = page.order;
    if (notTrade(cat) && order.indexOf("a") > 1) order = `a${order.replace("a", "")}`;
    if (seat % 2 && order.length > 3) { const l = [...order]; const at = 2 + (seat % 3 === 0 ? 1 : 0); [l[at], l[at + 1]] = [l[at + 1], l[at]]; order = l.join(""); }
    const KEY: Record<string, SectionKey> = { t: "trust", a: "about", s: "services", g: "gallery", p: "process", r: "proof", q: "faq", v: "visit", c: "cta" };
    const seed = `set-${cat}|fix:set-${cat}-${nn}`;
    const [en, hi] = ADV_HERO_NAMES[r.token];
    out.push({
      n: r.n, look: r.token, en, hi,
      spec: validateSpec({
        v: 1, seed, archetype: en, palette, fonts, shape: page.shape, density: AIRY.has(group) ? "airy" : "compact", hero: r.token,
        order: ["hero", ...[...order, ...(r.n % 2 ? "vqc" : "qvc")].map((x) => KEY[x]), "footer"], sections, motion: page.rich ? "rich" : "subtle", notes: `Design ${r.n} of ${cat}`,
      }, seed),
    });
  }
  return out;
}
/** The trades that keep an airy page (the same three as the older library, site-advanced-archetypes.ts AIRY_GROUPS). */
const AIRY = new Set(["bridal", "jewellery", "stay"]);
/** Layouts that need something a new website does not have yet (years, figures, several branches): never given out here. */
//  (With one line about the business, chapters / years / numbers all come out as the photo collage; without price levels, tiers is the
//  feature cards. The atelier band writes "Book your appointment" and four steps over a photo: hard to read on a phone.)
const WEAK = new Set(["process:atelier-band", "about:year-timeline", "about:numbers-led", "about:chapters", "services:tiers", "visit:branch-list", "trust:counters"]);

/* ================= which of the twelve is this one? ================= */

const tailOf = (seed: unknown): string => (typeof seed === "string" ? /\|(fix:[a-z0-9-]+)$/.exec(seed)?.[1] ?? "" : "");
/** Two seeds that name the same design of a set: a whole-page design by its kind (an older website carries its own name in front), any
 *  other by its mark. */
export function sameDesign(a: unknown, b: unknown): boolean {
  const x = designKey(a), y = designKey(b);
  if (x || y) return x === y;
  const t = tailOf(a);
  return !!t && t === tailOf(b);
}
/** The design's number in its set (1–12), 0 when it is not one of them (a design made by AI, an older library design). */
export const numberIn = (set: { spec: { seed: string } }[], seed: unknown): number => set.findIndex((d) => sameDesign(d.spec.seed, seed)) + 1;

/** For the tests: every top named in the table exists. */
export const unknownLooks = (): string[] => Object.entries(SET_LINES).flatMap(([k, l]) => l.filter((t) => (t.startsWith("@") ? !(t.slice(1).split(":")[0] in WHOLE) : !(HERO_IDS as readonly string[]).includes(t) || !PAGE[t])).map((t) => `${k}:${t}`));
