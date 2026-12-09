// "Make my Google Profile" (owner, 9 Dec 2026: "kuch logon ki Google profile hoti hi nahi — bhaiya aap hi bana do"): a one-time ₹499
// order. The owner taps the button on the Google screen, their details come from their card, they type the Gmail that will own the
// profile, pay, and the order lands in Super Admin → Leads; Shubhora's team makes the profile on the owner's own Gmail with Shubhora
// as Manager. What only the owner can do (Google's verification video / code, accepting the Manager invite) stays theirs, and the
// screen says so before they pay.
// A "custom" payment request (lib/payments.ts) that carries GBP_MARK at the start of its note, like a website package. Isomorphic.

export const GBP_ORDER = { amount: 49900, title: "Google Business Profile — made for you" } as const;
export const GBP_MARK = "[gbp]";
/** The Google account Shubhora's team works from: the owner adds it as Manager of their profile. */
export const SHUBHORA_GOOGLE_MANAGER = "support@shubhora.com";

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** The note of an order: the mark, the owner's Gmail, and an address they typed (when the card has none). Max 300 characters. */
export function gbpNote(gmail: string, address = ""): string {
  const a = address.replace(/[|\n\r]+/g, " ").trim();
  return `${GBP_MARK} gmail=${gmail.trim().toLowerCase()}${a ? ` | address=${a}` : ""}`.slice(0, 300);
}
export const gmailOfNote = (note: string | null | undefined) => /gmail=([^\s|]+)/.exec(note ?? "")?.[1] ?? "";
export const addressOfNote = (note: string | null | undefined) => /address=([^|]+)/.exec(note ?? "")?.[1]?.trim() ?? "";

/** The account's own Google-profile order at the list price (an admin-made request with the same note is not one). */
export const isGbpRequest = (r: { kind: string; note: string | null; created_role: string; amount_paise: number }) =>
  r.kind === "custom" && r.created_role === "self" && (r.note ?? "").trim().startsWith(GBP_MARK) && r.amount_paise === GBP_ORDER.amount;

/** What Shubhora does, and what only the owner can do — shown before the payment and after it. [en, hi] */
export const GBP_WE_DO: [string, string][] = [
  ["We make the profile on your own Gmail: name, category, address and map pin, phone, timings, services, description and photos — taken from your card.", "आपकी अपनी Gmail पर profile बनाएँगे: नाम, category, पता और map pin, phone, समय, services, description और photos — आपके card से।"],
  ["We add Shubhora as Manager, so we can fix it later. The profile stays yours.", "Shubhora को Manager जोड़ेंगे, ताकि बाद में भी ठीक कर सकें। Profile आपकी ही रहेगी।"],
  ["Once Google approves it, we connect it here: daily posts and review replies start by themselves.", "Google की मंज़ूरी के बाद इसे यहाँ जोड़ देंगे: रोज़ post और review के जवाब अपने-आप।"],
];
export const GBP_YOU_DO: [string, string][] = [
  ["Google's verification is yours: usually a short video from your shop (board outside, inside, you opening it) or a code by SMS / call. We tell you exactly what to show, but we cannot do it for you.", "Google की verification (approval) आपको खुद करनी है: ज़्यादातर दुकान का छोटा video (बाहर board, अंदर का सामान, आप दुकान खोलते हुए) या SMS / call से code। क्या दिखाना है हम बताएँगे, पर ये हम नहीं कर सकते।"],
  ["Pick up our call and share the Google code / login step when we ask — it comes on your phone only.", "हमारा call उठाएँ और जब कहें तब Google का code / login step बताएँ — ये सिर्फ़ आपके फ़ोन पर आता है।"],
  ["Approval time is Google's (a few days, sometimes more). The ₹499 is for making and setting up the profile, not for Google's approval.", "मंज़ूरी का समय Google तय करता है (कुछ दिन, कभी ज़्यादा)। ₹499 profile बनाने और set करने का है, Google की approval का नहीं।"],
];
