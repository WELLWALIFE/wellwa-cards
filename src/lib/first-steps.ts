// "Seven steps" (owner, 25 Dec 2026: "jab bhi koi app download karega … usne training to li hui nahi hai … 7 din ki bajay 7 steps"):
// after the set-up (lib/journey.ts: name, business, card) a new owner learns the app by doing seven small things, each with one button,
// in any order and at any pace. The rules and the words only: nothing here reads or writes. No 'use client', no 'server-only'.

export type FirstKey = "whatsapp" | "product" | "bill" | "poster" | "google" | "staff" | "report";
export const FIRST_KEYS: FirstKey[] = ["whatsapp", "product", "bill", "poster", "google", "staff", "report"];

/** What the records hold. `null` = could not be read: that step is then neither ticked nor pushed (nothing is called missing on a guess). */
export type FirstFacts = {
  /** the V-Card is made: the set-up comes before these steps */ card: boolean | null;
  /** a paid plan runs, so the bill book and auto-posting are open */ paid: boolean | null;
  products: number | null; bills: number | null; /** pieces of work the AI Manager did on a yes */ told: number | null;
  social: boolean | null; google: boolean | null; people: number | null;
  /** when the account was made (ISO), "" = not known */ since: string;
};
/** The owner's own marks, kept on the account (user_metadata.first_steps). */
export type FirstMarks = { skip: FirstKey[]; seen: FirstKey[]; hide: boolean };
export const NO_MARKS: FirstMarks = { skip: [], seen: [], hide: false };
export function cleanMarks(v: unknown): FirstMarks {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const keys = (x: unknown) => (Array.isArray(x) ? FIRST_KEYS.filter((k) => x.includes(k)) : []);
  return { skip: keys(o.skip), seen: keys(o.seen), hide: o.hide === true };
}

export type FirstStep = {
  key: FirstKey; done: boolean | null; skipped: boolean;
  en: string; hi: string; whyEn: string; whyHi: string; goEn: string; goHi: string;
  href: string; /** opens the AI Manager's box with the start of a sentence instead of a screen */ say?: { en: string; hi: string };
  /** nothing in the records shows it: ticked once its button was pressed */ byTap?: boolean;
};
const has = (n: number | null) => (n === null ? null : n > 0);

