// A Google Business Profile made from the app (owner, 27 Dec 2026: "गूगल प्रोफाइल बनाना नहीं आता तो AI बना दे"): what the owner's form
// may hold, how it becomes the location Google's API takes, and what Google's refusals mean in plain words. Google's own check at the end
// (a code or a video) stays the owner's. Pure: gbp-make.test.mjs. The server part is gbp-make-server.ts, the screen /poster/google/new.

export const STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"] as const;
/** The first two digits of a GST number name the state. */
const GST_STATE: Record<string, string> = { "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh" };
export const WEEK = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;

/** `place`: customers come to the shop, the business goes to them (no address is shown), or both. `days`: open days, 0 = Monday. */
export type MakeForm = { title: string; category: string; categoryName: string; phone: string; place: "shop" | "visit" | "both"; address: string; city: string; state: string; pin: string; website: string; about: string; days: number[]; open: string; close: string };
export type MakeField = keyof MakeForm;
const S = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
export const pinOf = (address: string) => /(?:^|\D)([1-9]\d{2}\s?\d{3})(?!\d)/.exec(address.replace(/\+?\d[\d\s-]{8,}\d/g, (m) => (m.replace(/\D/g, "").length >= 10 ? " " : m)))?.[1].replace(/\s/g, "") ?? "";
export function stateOf(address: string, gstin = ""): string {
  const a = ` ${address.toLowerCase().replace(/[^a-z]+/g, " ")} `;
  return STATES.find((s) => a.includes(` ${s.toLowerCase()} `)) ?? (/ orissa /.test(a) ? "Odisha" : / (up|u p) /.test(a) ? "Uttar Pradesh" : / ncr | new delhi /.test(a) ? "Delhi" : GST_STATE[gstin.slice(0, 2)] ?? "");
}
/** The street part only: Google takes city, state and PIN in boxes of their own. */
export function streetOf(address: string, city: string, state: string, pin: string): string {
  let a = address.replace(/\s+/g, " ");
  if (pin) a = a.replace(new RegExp(`${pin.slice(0, 3)}\\s?${pin.slice(3)}`), " ");
  const drop = [city, state, "India", "Bharat"].filter(Boolean).map((x) => x.toLowerCase());
  return a.split(",").map((x) => x.replace(/^[\s\-–.]+|[\s\-–.]+$/g, "").trim()).filter((x) => x && !drop.includes(x.toLowerCase())).join(", ").slice(0, 240);
}
/** One time for the days that share it: the card's hours, when they are that simple; else nothing (the owner fills it in). */
export function simpleHours(rows: { dayOfWeek: string[]; opens: string; closes: string }[]): { days: number[]; open: string; close: string } {
  const none = { days: [], open: "", close: "" };
  if (!rows.length || rows.some((r) => r.opens !== rows[0].opens || r.closes !== rows[0].closes)) return none;
  const days = [...new Set(rows.flatMap((r) => r.dayOfWeek.map((d) => WEEK.indexOf(d.toUpperCase() as (typeof WEEK)[number]))))].filter((d) => d >= 0).sort((a, b) => a - b);
  return days.length && HM.test(rows[0].opens) && HM.test(rows[0].closes) ? { days, open: rows[0].opens, close: rows[0].closes } : none;
}
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

