// The catalogue on WhatsApp (29 Dec 2026): the part that only thinks, shared by the official number (src/lib/wa-catalogue.ts) and the
// QR-linked number (bridge/index.mjs). Which products a customer may be shown, what one costs in paise, the plain text list the QR number
// sends, the mark the AI puts in a reply when the customer asks for the list, and the shop's switch as it stands in owner_prefs.crm.
// Pure: no network, nothing sent. Tested in catalogue-text.test.mjs.

/** The AI writes this on its own line when the customer asks for the catalogue / price list; the app sends the list itself. */
export const CATALOGUE_TAG = "[[CATALOGUE]]";
/** The shop's switch, in owner_prefs.crm (lib/shop-settings.ts): { on, catalogId, payConfig, at }. */
export const SETTINGS_KEY = "waCatalogue";

const tidy = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const key = (s) => tidy(s).toLowerCase();
/** The website's own "sold out" words (lib/shop-pay.ts saysSoldOut, written out here for the bridge). */
const SOLD = /\b(?:sold[\s-]*out|out[\s-]*of[\s-]*stock|no[\s-]*stock|not[\s-]*available|unavailable|coming[\s-]*soon|stock[\s-]*(?:khatm|khatam|over|nahi))\b|(?:ख़त्म|खत्म)(?!\s*(?:होने|हो\s*रह|से\s*पहले))|स्टॉक\s*(?:में\s*)?नहीं|उपलब्ध\s*नहीं|बिक\s*(?:गया|गई|गए|चुका|चुकी|चुके)|जल्द\s*आ/i;

/** "₹1,099 / kg" → 109900, "Rs. 450/-" → 45000; 0 for anything that is not exactly one price (a range, "onwards", words). Same reading as
 *  lib/cart.ts readPrice. */
