// The business's OWN Privacy / Terms / Refund pages (round 7 of docs/website-framework.md, "Legal and trust"): /c/<user>/privacy,
// /terms, /refund (and /privacy … on the owner's own domain). Written only from what the card itself says — the business's name,
// address, phone, email, what it sells, whether it takes bookings, whether it shows a UPI id — never a number, a time limit or a
// promise the owner did not give (a refund "within 7 days" would be our invention, so the refund page says the business decides
// and how to reach it). Plain English and plain Hindi.
//
// Pure: no fetch, no env read except legalPagesOn(env), so the unit tests (site-legal.test.mjs) run it directly.
import type { Card, CardBlock } from "@/lib/types";

export type LegalKind = "privacy" | "terms" | "refund";
export const LEGAL_KINDS: readonly LegalKind[] = ["privacy", "terms", "refund"];
export const isLegalKind = (s: unknown): s is LegalKind => typeof s === "string" && (LEGAL_KINDS as readonly string[]).includes(s);

/** The switch: the legal pages, their footer links and the GSTIN line in the designs that had none are drawn only with
 *  SITE_LEGAL=1 (off by default — they change what an existing live website shows). */
export const legalPagesOn = (env: Record<string, string | undefined> = process.env) => env.SITE_LEGAL === "1";

/** The footer words of each page, in both languages. */
export const LEGAL_LABEL: Record<LegalKind, { en: string; hi: string }> = {
  privacy: { en: "Privacy", hi: "प्राइवेसी" },
  terms: { en: "Terms", hi: "नियम व शर्तें" },
  refund: { en: "Refund policy", hi: "रिफ़ंड नीति" },
};

