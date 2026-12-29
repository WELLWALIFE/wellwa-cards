// What the Create screen holds (owner, 27 Dec 2026: "Create me wo sab ho jisse user kuch bhi create kar paaye… website edit yahan nahi"):
// only things that MAKE something new — a poster, a video, a photo, a print, a text, an ad. Looking after what exists (the website, the
// card, products, AI training, connections, auto-post, the logo) has its own place: Home's set-up box, Card & Website, All tools.
// Prices come from the price list, never typed here. The logo maker is left out on purpose (owner, 22 Sep 2026: not good enough to show).
// Pure; tested in create-list.test.mjs. The screen: app/poster/create/page.tsx.
import { adCredits, proCredits, reelCredits, EXPLAINER_CREDITS_PER_MIN } from "@/lib/media/ad-pricing";
import { JINGLE_CREDITS } from "@/lib/jingle";

export type Make = {
  key: string; href: string; en: string; hi: string; noteEn: string; noteHi: string;
  /** what one costs, said before it is opened; "" = nothing extra */
  costEn: string; costHi: string;
  /** needs a running plan (or the daily posters alone, for posters): a free account sees the lock */
  plan?: "posters" | "plan";
};
export type MakeGroup = { key: string; en: string; hi: string; items: Make[] };

/** One poster from an idea (IDEA_PRICE in api/poster/idea/route.ts; a test holds the two together) and one photo of a photoshoot. */
export const IDEA_CREDITS = 2, PHOTO_CREDITS = 5, REEL_SECONDS = 15;
const n = (c: number): [string, string] => [`${c} credits`, `${c} credits`];
const from = (c: number): [string, string] => [`from ${c} credits`, `${c} credits से`];
const FREE: [string, string] = ["free", "free"], NONE: [string, string] = ["", ""];
const m = (key: string, href: string, en: string, hi: string, noteEn: string, noteHi: string, cost: [string, string], plan?: Make["plan"]): Make =>
  ({ key, href, en, hi, noteEn, noteHi, costEn: cost[0], costHi: cost[1], ...(plan ? { plan } : {}) });

export const MAKE_GROUPS: MakeGroup[] = [
  { key: "post", en: "Posters & posts", hi: "Poster और post", items: [
    m("today", "/poster", "Today's poster", "आज का poster", "Made by itself every day", "रोज़ अपने-आप बनता है", NONE, "posters"),
    m("idea", "/poster/idea", "Poster from my idea", "अपने idea से poster", "Write one line, the AI makes it", "एक line लिखें, AI बना देगा", n(IDEA_CREDITS), "posters"),
    m("month", "/poster/calendar", "A whole month's posts", "पूरे महीने के posts", "The AI writes them, you change any", "AI लिख देता है, आप बदलें", NONE),
    m("review", "/poster/testimonials", "Poster from a review", "Review से poster", "What a customer said, as a poster", "ग्राहक की तारीफ़, poster पर", NONE),
    m("stickers", "/poster/stickers", "WhatsApp stickers", "WhatsApp stickers", "Your daily lines, logo and colour", "रोज़ की बातें, logo और रंग में", FREE),
  ] },
  { key: "video", en: "Video", hi: "Video", items: [
    m("reel", "/poster/reel", "Reel / Status", "Reel / Status", "Words, voice and music ready in one tap", "एक tap में शब्द, आवाज़, music तैयार", n(reelCredits(REEL_SECONDS))),
    m("product", "/poster/video", "Product video", "Product video", "From one photo of your product", "आपके product की एक photo से", from(adCredits(10))),
    m("words", "/poster/text-video", "Video from my words", "अपने शब्दों से video", "You write it, the AI speaks it", "आप लिखें, AI बोलेगा", from(adCredits(10))),
    m("pro", "/poster/video/real", "Pro video", "Pro video", "The AI films every scene", "AI हर scene film करता है", from(proCredits(10))),
    m("long", "/poster/explainer", "Long video", "लंबा video", "5–10 minutes that explain your work", "5–10 मिनट, काम समझाने वाला", [`${EXPLAINER_CREDITS_PER_MIN} credits/min`, `${EXPLAINER_CREDITS_PER_MIN} credits/मिनट`]),
    m("jingle", "/poster/jingle", "Brand jingle", "Brand jingle", "Your tune for reels and ringtone", "Reels और ringtone के लिए धुन", n(JINGLE_CREDITS)),
    m("own", "/poster/social?tab=facebook", "Post my phone's video", "Phone का video post करें", "Your own video on Facebook, Instagram", "अपना video Facebook, Instagram पर", FREE),
  ] },
  { key: "photo", en: "Photo & print", hi: "Photo और print", items: [
    m("shoot", "/poster/photoshoot", "Product photoshoot", "Product photoshoot", "One plain photo becomes good ones", "सादी photo से अच्छी photos", [`${PHOTO_CREDITS} credits/photo`, `${PHOTO_CREDITS} credits/photo`]),
    m("print", "/poster/share#print", "Brochure & QR stand", "Brochure और QR stand", "A PDF to print, from your website", "छापने की PDF, आपकी website से", FREE),
  ] },
  { key: "write", en: "Writing & ads", hi: "लिखाई और ad", items: [
    m("text", "/poster/write", "AI writer", "AI से लिखवाएँ", "Caption, message, notice, reply", "Caption, message, सूचना, जवाब", FREE),
    m("blog", "/poster/biz/blog", "Website article", "Website पर लेख", "Brings people from Google", "Google से लोग लाता है", NONE, "plan"),
    m("ad", "/poster/ads", "Run an ad", "Ad चलाएँ", "Facebook / Instagram, in 5 steps", "Facebook / Instagram पर, 5 कदम में", NONE),
  ] },
];
export const MAKES: Make[] = MAKE_GROUPS.flatMap((g) => g.items);

