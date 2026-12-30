// "What the app did for you" (owner, 30 Dec 2026): the work the app did by itself in the days of the report, and what the account
// holds but has not put to use. Pure; tested in report-did.test.mjs. The figures come from lib/report-server.ts.
export type Did = { aiReplies: number; aiRepliesMore?: boolean; bills: number; fbOn: boolean; googleOn: boolean; posts: number; posters: number; calendarPlanned: number };
export type Line = { text: string; href: string };

/** The app's own work, one line each; a line whose count is 0 is left out, so nothing reads as an empty boast. */
export function didLines(d: Did, hi: boolean): string[] {
  const n = (v: number, more?: boolean) => `${v.toLocaleString("en-IN")}${more ? "+" : ""}`;
  return [
    d.aiReplies > 0 ? (hi ? `ग्राहकों को ${n(d.aiReplies, d.aiRepliesMore)} जवाब AI ने WhatsApp पर ख़ुद दिए` : `The AI gave ${n(d.aiReplies, d.aiRepliesMore)} replies to customers on WhatsApp by itself`) : "",
    d.posts > 0 ? (hi ? `${n(d.posts)} post अपने आप लगीं` : `${n(d.posts)} ${d.posts === 1 ? "post" : "posts"} went up`) : "",
    d.posters > 0 ? (hi ? `${n(d.posters)} poster बने` : `${n(d.posters)} ${d.posters === 1 ? "poster was" : "posters were"} made`) : "",
    d.bills > 0 ? (hi ? `${n(d.bills)} बिल बने` : `${n(d.bills)} ${d.bills === 1 ? "bill was" : "bills were"} made`) : "",
  ].filter(Boolean);
}

/** What is there to use but stood idle in these days, each with the screen that starts it. At most three, the most useful first. */
export function notInUse(d: Did, hi: boolean): Line[] {
  const out: Line[] = [];
  if (d.aiReplies === 0) out.push({ href: "/poster/leads?tab=wa", text: hi ? "WhatsApp AI ने इन दिनों कोई जवाब नहीं दिया। चालू करें, तो ग्राहक को रात में भी जवाब मिलेगा।" : "The WhatsApp AI gave no reply in these days. Switch it on and customers get an answer even at night." });
  if (!d.fbOn) out.push({ href: "/poster/connect", text: hi ? "Facebook और Instagram जुड़े नहीं हैं। जोड़ दें, तो post अपने आप लगेंगी।" : "Facebook and Instagram are not connected. Connect them and posts go up by themselves." });
  else if (d.calendarPlanned === 0) out.push({ href: "/poster/calendar", text: hi ? "आगे के लिए कोई post तय नहीं है। एक बार में पूरा महीना तय कर दें।" : "No post is planned ahead. Plan the whole month in one go." });
  if (!d.googleOn) out.push({ href: "/poster/connect", text: hi ? "Google profile जुड़ी नहीं है। जोड़ दें, तो review के जवाब और Google की post यहीं से होंगी।" : "Your Google profile is not connected. Connect it and review replies and Google posts are done from here." });
  if (d.bills === 0) out.push({ href: "/poster/mobile/bill", text: hi ? "इन दिनों कोई बिल यहाँ नहीं बना। बिल यहीं बनाएँ, तो बिक्री और उधार का हिसाब अपने आप रहेगा।" : "No bill was made here in these days. Make bills here and sales and dues keep themselves." });
  return out.slice(0, 3);
}
