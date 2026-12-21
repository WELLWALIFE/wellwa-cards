// The website editor's search box (owner, 21 Dec 2026: "edit section me upar search ka button lagaiye — kuch bhi search karna ho
// to upar search karein to neeche wo cheez open ho jaye"): what the owner types is matched against every part of the editor — its
// name, the line under it, and the everyday words people use for it in English, Hindi and Hinglish — and the part is opened.
// One list for every account; the editor passes the parts it really has (app/poster/website/edit/page.tsx GROUPS).

/** The words an owner may type for a part, by the part's key (the editor's Tab). Lower case; Hindi in both scripts where it is common. */
export const EDITOR_WORDS: Record<string, string> = {
  hero: "banner banners slide slides slider top photo heading headline main image poster words button drag move height बैनर स्लाइड हेडिंग ऊपर",
  header: "header menu logo navigation nav dropdown top bar strip sticky मेन्यू मेनू लोगो हेडर",
  look: "colour colours color colors theme font fonts background corners style design rang rung रंग फ़ॉन्ट फॉन्ट डिज़ाइन डिजाइन",
  text: "page pages text add new rename remove delete section sections content words faq likha likhna पेज टेक्स्ट पन्ना लिखा",
  photos: "photo photos image images picture pictures banner upload replace size फोटो फ़ोटो तस्वीर",
  gallery: "gallery album albums video videos youtube program programme event events photos गैलरी एल्बम वीडियो",
  products: "product products price prices item items catalogue catalog shop services service course courses rate menu stock प्रोडक्ट दाम कीमत सामान कोर्स",
  about: "about us story who we are founder trainer owner hamare bare हमारे बारे में कहानी",
  details: "services highlights why choose us features points what we offer सेवाएँ सेवाएं खासियत",
  reviews: "review reviews testimonial testimonials google rating ratings stars feedback रिव्यू राय",
  you: "phone mobile number whatsapp call contact photo profile email नंबर फोन फ़ोन मोबाइल व्हाट्सएप",
  where: "address map location pin hours timing timings open close time footer पता नक्शा समय",
  links: "upi payment payments pay qr social instagram facebook youtube linkedin link links footer भुगतान सोशल",
  buttons: "button buttons call whatsapp email map directions contact बटन",
  trade: "name business company category trade type नाम कैटेगरी व्यापार",
  offer: "announcement announce bar notice popup pop-up pop up offer sale discount coupon line registration batch पॉपअप ऑफर सूचना घोषणा",
  website: "website on off hide show premium publish live unpublish switch वेबसाइट बंद चालू",
  home: "key figures numbers stats trust years customers section order counters आँकड़े",
  pages: "pages shown hide page show hidden menu पेज छिपाएँ दिखाएँ",
  seo: "seo google search keywords title description rank city सर्च गूगल",
  domain: "domain custom address www url own डोमेन",
};

const norm = (s: string) => s.toLowerCase().replace(/[“”"'’`·,.:;!?()&/\\—–-]+/g, " ").replace(/\s+/g, " ").trim();

/** How well one typed word fits a part: its name first, then the everyday words, then the line under the name. 0 = not at all.
 *  A word matches from its start ("col" finds "colour"); three letters or more also match inside a name ("gram" in "Instagram"). */
function fit(tok: string, label: string[], words: string[], sub: string[]): number {
  const starts = (list: string[]) => list.some((w) => w.startsWith(tok));
  const inside = (list: string[]) => tok.length >= 3 && list.some((w) => w.includes(tok));
  if (label.includes(tok)) return 100;
  if (starts(label)) return 80;
  if (words.includes(tok)) return 60;
  if (starts(words)) return 45;
  if (inside(label)) return 35;
  if (starts(sub)) return 25;
  if (inside(words) || inside(sub)) return 12;
  return 0;
}

/** The parts that answer what was typed, best first. Every typed word must fit the part somewhere. [] for nothing typed. */
export function editorSearch<T extends { key: string; label: string; sub?: string }>(q: string, parts: T[], max = 6): T[] {
  const toks = norm(q).split(" ").filter(Boolean).slice(0, 6);
  if (!toks.length) return [];
  const scored = parts.map((p, i) => {
    const label = norm(p.label).split(" "), words = norm(EDITOR_WORDS[p.key] ?? "").split(" "), sub = norm(p.sub ?? "").split(" ");
    const each = toks.map((t) => fit(t, label, words, sub));
    return { p, i, score: each.every((n) => n > 0) ? each.reduce((a, b) => a + b, 0) : 0 };
  }).filter((x) => x.score > 0);
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, max).map((x) => x.p);
}
