// WhatsApp sticker pack of a shop (the comparison row "WhatsApp sticker और jingle", 29 Dec 2026): 8–12 short lines in the shop's
// colour with its logo, 512×512 WebP on a see-through background, a 96×96 tray picture and WhatsApp's own contents.json, zipped.
// Free: no AI picture; the AI only WRITES the lines (cheap text), and the owner can change every one.
// This file is pure (lines, the SVG of one sticker, the pack's contents.json); the pixels are made in stickers-render.ts.
// Tested in stickers.test.mjs.

export const MIN_LINES = 3, MAX_LINES = 30, DEFAULT_LINES = 10, MAX_LINE_CHARS = 28;
export const STICKER_PX = 512, TRAY_PX = 96, STICKER_MAX_BYTES = 100 * 1024, TRAY_MAX_BYTES = 50 * 1024;
export const PACK_PLAY_LINK = "https://play.google.com/store/apps/details?id=com.shubhora.app";

const EMOJI_RE = /(\p{Extended_Pictographic}|\p{Regional_Indicator})(\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu;

/** One typed line → the words drawn on the sticker and the emoji WhatsApp searches it by (emoji fonts are not on the server,
 *  so the emoji is never drawn into the picture — it travels in contents.json instead). */
export function splitEmoji(line: string): { text: string; emojis: string[] } {
  const emojis = [...line.matchAll(EMOJI_RE)].map((m) => m[0]).filter((e, i, a) => a.indexOf(e) === i).slice(0, 3);
  const text = line.replace(EMOJI_RE, " ").replace(/\s+/g, " ").trim();
  return { text, emojis };
}

/** The lines as the owner typed them, cleaned: one each, short enough for a sticker, 3–30 of them. */
export function cleanLines(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/\r?\n/) : [];
  const out: string[] = [];
  for (const v of list) {
    const s = String(v ?? "").replace(/\s+/g, " ").trim();
    if (!s || !splitEmoji(s).text) continue;
    const cut = s.length > MAX_LINE_CHARS + 4 ? s.slice(0, MAX_LINE_CHARS + 4).trim() : s;
    if (!out.some((x) => x.toLowerCase() === cut.toLowerCase())) out.push(cut);
    if (out.length >= MAX_LINES) break;
  }
  return out;
}

/** What a shop says on WhatsApp all day, by the kind of work. Hindi first (the UI language), English kept where every shop uses it. */
const COMMON: string[] = ["Thank you 🙏", "Order ready ✅", "आज का offer 🔥", "शुभ दीपावली 🪔", "Open now 🟢", "Payment मिल गया ✅", "Good morning ☀️", "Happy New Year 🎉", "अभी आएँ 🏃", "होली की शुभकामनाएँ 🎨"];
const BY_GROUP: Record<string, string[]> = {
  Retail: ["नया stock आ गया 🆕", "Best price यहीं 💯", "Home delivery 🚚"],
  Food: ["गरमा-गरम तैयार 🍽️", "आज का special 🍛", "Order on the way 🛵"],
  Services: ["काम हो गया ✅", "Booking confirm 📅", "5 ⭐ service"],
  Health: ["Appointment confirm 🩺", "Get well soon 💐", "समय पर आएँ ⏰"],
  Education: ["Admission open 🎓", "Class आज 📚", "Well done 👏"],
  Sales: ["Demo के लिए call करें 📞", "Offer सिर्फ़ आज 🔥", "Deal done 🤝"],
  Industry: ["Order dispatch ✅", "Quality guaranteed 🏭", "Bulk rate पूछें 📦"],
  Personal: ["शुभकामनाएँ 🌸", "मिलते हैं 👋", "बधाई हो 🎊"],
};
const COMMON_EN: string[] = ["Thank you 🙏", "Order ready ✅", "Today's offer 🔥", "Happy Diwali 🪔", "Open now 🟢", "Payment received ✅", "Good morning ☀️", "Happy New Year 🎉", "Visit us today 🏃", "See you soon 👋"];
const BY_GROUP_EN: Record<string, string[]> = {
  Retail: ["New stock is here 🆕", "Best price here 💯", "Home delivery 🚚"],
  Food: ["Hot and ready 🍽️", "Today's special 🍛", "Order on the way 🛵"],
  Services: ["Work done ✅", "Booking confirmed 📅", "5 ⭐ service"],
  Health: ["Appointment confirmed 🩺", "Get well soon 💐", "Please come on time ⏰"],
  Education: ["Admission open 🎓", "Class today 📚", "Well done 👏"],
  Sales: ["Call for a demo 📞", "Offer only today 🔥", "Deal done 🤝"],
  Industry: ["Order dispatched ✅", "Quality guaranteed 🏭", "Ask for bulk rate 📦"],
  Personal: ["Best wishes 🌸", "See you 👋", "Congratulations 🎊"],
};
/** The lines when the AI is not asked (or does not answer): the common ones, with the trade's own three in front. A brand
 *  whose posts are in English gets them in English (owner, 30 Dec 2026: "ye kuch part hindi me kyo hai?"). */