/** The seven, for this account. `wa`: is a WhatsApp linked (null = not known). Free accounts get the free way of the same step. */
export function firstSteps(f: FirstFacts, wa: boolean | null, m: FirstMarks): FirstStep[] {
  const paid = f.paid !== false, seen = (k: FirstKey) => m.seen.includes(k);
  const list: Omit<FirstStep, "skipped">[] = [
    { key: "whatsapp", done: wa, href: "/poster/leads?tab=wa", en: "Link your WhatsApp", hi: "अपना WhatsApp जोड़ें", goEn: "Link", goHi: "जोड़ें",
      whyEn: "Customers' messages are then saved here by themselves.", whyHi: "फिर ग्राहकों के message यहाँ अपने आप जुड़ते रहेंगे।" },
    { key: "product", done: has(f.products), href: "/poster/products", en: "Add your first product or service", hi: "पहला product या service डालें", goEn: "Add", goHi: "डालें",
      whyEn: "It shows on your card, website and posters.", whyHi: "यह आपके card, website और posters पर दिखेगा।" },
    paid
      ? { key: "bill", done: has(f.bills), href: "/poster/mobile/bill", say: { en: "Make a bill for ", hi: "बिल बनाओ: " }, en: "Make your first bill by speaking", hi: "बोलकर पहला bill बनाएँ", goEn: "Speak", goHi: "बोलें",
          whyEn: "Say the name, the item and the price. You see it first; it is made only on your yes.", whyHi: "नाम, सामान और दाम बोलें। पहले आपको दिखेगा, आपकी हाँ पर ही बनेगा।" }
      : { key: "bill", done: has(f.told), href: "/poster/manager", say: { en: "Remind me tomorrow at 10 am: ", hi: "कल सुबह 10 बजे याद दिलाना: " }, en: "Give the AI Manager its first work", hi: "AI Manager को पहला काम बताएँ", goEn: "Speak", goHi: "बोलें",
          whyEn: "Tell it what to remind you of. It is done only on your yes.", whyHi: "बोलें कि क्या याद दिलाना है। आपकी हाँ पर ही होगा।" },
    paid
      ? { key: "poster", done: f.social, href: "/poster/social", en: "Put the daily poster on Facebook / Instagram", hi: "रोज़ का poster Facebook / Instagram पर", goEn: "Connect", goHi: "जोड़ें",
          whyEn: "Connect once; your poster is posted by itself every day.", whyHi: "एक बार जोड़ें, फिर रोज़ का poster अपने आप जाएगा।" }
      : { key: "poster", done: seen("poster"), byTap: true, href: "/poster/share", en: "Send your card on WhatsApp", hi: "अपना card WhatsApp पर भेजें", goEn: "Send", goHi: "भेजें",
          whyEn: "Daily posters come with a plan; your card is free to share.", whyHi: "रोज़ का poster plan में है; card भेजना free है।" },
    { key: "google", done: f.google, href: "/poster/social?tab=google", en: "Connect your Google profile", hi: "Google profile जोड़ें", goEn: "Connect", goHi: "जोड़ें",
      whyEn: "See your reviews and rating, and post on Google from here.", whyHi: "Review और rating यहीं दिखेंगे, और Google पर post भी यहीं से होगी।" },
    { key: "staff", done: has(f.people), href: "/poster/staff", en: "Add one person of your staff", hi: "अपने एक staff को जोड़ें", goEn: "Add", goHi: "जोड़ें",
      whyEn: "Tick their work and give them a login. Working alone? Skip it.", whyHi: "उनके काम पर tick करें और login दें। अकेले काम करते हैं तो इसे छोड़ दें।" },
    { key: "report", done: seen("report"), byTap: true, href: "/poster/manager/desk", en: "See your business in one place", hi: "पूरे business का हिसाब देखें", goEn: "See", goHi: "देखें",
      whyEn: "The AI Manager shows today's three things to do and the last 7 days.", whyHi: "AI Manager आज के तीन ज़रूरी काम और पिछले 7 दिन दिखाता है।" },
  ];
  return list.map((s) => ({ ...s, skipped: s.done !== true && m.skip.includes(s.key) }));
}

const NEW_DAYS = 30;
export type FirstView = { steps: FirstStep[]; /** ticked + skipped */ done: number; total: number; next: FirstStep | null; /** nothing is left to do */ all: boolean;
  /** none = nothing on the screen; open = the card with its list; line = one line that opens; end = "all done", once */ show: "none" | "open" | "line" | "end" };
/** What the screen shows. `always`: the set-up list's own page shows them even when they were put away on Home. */
export function firstView(f: FirstFacts, wa: boolean | null, m: FirstMarks, now: number, always = false): FirstView {
  const steps = firstSteps(f, wa, m), over = (s: FirstStep) => s.done === true || s.skipped;
  const done = steps.filter(over).length, next = steps.find((s) => s.done === false && !s.skipped) ?? null, all = done === steps.length;
  const base = { steps, done, total: steps.length, next, all };
  if (f.card !== true || (m.hide && !always)) return { ...base, show: "none" };
  // Finished: said once to somebody who walked the steps; an old account that has everything already is told nothing.
  // On the set-up page the finished list stays, so each step can be opened again to change it (owner, 26 Dec 2026).
  if (all) return { ...base, show: always ? "open" : m.seen.length ? "end" : "none" };
  if (!next && !always) return { ...base, show: "none" };        // only unknowns are left
  const age = Date.parse(f.since);
  const fresh = Number.isFinite(age) && now - age < NEW_DAYS * 86400_000;
  return { ...base, show: always || fresh || m.seen.length ? "open" : "line" };
}