/** The one-tap beginnings under "What do you want to make?". One that ends in ": " waits for the owner's own words after it. */
export const STARTS: { key: string; en: string; hi: string; textEn: string; textHi: string }[] = [
  { key: "offer", en: "Offer", hi: "Offer", textEn: "Special offer: ", textHi: "ख़ास offer: " },
  { key: "new", en: "New product", hi: "नया product", textEn: "New in our shop: ", textHi: "हमारे यहाँ नया आया है: " },
  { key: "wish", en: "Festival wishes", hi: "त्योहार की बधाई", textEn: "Best wishes to all our customers for ", textHi: "सभी ग्राहकों को शुभकामनाएँ: " },
  { key: "closed", en: "Shop closed", hi: "छुट्टी की सूचना", textEn: "Our shop will be closed on ", textHi: "हमारी दुकान बंद रहेगी: " },
  { key: "job", en: "Staff needed", hi: "Staff चाहिए", textEn: "We are hiring: ", textHi: "हमें staff चाहिए: " },
  { key: "thanks", en: "Thank you", hi: "धन्यवाद", textEn: "Thank you to all our customers", textHi: "हमारे सभी ग्राहकों का धन्यवाद" },
];
/** Has the owner written anything of their own? A bare beginning ("Special offer: ") is not yet an idea. */
export function ideaReady(text: string): boolean {
  const t = text.trim();
  return t.length >= 3 && !STARTS.some((s) => [s.textEn, s.textHi].some((x) => /[:a-z]\s$/.test(x) && x.trim() === t));
}
/** Where the typed line goes: the poster, the reel (its topic, the AI writes the words) or only a text. Nothing is made or charged by it. */
export function makeHref(what: "poster" | "reel" | "text", idea: string, start = ""): string {
  const q = encodeURIComponent(idea.replace(/\s+/g, " ").trim().slice(0, 300));
  if (what === "poster") return `/poster/idea?idea=${q}`;
  if (what === "text") return `/poster/write?about=${q}`;
  return `/poster/reel?about=${q}${start === "offer" ? "&kind=offer" : ""}`;
}