export function fallbackLines(group: string, count = DEFAULT_LINES, lang = "hi"): string[] {
  const en = lang === "en";
  return cleanLines([...((en ? BY_GROUP_EN : BY_GROUP)[group] ?? []), ...(en ? COMMON_EN : COMMON)]).slice(0, Math.min(Math.max(count, MIN_LINES), MAX_LINES));
}

/** What the AI is asked for: short WhatsApp sticker lines in the shop's own words. The answer is a JSON array of strings. */
export function linesPrompt(o: { name: string; category: string; city: string; lang: string; count?: number }): string {
  const n = Math.min(Math.max(o.count ?? DEFAULT_LINES, MIN_LINES), 12);
  const lang = o.lang === "en" ? "English" : "simple Hindi (Devanagari) with the common English words shops use (Order, Offer, Thank you)";
  return `Write ${n} WhatsApp sticker lines for "${o.name}" (${o.category || "a local business"}${o.city ? `, ${o.city}` : ""}). Each line is what this shop would send a customer in one tap: order ready, thank you, today's offer, open now, payment received, a festival wish (Diwali, Holi, Eid, New Year), one or two that fit this trade. Language: ${lang}. Rules: at most ${MAX_LINE_CHARS} characters a line, one emoji at the end of each, no prices, no medical or income claims, no two alike. Answer with a JSON array of ${n} strings only.`;
}
/** The AI's answer → lines, or null when it did not come back as a usable list. */
export function parseAiLines(text: string): string[] | null {
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return null;
  try { const lines = cleanLines(JSON.parse(m[0])); return lines.length >= MIN_LINES ? lines : null; } catch { return null; }
}

/* ---------------- the picture of one sticker ---------------- */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const HEX6 = /^#[0-9a-f]{6}$/i;
/** Dark enough for white words on it; a pale or missing colour becomes the brand's deep saffron. */
export function stickerColour(accent?: string | null): string {
  if (!accent || !HEX6.test(accent)) return "#b45309";
  const n = parseInt(accent.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum <= 0.62) return accent.toLowerCase();
  const d = (x: number) => Math.round(x * 0.55).toString(16).padStart(2, "0");
  return `#${d(r)}${d(g)}${d(b)}`;
}
/** Words → at most two rows that read well on a square (the break falls near the middle, on a space). */
export function wrapRows(text: string): string[] {
  const t = text.trim();
  if (t.length <= 11 || !t.includes(" ")) return [t];
  const words = t.split(" "); let best = -1, bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(" ").length, b = words.slice(i).join(" ").length; const diff = Math.abs(a - b); if (diff < bestDiff) { bestDiff = diff; best = i; } }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}
/** How wide a row is, in letters: a Devanagari mark that sits above or below its letter (ु ू े ै ं ् …) takes no room of
 *  its own; the ones that stand beside it (ा ि ी ो ौ) do. */
const rowUnits = (r: string) => [...r].filter((ch) => !/[\u0900-\u0902\u093A\u093C\u0941-\u0948\u094D\u0951-\u0957\u0962\u0963]/.test(ch)).length;
/** The coloured bubble is 396 wide; the words keep to this much of it. */
const WORDS_W = 336;
/** The font size for the longest row: big for a short word, and never wider than the bubble (until 30 Dec 2026 the size
 *  went by letter count alone and "Appointment" or "Thank you" ran out of both sides). Devanagari carries matras above
 *  and below, so it gets a touch more room. */