export type Checked = { form: MakeForm } | { no: string; field: MakeField };
export function checkForm(raw: unknown, hi: boolean): Checked {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, T = (h: string, e: string) => (hi ? h : e);
  const d = S(o.phone, 20).replace(/\D/g, ""), phone = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  let website = S(o.website, 300);
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  const f: MakeForm = {
    title: S(o.title, 100), category: S(o.category, 120), categoryName: S(o.categoryName, 120), phone, place: o.place === "visit" || o.place === "both" ? o.place : "shop",
    address: S(o.address, 240), city: S(o.city, 80), state: S(o.state, 60), pin: S(o.pin, 10).replace(/\D/g, ""), website, about: (typeof o.about === "string" ? o.about : "").replace(/\s+/g, " ").trim().slice(0, 750),
    days: [...new Set((Array.isArray(o.days) ? o.days : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b), open: S(o.open, 5), close: S(o.close, 5),
  };
  const no = (field: MakeField, h: string, e: string): Checked => ({ no: T(h, e), field });
  if (f.title.length < 2) return no("title", "दुकान का नाम लिखें।", "Write the business name.");
  // Google's own rule: the name as it stands on the board, nothing added. A number or a web address in it gets the profile suspended.
  if (/https?:|www\.|\.(com|in)\b/i.test(f.title) || f.title.replace(/\D/g, "").length >= 7) return no("title", "नाम में नंबर या website न लिखें, Google profile बंद कर देता है। वही नाम लिखें जो बोर्ड पर है।", "No number or website in the name: Google closes such profiles. Write what stands on the board.");
  if (!/^(categories\/)?gcid:[a-z0-9_]+$/.test(f.category)) return no("category", "सूची में से अपना काम चुनें।", "Pick your kind of business from the list.");
  if (!/^[6-9]\d{9}$/.test(f.phone) && !/^\d{10}$/.test(f.phone)) return no("phone", "10 अंकों का फ़ोन नंबर लिखें।", "Write a 10-digit phone number.");
  // A business that goes to its customers shows no address, but Google wants the city it goes to.
  if (f.place !== "visit" && f.address.length < 5) return no("address", "दुकान का पता लिखें।", "Write the shop's address.");
  if (f.city.length < 2) return no("city", "शहर लिखें।", "Write the city.");
  if (f.place !== "visit" && !/^[1-9]\d{5}$/.test(f.pin)) return no("pin", "6 अंकों का PIN code लिखें।", "Write the 6-digit PIN code.");
  if (!(STATES as readonly string[]).includes(f.state)) return no("state", "राज्य चुनें।", "Pick the state.");
  if (f.website) { try { const u = new URL(f.website); if (!u.hostname.includes(".")) throw 0; } catch { return no("website", "Website का पता सही नहीं लगता।", "The website address does not look right."); } }
  if (f.about && (/https?:|www\./i.test(f.about) || /\d{8,}/.test(f.about.replace(/[\s-]/g, "")))) return no("about", "परिचय में link या फ़ोन नंबर न लिखें, Google नहीं लेता।", "No link or phone number in the description: Google refuses it.");
  if (f.days.length && (!HM.test(f.open) || !HM.test(f.close) || f.open === f.close)) return no("open", "खुलने और बंद होने का समय चुनें।", "Pick the opening and closing time.");
  return { form: f };
}

const time = (hm: string) => { const [h, m] = hm.split(":").map(Number); return { hours: h, ...(m ? { minutes: m } : {}) }; };
/** The city a business goes to, as Google knows it. */
export type Area = { placeId: string; placeName: string };
/** The body of Google's locations.create. A closing time before the opening time is after midnight: it closes the next day. */
export function locationBody(f: MakeForm, area: Area | null = null, lang: "hi" | "en" = "en"): Record<string, unknown> {
  const lines: string[] = [];
  for (const part of f.address.split(",").map((x) => x.trim()).filter(Boolean)) { const last = lines.at(-1); if (last !== undefined && (lines.length === 5 || last.length + part.length < 70)) lines[lines.length - 1] = `${last}, ${part}`; else lines.push(part); }
  return {
    title: f.title, languageCode: lang, phoneNumbers: { primaryPhone: `+91${f.phone}` }, categories: { primaryCategory: { name: f.category.startsWith("categories/") ? f.category : `categories/${f.category}` } },
    ...(f.place !== "visit" ? { storefrontAddress: { regionCode: "IN", postalCode: f.pin, administrativeArea: f.state, locality: f.city, addressLines: lines } } : {}),
    ...(f.place !== "shop" ? { serviceArea: { businessType: f.place === "visit" ? "CUSTOMER_LOCATION_ONLY" : "CUSTOMER_AND_BUSINESS_LOCATION", ...(area ? { places: { placeInfos: [area] } } : {}), ...(f.place === "visit" ? { regionCode: "IN" } : {}) } } : {}),
    ...(f.website ? { websiteUri: f.website } : {}), ...(f.about ? { profile: { description: f.about } } : {}),
    ...(f.days.length ? { regularHours: { periods: f.days.map((d) => ({ openDay: WEEK[d], openTime: time(f.open), closeDay: f.close < f.open ? WEEK[(d + 1) % 7] : WEEK[d], closeTime: time(f.close) })) } } : {}),
    openInfo: { status: "OPEN" },
  };
}

/** Google's list for "water purifier" starts with "Animal watering hole": the ones that hold more of the words come first. */
export function rankCategories<C extends { displayName: string }>(list: C[], q: string): C[] {
  const stems = [...new Set((q.toLowerCase().match(/[a-z]{3,}/g) ?? []).map((w) => w.slice(0, 5)))];
  const score = (c: C) => { const words = c.displayName.toLowerCase().split(/[^a-z]+/); return stems.filter((s) => words.some((w) => w.startsWith(s))).length; };
  return list.map((c, i) => ({ c, i, s: score(c) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.c);
}

/** Google's refusal in plain words; the raw words stay in the log. */
export function makeError(raw: string, hi: boolean): string {
  const T = (h: string, e: string) => (hi ? h : e), m = raw || "";
  if (/has not been used in project|is disabled|not enabled/i.test(m)) return T("Google की यह सुविधा अभी Shubhora के लिए चालू नहीं है। हमें बताइए, हम चालू करवाते हैं।", "Google has not switched this on for Shubhora yet. Tell us and we will get it done.");
  if (/invalid_grant|reconnect|unauthenticated|invalid authentication/i.test(m)) return T("Google से फिर login करें।", "Log in to Google again.");
  if (/No Google Business account/i.test(m)) return T("इस Google login पर business account नहीं खुला है। एक बार business.google.com खोलकर हाँ करें, फिर यहाँ आएँ।", "This Google login has no business account. Open business.google.com once and accept, then come back.");
  if (/quota|rate|RESOURCE_EXHAUSTED/i.test(m)) return T("Google अभी और नहीं ले रहा। कुछ देर बाद फिर करें।", "Google is not taking more right now. Try again in a while.");
  if (/service_?area|city not found/i.test(m)) return T("यह शहर Google पर नहीं मिला। शहर का नाम English में लिखें और राज्य देखें।", "Google does not know this city. Write its name in English and look at the state.");
  if (/address|postal|locality|administrative/i.test(m)) return T("Google को पता सही नहीं लगा। पता, शहर, PIN और राज्य फिर देखें।", "Google did not accept the address. Look at the address, city, PIN and state again.");
  if (/phone/i.test(m)) return T("Google को फ़ोन नंबर सही नहीं लगा।", "Google did not accept the phone number.");
  if (/categor/i.test(m)) return T("यह category Google ने नहीं ली। दूसरी चुनें।", "Google did not take this category. Pick another one.");
  if (/title|name/i.test(m)) return T("Google ने नाम नहीं लिया। वही नाम लिखें जो बोर्ड पर है।", "Google did not accept the name. Write what stands on the board.");
  if (/website|uri|url/i.test(m)) return T("Google ने website का पता नहीं लिया।", "Google did not accept the website address.");
  if (/pin|code/i.test(m)) return T("Code सही नहीं है। फिर देखकर डालें।", "The code is not right. Look at it and type it again.");
  return T("Google ने मना किया: ", "Google said no: ") + m.slice(0, 160);
}

export type VerifyWay = { method: string; to: string };
export const WAY_NAMES: Record<string, { en: string; hi: string }> = { SMS: { en: "Code by SMS", hi: "SMS पर code" }, PHONE_CALL: { en: "Code by a phone call", hi: "फ़ोन call पर code" }, EMAIL: { en: "Code by e-mail", hi: "E-mail पर code" }, ADDRESS: { en: "Code by post", hi: "डाक से code" }, AUTO: { en: "Verify now", hi: "अभी verify करें" }, VETTED_PARTNER: { en: "Verify now", hi: "अभी verify करें" } };
/** Which of Google's ways can be done here; anything else (the video) is done on Google's own page. */
export function verifyWays(raw: unknown): VerifyWay[] {
  const list = (raw as { options?: { verificationMethod?: string; phoneNumber?: string; emailData?: { domain?: string; user?: string; isUserNameEditable?: boolean }; addressData?: { business?: string } }[] } | null)?.options;
  return (Array.isArray(list) ? list : []).filter((o) => ["SMS", "PHONE_CALL", "EMAIL", "ADDRESS", "AUTO"].includes(o.verificationMethod ?? "")).map((o) => ({ method: o.verificationMethod!, to: o.phoneNumber || (o.emailData?.domain ? `${o.emailData.user ?? ""}@${o.emailData.domain}` : "") })).slice(0, 8);
}
