// The Video door (app/poster/videos): ONE question, "what do you want?", and each answer opens ONE maker (owner, 31 Dec 2026, final
// review C5). Where two makers do the same job the door shows the better one only; the other keeps its own address:
//   - "A video in my own words" opens the Reel, whose first choice is "I will write" (the words are seen and changed before anything
//     is made, a picture for every scene). /poster/text-video does the same job, with no look at the scenes first.
//   - "A video of one product" opens /poster/video. /poster/video/pro is the older five-step maker of the same video; the product
//     video itself links to it under "और बदलें" for the testimonial video.
// Nothing here makes or charges anything: every answer is a link. Pure; tested in video-door.test.mjs.

/** Which box of components/poster/video-about.tsx (what it is, length, cost) stands under the answer. */
export type DoorAbout = "reel" | "product" | "pro" | "long" | "jingle";
export type DoorChoice = { key: string; href: string; about: DoorAbout; emoji: string; en: string; hi: string; pickEn: string; pickHi: string;
  /** said in place of the maker's own "what it is", when the answer is one way of using a maker */ whatEn?: string; whatHi?: string };

export const VIDEO_DOOR: DoorChoice[] = [
  { key: "reel", href: "/poster/reel", about: "reel", emoji: "🎬", en: "A short reel to post today", hi: "आज डालने के लिए छोटी reel",
    pickEn: "For Status, Instagram, Facebook", pickHi: "Status, Instagram, Facebook के लिए" },
  { key: "words", href: "/poster/reel", about: "reel", emoji: "✍️", en: "A video in my own words", hi: "मेरे अपने शब्दों का video",
    pickEn: "You write it, the voice says it", pickHi: "आप लिखें, आवाज़ वही बोलेगी",
    whatEn: "Opens the Reel on \"I will write\": type or paste your words, see them scene by scene, change any line, then make it. For more than 30 seconds choose the long video.",
    whatHi: "Reel \"मैं लिखूँगा\" पर खुलती है: अपने शब्द लिखें या paste करें, scene-दर-scene देखें, कोई भी line बदलें, फिर बनाएँ। 30 सेकंड से ज़्यादा के लिए लंबा video चुनें।" },
  { key: "product", href: "/poster/video", about: "product", emoji: "📹", en: "A video of one product", hi: "एक product का video",
    pickEn: "From its photo, to sell it", pickHi: "उसकी photo से, बेचने के लिए" },
  { key: "pro", href: "/poster/video/real", about: "pro", emoji: "🎥", en: "A TV-style ad, filmed by AI", hi: "TV जैसा ad, AI का film किया",
    pickEn: "Costs more, takes longer", pickHi: "महँगा है, समय ज़्यादा लगता है" },
  { key: "long", href: "/poster/explainer", about: "long", emoji: "🎞️", en: "A long video that explains", hi: "समझाने वाला लंबा video",
    pickEn: "1 to 10 minutes, from your script", pickHi: "1 से 10 मिनट, आपकी script से" },
  { key: "jingle", href: "/poster/jingle", about: "jingle", emoji: "🎵", en: "A tune for my shop", hi: "मेरी दुकान की धुन",
    pickEn: "A tune, not a video", pickHi: "धुन, video नहीं" },
];

/** Makers the door does not show. Their pages stay: an old link, a bookmark and the videos made there keep working. */
export const NOT_ON_DOOR: { href: string; use: string; why: string }[] = [
  { href: "/poster/text-video", use: "/poster/reel", why: "the Reel's \"I will write\" does the same job" },
  { href: "/poster/video/pro", use: "/poster/video", why: "the older five-step maker of the product video" },
];