export function fontSize(rows: string[]): number {
  const longest = Math.max(...rows.map((r) => r.length)), dev = rows.some((r) => /[\u0900-\u097F]/.test(r));
  const px = longest <= 6 ? 104 : longest <= 9 ? 86 : longest <= 12 ? 70 : longest <= 16 ? 56 : longest <= 20 ? 46 : 40;
  const fits = Math.floor(WORDS_W / (Math.max(1, ...rows.map(rowUnits)) * (dev ? 0.66 : 0.6)));
  return Math.max(24, Math.min(dev ? Math.round(px * 0.9) : px, fits));
}
/** The shop's name as it fits at the foot: without "Private Limited" and the like, cut at a word, never mid-word. */
export function footName(name: string): string {
  let n = name.trim().replace(/[\s,]+(private\s+limited|pvt\.?\s*ltd\.?|limited|ltd\.?|llp|opc)\s*$/i, "").trim() || name.trim();
  if (n.length > 30) { const cut = n.slice(0, 30); n = cut.includes(" ") ? cut.slice(0, cut.lastIndexOf(" ")) : cut; }
  return n;
}
export type StickerLook = { colour: string; /** the shop's name under the words (when there is no logo it is the mark) */ name: string; withLogo: boolean };
/** The SVG of one sticker: a rounded speech bubble in the shop's colour with a white edge (the WhatsApp look), the words in white,
 *  the shop's name small at the foot. The logo, when there is one, is laid on top by stickers-render.ts (a bitmap, not SVG). */
export function stickerSvg(text: string, look: StickerLook): string {
  const rows = wrapRows(text), size = fontSize(rows), lineH = Math.round(size * 1.18);
  const logoRoom = look.withLogo ? 56 : 0;
  const centre = 256 + logoRoom / 2 - (look.name.trim() ? 20 : 10), startY = centre - ((rows.length - 1) * lineH) / 2 + size * 0.35;
  const words = rows.map((r, i) => `<text x="256" y="${Math.round(startY + i * lineH)}" text-anchor="middle" font-family="'Baloo 2', Mukta, 'Noto Sans Devanagari', sans-serif" font-weight="800" font-size="${size}" fill="#ffffff">${esc(r)}</text>`).join("");
  // The name sits INSIDE the coloured bubble (it ends at y 434). At y 446 it lay on the white edge, white on white, and
  // only the tops of its letters showed (owner's screenshot, 30 Dec 2026).
  const name = footName(look.name);
  const footPx = Math.max(15, Math.min(26, Math.floor(WORDS_W / (Math.max(1, rowUnits(name)) * 0.56))));
  const foot = name ? `<text x="256" y="412" text-anchor="middle" font-family="'Baloo 2', Mukta, 'Noto Sans Devanagari', sans-serif" font-weight="700" font-size="${footPx}" fill="#ffffff" opacity="0.92">${esc(name)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${look.colour}" stop-opacity="1"/><stop offset="1" stop-color="#000000" stop-opacity="0.22"/></linearGradient></defs>
  <path d="M96 40 h320 a56 56 0 0 1 56 56 v304 a56 56 0 0 1 -56 56 h-200 l-70 46 l14 -46 h-64 a56 56 0 0 1 -56 -56 v-304 a56 56 0 0 1 56 -56 z" fill="#ffffff"/>
  <path d="M100 54 h312 a42 42 0 0 1 42 42 v296 a42 42 0 0 1 -42 42 h-194 l-50 32 l10 -32 h-78 a42 42 0 0 1 -42 -42 v-296 a42 42 0 0 1 42 -42 z" fill="${look.colour}"/>
  <path d="M100 54 h312 a42 42 0 0 1 42 42 v296 a42 42 0 0 1 -42 42 h-194 l-50 32 l10 -32 h-78 a42 42 0 0 1 -42 -42 v-296 a42 42 0 0 1 42 -42 z" fill="url(#g)"/>
  ${words}${foot}
</svg>`;
}

