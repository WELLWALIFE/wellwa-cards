// What a meeting decides (docs/ca-books.md, "Company"): for each kind of item the questions the app asks, its line on the agenda, the note
// that goes with the notice, and the wording of the resolution. The wording is the app's own draft on the words of the Companies Act, 2013
// and the Secretarial Standards (lib/books-law.ts, CO_LAW); the company's CA or CS reads it, and it can be replaced by own words. Nothing
// that the app knows is asked again: the auditor, the yearly meeting, the dividend stand in one place each. Pure. Tested in
// books-co-papers.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { fyName, fyOf } from "@/lib/books-assets";
import { agmOf, boardFor, directorsOn, heldIn, totalOn, type Item, type Meet, type Meeting, type MeetingIn } from "@/lib/books-co";
import { andOf, clock, dirName, firmOf, fullDay, longDay, ordOf, ordPlus, personOf, placeOf, rs, rsIn, signersOf, yearEnd, type PaperIn } from "@/lib/books-co-words";
import { gap, orGap } from "@/lib/doc-blocks";

const w = (en: string, hi: string): Say => ({ en, hi });
/** One question of an item. `year` = the year of the accounts, `person` = somebody from the list, `director` = one in office. */
export type Asked = { k: string; say: Say; t: "text" | "long" | "paise" | "day" | "num" | "year" | "person" | "director" | "pick"; of?: [string, Say][] };
export type At = PaperIn & { m: MeetingIn };
type F = Record<string, string>;
export type Kind = {
  for: Meet[]; say: Say; /** what to know before choosing it */ tip?: Say; asks: Asked[]; title: (f: F, x: At) => string; note?: (f: F, x: At) => string; res: (f: F, x: At) => string;
  /** a members' meeting: everything but accounts, dividend and auditor is special business, with a statement of the facts */ special?: boolean;
};

const R = "**RESOLVED THAT** ", YEAR: Asked = { k: "y", say: w("Accounts of which year", "किस साल का हिसाब"), t: "year" }, WHO = (k: string, en: string, hi: string): Asked => ({ k, say: w(en, hi), t: "director" });
const yOf = (f: F, x: At) => Number(f.y) || (x.m.kind === "agm" ? x.m.y : fyOf(x.m.day) - 1);
const T = (k: string, en: string, hi: string): Asked => ({ k, say: w(en, hi), t: "text" }), P = (k: string, en: string, hi: string): Asked => ({ k, say: w(en, hi), t: "paise" }), D = (k: string, en: string, hi: string): Asked => ({ k, say: w(en, hi), t: "day" }), N = (k: string, en: string, hi: string): Asked => ({ k, say: w(en, hi), t: "num" });
const pickOf = (a: Asked, v: string | undefined, what: string) => { const o = a.of?.find(([k]) => k === v); return o ? o[1].en.toLowerCase() : gap(what); };
const signs = (f: F, x: At) => { const typed = [f.s, f.t].map((k) => personOf(x.c, k)).filter((p) => !!p), who = typed.length ? typed : signersOf(x, x.m.day); return who.length ? andOf(who.map((p) => dirName(p))) : gap("the directors who sign"); };
const flows = (y: number, x: At) => !x.co.opc && !x.small(y);
/** The yearly meeting for a year, as far as it is written down. */
const agm = (y: number, x: At) => agmOf(x.c, y);
const AUDIT_YEARS = 5;

