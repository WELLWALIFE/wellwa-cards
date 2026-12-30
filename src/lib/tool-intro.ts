// The card a tool shows the FIRST time it is opened (owner, 30 Dec 2026: "jo hai usko user easily use kar paye, how to use"; an empty
// screen tells a new owner nothing). Three things, in the owner's language: what the tool does, what is filled in there, and one worked
// example of a filled one with what comes out. The first two are the app's own (lib/tool-catalog.ts, and FILLS of lib/gm-guide.ts, the
// same words the AI Manager says), so a new tool has its card the day it is added. EXAMPLES is written here, for the tools an owner
// opens first. Nothing is saved by an example: it is words on the card (a real sample bill would take a bill number, a real sample
// customer would need somebody's phone number). Pure; tested in tool-intro.test.mjs. Shown by components/poster/tool-intro.tsx.
import { ALL_TOOLS, type Tool } from "@/lib/tool-catalog";
import { FILLS } from "@/lib/gm-guide";

type Say = [en: string, hi: string];
/** A worked example: what was filled in (a few short lines), and what the app did with it. Keyed by the tool's address. */
export const EXAMPLES: Record<string, { lines: Say[]; out: Say }> = {
  "/poster/mobile/bill": {
    lines: [["Customer: Ramesh ji, 98xxxxxx10", "ग्राहक: रमेश जी, 98xxxxxx10"], ["2 × Mixer grinder at ₹2,400", "2 × Mixer grinder, ₹2,400 का एक"], ["Paid now ₹3,000, left ₹1,800", "अभी मिले ₹3,000, बाकी ₹1,800"]],
    out: ["The bill goes to Ramesh ji on WhatsApp, stock goes down by 2, and ₹1,800 is written in his account.", "बिल रमेश जी के WhatsApp पर चला गया, stock में 2 कम हुए, और ₹1,800 उनके खाते में लिख गए।"] },
  "/poster/mobile/items": {
    lines: [["Mixer grinder: sell ₹2,400, bought ₹1,900, 12 in the shop", "Mixer grinder: बेचना ₹2,400, ख़रीद ₹1,900, दुकान में 12"], ["Call it low at 3", "3 बचें तो 'कम' बताओ"]],
    out: ["It comes up in the bill by its name, and you are told when only 3 are left.", "बिल में नाम लिखते ही आ जाता है, और 3 बचते ही आपको ख़बर मिलती है।"] },
  "/poster/mobile/collect": {
    lines: [["Ramesh ji: ₹1,800 for 12 days", "रमेश जी: ₹1,800, 12 दिन से"], ["Sunita Traders: ₹6,500 for 31 days", "सुनीता Traders: ₹6,500, 31 दिन से"]],
    out: ["One tap sends each of them a polite reminder with a link to pay.", "एक tap में हर एक को विनम्र याद चली जाती है, साथ में पैसे भेजने का link।"] },
  "/poster/mobile/expenses": {
    lines: [["Shop rent ₹15,000", "दुकान का किराया ₹15,000"], ["Electricity ₹2,300", "बिजली ₹2,300"]],
    out: ["The month's profit is shown after these, not before.", "महीने का मुनाफ़ा इन्हें घटाकर दिखता है।"] },
  "/poster/crm": {
    lines: [["Sunita ji, 97xxxxxx42, asked about a 5-plate machine", "सुनीता जी, 97xxxxxx42, 5-plate machine के बारे में पूछा"], ["Stage: interested. Call again on Friday", "Stage: interested. शुक्रवार को फिर call"]],
    out: ["On Friday morning she is at the top of your list, and the manager reminds whoever has to call.", "शुक्रवार सुबह वे आपकी list में सबसे ऊपर होंगी, और जिसे call करना है उसे manager याद दिला देगा।"] },
  "/poster/leads?tab=wa": {
    lines: [["Customer, 11 at night: \"What is the price? Do you deliver in Rohtak?\"", "ग्राहक, रात 11 बजे: \"दाम क्या है? रोहतक में delivery होती है?\""]],
    out: ["The AI answers from your own price list within a minute, and the customer is saved in the CRM.", "AI एक मिनट में आपकी अपनी दाम-सूची से जवाब दे देता है, और ग्राहक CRM में जुड़ जाता है।"] },
  "/poster/ai": {
    lines: [["\"We are open 10 to 8, closed on Tuesday. Delivery is free within 10 km.\"", "\"हम 10 से 8 खुले रहते हैं, मंगलवार बंद। 10 km तक delivery मुफ़्त।\""]],
    out: ["From then on the AI tells every customer exactly this.", "इसके बाद AI हर ग्राहक को ठीक यही बताता है।"] },
  "/poster/social": {
    lines: [["Facebook, Instagram and Google connected", "Facebook, Instagram और Google जुड़े हुए"], ["Auto-post on, 9 in the morning", "Auto-post चालू, सुबह 9 बजे"]],
    out: ["Every morning at 9 the day's poster is on all three, without you opening the app.", "रोज़ सुबह 9 बजे उस दिन का poster तीनों जगह लग जाता है, app खोले बिना।"] },
  "/poster/idea": {
    lines: [["\"10% off on all mixers till Sunday\"", "\"रविवार तक हर mixer पर 10% छूट\""]],
    out: ["A poster with your name, logo and number, and a caption to go with it.", "आपके नाम, logo और नंबर वाला poster, और साथ में लिखने की caption।"] },
  "/poster/products": {
    lines: [["Mixer grinder, ₹2,400, one photo", "Mixer grinder, ₹2,400, एक photo"], ["\"750 watt, 3 jars, 2 years warranty\"", "\"750 watt, 3 jar, 2 साल की warranty\""]],
    out: ["It is on your website, in your posters, and the AI quotes this price to customers.", "यह आपकी website पर है, poster में आता है, और AI ग्राहकों को यही दाम बताता है।"] },
  "/poster/testimonials": {
    lines: [["A bill is paid. The customer gets: \"How was it? Give us a star.\"", "बिल का पैसा आया। ग्राहक को जाता है: \"कैसा लगा? हमें एक star दीजिए।\""]],
    out: ["Happy customers are sent to your Google page; an unhappy one comes to you first.", "ख़ुश ग्राहक आपके Google page पर पहुँचते हैं; नाराज़ ग्राहक की बात पहले आप तक आती है।"] },
  "/poster/staff": {
    lines: [["Nitin, 97xxxxxx11, may make bills and see his own leads", "नितिन, 97xxxxxx11, बिल बना सकते हैं और अपने lead देख सकते हैं"]],
    out: ["Nitin logs in with his own number and sees only what you allowed.", "नितिन अपने नंबर से login करते हैं और सिर्फ़ वही देखते हैं जो आपने खोला है।"] },
  "/poster/reel": {
    lines: [["\"Diwali offer on water purifiers\", 15 seconds, Hindi voice", "\"Water purifier पर दिवाली offer\", 15 सेकंड, हिंदी आवाज़"]],
    out: ["A ready video with voice, music and your logo, to post as a reel or a status.", "आवाज़, संगीत और आपके logo वाला तैयार video, reel या status में लगाने के लिए।"] },
};

