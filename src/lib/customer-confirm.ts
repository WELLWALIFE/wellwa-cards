// The customer's WhatsApp confirmation (round 7 "Legal and trust": "a WhatsApp confirmation to the customer on every booking /
// enquiry"). Sent from the OWNER's linked WhatsApp number, only to the number the customer typed in that form, once per booking /
// enquiry, and only with CUSTOMER_CONFIRM=1 (off by default).
//
// Why a switch: an automatic WhatsApp to a number that never wrote to the business can get the owner's number reported or banned
// (the reason api/book chose "confirm on WhatsApp" in the customer's own hands). The owner decides when to switch it on.
//
// Pure: the texts and the switch; the sending is lib/customer-confirm-server.ts.
import { fill, greeting, isLangCode, tOf } from "@/lib/langs";

export const customerConfirmOn = (env: Record<string, string | undefined> = process.env) => env.CUSTOMER_CONFIRM === "1";

const firstName = (name: string) => String(name ?? "").trim().split(/\s+/)[0]?.slice(0, 40) ?? "";
const clean = (s: string, max: number) => String(s ?? "").replace(/[\r\n]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);

/** "Thank you, <name>. <shop> got your booking for <what>, <when>. …" — only facts the form and the card gave. */
export function bookingConfirmText(o: { biz: string; name: string; what: string; when: string; hindi: boolean; /** The customer's language (src/lib/langs.ts); set, it wins over `hindi`. */ lang?: string | null }): string {
  const biz = clean(o.biz, 80), first = firstName(o.name), what = clean(o.what, 120), when = clean(o.when, 80);
  if (o.lang && isLangCode(o.lang) && o.lang !== "hi" && o.lang !== "en") {
    const w = tOf(o.lang);
    return `${greeting(o.lang, first)} ${w.thankYou}! ${fill(w.bookingGot, { shop: biz ? `*${biz}*` : "", what, when })} ${w.changeReply}`;
  }
  return (isLangCode(o.lang) ? o.lang === "hi" : o.hindi)
    ? `नमस्ते${first ? ` ${first} जी` : ""} 🙏 धन्यवाद! *${biz || "हमें"}* को आपकी बुकिंग मिल गई है: ${what}, ${when}। कुछ बदलना हो तो इसी चैट में लिख दें।`
    : `Hello${first ? ` ${first}` : ""} 🙏 Thank you! *${biz || "We"}* got your booking: ${what}, ${when}. To change anything, just reply in this chat.`;
}

/** The enquiry form's confirmation: the business got the message and will reply. No promise of a time. */
export function enquiryConfirmText(o: { biz: string; name: string; hindi: boolean; /** The customer's language (src/lib/langs.ts); set, it wins over `hindi`. */ lang?: string | null }): string {
  const biz = clean(o.biz, 80), first = firstName(o.name);
  if (o.lang && isLangCode(o.lang) && o.lang !== "hi" && o.lang !== "en") {
    const w = tOf(o.lang);
    return `${greeting(o.lang, first)} ${w.thankYou}! ${fill(w.gotMessage, { shop: biz ? `*${biz}*` : "" })}`;
  }
  return (isLangCode(o.lang) ? o.lang === "hi" : o.hindi)
    ? `नमस्ते${first ? ` ${first} जी` : ""} 🙏 धन्यवाद! *${biz || "हमें"}* को आपका संदेश मिल गया है। हम जल्द जवाब देंगे।`
    : `Hello${first ? ` ${first}` : ""} 🙏 Thank you! *${biz || "We"}* got your message and will reply soon.`;
}

/** An Indian mobile number the customer typed (10 digits, or with 91 / +91 / 0 in front) as 91XXXXXXXXXX; "" for anything else
 *  (a landline, an email, a foreign number — nothing is sent then). */
export function customerMobile(typed: unknown): string {
  let d = String(typed ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `91${d}` : "";
}