const LOANS: Asked = { k: "kind", say: w("Kind of loan", "Loan किस तरह का"), t: "pick", of: [["term", w("Term loan", "Term loan")], ["cc", w("Cash credit", "Cash credit")], ["od", w("Overdraft", "Overdraft")]] };
const GIVES: Asked = { k: "kind", say: w("What the company gives", "Company क्या दे रही है"), t: "pick", of: [["loan", w("Loan", "Loan")], ["inv", w("Investment", "निवेश")], ["gua", w("Guarantee", "Guarantee")], ["sec", w("Security", "Security")]] };
const ACS: Asked = { k: "kind", say: w("Kind of account", "खाता किस तरह का"), t: "pick", of: [["cur", w("Current", "Current")], ["sav", w("Savings", "Savings")], ["cc", w("Cash credit", "Cash credit")]] };
const HOW: Asked = { k: "how", say: w("Who signs", "कौन sign करेगा"), t: "pick", of: [["one", w("Any one of them", "कोई एक")], ["two", w("Two together", "दो मिलकर")], ["all", w("All together", "सब मिलकर")]] };
const ARM: Asked = { k: "arm", say: w("Same price as for a stranger", "दाम वही जो किसी अजनबी से"), t: "pick", of: [["yes", w("Yes", "हाँ")], ["no", w("No", "नहीं")]] };
const VOTE: Asked = { k: "vote", say: w("Kind of resolution", "Resolution किस तरह का"), t: "pick", of: [["ord", w("Ordinary", "Ordinary")], ["spe", w("Special (three quarters of the votes)", "Special (तीन-चौथाई vote)")]] };