/** Screens that explain themselves, or are not one screen: Home, the Set-up list, a part of another page. */
const NO_CARD = new Set(["/poster", "/poster/setup/all", "/poster/manager/setup#browser"]);
/** A filled one, drawn on the card (owner, 30 Dec 2026: "bachaya hua sample"): the paper as it looks when it is done, and what the app
 *  did after it. It is DRAWN, never saved: a saved sample bill would take a bill number, a saved sample customer would need somebody's
 *  phone number and the follow-ups would write to it. Everybody in it is invented. Keyed by the tool's address. */
export type Sheet = { title: Say; rows: [label: Say, value: Say][]; total?: [label: Say, value: Say]; after: Say[] };
export const SAMPLES: Record<string, Sheet> = {
  "/poster/mobile/bill": {
    title: ["Bill no. 101 · Ramesh ji", "बिल नं. 101 · रमेश जी"],
    rows: [[["2 × Mixer grinder", "2 × Mixer grinder"], ["₹4,800", "₹4,800"]], [["Paid now (UPI)", "अभी मिले (UPI)"], ["₹3,000", "₹3,000"]], [["Left to pay", "बाकी"], ["₹1,800", "₹1,800"]]],
    total: [["Bill total", "बिल का कुल"], ["₹4,800", "₹4,800"]],
    after: [["The bill went to Ramesh ji on WhatsApp", "बिल रमेश जी के WhatsApp पर गया"], ["Stock of Mixer grinder: 12 became 10", "Mixer grinder का stock: 12 से 10"], ["₹1,800 written in his account, with a reminder", "₹1,800 उनके खाते में लिखे, याद के साथ"]] },
  "/poster/mobile/items": {
    title: ["Item · Mixer grinder", "Item · Mixer grinder"],
    rows: [[["Selling price", "बेचने का दाम"], ["₹2,400", "₹2,400"]], [["Bought at", "ख़रीद"], ["₹1,900", "₹1,900"]], [["In the shop", "दुकान में"], ["12", "12"]], [["Call it low at", "इतने बचें तो कम"], ["3", "3"]]],
    after: [["It comes up in a bill as you type its name", "बिल में नाम लिखते ही आ जाता है"], ["Each sale takes one off the count", "हर बिक्री पर गिनती घटती है"], ["At 3 left you are told to order", "3 बचते ही मँगाने की ख़बर"]] },
  "/poster/mobile/expenses": {
    title: ["Expenses · this month", "ख़र्चे · इस महीने"],
    rows: [[["Shop rent", "दुकान का किराया"], ["₹15,000", "₹15,000"]], [["Electricity", "बिजली"], ["₹2,300", "₹2,300"]], [["Helper's salary", "Helper की तनख़्वाह"], ["₹9,000", "₹9,000"]]],
    total: [["Spent", "कुल ख़र्च"], ["₹26,300", "₹26,300"]],
    after: [["The month's profit is shown after these", "महीने का मुनाफ़ा इन्हें घटाकर दिखता है"], ["Your CA gets them in the books, sorted", "CA को बही में छँटे हुए मिलते हैं"]] },
  "/poster/mobile/collect": {
    title: ["Money to collect", "लेना बाकी"],
    rows: [[["Ramesh ji · 12 days", "रमेश जी · 12 दिन"], ["₹1,800", "₹1,800"]], [["Sunita Traders · 31 days", "सुनीता Traders · 31 दिन"], ["₹6,500", "₹6,500"]]],
    total: [["To come", "आना है"], ["₹8,300", "₹8,300"]],
    after: [["One tap sends each a polite reminder", "एक tap में हर एक को विनम्र याद"], ["The reminder carries a link to pay", "याद के साथ पैसे भेजने का link"], ["Paid: it leaves this list by itself", "पैसा आते ही list से हट जाता है"]] },
  "/poster/crm": {
    title: ["Lead · Sunita ji", "Lead · सुनीता जी"],
    rows: [[["Asked about", "क्या पूछा"], ["5-plate machine", "5-plate machine"]], [["Came from", "कहाँ से आईं"], ["WhatsApp", "WhatsApp"]], [["Stage", "Stage"], ["Interested", "Interested"]], [["Call again", "फिर call"], ["Friday, 11 am", "शुक्रवार, 11 बजे"]]],
    after: [["On Friday she is at the top of your list", "शुक्रवार को वे list में सबसे ऊपर"], ["Whoever has to call is reminded", "जिसे call करना है उसे याद दिलाई जाती है"], ["Every talk with her is kept under her name", "हर बातचीत उनके नाम के नीचे रहती है"]] },
};

