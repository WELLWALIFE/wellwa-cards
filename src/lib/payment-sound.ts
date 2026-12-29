// "Payment sound" — the words the phone says when money comes in, and the small sums of the sound page (docs/HANDOFF.md, 29 Dec 2026).
// Our soundbox announces what the app KNOWS came in (migration 0152); the sentence here is read aloud by the browser's own voice
// (speechSynthesis), so the amount is spelt in words the voice can say: "पाँच सौ रुपये आए, राम जी से" / "five hundred rupees received
// from Ram". Lakh and crore, never million. No 'use client', no 'server-only': pure, tested in payment-sound.test.mjs.

export type PaySource = "bill_online" | "shop_order" | "bill_counter" | "receipt" | "wa_order" | "hand";
export type PayLang = "hi" | "en";
/** One payment as the sound page and the speaker read it (api/mobile/sound). */
export type PayEvent = { id: string; source: PaySource; amount_paise: number; payer: string; ref: string; mode: string; href: string; test: boolean; by_name: string; at: string };

export const SOURCE_WORDS: Record<PaySource, [en: string, hi: string]> = {
  bill_online: ["Paid online on the bill", "बिल पर online आया"],
  shop_order: ["Website order", "Website का order"],
  bill_counter: ["Written on the bill", "बिल पर लिखा"],
  receipt: ["Receipt / advance", "रसीद / advance"],
  wa_order: ["WhatsApp order", "WhatsApp का order"],
  hand: ["Written by hand", "हाथ से लिखा"],
};
export const MODE_WORDS: Record<string, [en: string, hi: string]> = {
  cash: ["cash", "नक़द"], upi: ["UPI", "UPI"], card: ["card", "card"], bank: ["bank", "bank"], cheque: ["cheque", "cheque"], razorpay: ["online", "online"], other: ["other", "अन्य"],
};

/** ₹ with the Indian commas: 150000 rupees → "₹1,50,000". Whole rupees; paise are dropped (a voice does not say them). */
export function inrIndian(paise: number): string {
  const r = Math.round(Math.abs(paise) / 100), s = String(r);
  if (s.length <= 3) return `${paise < 0 ? "−" : ""}₹${s}`;
  const last = s.slice(-3), rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${paise < 0 ? "−" : ""}₹${rest},${last}`;
}

const EN1 = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN10 = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const en99 = (n: number) => (n < 20 ? EN1[n] : `${EN10[Math.floor(n / 10)]}${n % 10 ? `-${EN1[n % 10]}` : ""}`);
/** A whole number in English words, with lakh and crore. 0 → "zero". */
export function wordsEn(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "zero";
  const out: string[] = [];
  const unit = (div: number, name: string) => { const k = Math.floor(n / div); if (k) { out.push(`${k >= 100 ? wordsEn(k) : en99(k)} ${name}`); n -= k * div; } };
  unit(1_00_00_000, "crore"); unit(1_00_000, "lakh"); unit(1_000, "thousand");
  if (n >= 100) { out.push(`${EN1[Math.floor(n / 100)]} hundred`); n %= 100; }
  if (n) out.push(en99(n));
  return out.join(" ");
}

// Hindi has its own word for every number up to 99.
const HI99 = ("शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस "
  + "इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास "
  + "इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर "
  + "इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सतासी अट्ठासी नवासी नब्बे "
  + "इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे").split(" ");
/** A whole number in Hindi words, with लाख and करोड़. 0 → "शून्य". */
export function wordsHi(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return HI99[0];
  const out: string[] = [];
  const unit = (div: number, name: string) => { const k = Math.floor(n / div); if (k) { out.push(`${k >= 100 ? wordsHi(k) : HI99[k]} ${name}`); n -= k * div; } };
  unit(1_00_00_000, "करोड़"); unit(1_00_000, "लाख"); unit(1_000, "हज़ार");
  if (n >= 100) { out.push(`${HI99[Math.floor(n / 100)]} सौ`); n %= 100; }
  if (n) out.push(HI99[n]);
  return out.join(" ");
}

/** A payer that is only a phone number is not read out digit by digit. */
const payerWords = (payer: string, lang: PayLang): string => {
  const p = payer.trim(), digits = p.replace(/\D/g, "");
  if (!p) return "";
  if (digits.length >= 10 && digits.length === p.replace(/[\s+\-()]/g, "").length) return lang === "hi" ? `नंबर ${digits.slice(-4)} वाले ग्राहक` : `the customer whose number ends ${digits.slice(-4)}`;
  return p;
};

/** What the screen shows and what the voice says. `text` keeps the figure ("₹500 आए, राम जी से"), `speech` spells it. */
export function paySentence(x: { paise: number; payer?: string; lang: PayLang; test?: boolean }): { text: string; speech: string } {
  const r = Math.round(x.paise / 100), who = payerWords(x.payer ?? "", x.lang), shown = (x.payer ?? "").trim();
  if (x.lang === "hi") {
    const came = r === 1 ? "रुपया आया" : "रुपये आए";
    const text = `${inrIndian(x.paise)} ${r === 1 ? "आया" : "आए"}${shown ? `, ${shown} ${/\d{10}/.test(shown.replace(/\D/g, "")) ? "से" : "जी से"}` : ""}`;
    const speech = `${x.test ? "टेस्ट। " : ""}${wordsHi(r)} ${came}${who ? `, ${who}${/ग्राहक$/.test(who) ? " से" : " जी से"}` : ""}।`;
    return { text, speech };
  }
  const text = `${inrIndian(x.paise)} received${shown ? ` from ${shown}` : ""}`;
  const speech = `${x.test ? "Test. " : ""}${wordsEn(r)} rupee${r === 1 ? "" : "s"} received${who ? ` from ${who}` : ""}.`;
  return { text, speech };
}

/** The sum of a day's payments (IST), for the Home line "आज आया: ₹X (N payments)". Test payments are not money. */
export function sumOfDay(events: readonly Pick<PayEvent, "amount_paise" | "at" | "test">[], dayIst: string): { paise: number; count: number } {
  let paise = 0, count = 0;
  for (const e of events) if (!e.test && istDayOf(e.at) === dayIst) { paise += e.amount_paise; count += 1; }
  return { paise, count };
}
/** The IST calendar day of a moment. */
export const istDayOf = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);

/** What this phone keeps about the sound (localStorage): off until the owner switches it on here (docs: sound OFF by default). */
export type PhoneSound = { on: boolean; volume: number; lang: PayLang; chime: boolean; device: string };
export const PHONE_SOUND_KEY = "shubhora.pay-sound";
export function cleanPhoneSound(v: unknown, device: string): PhoneSound {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const vol = Number(o.volume);
  return { on: o.on === true, volume: Number.isFinite(vol) ? Math.min(1, Math.max(0.1, vol)) : 1, lang: o.lang === "en" ? "en" : "hi", chime: o.chime !== false, device: typeof o.device === "string" && o.device ? o.device : device };
}
/** The shop's own switches (owner_prefs.crm.paySound): the push to the owner's phones, and the one phone that alone may speak ("" = every phone). */
export type ShopSound = { push: boolean; only: string };
export function cleanShopSound(v: unknown): ShopSound {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return { push: o.push !== false, only: typeof o.only === "string" ? o.only.slice(0, 40) : "" };
}
/** May this phone speak? Every phone when none was chosen; else the chosen one alone. */
export const maySpeak = (shop: ShopSound, device: string) => !shop.only || shop.only === device;