export function paiseOfPrice(input) {
  const s = tidy(input);
  if (!s || s.length > 40) return 0;
  const m = /^(₹|rs\.?|inr|रु\.?|रुपये)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(\/-)?\s*(?:(?:\/|per|प्रति)\s*([a-zऀ-ॿ][a-zऀ-ॿ .]{0,15}))?$/i.exec(s);
  if (!m) return 0;
  const n = Number(m[2].replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 && n < 1e8 ? Math.round(n * 100) : 0;
}
const inr = (n) => { const s = String(Math.floor(n)); return s.length <= 3 ? s : `${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`; };
/** A price as the customer reads it: "300" → "₹300", "1200" → "₹1,200"; words stay as written. */
const shownPrice = (p) => { const s = tidy(p); const paise = paiseOfPrice(s); if (!paise) return s; const out = s.replace(/\d[\d,]*(?:\.\d{1,2})?/, inr(paise / 100)); return /^(₹|rs\.?|inr|रु\.?|रुपये)/i.test(out) ? out : `₹${out}`; };

/** The products a customer may be shown, each name once, in the website's order: visible pages only (not the hidden ones, not the Shubhora
 *  page), no sample of the build. `paise` is 0 when the price is not one plain amount: such a thing can be shown, not paid for here. */
export function catalogueItems(card) {
  const pages = Array.isArray(card?.pages) ? card.pages : [], seen = new Set(), out = [];
  for (const p of pages) {
    if (!p || p.hidden || p.slug === "shubhora") continue;
    for (const b of Array.isArray(p.blocks) ? p.blocks : []) {
      if (b?.kind !== "product" || !Array.isArray(b.items)) continue;
      for (const it of b.items) {
        const name = tidy(it?.name).slice(0, 100);
        if (!name || it.sample || seen.has(key(name))) continue;
        seen.add(key(name));
        const price = tidy(it.price) || tidy(it.mrp), image = tidy(it.imageUrl) || tidy(Array.isArray(it.images) ? it.images[0] : "");
        out.push({ id: `c${out.length + 1}`, name, price: shownPrice(price), paise: paiseOfPrice(price), sold: SOLD.test(`${name} ${tidy(it.badge)} ${price}`), category: tidy(it.category).slice(0, 24), badge: tidy(it.badge).slice(0, 30), image: /^https?:\/\//.test(image) ? image : "" });
        if (out.length >= 200) return out;
      }
    }
  }
  return out;
}

/** The shop's bill-book items (bridge/shop-desk.mjs shopItems) in the same shape, for a shop whose website has no products. */
export function itemsFromStock(stock) {
  return (Array.isArray(stock) ? stock : []).filter((i) => i?.name && i.price > 0).slice(0, 200)
    .map((i, n) => ({ id: `c${n + 1}`, name: tidy(i.name).slice(0, 100), price: `₹${inr(i.price / 100)}`, paise: Math.round(i.price), sold: !(i.stock > 0), category: "", badge: "", image: "" }));
}

/** `s` within `n` letters, an ellipsis at the end when it was longer. */
export const cut = (s, n) => { const t = tidy(s); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };

/** The list as plain text, for the QR-linked number (WhatsApp's tap-lists are the official API's): fifteen lines at most, the rest counted,
 *  the website link last so that the customer can see everything and order there. "" with no items. */
export function catalogueText(items, { shop = "", link = "", hi = true } = {}) {
  if (!Array.isArray(items) || !items.length) return "";
  const MOST = 15, lines = items.slice(0, MOST).map((i, n) => `${n + 1}. ${i.name}${i.price ? ` — ${i.price}` : ""}${i.sold ? (hi ? " (अभी खत्म)" : " (sold out)") : ""}`);
  const more = items.length - MOST;
  return [
    hi ? `🛍️ ${shop ? `${shop} — ` : ""}हमारे प्रोडक्ट` : `🛍️ ${shop ? `${shop} — ` : ""}our products`,
    "", ...lines,
    ...(more > 0 ? [hi ? `…और ${more} और` : `…+${more} more`] : []),
    "", hi ? "जो चाहिए उसका नाम और कितना, यहीं लिख दीजिए 🙂" : "Tell us the name and how many, right here 🙂",
    ...(link ? [hi ? `पूरी list और order: ${link}` : `Full list and order: ${link}`] : []),
  ].join("\n").trim();
}

/** The AI's mark taken out of its reply. */
export function splitCatalogue(reply) {
  const s = String(reply ?? "");
  const has = s.includes(CATALOGUE_TAG);
  return { text: has ? s.split(CATALOGUE_TAG).join("").replace(/\n{3,}/g, "\n\n").trim() : s, catalogue: has };
}
/** The shop's switch as it stands in owner_prefs.crm; off unless it was switched on. */
export const catalogueOn = (crm) => crm?.[SETTINGS_KEY]?.on === true;

/** The customer asks for the list itself (the catalogue, the price list, "what do you have"), not for one thing's price. */
const ASK = /\b(catalou?gu?e?|price\s*list|rate\s*list|menu(\s*card)?|products?\s*(list|dikha\w*|bhej\w*)|products?\b.*\b(dikha\w*|bhej\w*|list|kya)|kya\s*kya\s*(hai|milta|milega|rakhte|bech\w*)|list\s*(bhej\w*|do|chahiye|dikha\w*))\b|कैटलॉग|कैटलाग|केटलॉग|प्राइस\s*लिस्ट|रेट\s*लिस्ट|मेन्यू|प्रोडक्ट(?:\s*(लिस्ट|दिखा|भेज))?|क्या[\s-]*क्या\s*(है|मिलता|मिलेगा|रखते|बेचते)|लिस्ट\s*(भेज|दो|चाहिए|दिखा)/i;
export const asksCatalogue = (text) => { const t = tidy(text); return t.length >= 4 && t.length <= 120 && ASK.test(t); };

/** The things the AI's ORDER line names, each found among the items (the whole name, or an item's name inside the written one): the lines to
 *  bill. Null when one name is not an item that can be paid for here (no fixed price, sold out, unknown): then the order goes the old way. */
export function matchLines(lines, items) {
  if (!Array.isArray(lines) || !lines.length || !Array.isArray(items)) return null;
  const out = [];
  for (const l of lines) {
    const want = key(l?.name);
    if (!want) return null;
    const it = items.find((i) => key(i.name) === want) ?? items.filter((i) => want.includes(key(i.name))).sort((a, b) => b.name.length - a.name.length)[0];
    if (!it || !it.paise || it.sold) return null;
    const qty = Math.max(1, Math.min(99, Math.round(Number(l.qty)) || 1));
    const have = out.find((o) => o.id === it.id);
    if (have) have.qty = Math.min(99, have.qty + qty); else out.push({ id: it.id, name: it.name, qty, paise: it.paise });
  }
  return out.length ? out : null;
}