const TOOLS: Tool[] = ALL_TOOLS.filter((t) => !NO_CARD.has(t.href));

/** The tool of the open screen. An address with a question in it ("/poster/leads?tab=wa") is that tool only when the screen has the same
 *  answer; else the longest tool address the path sits under. null when the screen is no tool's (Home, Me, a page inside a tool's flow). */
export function toolOpen(path: string, search = ""): Tool | null {
  const have = new URLSearchParams(search);
  let exact: Tool | null = null, best: Tool | null = null;
  for (const t of TOOLS) {
    const [p, q] = t.href.split("?");
    if (q) { if (p === path && [...new URLSearchParams(q)].every(([k, v]) => have.get(k) === v)) exact = t; continue; }
    if (path === p && (!best || p.length >= best.href.length)) best = t;
  }
  return exact ?? best;
}

export type Intro = { href: string; emoji: string; name: string; note: string; fill: string[]; why: string; example: { lines: string[]; out: string } | null;
  /** a filled one to look at (drawn, never saved); null where there is none */ sample: { title: string; rows: [string, string][]; total: [string, string] | null; after: string[] } | null };
/** What the card says for this screen, in the owner's language; null where no card is shown. */
export function introFor(path: string, search: string, hi: boolean): Intro | null {
  const t = toolOpen(path, search);
  if (!t) return null;
  const say = (s: Say) => (hi ? s[1] : s[0]);
  const f = FILLS[t.href], e = EXAMPLES[t.href], s = SAMPLES[t.href];
  return { href: t.href, emoji: t.emoji, name: hi ? t.hi : t.en, note: hi ? t.noteHi : t.noteEn, fill: (f?.fill ?? []).map(say), why: f ? say(f.why) : "",
    example: e ? { lines: e.lines.map(say), out: say(e.out) } : null,
    sample: s ? { title: say(s.title), rows: s.rows.map(([l, v]) => [say(l), say(v)]), total: s.total ? [say(s.total[0]), say(s.total[1])] : null, after: s.after.map(say) } : null };
}

/** What the phone remembers: the tools whose card was closed, or "*" once the owner said "do not show these". */
export const SEEN_KEY = "shubhora.tool-seen";
export function seenList(raw: string | null): string[] { try { const v = JSON.parse(raw ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 400) : []; } catch { return []; } }
export const isSeen = (list: string[], href: string) => list.includes("*") || list.includes(href);
export const withSeen = (list: string[], href: string) => (list.includes(href) ? list : [...list, href]);