const BOARD: Record<string, Kind> = {
  start: {
    for: ["board"], say: w("Start of the company", "Company की शुरुआत"), tip: w("Only at the very first Board meeting.", "सिर्फ़ सबसे पहली Board meeting में।"), asks: [], title: () => "Certificate of incorporation, memorandum and articles, registered office and first directors", note: () => "The certificate of incorporation, the memorandum and the articles of association are placed before the meeting.",
    res: (_, x) => `${R}the certificate of incorporation of ${longDay(x.co.born, "day of the incorporation")} with the CIN ${orGap(x.co.cin, "CIN")}, the memorandum and the articles of association are placed on record, that the registered office at ${orGap(x.co.office, "address of the registered office")} and ${andOf(directorsOn(x.c.people, x.m.day).map((p) => dirName(p))) || gap("names of the first directors")} as first directors are noted, and that share certificates are issued to the subscribers of the memorandum within two months of the incorporation.`,
  },
  disc: {
    for: ["board"], say: w("Disclosures of the directors (MBP-1, DIR-8)", "Directors की घोषणाएँ (MBP-1, DIR-8)"), tip: w("At the first Board meeting of every financial year.", "हर financial year की पहली Board meeting में।"), asks: [],
    title: () => "Disclosures of interest of the directors (Form MBP-1) and declarations (Form DIR-8)", note: () => "Every director discloses their interest in other companies, firms and bodies at the first Board meeting of a financial year, and at the first meeting after a change (section 184(1)).",
    res: (_, x) => `${R}the disclosures of interest in Form MBP-1 and the declarations in Form DIR-8 received from ${andOf(directorsOn(x.c.people, x.m.day).map((p) => p.name)) || gap("names of the directors")} for the financial year ${fyName(fyOf(x.m.day))} are noted and kept with the records of the company.`,
  },
  accounts: {
    for: ["board"], say: w("Approve the accounts of a year", "साल का हिसाब मंज़ूर करना"), tip: w("Before the auditor signs the audit report.", "Auditor के report sign करने से पहले।"), asks: [YEAR, WHO("s", "First who signs", "पहले sign करने वाले"), WHO("t", "Second who signs", "दूसरे sign करने वाले")],
    title: (f, x) => `Financial statements for the year ended ${yearEnd(yOf(f, x))}`, note: (f, x) => `The balance sheet, the statement of profit and loss${flows(yOf(f, x), x) ? ", the cash flow statement" : ""} and the notes are placed before the meeting. After the approval they go to the auditor for the audit report (section 134).`,
    res: (f, x) => { const y = yOf(f, x); return `${R}the balance sheet as at ${yearEnd(y)} and the statement of profit and loss${flows(y, x) ? " and the cash flow statement" : ""} for the year ended on that date, with the notes, as placed before the meeting, are approved, and that ${signs(f, x)} ${x.co.opc ? "signs" : "sign"} them on behalf of the Board and ${x.co.opc ? "hands" : "hand"} them to the auditor for the audit report.`; },
  },
  report: {
    for: ["board"], say: w("Approve the directors' report", "Directors' report मंज़ूर करना"), tip: w("After the auditor has signed, because the report answers the auditor's remarks.", "Auditor के sign करने के बाद, क्योंकि report में उनकी बातों का जवाब होता है।"), asks: [YEAR, WHO("s", "First who signs", "पहले sign करने वाले"), WHO("t", "Second who signs", "दूसरे sign करने वाले")],
    title: (f, x) => `Report of the Board for the year ended ${yearEnd(yOf(f, x))}`, note: () => "The draft of the report with its annexures is placed before the meeting, together with the auditor's report.", res: (f, x) => `${R}the report of the Board for the year ended ${yearEnd(yOf(f, x))} with its annexures is approved, and that ${signs(f, x)} ${x.co.opc ? "signs" : "sign"} it on behalf of the Board.`,
  },
  callagm: {
    for: ["board"], say: w("Call the yearly members' meeting (AGM)", "Members की सालाना meeting (AGM) बुलाना"), tip: w("Day, time and place come from the AGM itself: write it down first.", "दिन, समय और जगह AGM से आते हैं: पहले उसे लिख लें।"), asks: [YEAR],
    title: (f, x) => `${ordOf(agm(yOf(f, x), x)?.no ?? "")} Annual General Meeting`, note: () => "The draft of the notice is placed before the meeting. It goes to every member, every director and the auditor at least 21 clear days before the meeting.",
    res: (f, x) => { const a = agm(yOf(f, x), x), who = signersOf(x, x.m.day)[0]; return `${R}the ${ordOf(a?.no ?? "")} Annual General Meeting of the company is held on ${fullDay(a?.day ?? "", "day of the AGM")} at ${clock(a?.time ?? "", "time of the AGM")} at ${a ? placeOf(x, a) : gap("place of the AGM")}, that the draft of the notice placed before the meeting is approved, and that ${dirName(who)} sends it with the accounts and the reports to all who are entitled to receive it.`; },
  },
  auda: {
    for: ["board"], say: w("Name the first auditor", "पहला auditor चुनना"), tip: w("Within 30 days of the incorporation.", "Company बनने के 30 दिन के अंदर।"), asks: [P("fee", "Fee for a year", "साल की fees")], title: () => "First auditor of the company", note: () => "The Board appoints the first auditor within 30 days of the registration of the company (section 139(6)). Their written consent and certificate are placed before the meeting.",
    res: (f, x) => `${R}under section 139(6) of the Companies Act, 2013 ${firmOf(x.co)}, whose written consent and certificate of eligibility are on record, are appointed as the first auditor of the company until the end of the first Annual General Meeting, at a fee of ${rsIn(f.fee, "fee")} plus tax and expenses.`,
  },
  audr: {
    for: ["board"], say: w("Propose the auditor for five years", "पाँच साल के लिए auditor का नाम रखना"), tip: w("The members appoint them at the AGM.", "नियुक्ति AGM में members करते हैं।"), asks: [YEAR], title: () => "Recommendation of the auditor to the members", note: () => "The written consent of the auditor and the certificate that they may be appointed are placed before the meeting (section 139(1)).",
    res: (f, x) => { const no = agm(yOf(f, x), x)?.no ?? ""; return `${R}the Board recommends to the members to appoint ${firmOf(x.co)}, whose written consent and certificate of eligibility are on record, as auditor of the company from the end of the ${ordOf(no)} Annual General Meeting until the end of the ${ordPlus(no, AUDIT_YEARS)} Annual General Meeting.`; },
  },
  audv: {
    for: ["board"], say: w("New auditor after a resignation", "Auditor के इस्तीफ़े पर नया auditor"), tip: w("Within 30 days; the members approve it within three months.", "30 दिन के अंदर; members तीन महीने के अंदर मंज़ूर करते हैं।"), asks: [T("old", "Firm that resigned", "जिसने इस्तीफ़ा दिया"), D("gone", "Day of the resignation", "इस्तीफ़े की तारीख़")], title: () => "Vacancy in the office of the auditor", note: (f) => `${orGap(f.old, "firm that resigned")} resigned as auditor on ${longDay(f.gone ?? "", "day of the resignation")}. The Board fills the vacancy within 30 days (section 139(8)).`,
    res: (f, x) => `${R}${firmOf(x.co)} are appointed as auditor to fill the vacancy caused by the resignation of ${orGap(f.old, "firm that resigned")} on ${longDay(f.gone ?? "", "day of the resignation")}, until the end of the next Annual General Meeting, and that the approval of the members is sought within three months.`,
  },
  borrow: {
    for: ["board"], say: w("Loan from a bank", "Bank से loan"), asks: [T("bank", "Bank and branch", "Bank और branch"), LOANS, P("sum", "Up to", "कितने तक"), D("letter", "Day of the sanction letter", "Sanction letter की तारीख़"), T("sec", "Security", "Security"), WHO("who", "Who signs the papers", "काग़ज़ कौन sign करेगा")], title: (f) => `Borrowing from ${orGap(f.bank, "bank and branch")}`, note: () => "The sanction letter with its terms is placed before the meeting (section 179(3)).",
    res: (f, x) => `${R}the company accepts from ${orGap(f.bank, "bank and branch")} a ${pickOf(LOANS, f.kind, "kind of loan")} of up to ${rsIn(f.sum)} on the terms of the sanction letter dated ${longDay(f.letter ?? "", "day of the sanction letter")} placed before the meeting, that ${orGap(f.sec, "security")} is given as security, and that ${dirName(personOf(x.c, f.who), "who signs the papers")} signs the loan papers and has the charge registered with the Registrar.`,
  },
  dirloan: {
    for: ["board"], say: w("Loan from a director or relative", "Director या रिश्तेदार से loan"), tip: w("Keep the lender's written word that the money is not itself borrowed.", "Loan देने वाले से लिखवाकर रखें कि यह पैसा उधार का नहीं है।"), asks: [{ k: "who", say: w("From whom", "किससे"), t: "person" }, P("sum", "Amount", "रक़म"), N("rate", "Interest, % a year", "ब्याज, % साल का"), T("terms", "Paid back how", "वापसी कैसे")],
    title: (f, x) => `Unsecured loan from ${personOf(x.c, f.who)?.name ?? gap("name of the lender")}`, note: () => "Money from a director, or from a relative of a director, is no deposit when the lender declares in writing at the time of paying that it does not come from borrowing or from deposits taken from others (rule 2(1)(c)(viii) of the Deposit Rules). It is named in the Board's report.",
    res: (f, x) => { const p = personOf(x.c, f.who); return `${R}the company accepts from ${p ? `${p.name}, ${p.dir ? "director" : p.near ? "relative of a director" : gap("director or relative of which director")}` : gap("name of the lender")}, an unsecured loan of ${rsIn(f.sum)} ${f.rate ? `at ${f.rate} % a year` : "without interest"}, to be paid back ${orGap(f.terms, "how and when")}. The Board notes the lender's written declaration that the money does not come from borrowing or from deposits taken from others.`; },
  },
  lend: {
    for: ["board"], say: w("Company gives a loan, invests or guarantees", "Company loan दे, निवेश या guarantee करे"), tip: w("Every director present has to agree. Loans to directors and their firms are barred or tied to conditions (section 185).", "मौजूद हर director की हाँ ज़रूरी है। Directors और उनकी firms को loan पर रोक या शर्तें हैं (section 185)।"),
    asks: [GIVES, T("to", "To or in whom", "किसको या किसमें"), T("why", "What for", "किस लिए"), P("sum", "Amount", "रक़म"), N("rate", "Interest, % a year", "ब्याज, % साल का"), T("till", "For how long", "कितने समय के लिए"), P("all", "All such amounts together", "ऐसी सारी रक़में मिलाकर"), P("most", "Limit of section 186", "Section 186 की limit")],
    title: (f) => `${f.kind === "inv" ? "Investment in" : f.kind === "loan" ? "Loan to" : f.kind === "gua" ? "Guarantee for" : f.kind === "sec" ? "Security for" : gap("loan, investment, guarantee or security")} ${orGap(f.to, "name")}`, note: () => "The limit of section 186(2) is the higher of 60 % of paid-up capital, free reserves and securities premium, or all free reserves and securities premium. Above it the members approve by a special resolution first.",
    res: (f) => `${R}with the consent of all directors present the company ${f.kind === "inv" ? "invests" : f.kind === "loan" ? "gives a loan of" : f.kind === "gua" ? "guarantees" : f.kind === "sec" ? "gives security for" : gap("what it gives")} ${rsIn(f.sum)} ${f.kind === "inv" ? "in" : f.kind === "loan" ? "to" : "for"} ${orGap(f.to, "name")} for ${orGap(f.why, "purpose")}${f.kind === "loan" || !f.kind ? ` at ${f.rate ? `${f.rate} %` : gap("rate of interest")} a year` : ""}${f.till ? ` for ${f.till}` : ""}. The Board notes that with this amount the total under section 186 is ${rsIn(f.all, "total")}, against a limit of ${rsIn(f.most, "limit")}.`,
  },
  bankac: {
    for: ["board"], say: w("Open a bank account", "Bank खाता खोलना"), asks: [T("bank", "Bank and branch", "Bank और branch"), ACS, T("who", "Who may operate it", "खाता कौन चलाएगा"), HOW, P("most", "One alone up to", "अकेले कितने तक")], title: (f) => `Bank account with ${orGap(f.bank, "bank and branch")}`,
    res: (f) => `${R}a ${pickOf(ACS, f.kind, "kind of account")} account in the name of the company is opened with ${orGap(f.bank, "bank and branch")}, that ${orGap(f.who, "names")} may operate it, ${pickOf(HOW, f.how, "singly or jointly")}${f.most ? `, one alone up to ${rsIn(f.most)}` : ""}, and that a certified copy of this resolution is given to the bank.`,
  },
  rpt: {
    for: ["board"], say: w("Contract with a related party", "अपनों के साथ contract (related party)"), tip: w("With a director, a relative, or their firm or company. The interested director stays out of this item.", "Director, रिश्तेदार या उनकी firm/company के साथ। जिस director का हित है वे इस बात पर बाहर रहें।"),
    asks: [T("who", "With whom", "किसके साथ"), T("rel", "How related", "क्या रिश्ता"), T("what", "What the contract is about", "Contract किस बारे में"), P("sum", "Value", "रक़म"), T("till", "From when till when", "कब से कब तक"), T("basis", "How the price was found", "दाम कैसे तय हुआ"), P("adv", "Advance", "Advance"), ARM, WHO("out", "Interested director", "जिस director का हित है")],
    title: (f) => `Contract with a related party: ${orGap(f.who, "name")}`, note: (f, x) => `Related party: ${orGap(f.who, "name")}, ${orGap(f.rel, "relationship")}. Nature: ${orGap(f.what, "what the contract is about")}. Duration: ${orGap(f.till, "period")}. Value: ${rsIn(f.sum, "value")}. Advance: ${f.adv ? rsIn(f.adv) : "none"}. The price was found by ${orGap(f.basis, "basis of the price")}. Interested director: ${dirName(personOf(x.c, f.out), "interested director")}. All relevant factors were looked at (section 188, rule 15).`,
    res: (f, x) => `${R}the contract with ${orGap(f.who, "name")}, ${orGap(f.rel, "relationship")}, for ${orGap(f.what, "what the contract is about")} of a value of ${rsIn(f.sum, "value")} for ${orGap(f.till, "period")}, at a price found by ${orGap(f.basis, "basis of the price")}, is approved.\n\n${personOf(x.c, f.out)?.name ?? gap("interested director")}, being interested, disclosed the interest and was not present while this item was discussed and voted on.`,
  },
  divr: {
    for: ["board"], say: w("Recommend a dividend", "Dividend की सिफ़ारिश"), tip: w("The amount for one share stands under Report.", "एक share पर कितना, यह Report में लिखा जाता है।"), asks: [YEAR, D("rec", "Members on which day", "किस दिन के members को")], title: (f, x) => `Dividend for the year ended ${yearEnd(yOf(f, x))}`, note: () => "A dividend is paid only from profit, after depreciation under Schedule II and after covering earlier losses (section 123).",
    res: (f, x) => { const y = yOf(f, x); return `${R}out of the profit of the year ended ${yearEnd(y)}, after depreciation under Schedule II and after covering earlier losses, a dividend of ${rs(x.yearOf(y).dividend, "dividend for one share")} per equity share of ${rs(x.co.face, "face value")} is recommended to the members, to be paid to those who are members on ${longDay(f.rec ?? "", "record day")}.`; },
  },
  divi: {
    for: ["board"], say: w("Interim dividend", "बीच साल का dividend"), asks: [P("per", "For one share", "एक share पर"), T("out", "Out of", "किसमें से"), T("bank", "Separate account with", "अलग खाता किस bank में")], title: () => "Interim dividend",
    res: (f, x) => { const all = (Number(f.per) || 0) * totalOn(x.c.moves, x.m.day); return `${R}an interim dividend of ${rsIn(f.per, "dividend for one share")} per equity share for the year ${fyName(fyOf(x.m.day))} is declared out of ${orGap(f.out, "surplus, or profit up to which day")}, that ${rs(all, "total")} is put into a separate bank account with ${orGap(f.bank, "bank")} within five days, and that it is paid within 30 days.`; },
  },
  own: { for: ["board"], say: w("Something else", "कुछ और"), asks: [T("name", "In a few words", "थोड़े शब्दों में"), { k: "why", say: w("Facts for the notice", "Notice के लिए बातें"), t: "long" }, { k: "res", say: w("What is decided", "क्या तय होता है"), t: "long" }], title: (f) => orGap(f.name, "subject"), note: (f) => f.why ?? "", res: (f) => (f.res ? `${R}${f.res.replace(/^\s*resolved that\s*/i, "")}` : `${R}${gap("what is decided")}`) },
};