/* ---------------- the pack ---------------- */
export const stickerFile = (i: number) => `sticker-${String(i + 1).padStart(2, "0")}.webp`;
export const TRAY_FILE = "tray.png", CONTENTS_FILE = "contents.json", PACK_FILE = "pack.zip", LINES_FILE = "lines.json";
export type PackSticker = { image_file: string; emojis: string[] };
export type PackContents = {
  android_play_store_link: string; ios_app_store_link: string;
  sticker_packs: { identifier: string; name: string; publisher: string; tray_image_file: string; image_data_version: string; avoid_cache: boolean; publisher_website: string; privacy_policy_website: string; license_agreement_website: string; stickers: PackSticker[] }[];
};
/** WhatsApp's contents.json for this shop's pack (the format the sample sticker app and our Android app read). */
export function packContents(o: { ownerId: string; name: string; lines: string[]; version?: number }): PackContents {
  const stickers = o.lines.map((l, i) => { const { emojis } = splitEmoji(l); return { image_file: stickerFile(i), emojis: emojis.length ? emojis : ["💬"] }; });
  const name = o.name.trim().slice(0, 60) || "My shop";
  return {
    android_play_store_link: PACK_PLAY_LINK, ios_app_store_link: "",
    sticker_packs: [{ identifier: `shubhora-${o.ownerId.replace(/[^0-9a-z]/gi, "").slice(0, 12).toLowerCase() || "pack"}`, name, publisher: `${name} · Shubhora`, tray_image_file: TRAY_FILE, image_data_version: String(o.version ?? 1), avoid_cache: false, publisher_website: "https://shubhora.com", privacy_policy_website: "https://shubhora.com/privacy", license_agreement_website: "", stickers }],
  };
}
/** Why a pack would be refused by WhatsApp, or "" when it passes: the counts, names and file sizes WhatsApp checks. */
export function packProblem(c: PackContents, sizes?: { [file: string]: number }): string {
  const p = c.sticker_packs?.[0];
  if (!p) return "no pack";
  if (!/^[A-Za-z0-9_.-]{1,128}$/.test(p.identifier)) return "identifier";
  if (!p.name.trim() || p.name.length > 128 || !p.publisher.trim() || p.publisher.length > 128) return "name";
  if (p.stickers.length < MIN_LINES || p.stickers.length > MAX_LINES) return `stickers: ${p.stickers.length} (3 to 30)`;
  if (new Set(p.stickers.map((s) => s.image_file)).size !== p.stickers.length) return "same file twice";
  for (const s of p.stickers) { if (!/\.webp$/.test(s.image_file)) return `${s.image_file}: not webp`; if (s.emojis.length < 1 || s.emojis.length > 3) return `${s.image_file}: 1 to 3 emojis`; }
  if (!/\.png$/.test(p.tray_image_file)) return "tray: not png";
  if (sizes) {
    for (const s of p.stickers) { const n = sizes[s.image_file]; if (!(n > 0)) return `${s.image_file}: missing`; if (n > STICKER_MAX_BYTES) return `${s.image_file}: over 100 KB`; }
    const t = sizes[p.tray_image_file]; if (!(t > 0)) return "tray: missing"; if (t > TRAY_MAX_BYTES) return "tray: over 50 KB";
  }
  return "";
}

/** The steps a shopkeeper follows to put the pack into WhatsApp today (before the Shubhora Android app hands it over by itself). */
export const ADD_STEPS: { hi: string; en: string }[] = [
  { hi: "ऊपर \"Pack download\" दबाएँ — एक zip file phone में आएगी (सारे stickers और tray इसी में हैं)।", en: "Tap \"Download pack\" above — a zip file lands on your phone (every sticker and the tray are in it)." },
  { hi: "Play Store से \"Sticker Maker\" या \"Personal Stickers for WhatsApp\" app खोलें, नया pack बनाएँ और zip के stickers चुनें।", en: "Open \"Sticker Maker\" or \"Personal Stickers for WhatsApp\" from the Play Store, make a new pack and pick the stickers from the zip." },
  { hi: "उसमें \"Add to WhatsApp\" दबाएँ — pack WhatsApp के sticker tray में आ जाएगा।", en: "Tap \"Add to WhatsApp\" there — the pack appears in WhatsApp's sticker tray." },
  { hi: "CRM की chat में 🏷️ दबाकर कोई भी sticker सीधे ग्राहक को भेजें (official WhatsApp API जुड़ा हो तो असली sticker जाता है, वरना picture)।", en: "In a CRM chat tap 🏷️ to send any sticker straight to a customer (a real sticker over the official WhatsApp API, a picture otherwise)." },
];
