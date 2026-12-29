// The CA's questions for the shop at the end of the year (29 Dec 2026, "पूरी किताबें, balance sheet, CA का login": what a CA asks every
// client by phone or on paper before the return — Zoho Books / Tally have no such list). One list for every kind of business (a company
// has the directors' questions besides, lib/books-co-asks.ts); the owner answers in the app, yes / no and a line where it matters; the CA
// reads the answers here and in the file of the year. An answer that is the usual one needs no words; the other one asks for them.
// Pure. Reading and writing is lib/books-checklist-server.ts (table ms_book_checks, migration 0155). Tested in books-checklist.test.mjs.
import type { Say } from "@/lib/books-accounts";

const w = (en: string, hi: string): Say => ({ en, hi });
export type Check = { k: string; say: Say; tip?: Say; /** the usual answer, which needs no words */ calm: "yes" | "no"; /** what to write when the answer is the other one */ more: Say; /** only when the shop has GST */ gst?: true };
const q = (k: string, calm: Check["calm"], say: Say, more: Say, x: { tip?: Say; gst?: true } = {}): Check => ({ k, calm, say, more, ...x });

export const CHECKS: Check[] = [
  q("cash", "yes", w("Was the cash in the drawer counted on 31 March, and does it agree with the books?", "31 मार्च को गल्ले का नक़द गिना था, और किताबों से मिलता है?"), w("Counted how much, books say how much", "गिना कितना, किताबों में कितना"), { tip: w("The CA writes the difference off or finds it.", "फ़र्क़ CA ढूँढेंगे या लिखेंगे।") }),
  q("stock", "yes", w("Were the goods counted on 31 March (or the closest day)?", "31 मार्च (या पास के दिन) को माल गिना था?"), w("When, and roughly what it is worth at cost", "कब, और लागत पर कितने का"), { tip: w("The count is what the closing stock in the books stands on.", "इसी गिनती पर किताबों का closing stock टिकता है।") }),
  q("bank", "yes", w("Is every bank statement up to 31 March in the app, for every account the business uses?", "हर bank account का statement 31 मार्च तक app में है?"), w("Which account or months are missing", "कौन सा account या महीने नहीं हैं")),
  q("personal", "no", w("Was money of the business spent on the house or the family (school fee, home rent, holidays)?", "धंधे का पैसा घर या परिवार पर ख़र्च हुआ (school fee, घर का किराया, घूमना)?"), w("Roughly how much, on what", "लगभग कितना, किस पर"), { tip: w("It is the owner's drawing, not an expense of the shop.", "यह मालिक की निकासी है, दुकान का ख़र्च नहीं।") }),
  q("loans", "no", w("Did anybody lend money to the business this year (bank, relative, friend, or you yourself)?", "इस साल किसी ने धंधे को पैसा उधार दिया (bank, रिश्तेदार, दोस्त, या आप ख़ुद)?"), w("From whom, how much, interest or not, and on paper or not", "किससे, कितना, ब्याज है या नहीं, काग़ज़ पर है या नहीं"), { tip: w("A loan of ₹20,000 or more must come by bank, never cash.", "₹20,000 या ज़्यादा का loan bank से ही आए, नक़द नहीं।") }),
  q("cash2l", "no", w("Did any one customer pay ₹2 lakh or more in cash, in one bill or in a day?", "किसी एक ग्राहक ने एक बिल या एक दिन में ₹2 लाख या ज़्यादा नक़द दिए?"), w("Who, when, how much", "कौन, कब, कितना"), { tip: w("The law (269ST) fines the receiver the same amount.", "क़ानून (269ST) लेने वाले पर उतना ही जुर्माना लगाता है।") }),
  q("assets", "no", w("Was a machine, vehicle, computer, furniture or shop bought or sold this year?", "इस साल कोई मशीन, गाड़ी, computer, furniture या दुकान ख़रीदी या बेची?"), w("What, when, for how much, and is the bill kept", "क्या, कब, कितने में, बिल है या नहीं")),
  q("baddebt", "no", w("Is there money owed by a customer that will never come?", "कोई ग्राहक का उधार है जो अब कभी नहीं आएगा?"), w("Who, how much, since when", "कौन, कितना, कब से"), { tip: w("Written off this year it reduces the profit; kept, it stands as money of yours.", "इस साल लिखने पर मुनाफ़ा घटता है; रखने पर आपका पैसा दिखता रहता है।") }),
  q("tds", "no", w("Did you pay rent above ₹50,000 a month, a contractor above ₹1 lakh, or professional fees above ₹30,000 in the year?", "किराया ₹50,000 महीने से ऊपर, ठेकेदार को ₹1 लाख से ऊपर, या किसी professional को ₹30,000 से ऊपर दिया?"), w("To whom, how much, and was TDS cut", "किसको, कितना, और TDS काटा या नहीं"), { tip: w("Only when the books were audited last year, or turnover is above the limit.", "तभी जब पिछले साल audit हुआ था, या turnover सीमा से ऊपर है।") }),
  q("advtax", "yes", w("Was advance tax paid in the year (June, September, December, March)?", "साल में advance tax भरा (जून, सितंबर, दिसंबर, मार्च)?"), w("What was paid, when; or why not", "कितना, कब; या क्यों नहीं"), { tip: w("Needed when the year's tax is above ₹10,000.", "जब साल का tax ₹10,000 से ऊपर हो।") }),
  q("staff", "yes", w("Is every person paid a salary in the Staff records with the months they were paid for?", "हर तनख़्वाह पाने वाला Staff records में है, महीनों के साथ?"), w("Who is missing", "कौन नहीं है")),
  q("gstmatch", "yes", w("Do the GST returns filed (GSTR-1, 3B) agree with the sales in the app?", "भरी गई GST return (GSTR-1, 3B) app की बिक्री से मिलती हैं?"), w("Which month differs, and why", "कौन सा महीना अलग है, क्यों"), { gst: true }),
  q("itc", "yes", w("Was input credit taken only on purchases that show in GSTR-2B?", "Input credit सिर्फ़ उन ख़रीदों पर लिया जो GSTR-2B में दिखती हैं?"), w("Which supplier's bills are not there", "किस supplier के बिल नहीं दिखते"), { gst: true }),
  q("insurance", "no", w("Was something lost this year — fire, theft, flood, a bad debt of a supplier — and was insurance claimed?", "इस साल कुछ नुक़सान हुआ — आग, चोरी, पानी — और बीमा claim किया?"), w("What was lost, what the insurer paid", "क्या गया, बीमे से कितना मिला")),
  q("other", "no", w("Is there anything else about the year the CA should know?", "साल की कोई और बात जो CA को पता होनी चाहिए?"), w("Write it", "लिखें")),
];
const BY = new Map(CHECKS.map((c) => [c.k, c]));
export const checkOf = (k: string) => BY.get(k) ?? null;
/** The list a shop gets: the GST questions only when it has GST. */
export const checksFor = (gst: boolean): Check[] => CHECKS.filter((c) => !c.gst || gst);

export type CheckAnswer = { a: "yes" | "no" | ""; text: string; by: string; ca: boolean; at: string };
export type Answers = Record<string, CheckAnswer>;
/** Open: not answered, or answered the unusual way without a word. */
export const openChecks = (answers: Answers, gst: boolean): Check[] => checksFor(gst).filter((c) => { const r = answers[c.k]; return !r || !r.a || (r.a !== c.calm && !r.text.trim()); });
export const cleanChoice = (v: unknown): CheckAnswer["a"] => (v === "yes" || v === "no" ? v : "");
export const cleanWords = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 600);

/** The rows of the sheet "Questions for the shop" in the file of the year: question, answer, words, who, when. */
export function checkRows(answers: Answers, gst: boolean, hi: boolean): string[][] {
  return checksFor(gst).map((c) => { const r = answers[c.k]; return [hi ? c.say.hi : c.say.en, !r || !r.a ? (hi ? "— जवाब नहीं" : "— not answered") : r.a === "yes" ? (hi ? "हाँ" : "Yes") : hi ? "नहीं" : "No", r?.text ?? "", r?.by ?? "", r?.at ? r.at.slice(0, 10) : ""]; });
}