const MEMBERS: Record<string, Kind> = {
  adopt: { for: ["agm"], say: w("Adopt the accounts", "हिसाब पास करना"), asks: [], title: (_, x) => `To consider and adopt the financial statements for the year ended ${yearEnd(x.m.y)} with the reports of the Board and of the auditor`, res: (_, x) => `${R}the financial statements for the year ended ${yearEnd(x.m.y)}, the report of the Board and the report of the auditor on them, which were sent to the members, are received and adopted.` },
  div: { for: ["agm"], say: w("Declare the dividend", "Dividend घोषित करना"), tip: w("The amount for one share stands under Report.", "एक share पर कितना, यह Report में लिखा जाता है।"), asks: [], title: (_, x) => `To declare a dividend of ${rs(x.yearOf(x.m.y).dividend, "dividend for one share")} per equity share`, res: (_, x) => `${R}the dividend of ${rs(x.yearOf(x.m.y).dividend, "dividend for one share")} per equity share for the year ended ${yearEnd(x.m.y)}, as recommended by the Board, is declared and paid within 30 days of this meeting.` },
  aud: {
    for: ["agm"], say: w("Appoint the auditor for five years", "पाँच साल के लिए auditor चुनना"), asks: [], title: (_, x) => `To appoint ${firmOf(x.co)} as auditor until the end of the ${ordPlus(x.m.no, AUDIT_YEARS)} Annual General Meeting and to fix the fee`,
    res: (_, x) => `${R}under section 139(1) of the Companies Act, 2013 ${firmOf(x.co)}, whose written consent and certificate of eligibility are on record, are appointed as auditor of the company from the end of this Annual General Meeting until the end of the ${ordPlus(x.m.no, AUDIT_YEARS)} Annual General Meeting, and that the Board fixes the fee together with the auditor.`,
  },
  audok: {
    for: ["egm", "agm"], say: w("Approve the auditor named by the Board", "Board के चुने auditor को मंज़ूरी"), asks: [T("old", "Firm that resigned", "जिसने इस्तीफ़ा दिया"), D("on", "Day of the Board meeting", "Board meeting की तारीख़")], special: true, title: () => "Auditor in place of the one who resigned", note: (f) => `${orGap(f.old, "firm that resigned")} resigned as auditor. The Board filled the vacancy on ${longDay(f.on ?? "", "day of the Board meeting")}; the members approve it within three months (section 139(8)). No director and no relative of a director is interested in this resolution.`,
    res: (f, x) => `${R}the appointment of ${firmOf(x.co)} as auditor of the company in the vacancy caused by the resignation of ${orGap(f.old, "firm that resigned")}, made by the Board on ${longDay(f.on ?? "", "day of the Board meeting")}, is approved until the end of the next Annual General Meeting.`,
  },
  spec: {
    for: ["egm", "agm"], say: w("Something else", "कुछ और"), tip: w("The notice needs the full resolution and a statement of the facts.", "Notice में पूरा resolution और उसकी वजह लिखनी होती है।"), special: true, asks: [T("name", "In a few words", "थोड़े शब्दों में"), VOTE, { k: "res", say: w("The resolution", "Resolution"), t: "long" }, { k: "why", say: w("Facts, and who is interested in it", "पूरी बात, और इसमें किसका हित है"), t: "long" }],
    title: (f) => orGap(f.name, "subject"), note: (f) => orGap(f.why, "statement of the facts and of the interest of directors, managers and their relatives"), res: (f) => (f.res ? `${R}${f.res.replace(/^\s*resolved that\s*/i, "")}` : `${R}${gap("the resolution")}`),
  },
};
export const ITEMS: Record<string, Kind> = { ...BOARD, ...MEMBERS };
/** Kinds that a meeting can decide, in the order of the list. */
export const itemsFor = (kind: Meet): [string, Kind][] => Object.entries(ITEMS).filter(([, k]) => k.for.includes(kind));
export const isSpecialVote = (i: Item) => i.k === "spec" && i.f.vote === "spe";

