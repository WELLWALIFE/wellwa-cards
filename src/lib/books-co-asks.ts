// What only the people of a company know about its year: one list of questions, each asked once and used wherever it is needed, in the
// directors' report, the notes to the accounts and the figures for the forms (docs/ca-books.md, "Company"). `calm` is the usual answer; the
// page can give it to all open questions at once, after showing them. Where only the auditor's report or a CA can tell, there is no usual
// answer. An open question is a yellow place in the paper. Pure. Tested in books-co-papers.test.mjs.
import type { Say } from "@/lib/books-accounts";
import type { CoYear } from "@/lib/books-co";
import { gap } from "@/lib/doc-blocks";

const w = (en: string, hi: string): Say => ({ en, hi });
export const PARTS_OF = { report: w("For the directors' report", "Directors' report के लिए"), notes: w("For the notes to the accounts", "हिसाब के notes के लिए"), forms: w("For the forms", "Forms के लिए") } as const satisfies Record<string, Say>;
export type AskPart = keyof typeof PARTS_OF;
export type Ask = { k: string; part: AskPart; say: Say; tip?: Say; calm: "no" | "yes" | null; /** only for a company that is not small */ full?: true; /** what to write when the answer is the other one */ more: Say };
const q = (part: AskPart, k: string, calm: Ask["calm"], say: Say, more: Say, x: { tip?: Say; full?: true } = {}): Ask => ({ k, part, calm, say, more, ...x });
const WHAT = w("What happened", "क्या हुआ"), FULL = { full: true as const };