export type LegalFacts = {
  business: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  gstin: string;
  /** What the card lists: products (with or without prices), services, both, or nothing. */
  sells: "products" | "services" | "both" | "none";
  /** A few of the names the card itself lists, for "what we sell". */
  items: string[];
  /** The card asks visitors for a time (an appointment block, or the owner's booking hours switched on). */
  bookings: boolean;
  /** The card shows a UPI id (payment goes straight to the business). */
  upi: boolean;
  /** "Pay online" is on in the website's order cart (the business's own Razorpay account; lib/shop-pay-server.ts). */
  payOnline: boolean;
  /** The card has a form / the website's enquiry form (name, phone, message). Every website has the contact form. */
  forms: boolean;
  /** The owner added an ad / analytics tag (Facebook Pixel, Google Analytics, Google Ads). */
  tracking: boolean;
  /** Who hosts the website ("Shubhora", or a white-label brand's name). */
  host: string;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const blocksOf = (card: Pick<Card, "pages">): CardBlock[] => (Array.isArray(card.pages) ? card.pages : []).flatMap((p) => (Array.isArray(p?.blocks) ? p.blocks : [])).filter(Boolean);
const digits = (v: string) => v.replace(/[^\d+]/g, "");

/** The facts a policy may say, read from the card only. `tracking` comes from the page (card_tracking is not on the card). */
export function legalFacts(card: Card, opts: { host?: string; tracking?: boolean } = {}): LegalFacts {
  const links = (Array.isArray(card.links) ? card.links : []).filter((l) => l && str(l.value));
  const link = (t: string) => str(links.find((l) => l.type === t)?.value);
  const blocks = blocksOf(card);
  const loc = blocks.find((b) => b.kind === "location") as Extract<CardBlock, { kind: "location" }> | undefined;
  const products = blocks.filter((b) => b.kind === "product").flatMap((b) => (Array.isArray((b as { items?: unknown[] }).items) ? (b as { items: { name?: string }[] }).items : []));
  const services = blocks.filter((b) => b.kind === "services").flatMap((b) => (Array.isArray((b as { items?: unknown[] }).items) ? (b as { items: { name?: string }[] }).items : []));
  const names = [...products, ...services].map((i) => str(i?.name)).filter(Boolean);
  const sells: LegalFacts["sells"] = products.length && services.length ? "both" : products.length ? "products" : services.length ? "services" : "none";
  const booking = (card.site as { booking?: { on?: boolean } } | undefined)?.booking;
  const business = str(card.company) || str(card.name);
  return {
    business,
    address: str(loc?.address),
    city: str(card.seo?.city),
    phone: digits(link("phone")),
    whatsapp: digits(link("whatsapp")),
    email: link("email"),
    gstin: str(card.gstin).toUpperCase(),
    sells,
    items: [...new Set(names)].slice(0, 6),
    bookings: blocks.some((b) => b.kind === "appointment") || (!!booking && booking.on !== false),
    upi: !!link("upi"),
    payOnline: card.site?.cartPay === true,
    forms: true,
    tracking: !!opts.tracking || !!(card.fbPixelId || card.ga4Id || card.googleAdsId),
    host: str(opts.host) || "Shubhora",
  };
}

export type LegalSection = { h: string; p: string[] };
export type LegalDoc = { kind: LegalKind; lang: "en" | "hi"; title: string; lede: string; sections: LegalSection[]; contact: string[] };

/** How to reach the business, as lines ("Phone: …"). Only what the card gives. */
function contactLines(f: LegalFacts, hi: boolean): string[] {
  return [
    f.business && `${hi ? "व्यवसाय" : "Business"}: ${f.business}`,
    f.address && `${hi ? "पता" : "Address"}: ${f.address}`,
    !f.address && f.city && `${hi ? "शहर" : "City"}: ${f.city}`,
    f.phone && `${hi ? "फ़ोन" : "Phone"}: ${f.phone}`,
    f.whatsapp && f.whatsapp !== f.phone && `WhatsApp: ${f.whatsapp}`,
    f.email && `${hi ? "ईमेल" : "Email"}: ${f.email}`,
    f.gstin && `GSTIN: ${f.gstin}`,
  ].filter((x): x is string => !!x);
}
/** "by phone or WhatsApp" — the ways the card actually gives. */
function reach(f: LegalFacts, hi: boolean): string {
  const ways = [f.phone && (hi ? "फ़ोन" : "phone"), f.whatsapp && "WhatsApp", f.email && (hi ? "ईमेल" : "email")].filter(Boolean) as string[];
  if (!ways.length) return hi ? "इस वेबसाइट के संपर्क फ़ॉर्म से" : "through the contact form on this website";
  const last = ways.pop()!;
  const list = ways.length ? `${ways.join(", ")} ${hi ? "या" : "or"} ${last}` : last;
  return hi ? `${list} पर` : `by ${list}`;
}
function sellsLine(f: LegalFacts, hi: boolean): string {
  const list = f.items.length ? (hi ? ` (जैसे ${f.items.join(", ")})` : ` (for example ${f.items.join(", ")})`) : "";
  if (f.sells === "products") return hi ? `${f.business} इस वेबसाइट पर अपने उत्पाद दिखाता है${list}।` : `${f.business} shows its products on this website${list}.`;
  if (f.sells === "services") return hi ? `${f.business} इस वेबसाइट पर अपनी सेवाएँ दिखाता है${list}।` : `${f.business} shows its services on this website${list}.`;
  if (f.sells === "both") return hi ? `${f.business} इस वेबसाइट पर अपने उत्पाद और सेवाएँ दिखाता है${list}।` : `${f.business} shows its products and services on this website${list}.`;
  return hi ? `यह वेबसाइट ${f.business} के बारे में जानकारी देती है।` : `This website gives information about ${f.business}.`;
}

function privacy(f: LegalFacts, hi: boolean): LegalSection[] {
  const b = f.business;
  if (hi) return [
    { h: "यह नीति किसकी है", p: [`यह ${b} की अपनी प्राइवेसी नीति है। यह बताती है कि इस वेबसाइट से आप जो जानकारी देते हैं, उसका क्या होता है।`] },
    { h: "हम कौन-सी जानकारी लेते हैं", p: [
      "जब आप फ़ॉर्म भरते हैं" + (f.bookings ? " या समय बुक करते हैं" : "") + ", तो आपका नाम, फ़ोन नंबर और जो संदेश आप लिखते हैं, वह " + b + " तक पहुँचता है" + (f.bookings ? "; बुकिंग में आपका चुना हुआ दिन और समय भी।" : "।"),
      ...(f.payOnline ? [`जब आप इस वेबसाइट पर अपने ऑर्डर का पैसा online देते हैं, तो आपका नाम, फ़ोन नंबर, पता, नोट और ऑर्डर ${b} तक पहुँचता है। पैसा Razorpay के पेज पर दिया जाता है; आपका card नंबर या UPI PIN ${b} को नहीं दिखता।`] : []),
      "वेबसाइट यह भी गिनती है कि कौन-सा पेज खुला और कौन-सा बटन दबाया गया — इसमें आपका नाम या नंबर नहीं होता।",
      ...(f.tracking ? ["इस वेबसाइट पर विज्ञापन / analytics टैग (जैसे Facebook Pixel या Google Analytics) लगे हैं; वे आपके ब्राउज़र में cookies रख सकते हैं। आप ब्राउज़र की settings से cookies बंद कर सकते हैं।"] : []),
    ] },
    { h: "जानकारी का इस्तेमाल", p: [`आपकी जानकारी सिर्फ़ आपसे बात करने, आपके सवाल का जवाब देने${f.bookings ? ", आपकी बुकिंग याद दिलाने" : ""} और आपकी सेवा के लिए इस्तेमाल होती है। ${b} इसे बेचता नहीं है।`] },
    { h: "जानकारी कहाँ रखी जाती है", p: [`यह वेबसाइट ${f.host} पर चलती है। फ़ॉर्म की जानकारी ${b} के खाते में सुरक्षित रखी जाती है और सिर्फ़ ${b} उसे देख सकता है।`] },
    { h: "आपके अधिकार", p: [`आप ${b} से ${reach(f, true)} कहकर अपनी जानकारी देख, ठीक करवा या हटवा सकते हैं।`] },
  ];
  return [
    { h: "Whose policy this is", p: [`This is ${b}'s own privacy policy. It says what happens to the details you give on this website.`] },
    { h: "What we collect", p: [
      `When you fill in a form${f.bookings ? " or book a time" : ""}, your name, phone number and the message you write reach ${b}${f.bookings ? "; for a booking, also the day and time you chose." : "."}`,
      ...(f.payOnline ? [`When you pay for an order on this website, your name, phone number, address, note and the order reach ${b}. You pay on Razorpay's page; ${b} does not see your card number or UPI PIN.`] : []),
      "The website also counts which pages are opened and which buttons are tapped. These counts do not include your name or number.",
      ...(f.tracking ? ["This website carries advertising / analytics tags (such as Facebook Pixel or Google Analytics) that may set cookies in your browser. You can turn cookies off in your browser settings."] : []),
    ] },
    { h: "How we use it", p: [`Your details are used only to talk to you, answer your question${f.bookings ? ", remind you of your booking" : ""} and serve you. ${b} does not sell them.`] },
    { h: "Where it is kept", p: [`This website runs on ${f.host}. Form details are kept in ${b}'s own account, and only ${b} can see them.`] },
    { h: "Your choices", p: [`You can ask ${b} ${reach(f, false)} to show, correct or delete your details.`] },
  ];
}

function terms(f: LegalFacts, hi: boolean): LegalSection[] {
  const b = f.business;
  if (hi) return [
    { h: "इस वेबसाइट के बारे में", p: [sellsLine(f, true), `इस वेबसाइट को इस्तेमाल करके आप इन नियमों को मानते हैं।`] },
    { h: "दाम और जानकारी", p: ["वेबसाइट पर दिखाए गए दाम, फ़ोटो और जानकारी " + b + " ने दी है। दाम और उपलब्धता बदल सकती है; ऑर्डर या भुगतान से पहले " + b + " से पक्का कर लें।"] },
    ...(f.bookings ? [{ h: "बुकिंग", p: [`वेबसाइट से बुक किया गया समय ${b} के पास पहुँचता है। किसी कारण से समय बदलना पड़े तो ${b} आपसे संपर्क करेगा; आप भी ${reach(f, true)} बता सकते हैं।`] }] : []),
    ...(f.upi || f.payOnline ? [{ h: "भुगतान", p: [
      ...(f.upi ? [`UPI से किया गया भुगतान सीधे ${b} के खाते में जाता है। भुगतान से पहले नाम और रक़म ध्यान से देख लें।`] : []),
      ...(f.payOnline ? [`इस वेबसाइट पर online दिया गया पैसा Razorpay से सीधे ${b} के अपने खाते में जाता है। कुल रक़म पैसा देने से पहले दिखती है। Delivery की बात ${b} से तय होती है।`] : []),
    ] }] : []),
    { h: "ज़िम्मेदारी", p: [`सामान या सेवा ${b} देता है, और उससे जुड़ी हर बात ${b} और आपके बीच है। यह वेबसाइट ${f.host} पर चलती है; ${f.host} इस व्यवसाय का विक्रेता नहीं है।`] },
    { h: "संपर्क", p: [`कोई सवाल हो तो ${b} से ${reach(f, true)} बात करें।`] },
  ];
  return [
    { h: "About this website", p: [sellsLine(f, false), "By using this website you accept these terms."] },
    { h: "Prices and details", p: [`The prices, photos and details on this website are given by ${b}. Prices and stock can change; please confirm with ${b} before you order or pay.`] },
    ...(f.bookings ? [{ h: "Bookings", p: [`A time you book on this website reaches ${b}. If the time has to change, ${b} will contact you; you can also tell ${b} ${reach(f, false)}.`] }] : []),
    ...(f.upi || f.payOnline ? [{ h: "Payments", p: [
      ...(f.upi ? [`A UPI payment goes straight to ${b}'s own account. Please check the name and the amount before you pay.`] : []),
      ...(f.payOnline ? [`Money you pay online on this website goes through Razorpay straight to ${b}'s own account. The total is shown before you pay. Delivery is agreed with ${b}.`] : []),
    ] }] : []),
    { h: "Responsibility", p: [`The goods or services are provided by ${b}, and everything about them is between you and ${b}. This website runs on ${f.host}; ${f.host} is not the seller.`] },
    { h: "Contact", p: [`For any question, reach ${b} ${reach(f, false)}.`] },
  ];
}

function refund(f: LegalFacts, hi: boolean): LegalSection[] {
  const b = f.business;
  if (hi) return [
    { h: "रिफ़ंड और बदलाव", p: [`रिफ़ंड, बदलाव या कैंसिल करने का फ़ैसला ${b} हर मामले को देखकर करता है। ${b} ने इस वेबसाइट पर कोई तय समय-सीमा नहीं दी है, इसलिए जितनी जल्दी हो सके ${reach(f, true)} बताएँ।`] },
    ...(f.bookings ? [{ h: "बुकिंग कैंसिल करना", p: [`बुक किया गया समय कैंसिल या बदलना हो तो पहले से ${b} को ${reach(f, true)} बता दें।`] }] : []),
    { h: "भुगतान वापस", p: [f.payOnline
      ? `अगर रिफ़ंड तय होता है, तो पैसा उसी तरीक़े से लौटाया जाता है जिससे भुगतान हुआ था (उसी UPI, card या खाते में)। भुगतान सीधे ${b} को होता है, इसलिए रिफ़ंड भी ${b} ही करता है।`
      : f.upi
      ? `अगर रिफ़ंड तय होता है, तो पैसा उसी तरीक़े से लौटाया जाता है जिससे भुगतान हुआ था (UPI का भुगतान उसी UPI / खाते में)। भुगतान सीधे ${b} को होता है, इसलिए रिफ़ंड भी ${b} ही करता है।`
      : `अगर रिफ़ंड तय होता है, तो पैसा उसी तरीक़े से लौटाया जाता है जिससे भुगतान हुआ था। रिफ़ंड ${b} करता है।`] },
    { h: "क्या भेजें", p: ["अपना नाम, फ़ोन नंबर, क्या ख़रीदा / बुक किया था और भुगतान का प्रमाण (रसीद या UPI का screenshot) साथ में दें।"] },
  ];
  return [
    { h: "Refunds and changes", p: [`${b} decides on a refund, an exchange or a cancellation case by case. ${b} has not set a fixed time limit on this website, so please tell ${b} ${reach(f, false)} as soon as you can.`] },
    ...(f.bookings ? [{ h: "Cancelling a booking", p: [`To cancel or move a booked time, please tell ${b} ${reach(f, false)} beforehand.`] }] : []),
    { h: "Getting money back", p: [f.payOnline
      ? `If a refund is agreed, the money goes back the way it was paid (to the same UPI id, card or bank account). Payments go straight to ${b}, so the refund is made by ${b}.`
      : f.upi
      ? `If a refund is agreed, the money goes back the way it was paid (a UPI payment to the same UPI id / account). Payments go straight to ${b}, so the refund is made by ${b}.`
      : `If a refund is agreed, the money goes back the way it was paid. The refund is made by ${b}.`] },
    { h: "What to send", p: ["Your name, phone number, what you bought or booked, and proof of payment (a receipt or a UPI screenshot)."] },
  ];
}

const TITLE: Record<LegalKind, { en: string; hi: string }> = {
  privacy: { en: "Privacy policy", hi: "प्राइवेसी नीति" },
  terms: { en: "Terms of use", hi: "नियम व शर्तें" },
  refund: { en: "Refund and cancellation policy", hi: "रिफ़ंड और कैंसिलेशन नीति" },
};

/** One policy page, in English or Hindi. */
export function legalDoc(kind: LegalKind, f: LegalFacts, lang: "en" | "hi"): LegalDoc {
  const hi = lang === "hi";
  const sections = kind === "privacy" ? privacy(f, hi) : kind === "terms" ? terms(f, hi) : refund(f, hi);
  const lede = hi
    ? `यह ${f.business} की नीति है, जो इस वेबसाइट पर दी गई जानकारी से लिखी गई है।`
    : `This is ${f.business}'s policy, written from the details given on this website.`;
  return { kind, lang, title: TITLE[kind][lang], lede, sections, contact: contactLines(f, hi) };
}

/** The page's <title>: "Privacy policy — Sharma Sweets". */
export const legalTitle = (kind: LegalKind, f: LegalFacts, lang: "en" | "hi") => `${TITLE[kind][lang]} — ${f.business}`.slice(0, 70);