/** The resolution of an item: own words where somebody wrote them. */
export const resolutionOf = (i: Item, x: At): string => i.text || (ITEMS[i.k]?.res(i.f, x) ?? "");
export const titleOf = (i: Item, x: At): string => ITEMS[i.k]?.title(i.f, x) ?? "";
export const noteOf = (i: Item, x: At): string => ITEMS[i.k]?.note?.(i.f, x) ?? "";

/** What a new meeting will most likely decide: worked out from what is written down already. */
export function agendaFor(kind: Meet, day: string, y: number, x: PaperIn, appoints: (y: number) => boolean | null): Item[] {
  const item = (k: string, f: F = {}): Item => ({ k, f, text: "" }), { c, co } = x; if (kind === "egm") return [];
  if (kind === "agm") return [item("adopt"), ...(x.yearOf(y).dividend ? [item("div")] : []), ...(appoints(y) ? [item("aud")] : [])];
  const fy = fyOf(day), last = fy - 1, first = !heldIn(c, "board", "0000", day).length && !!co.born && fyOf(co.born) === fy, disc = !heldIn(c, "board", `${fy}-04-01`, day).length ? [item("disc")] : [], out: Item[] = first ? [item("start"), ...disc, item("auda"), item("bankac")] : disc, lastDone = (k: string): Meeting | null => boardFor(c, k, last);
  if (co.born && co.born > `${last + 1}-03-31`) return out;
  if (!lastDone("accounts")) out.push(item("accounts", { y: String(last) })); else if (!lastDone("report")) out.push(item("report", { y: String(last) }), ...(x.yearOf(last).dividend ? [item("divr", { y: String(last) })] : []), ...(co.opc ? [] : [...(appoints(last) ? [item("audr", { y: String(last) })] : []), item("callagm", { y: String(last) })]));
  return out;
}