export const ASKS: Ask[] = [
  q("report", "affairs", "no", w("Is there something the members should know about the year?", "क्या साल के बारे में members को कुछ ख़ास बताना है?"), w("Write it as it shall stand in the report", "वैसे लिखें जैसे report में आना चाहिए"), { tip: w("New branch, new product, a big order, a loss and why.", "नई शाखा, नया product, बड़ा order, घाटा और उसकी वजह।") }),
  q("report", "nature", "no", w("Did the company change its line of business?", "क्या company का काम बदला?"), w("What changed", "क्या बदला")),
  q("report", "material", "no", w("Did something big happen after 31 March?", "क्या 31 मार्च के बाद कोई बड़ी बात हुई?"), WHAT, { tip: w("Something that changes how the company stands: a fire, a big loss, a big contract.", "जिससे company की हालत बदले: आग, बड़ा नुक़सान, बड़ा contract।") }),
  q("report", "rpt", "no", w("Contract with a director, a relative, or their firm or company?", "Director, रिश्तेदार या उनकी firm/company के साथ कोई contract?"), w("With whom, about what, how much", "किसके साथ, किस बारे में, कितने का"), { tip: w("Sale, purchase, rent, service, or a job for a relative. The money a director lends is named by itself.", "बिक्री, ख़रीद, किराया, service, या रिश्तेदार को नौकरी। Director का दिया loan अपने आप आता है।") }),
  q("report", "orders", "no", w("An order of a court, tribunal or authority that touches the company's future?", "Court, tribunal या सरकारी विभाग का ऐसा आदेश जो company के आगे पर असर डाले?"), WHAT),
  q("report", "depart", "no", w("Do the accounts depart from an accounting standard?", "क्या हिसाब किसी accounting standard से अलग बना है?"), w("From which, and why", "किससे, और क्यों"), { tip: w("The CA knows it.", "यह CA बताएँगे।") }),
  q("report", "ss", "yes", w("Were the rules for meetings (Secretarial Standards SS-1, SS-2) followed?", "क्या meetings के नियम (Secretarial Standards SS-1, SS-2) माने गए?"), w("What was different", "क्या अलग हुआ")),
  q("report", "remarks", null, w("Does the auditor's report hold a qualification or an adverse remark?", "क्या auditor की report में कोई शर्त या ख़िलाफ़ टिप्पणी है?"), w("Each remark, and the Board's answer to it", "हर टिप्पणी, और उस पर Board का जवाब"), { tip: w("Answer when the auditor's report is there.", "Auditor की report आने के बाद जवाब दें।") }),
  q("report", "fraud", null, w("Did the auditor report a fraud?", "क्या auditor ने कोई धोखाधड़ी बताई?"), WHAT, { tip: w("Answer when the auditor's report is there.", "Auditor की report आने के बाद जवाब दें।") }),
  q("report", "reserve", "no", w("Was a part of the profit carried to a reserve?", "क्या मुनाफ़े का कोई हिस्सा reserve में डाला गया?"), w("How much, and to which reserve", "कितना, और किस reserve में"), FULL),
  q("report", "s186", "no", w("Did the company lend money, invest, or stand guarantee for somebody?", "क्या company ने किसी को loan दिया, निवेश किया या guarantee दी?"), w("To whom, how much, what for", "किसको, कितना, किस लिए"), FULL),
  q("report", "energy", "no", w("Steps to save energy, or new technology taken in?", "बिजली बचाने के क़दम, या नई technology?"), w("Which steps, what they cost and brought", "कौन से क़दम, ख़र्च और फ़ायदा"), FULL),
  q("report", "fx", "no", w("Did foreign money come in or go out?", "क्या विदेशी मुद्रा आई या गई?"), w("How much came in, how much went out", "कितनी आई, कितनी गई"), FULL),
  q("report", "risk", "yes", w("Does the Board look at the risks of the business from time to time?", "क्या Board समय-समय पर धंधे के ख़तरों को देखता है?"), w("What is missing", "क्या कमी है"), FULL),
  q("report", "subs", "no", w("Did a company become, or stop being, a subsidiary, joint venture or associate?", "क्या कोई company subsidiary, joint venture या associate बनी या हटी?"), w("Which, and when", "कौन सी, और कब"), FULL),
  q("report", "deposits", "no", w("Did the company take deposits?", "क्या company ने deposit लिए?"), w("How much was taken, is unpaid, is overdue", "कितना लिया, कितना बाक़ी, कितना समय से ऊपर"), { ...FULL, tip: w("Money from a shareholder who is neither a director nor a relative counts as one.", "ऐसे shareholder का पैसा, जो न director है न रिश्तेदार, deposit गिना जाता है।") }),
  q("report", "ifc", "yes", w("Are the internal checks on money and goods good enough?", "क्या पैसे और माल पर अंदर की जाँच ठीक है?"), w("What is missing", "क्या कमी है"), FULL),
  q("report", "cost", "no", w("Does the law ask the company for cost records?", "क्या क़ानून company से cost records माँगता है?"), w("For which goods, and are they kept", "किस माल के, और क्या रखे जाते हैं"), { ...FULL, tip: w("Only some trades; the CA knows it.", "सिर्फ़ कुछ कामों में; CA बताएँगे।") }),
  q("report", "ibc", "no", w("Is there a case under the Insolvency Code?", "क्या Insolvency Code में कोई case है?"), w("Which, and how it stands", "कौन सा, और कहाँ तक"), FULL),
  q("report", "ots", "no", w("One-time settlement with a bank?", "Bank के साथ one-time settlement?"), w("The two valuations and why they differ", "दोनों valuations और फ़र्क़ की वजह"), FULL),
  q("notes", "deeds", "no", w("Is land or a building of the company in somebody else's name?", "क्या company की ज़मीन या मकान किसी और के नाम है?"), w("Which, in whose name, since when, why", "कौन सा, किसके नाम, कब से, क्यों")),
  q("notes", "reval", "no", w("Was property valued anew?", "क्या property की नई क़ीमत लगाई गई?"), w("Which, and by a registered valuer or not", "कौन सी, और registered valuer ने की या नहीं")),
  q("notes", "demand", "no", w("Money lent to directors or their people, to be paid back on demand or without terms?", "Directors या उनके लोगों को बिना शर्त या माँगने पर लौटाने वाला loan?"), w("To whom and how much", "किसको और कितना")),
  q("notes", "benami", "no", w("Proceedings about benami property?", "Benami property का कोई मामला?"), WHAT),
  q("notes", "stock", "no", w("Did the stock and debtor statements given to the bank differ from the books?", "क्या bank को दिए stock और उधार के statement किताबों से अलग थे?"), w("Quarter, by how much, why", "कौन सा quarter, कितना, क्यों"), { tip: w("Only when a bank lends against stock or dues.", "तभी, जब bank ने stock या उधार पर loan दिया हो।") }),
  q("notes", "purpose", "no", w("Was bank money used for something else than it was given for?", "क्या bank का पैसा किसी और काम में लगा?"), w("How much, and for what", "कितना, और किसमें")),
  q("notes", "wilful", "no", w("Did a bank call the company a wilful defaulter?", "क्या किसी bank ने company को wilful defaulter कहा?"), w("Which bank, when", "कौन सा bank, कब")),
  q("notes", "struck", "no", w("Dealings with a company that was struck off the register?", "क्या ऐसी company से लेन-देन हुआ जिसका नाम register से कट चुका है?"), w("Name, what for, how much is open", "नाम, किस लिए, कितना बाक़ी")),
  q("notes", "charges", "no", w("Is a charge on a loan not registered in time?", "क्या किसी loan का charge समय पर register नहीं हुआ?"), w("Which, how late, why", "कौन सा, कितनी देर, क्यों")),
  q("notes", "scheme", "no", w("A merger or another scheme before the tribunal?", "Merger या tribunal की कोई scheme?"), WHAT),
  q("notes", "through", "no", w("Money lent, invested or received to be passed on to somebody else?", "क्या पैसा किसी और तक पहुँचाने के लिए दिया, लगाया या लिया गया?"), w("From whom, through whom, to whom, how much", "किससे, किसके ज़रिए, किसको, कितना")),
  q("notes", "undisc", "no", w("Income given up in a tax case that was not in the books?", "क्या tax के मामले में ऐसी कमाई मानी गई जो किताबों में नहीं थी?"), w("How much, and is it in the books now", "कितनी, और अब किताबों में है या नहीं")),
  q("notes", "crypto", "no", w("Did the company trade in or hold crypto?", "क्या company ने crypto ख़रीदा-बेचा या रखा?"), w("How much is held, profit or loss", "कितना है, फ़ायदा या नुक़सान")),
  q("notes", "claims", "no", w("Claims against the company, guarantees it gave, big orders for machines not yet delivered?", "Company पर कोई दावा, उसकी दी guarantee, या मशीन का बड़ा order जो अभी नहीं आया?"), w("What, and how much", "क्या, और कितना")),
  q("notes", "worth", "no", w("Is something in the books worth less than it stands there?", "क्या किताबों में लिखी कोई चीज़ असल में कम की है?"), w("What, and how much less", "क्या, और कितनी कम")),
  q("forms", "posh", null, w("Is there a committee for complaints of sexual harassment?", "क्या यौन उत्पीड़न की शिकायतों के लिए committee है?"), w("Why not", "क्यों नहीं"), { tip: w("The law asks for it from ten people at work.", "दस लोगों के काम करने पर क़ानून इसे माँगता है।") }),
  q("forms", "mat", "yes", w("Was the Maternity Benefit Act followed?", "क्या Maternity Benefit Act माना गया?"), w("What was different", "क्या अलग हुआ")),
  q("forms", "penalty", "no", w("A penalty or an offence settled under the Companies Act?", "Companies Act में कोई penalty या समझौता?"), w("Authority, day of the order, section, amount", "किसने, आदेश की तारीख़, section, रक़म")),
  q("forms", "comply", null, w("Were the rules of the Companies Act that apply followed in the year?", "क्या साल भर Companies Act के लागू नियम माने गए?"), w("Which was not, and why", "कौन सा नहीं, और क्यों"), { tip: w("The CA or CS answers it.", "इसका जवाब CA या CS दें।") }),
];
const BY = new Map(ASKS.map((a) => [a.k, a]));
export const askSay = (k: string): Say => BY.get(k)?.say ?? w(k, k);
/** The questions a company gets: a small one and a One Person Company get fewer. */
export const asksFor = (small: boolean): Ask[] => ASKS.filter((a) => !small || !a.full);
/** Asked and not answered yet, or answered so that words are needed and none are there. */
export const openAsks = (t: Pick<CoYear, "ask">, small: boolean): Ask[] => asksFor(small).filter((a) => { const r = t.ask[a.k]; return !r || (r.a !== usual(a) && !r.t); });
/** The answer that needs no words: where only the auditor can tell, "no" for a remark and "yes" for a rule that was kept. */
export const usual = (a: Ask): "no" | "yes" => a.calm ?? (a.k === "posh" || a.k === "comply" ? "yes" : "no");
/** The sentence of an answer: `calm` when it is the usual one, else the words that were typed. */
export function answer(t: Pick<CoYear, "ask">, k: string, calm: string): string {
  const a = BY.get(k), r = t.ask[k]; return !a || !r ? gap(a ? a.say.en : k) : r.a === usual(a) ? calm : r.t || gap(a.more.en);
}
