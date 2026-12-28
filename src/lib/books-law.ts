// The law behind the books (docs/ca-books.md): every rate, limit, form number and date the CA portion uses stands in this ONE file, with
// the page it was read on and the day it was read. Nothing of law is written anywhere else. "official" = the government's own text was
// read; "two" = the official page could not be read by a program, two independent sources say the same: the CA checks it. What could not
// be confirmed either way is not here. When a Finance Act or a notification changes something, it is changed here and nowhere else.
import type { Say } from "@/lib/books-accounts";

export type LawSource = { title: string; url: string; /** the day it was read */ read: string; how: "official" | "two" };
export const LAW = {
  itRules: { title: "Income-tax Rules, 2026 (G.S.R. 198(E), 20 March 2026), rule 25 and Appendix I", url: "https://egazette.gov.in/WriteReadData/2026/271092.pdf", read: "2026-12-28", how: "official" },
  schedule2: { title: "Companies Act, 2013, Schedule II, useful lives", url: "https://indiacode.gov.in/handle/123456789/511249", read: "2026-12-28", how: "official" },
  schedule3: { title: "Companies Act, 2013, Schedule III, Division I, with the changes of 24 March 2021 (G.S.R. 207(E))", url: "https://indiacode.gov.in/handle/123456789/508878", read: "2026-12-28", how: "official" },
  icai: { title: "ICAI, Guidance Note on Financial Statements of Non-Corporate Entities (August 2023)", url: "https://resource.cdn.icai.org/75516asb61093-a.pdf", read: "2026-12-28", how: "official" },
  icaiLlp: { title: "ICAI, Guidance Note on Financial Statements of Limited Liability Partnerships (August 2023)", url: "https://resource.cdn.icai.org/75517asb61093-b.pdf", read: "2026-12-28", how: "official" },
  itAct: { title: "Income-tax Act, 2025 (30 of 2025), section 33", url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf", read: "2026-12-28", how: "official" },
} satisfies Record<string, LawSource>;

/* ---------------- wear of machines, furniture, vehicles ---------------- */

/** `bp`: the income-tax rate on the value left (Appendix I). `life`: years of use by Schedule II of the Companies Act. */
export type AssetClass = Say & { key: string; bp: number; life: number };
export const ASSET_CLASSES: AssetClass[] = [
  { key: "computer", en: "Computer, laptop, printer, software", hi: "Computer, laptop, printer, software", bp: 4000, life: 3 },
  { key: "furniture", en: "Furniture, counter, racks, electrical fittings", hi: "Furniture, counter, rack, बिजली की fitting", bp: 1000, life: 10 },
  { key: "office", en: "Phone, AC, CCTV, fridge and other shop equipment", hi: "फ़ोन, AC, CCTV, fridge और दुकान का बाक़ी सामान", bp: 1500, life: 5 },
  { key: "machine", en: "Machinery and tools", hi: "मशीन और औज़ार", bp: 1500, life: 15 },
  { key: "car", en: "Car", hi: "Car", bp: 1500, life: 8 },
  { key: "bike", en: "Scooter, motorcycle", hi: "Scooter, motorcycle", bp: 1500, life: 10 },
  { key: "electric", en: "Electric scooter, car or loader", hi: "Electric scooter, car या loader", bp: 4000, life: 8 },
  { key: "hire", en: "Taxi, bus or lorry given on hire", hi: "किराये पर चलने वाली taxi, bus या truck", bp: 3000, life: 6 },
  // Not in Schedule II: the ten years are only a start, the CA sets them.
  { key: "rights", en: "Trademark, licence, franchise, design (nothing one can touch)", hi: "Trademark, licence, franchise, design (जो छू नहीं सकते)", bp: 2500, life: 10 },
  { key: "building", en: "Shop, office or godown building", hi: "दुकान, office या godown की building", bp: 1000, life: 60 },
  { key: "factory", en: "Factory building, or any without an RCC frame", hi: "Factory की building, या जो RCC की न हो", bp: 1000, life: 30 },
  { key: "home", en: "Building for living in", hi: "रहने की building", bp: 500, life: 60 },
];
/** Used for fewer days than this in the year it was bought: half the year's rate (section 33(4) of the Act). */
export const HALF_BELOW_DAYS = 180;

/* ---------------- TDS and TCS, for payments from 1 April 2026 ---------------- */
// Limits in paise, rates in hundredths of a per cent (2 % = 200). Limits, rates, payers, codes, dates and forms: official. Where only two sources or a reading of the text stand behind a rule, it says so in TDS_CHECK, which the pages and files show.
export const TDS_LAW = {
  act: { title: "Income-tax Act, 2025 (30 of 2025), sections 392 to 402", url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf", read: "2026-12-28", how: "official" },
  finance: { title: "Finance Act, 2026 (4 of 2026), sections 84 to 96", url: "https://egazette.gov.in/WriteReadData/2026/271439.pdf", read: "2026-12-28", how: "official" },
  rules: { title: "Income-tax Rules, 2026, rules 215 to 219 and 269, Forms 138, 140, 141, 143, 144", url: "https://egazette.gov.in/WriteReadData/2026/271092.pdf", read: "2026-12-28", how: "official" },
  file140: { title: "Protean, file format of Form 140, version 1.2 of 22 July 2026", url: "https://tinpan.proteantech.in/downloads/e-tds/Form%20Number%20140%20-%2026Q%20-%20Q1%20to%20Q4_22072026.xlsx", read: "2026-12-28", how: "official" },
  file138: { title: "Protean, file format of Form 138, quarters 1 to 3, version 1.2 of 22 July 2026", url: "https://tinpan.proteantech.in/downloads/e-tds/Form%20Number%20138-24Q%20-%20Q1%20to%20Q3_22072026.xlsx", read: "2026-12-28", how: "official" },
  file143: { title: "Protean, file format of Form 143, version 1.2 of 22 July 2026", url: "https://tinpan.proteantech.in/downloads/e-tds/Form%20Number%20143-27EQ%20-%20Q1%20to%20Q4_22072026.xlsx", read: "2026-12-28", how: "official" },
  gst: { title: "Circular 23/2017: GST shown separately is left out (private reprint; used for 2026-27 by three more)", url: "https://abcaus.in/income-tax/no-tds-deduction-on-gst-component-when-indicated-separately.html", read: "2026-12-28", how: "two" },
} satisfies Record<string, LawSource>;
/** Payments up to 31 March 2026 stand under the old Act, with old codes, challans and forms: the app does not work them out. */
export const TDS_FROM = "2026-04-01";

/** `own`: the payee is an individual or HUF. */
export type TdsKind = Say & {
  key: string; /** section and serial number in the Act of 2025 */ at: string; /** its name in the old Act, which people still use */ old: string;
  bp: { own: number; other: number }; /** the payee gave no PAN */ noPan: number;
  limit: { /** one payment */ one?: number; /** a month */ month?: number; /** the tax year */ year?: number };
  /** only the part above the limit is taxed */ excess?: true; /** code in the quarterly statement; none = Form 141 */ code?: { own: string; other: string };
  form: "140" | "141"; /** GST shown separately on the bill is left out */ gst?: true; /** only on the page of a company */ co?: true;
};
const L = 100_000_00;   // one lakh rupees in paise
const same = (n: number) => ({ own: n, other: n }), code = (c: string) => ({ own: c, other: c });
export const TDS_KINDS: TdsKind[] = [
  { key: "contract", en: "Contract work: labour, repair, job work, catering, advertising", hi: "ठेके का काम: मज़दूरी, repair, job work, catering, प्रचार", at: "393(1), 6(i)", old: "194C", bp: { own: 100, other: 200 }, noPan: 2000, limit: { one: 30_000_00, year: L }, code: { own: "1023", other: "1024" }, form: "140", gst: true },
  { key: "transport", en: "Goods transport by road", hi: "सड़क से माल ढुलाई", at: "393(1), 6(i)", old: "194C", bp: { own: 100, other: 200 }, noPan: 2000, limit: { one: 30_000_00, year: L }, code: { own: "1023", other: "1024" }, form: "140", gst: true },
  { key: "fees", en: "Professional fees: CA, lawyer, doctor, engineer, designer", hi: "Professional fees: CA, वकील, डॉक्टर, engineer, designer", at: "393(1), 6(iii)(b)", old: "194J", bp: same(1000), noPan: 2000, limit: { year: 50_000_00 }, code: code("1027"), form: "140", gst: true },
  { key: "technical", en: "Technical services, call centre", hi: "Technical service, call centre", at: "393(1), 6(iii)(a)", old: "194J", bp: same(200), noPan: 2000, limit: { year: 50_000_00 }, code: code("1026"), form: "140", gst: true },
  { key: "royalty", en: "Royalty: brand, software, know-how", hi: "Royalty: brand, software, know-how", at: "393(1), 6(iii)(b)", old: "194J", bp: same(1000), noPan: 2000, limit: { year: 50_000_00 }, code: code("1027"), form: "140", gst: true },
  { key: "director", en: "Director's fee that is not salary", hi: "Director की fee (जो salary नहीं है)", at: "393(1), 6(iii)(b)", old: "194J", bp: same(1000), noPan: 2000, limit: {}, code: code("1028"), form: "140", gst: true, co: true },
  { key: "rent", en: "Rent of a shop, office, godown, land, furniture", hi: "किराया: दुकान, office, godown, ज़मीन, furniture", at: "393(1), 2(ii)(b)", old: "194-I", bp: same(1000), noPan: 2000, limit: { month: 50_000_00 }, code: code("1009"), form: "140", gst: true },
  { key: "machine", en: "Rent of a machine or equipment", hi: "किराया: मशीन, सामान", at: "393(1), 2(ii)(a)", old: "194-I", bp: same(200), noPan: 2000, limit: { month: 50_000_00 }, code: code("1008"), form: "140", gst: true },
  { key: "commission", en: "Commission or brokerage", hi: "Commission, दलाली", at: "393(1), 1(ii)", old: "194H", bp: same(200), noPan: 2000, limit: { year: 20_000_00 }, code: code("1006"), form: "140", gst: true },
  { key: "interest", en: "Interest on a loan that is not from a bank", hi: "ब्याज: loan जो bank का नहीं है", at: "393(1), 5(iii)", old: "194A", bp: same(1000), noPan: 2000, limit: { year: 10_000_00 }, code: code("1022"), form: "140" },
  { key: "partner", en: "Partner's salary, commission or interest", hi: "Partner की salary, commission या ब्याज", at: "393(3), 7", old: "194T", bp: same(1000), noPan: 2000, limit: { year: 20_000_00 }, code: code("1067"), form: "140" },
  { key: "goods", en: "Goods bought", hi: "माल की ख़रीद", at: "393(1), 8(ii)", old: "194Q", bp: same(10), noPan: 500, limit: { year: 50 * L }, excess: true, code: code("1031"), form: "140", gst: true },
  { key: "gift", en: "Gift, trip or free goods to a dealer", hi: "Dealer को तोहफ़ा, trip या मुफ़्त माल", at: "393(1), 8(iv)", old: "194R", bp: same(1000), noPan: 2000, limit: { year: 20_000_00 }, code: code("1033"), form: "140" },
  { key: "dividend", en: "Dividend", hi: "Dividend", at: "393(1), 7", old: "194", bp: same(1000), noPan: 2000, limit: {}, code: code("1029"), form: "140", co: true },
  // Form 141, challan and statement in one, without a TAN: what one owner or an HUF below the turnover limit still has to do.
  { key: "rent141", en: "Rent of a shop, office or house over ₹50,000 a month", hi: "किराया: ₹50,000 महीने से ज़्यादा", at: "393(1), 2(i)", old: "194-IB", bp: same(200), noPan: 2000, limit: { month: 50_000_00 }, form: "141", gst: true },
  { key: "work141", en: "Contract work, fees or commission over ₹50 lakh in the year", hi: "ठेका, fees या commission: साल में ₹50 लाख से ज़्यादा", at: "393(1), 6(ii)", old: "194M", bp: same(200), noPan: 2000, limit: { year: 50 * L }, form: "141", gst: true },
  { key: "property", en: "Land or building bought for ₹50 lakh or more", hi: "ज़मीन या building: ₹50 लाख या ज़्यादा की ख़रीद", at: "393(1), 3(i)", old: "194-IA", bp: same(100), noPan: 2000, limit: { one: 50 * L }, form: "141" },
];
/** Property is taxed at the limit itself, everything else only above it. */
export const TDS_FROM_LIMIT = ["property"];
/** Turnover of the year before: above it one owner or an HUF deducts like a firm; and who deducts on goods. */
export const TDS_TURNOVER = { business: 100 * L, profession: 50 * L, goods: 1000 * L };
/** Every salary of a private employer. */
export const SALARY_CODE = "1002";

/** Tax the seller collects from the buyer. `over`: only a sale above it. The base stands as the owner types it: whether GST is a part
 *  of it could not be confirmed. */
export type TcsKind = Say & { key: string; at: string; bp: number; noPan: number; over?: number; code: string };
const tcs = (key: string, codeNo: string, at: string, en: string, hi: string, bp = 200, over?: number): TcsKind => ({ key, code: codeNo, at: `394(1), ${at}`, en, hi, bp, noPan: 500, ...(over ? { over } : {}) });
export const TCS_KINDS: TcsKind[] = [
  tcs("scrap", "1073", "4", "Scrap", "Scrap (कबाड़)"), tcs("vehicle", "1075", "6(a)", "Motor vehicle over ₹10 lakh", "गाड़ी, ₹10 लाख से ज़्यादा की", 100, 10 * L),
  tcs("watch", "1076", "6(b)", "Wrist watch over ₹10 lakh", "घड़ी, ₹10 लाख से ज़्यादा की", 100, 10 * L), tcs("art", "1077", "6(b)", "Art piece over ₹10 lakh", "Art piece, ₹10 लाख से ज़्यादा का", 100, 10 * L), tcs("collect", "1078", "6(b)", "Collectible over ₹10 lakh", "Collectible, ₹10 लाख से ज़्यादा का", 100, 10 * L),
  tcs("boat", "1079", "6(b)", "Yacht, boat, helicopter over ₹10 lakh", "Yacht, नाव, helicopter, ₹10 लाख से ज़्यादा", 100, 10 * L), tcs("glasses", "1080", "6(b)", "Sunglasses over ₹10 lakh", "Sunglasses, ₹10 लाख से ज़्यादा के", 100, 10 * L), tcs("bag", "1081", "6(b)", "Bag over ₹10 lakh", "Bag, ₹10 लाख से ज़्यादा का", 100, 10 * L),
  tcs("shoes", "1082", "6(b)", "Shoes over ₹10 lakh", "जूते, ₹10 लाख से ज़्यादा के", 100, 10 * L), tcs("sports", "1083", "6(b)", "Sportswear and equipment over ₹10 lakh", "Sports का सामान, ₹10 लाख से ज़्यादा का", 100, 10 * L), tcs("theatre", "1084", "6(b)", "Home theatre over ₹10 lakh", "Home theatre, ₹10 लाख से ज़्यादा का", 100, 10 * L),
  tcs("horse", "1085", "6(b)", "Race or polo horse over ₹10 lakh", "Race या polo का घोड़ा, ₹10 लाख से ज़्यादा का", 100, 10 * L),
  tcs("liquor", "1068", "1", "Liquor", "शराब"), tcs("tendu", "1069", "2", "Tendu leaves", "तेंदू पत्ता"), tcs("timber", "1071", "3", "Timber", "लकड़ी (timber)"), tcs("coal", "1074", "5", "Coal, lignite, iron ore", "कोयला, lignite, iron ore"),
  tcs("tour", "1088", "8", "Overseas tour package up to ₹10 lakh", "विदेश का tour package, ₹10 लाख तक"), tcs("tour2", "1089", "8", "Overseas tour package over ₹10 lakh", "विदेश का tour package, ₹10 लाख से ज़्यादा"), tcs("parking", "1090", "9", "Lease of a parking lot", "Parking का ठेका"), tcs("mine", "1092", "9", "Lease of a mine or quarry", "खदान का ठेका"),
];
/** No PAN: twice the rate or 5 %, whichever is more, but never above 20 %. */
export const tcsNoPan = (bp: number) => Math.min(2000, Math.max(500, 2 * bp));

/** When it is to be done. Month and day; `next` = in the year after the tax year began. */
export const TDS_DATES = {
  /** tax of a month: by this day of the next month; of March by 30 April */ pay: 7, march: "04-30",
  /** Form 141: so many days after the end of the month of deduction */ days141: 30,
  /** the quarterly statements 138, 140, 143 and 144 */ statement: ["07-31", "10-31", "01-31", "05-31"],
  /** the certificates 131 (TDS) and 133 (TCS); 130 (salary) once a year with the last */ certificate: ["08-15", "11-15", "02-15", "06-15"],
};
/** Per month or part of one, in basis points: tax not deducted in time, and tax deducted but not paid in. */
export const TDS_INTEREST = { late: 100, unpaid: 150, /** the tax is first cut down to whole hundreds of rupees */ step: 100_00 };
/** Payments for which a person may declare "my tax is nil" (Form 121): the codes with flag B in the file format of Form 140. */
export const TDS_121 = ["1004", "1005", "1008", "1009", "1013", "1019", "1020", "1021", "1022", "1029", "1030"];
/** A statement after its day: so much for each day, never more than the tax in it. */
export const TDS_FEE = 200_00;

/** What the owner's CA has to look at before relying on it: two sources only, or a reading of the law's text. */
export const TDS_CHECK: Say[] = [
  { en: "GST that stands separately on the bill is left out before the tax is worked out (Circular 23/2017 of the old Act; two sources use it for 2026-27).", hi: "Bill पर अलग लिखा GST छोड़कर TDS निकाला है (पुराने क़ानून का Circular 23/2017; 2026-27 के लिए दो जगह यही लिखा मिला)।" },
  { en: "When the year's total passes the limit, the earlier payments of the year are taxed too: read from the words \"on the entire amount\".", hi: "साल का जोड़ सीमा पार करे तो उस साल के पहले वाले भुगतान पर भी TDS गिना है: क़ानून के शब्द \"on the entire amount\" को ऐसे पढ़ा है।" },
  { en: "The limit of ₹50,000 is counted for professional and for technical fees separately (two sources).", hi: "₹50,000 की सीमा professional और technical fees के लिए अलग-अलग गिनी है (दो जगह से)।" },
  { en: "Advertising is counted as contract work (1 % or 2 %); the law names it among professional work too (10 %).", hi: "प्रचार को ठेके का काम माना है (1% या 2%); क़ानून में वह professional काम में भी लिखा है (10%)।" },
  { en: "Interest for a late payment counts every calendar month that was touched (two sources).", hi: "देर के ब्याज में हर वह महीना गिना है जो छुआ गया (दो जगह से)।" },
  { en: "Interest that goes to a finance company (NBFC) is not watched here: by the words of the law tax may apply to it.", hi: "Finance company (NBFC) को दिए ब्याज पर यहाँ नज़र नहीं है: क़ानून के शब्दों से उस पर TDS लग सकता है।" },
  { en: "A rent paid for several months at once is looked at as the rent of one month; mark it as \"No TDS\" if each month is below the limit.", hi: "कई महीनों का किराया एक साथ दिया हो तो उसे एक महीने का माना है; हर महीना सीमा से कम हो तो \"TDS नहीं\" चुनें।" },
  { en: "A payment that became taxable only when the year's total passed the limit stands in the statement on the day the limit was passed.", hi: "जिस भुगतान पर TDS तब लगा जब साल का जोड़ सीमा पार हुआ, वह statement में उसी दिन पर रखा है जिस दिन सीमा पार हुई।" },
  { en: "Goods sent back are not taken off the amount on which TDS on goods is worked out.", hi: "माल की ख़रीद के TDS में लौटाया हुआ माल घटाया नहीं गया है।" },
  { en: "TDS on a salary is worked out with the new tax regime and the standard deduction only; for the old regime your CA says the amount.", hi: "Salary का TDS नए tax regime और standard deduction से निकाला है; पुराने regime के लिए रकम CA बताएँगे।" },
];

/* ---------------- the file for the department's checking program ---------------- */

/** Letters of the payer in the file: one owner and HUF, firm and LLP, company. For an LLP the list has no letter of its own. */
export const FILE_PAYER: Record<string, string> = { prop: "Q", huf: "Q", firm: "F", llp: "F", company: "K" };
/** States in the file have numbers of their own; the second one is the GST number of the state. */
export const FILE_STATES: { no: string; gst: string; name: string }[] = ([["01", "35", "Andaman and Nicobar"], ["02", "37", "Andhra Pradesh"], ["03", "12", "Arunachal Pradesh"], ["04", "18", "Assam"], ["05", "10", "Bihar"], ["06", "04", "Chandigarh"], ["07", "26", "Dadra & Nagar Haveli and Daman & Diu"], ["09", "07", "Delhi"], ["10", "30", "Goa"], ["11", "24", "Gujarat"], ["12", "06", "Haryana"], ["13", "02", "Himachal Pradesh"], ["14", "01", "Jammu & Kashmir"], ["15", "29", "Karnataka"], ["16", "32", "Kerala"], ["17", "31", "Lakshadweep"], ["18", "23", "Madhya Pradesh"], ["19", "27", "Maharashtra"], ["20", "14", "Manipur"], ["21", "17", "Meghalaya"], ["22", "15", "Mizoram"], ["23", "13", "Nagaland"], ["24", "21", "Odisha"], ["25", "34", "Puducherry"], ["26", "03", "Punjab"], ["27", "08", "Rajasthan"], ["28", "11", "Sikkim"], ["29", "33", "Tamil Nadu"], ["30", "16", "Tripura"], ["31", "09", "Uttar Pradesh"], ["32", "19", "West Bengal"], ["33", "22", "Chhattisgarh"], ["34", "05", "Uttarakhand"], ["35", "20", "Jharkhand"], ["36", "36", "Telangana"], ["37", "38", "Ladakh"]] as const).map(([no, gst, name]) => ({ no, gst, name }));

/* ---------------- income tax ---------------- */
// Financial year 2025-26 (old Act) and tax year 2026-27 (new Act) have the same slabs, rebate, surcharge and cess. Amounts in paise.
export const TAX_LAW = {
  finance: { title: "Finance Act, 2026 (4 of 2026), section 2 and First Schedule: rates, surcharge, cess", url: "https://egazette.gov.in/WriteReadData/2026/271439.pdf", read: "2026-12-28", how: "official" },
  act: { title: "Income-tax Act, 2025 (30 of 2025), sections 19, 156, 199 to 202, 516", url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf", read: "2026-12-28", how: "official" },
} satisfies Record<string, LawSource>;
/** Up to this income (null = no end) this rate. "new" is the law's own choice for everybody who does not say otherwise. */
export type Slab = [upTo: number | null, bp: number];
export const SLABS: Record<"new" | "old" | "old60" | "old80", Slab[]> = {
  new: [[4 * L, 0], [8 * L, 500], [12 * L, 1000], [16 * L, 1500], [20 * L, 2000], [24 * L, 2500], [null, 3000]],
  old: [[2.5 * L, 0], [5 * L, 500], [10 * L, 2000], [null, 3000]], old60: [[3 * L, 0], [5 * L, 500], [10 * L, 2000], [null, 3000]], old80: [[5 * L, 0], [10 * L, 2000], [null, 3000]],
};
/** A firm and an LLP; a company by its turnover of the base year; a company that chose section 200 (old 115BAA) or 201 (115BAB). */
export const FLAT = { firm: 3000, co25: 2500, co30: 3000, co22: 2200, co15: 1500 };
/** Of a resident person (not an HUF): no tax up to this income. In the new regime the tax just above it is never more than the income above it. */
export const REBATE = { new: { upTo: 12 * L, most: 60_000_00, relief: true }, old: { upTo: 5 * L, most: 12_500_00, relief: false } };
/** Surcharge on the tax, by income; with relief at every step. The 10 % of sections 200 and 201 is on every income. */
export const SURCHARGE: Record<"new" | "old" | "firm" | "company" | "flat10", Slab[]> = {
  new: [[50 * L, 0], [100 * L, 1000], [200 * L, 1500], [null, 2500]], old: [[50 * L, 0], [100 * L, 1000], [200 * L, 1500], [500 * L, 2500], [null, 3700]],
  firm: [[100 * L, 0], [null, 1200]], company: [[100 * L, 0], [1000 * L, 700], [null, 1200]], flat10: [[null, 1000]],
};
export const CESS = 400;
/** Taken off every salary. */
export const STANDARD_OFF = { new: 75_000_00, old: 50_000_00 };

/* ---------------- the year for the income tax: computation, advance tax, audit, returns ---------------- */
// Two Acts. The financial year 2025-26 (assessment year 2026-27) stands under the Act of 1961, every year from 1 April 2026 under the Act
// of 2025. The amounts, percentages and limits below are the same in both; where a rule or a number of a section differs, both stand here.
export const YEAR_LAW = {
  act: { title: "Income-tax Act, 2025 (30 of 2025), sections 29 to 41, 58, 62, 63, 74, 112, 121, 185 to 188, 206, 263, 403 to 428", url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf", read: "2026-12-28", how: "official" },
  finance: { title: "Finance Act, 2026 (4 of 2026): dates of the returns, MAT, the fee for a late audit report", url: "https://egazette.gov.in/WriteReadData/2026/271439.pdf", read: "2026-12-28", how: "official" },
  rules: { title: "Income-tax Rules, 2026: rules 25, 26, 46 to 48, 269, Form 26, Appendix I", url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/En-Notified-IT-Rules-2026-20-03-2026.pdf", read: "2026-12-28", how: "official" },
  circular: { title: "CBDT Circular 07/2026 of 28 September 2026: later dates for accounts that must be audited", url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-09/Circular-7-2026.pdf", read: "2026-12-28", how: "official" },
  itr4: { title: "Form ITR-4 for the assessment year 2026-27 (Notification 45/2026)", url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-04/Notification%20No.45_2026.pdf", read: "2026-12-28", how: "official" },
  itr3: { title: "Form ITR-3 for the assessment year 2026-27 (Notification 47/2026)", url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-04/Notification_No_47_2026.pdf", read: "2026-12-28", how: "official" },
  itr5: { title: "Form ITR-5 for the assessment year 2026-27 (Notification 48/2026)", url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-04/Notification%20No.48_2026.pdf", read: "2026-12-28", how: "official" },
  itr6: { title: "Form ITR-6 for the assessment year 2026-27 (Notification 49/2026)", url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-04/Notification%20No.49_2026.pdf", read: "2026-12-28", how: "official" },
  business: { title: "ICAI, study material for the assessment year 2026-27: business income under the Act of 1961", url: "https://resource.cdn.icai.org/88213bos-aps2299-m1-ch3.pdf", read: "2026-12-28", how: "official" },
  businessNew: { title: "ICAI, study material for the tax year 2026-27: business income under the Act of 2025", url: "https://resource.cdn.icai.org/93398bos-aps5909-ch3u3.pdf", read: "2026-12-28", how: "official" },
  advance: { title: "ICAI, study material: advance tax and interest", url: "https://resource.cdn.icai.org/88894bos-aps2299-m3-ch13.pdf", read: "2026-12-28", how: "official" },
  audit: { title: "ICAI, study material: tax audit and the clauses of Form 3CD", url: "https://resource.cdn.icai.org/88902bos-aps2299-m3-ch20.pdf", read: "2026-12-28", how: "official" },
} satisfies Record<string, LawSource>;
/** The first year under the Act of 2025. */
export const NEW_ACT = 2026;
/** The first year whose income tax is worked out here: the rates of the years before it are not in this file. */
export const TAX_FROM = 2025;
/** Where a rule stands: [Act of 1961, Act of 2025]. */
export const SEC = {
  wear: ["32", "33"], cashCost: ["43(1)", "39(2)"], cash: ["40A(3)", "36(4)"], dues: ["43B", "37"], msme: ["43B(h)", "37(2)(g)"], notds: ["40(a)(ia)", "35(b)(i)"], partner: ["40(b)", "35(e)"], pf: ["36(1)(va)", "29(1)(e)"], fines: ["37(1)", "34"],
  sold: ["50", "74"], loss: ["72", "112"], oldWear: ["32(2)", "33(11)"], presume: ["44AD", "58(2) Sl. 1"], prof: ["44ADA", "58(2) Sl. 3"], audit: ["44AB", "63"], loan: ["269SS", "185"], repaid: ["269T", "188"], receipt: ["269ST", "186"],
  advance: ["208", "404"], late: ["234A", "423"], less: ["234B", "424"], part: ["234C", "425"], fee: ["234F", "428(a)"], mat: ["115JB", "206(1)"],
} as const satisfies Record<string, readonly [string, string]>;
export const secOf = (k: keyof typeof SEC, y: number): string => SEC[k][y >= NEW_ACT ? 1 : 0];

/** Last days for the income of the financial year `y`. */
export type ReturnDates = { /** a person without any business */ none: string; /** business, no audit */ plain: string; /** a company, and accounts that must be audited */ audit: string; /** the audit report */ report: string; belated: string; revised: string; /** a circular gave a later day than the Act */ moved: boolean };
export function returnDates(y: number): ReturnDates {
  const usual = { none: `${y + 1}-07-31`, plain: `${y + 1}-08-31`, audit: `${y + 1}-10-31`, report: `${y + 1}-09-30`, belated: `${y + 1}-12-31`, revised: `${y + 2}-03-31`, moved: false };
  return y === 2025 ? { ...usual, audit: "2026-11-21", report: "2026-10-21", moved: true } : usual;
}
/** Advance tax: [month and day, so much of the year's tax by then, no interest when so much was there]. From this tax on, after TDS. */
export const ADVANCE = { from: 10_000_00, steps: [["06-15", 1500, 1200], ["09-15", 4500, 3600], ["12-15", 7500, 7500], ["03-15", 10_000, 10_000]] as [string, number, number][], /** interest of a month or a part of it */ month: 100, /** months for a short instalment: the last one counts for one */ short: [3, 3, 3, 1], /** below this part of the tax there is interest from 1 April on */ enough: 9000, step: 100_00 };
/** Fee for a return after its last day. */
export const LATE_RETURN = { most: 5000_00, small: 1000_00, upTo: 5 * L };
/** A person whose income is below the free amount must give a return all the same with more sales, or more receipts of a profession, than this,
 *  or with so much TDS and TCS (rule 163, old 12AB). The other reasons of the rule are not in the books: large deposits, a trip abroad, electricity. */
export const MUST_FILE = { sales: 60 * L, profession: 10 * L, cut: 25_000_00, cut60: 50_000_00 };
/** Presumptive income: turnover up to `limit`, or up to `more` when cash is at most `cashBp` of it. */
export const PRESUME = { business: { limit: 200 * L, more: 300 * L, cashBp: 500, bank: 600, rest: 800 }, profession: { limit: 50 * L, more: 75 * L, cashBp: 500, bp: 5000 }, /** ITR-4 only up to this total income */ income: 50 * L };
/** Tax audit: turnover above this; above `lowCash` only when cash is at most `cashBp` of all that came in and of all that went out. */
export const TAX_AUDIT = { business: 100 * L, lowCash: 1000 * L, cashBp: 500, profession: 50 * L };
/** Cash: an expense of MORE than this to one person in one day, for a goods vehicle MORE than `carriage` (section 36(6), old proviso to
 *  40A(3A)); a loan of this or MORE; money of this or MORE from one person. */
export const CASH_LIMITS = { expense: 10_000_00, carriage: 35_000_00, loan: 20_000_00, receipt: 2 * L };
/** What a firm may take off for its working partners: interest, and pay by the book profit. */
export const PARTNER_LIMITS = { interest: 1200, first: 6 * L, least: 3 * L, firstBp: 9000, restBp: 6000 };
/** So much of an expense is not allowed when its TDS was not kept back or not paid in. */
export const NO_TDS_BP = 3000;
/** Days to pay a micro or small enterprise: without a written agreement, and at most with one. */
export const MSME_DAYS = { none: 15, most: 45 };
/** PF and ESI of a month are to be paid in by this day of the next month. */
export const PF_DAY = 15;
/** A business loss can be taken off for so many years. */
export const LOSS_YEARS = 8;
/** Minimum alternate tax of a company on its book profit; not in the 22 % and 15 % regimes. */
export const matBp = (y: number) => (y >= NEW_ACT ? 1400 : 1500);
/** The year whose turnover decides whether a company pays 25 %, and up to how much. */
export const COMPANY_25 = { upTo: 40_000 * L, base: (y: number) => y - 2 };
/** Old regime: so much of a loss from a let or mortgaged house comes off other income; in the new regime nothing. */
export const HOUSE_LOSS = 2 * L;
/** An LLP has its accounts audited under its own Act when one of these is passed (Rule 24 of the LLP Rules, 2009, as the ICAI's guidance note quotes it). */
export const LLP_AUDIT = { sales: 40 * L, contribution: 25 * L };

/* ---------------- the data sheet of the tax audit ---------------- */

/** The clauses of the tax audit: `no` = [Form 3CD, for years until 2025-26; Form 26, from 2026-27 on], both from the official texts (YEAR_LAW
 *  audit and rules). Which old clause belongs to which new one is set beside each other by content; there is no official table of it.
 *  `ca`: the books do not know it, the CA or the owner has to say it. `only`: for a firm, an LLP or a company. */
export type AuditClause = { k: string; no: readonly [string, string]; en: string; hi: string; ca?: true; only?: "firm" | "company" };
export const AUDIT_CLAUSES: readonly AuditClause[] = [
  { k: "numbers", no: ["4", "52(a)"], en: "GST and other registration numbers", hi: "GST और बाक़ी registration नंबर" },
  { k: "need", no: ["8", "9"], en: "The rule under which the accounts are audited", hi: "किस नियम से audit हो रहा है" },
  { k: "regime", no: ["8a", "10"], en: "Special tax regime chosen", hi: "कौन सी tax व्यवस्था चुनी है" },
  { k: "partners", no: ["9", "11"], en: "Partners and their shares of the profit", hi: "Partners और मुनाफ़े में उनका हिस्सा", only: "firm" },
  { k: "business", no: ["10", "12"], en: "Kind of business with its code, and any change of it", hi: "कारोबार क्या है, उसका code, और बदला हो तो क्या", ca: true },
  { k: "ratios", no: ["40", "12"], en: "Turnover and ratios beside last year", hi: "बिक्री और ratio, पिछले साल के साथ" },
  { k: "books", no: ["11", "13, 14"], en: "Books that are kept, where and with which software", hi: "कौन सी किताबें, कहाँ और किस software में" },
  { k: "method", no: ["13", "15"], en: "Method of accounting", hi: "हिसाब रखने का तरीक़ा" },
  { k: "stock", no: ["14", "16"], en: "How the goods at the end of the year are valued", hi: "साल के आख़िर के माल की क़ीमत कैसे लगाई" },
  { k: "icds", no: ["13", "17, 18"], en: "Adjustments by the income computation standards (ICDS)", hi: "ICDS के हिसाब से बदलाव", ca: true },
  { k: "fixed", no: ["12", "19"], en: "Profits in the accounts that are taxed at a fixed rate", hi: "हिसाब में वह मुनाफ़ा जिस पर तय दर से tax है", ca: true },
  { k: "extra", no: ["16", "20, 21"], en: "Income that is not in the profit and loss account", hi: "कमाई जो profit and loss में नहीं आई", ca: true },
  { k: "turned", no: ["15", "22"], en: "A machine or building turned into goods for sale", hi: "मशीन या building जो बेचने के माल में बदली", ca: true },
  { k: "land", no: ["17", "23"], en: "Land or a building sold below its stamp duty value", hi: "ज़मीन या building जो stamp value से कम में बेची", ca: true },
  { k: "wear", no: ["18", "36"], en: "Depreciation, block by block", hi: "घिसावट, block के हिसाब से" },
  { k: "special", no: ["19", "34"], en: "Special deductions (new workers, preliminary expenses and others)", hi: "ख़ास छूटें (नए staff, शुरुआती ख़र्चे वग़ैरह)", ca: true },
  { k: "provisions", no: ["20(a), 21(e) to (i)", "27(a)"], en: "Bonus paid as profit, gratuity, contingent liabilities", hi: "मुनाफ़े की जगह दिया bonus, gratuity, जो देना पक्का नहीं", ca: true },
  { k: "pf", no: ["20(b)", "27(b)"], en: "The workers' part of PF and ESI, month by month", hi: "Staff के हिस्से का PF और ESI, महीने के हिसाब से" },
  { k: "personal", no: ["21(a)", "27(c)"], en: "Capital and personal expenses, clubs, political advertising, CSR", hi: "पूँजी के और निजी ख़र्चे, club, राजनीतिक प्रचार, CSR", ca: true },
  { k: "fines", no: ["21(a)", "28"], en: "Late fees, penalties and fines", hi: "Late fee, penalty और जुर्माना" },
  { k: "notds", no: ["21(b)", "51"], en: "Expenses without TDS", hi: "बिना TDS वाले ख़र्चे" },
  { k: "pay", no: ["21(c)", "27(d)"], en: "Interest and salary to partners above the limit", hi: "Partners का ब्याज और तनख़्वाह जो limit से ऊपर है", only: "firm" },
  { k: "cash", no: ["21(d)", "30, 31"], en: "Expenses paid in cash, more than ₹10,000 to one person in a day", hi: "नक़द में दिए ख़र्चे, एक दिन में एक को ₹10,000 से ज़्यादा" },
  { k: "exempt", no: ["21(h)", "26"], en: "Expenses for income that is free of tax", hi: "Tax से मुक्त कमाई पर हुआ ख़र्च", ca: true },
  { k: "small", no: ["22", "33"], en: "Micro and small suppliers", hi: "Micro और small सप्लायर" },
  { k: "relatives", no: ["23", "29"], en: "Payments to relatives and connected persons", hi: "रिश्तेदारों और जुड़े लोगों को दिया पैसा", ca: true },
  { k: "credit", no: ["27(a)", "–"], en: "GST credit: at the start, received, used, left", hi: "GST credit: शुरू में, मिला, इस्तेमाल हुआ, बचा" },
  { k: "dues", no: ["26", "32"], en: "PF, ESI, GST, TDS and TCS that stood unpaid on 31 March", hi: "PF, ESI, GST, TDS और TCS जो 31 मार्च को बाक़ी थे" },
  { k: "earlier", no: ["27(b)", "35"], en: "Income or expenses of an earlier year", hi: "पहले के साल की कमाई या ख़र्चा" },
  { k: "gifts", no: ["29A, 29B", "44"], en: "Money or things received without a price", hi: "बिना क़ीमत दिए मिला पैसा या चीज़", ca: true },
  { k: "hundi", no: ["30", "24, 25"], en: "Loans on hundi", hi: "Hundi पर लिया उधार", ca: true },
  { k: "abroad", no: ["30A to 30C, 43", "40 to 43"], en: "Dealings with companies of the group abroad", hi: "विदेश की जुड़ी company से लेन-देन", ca: true },
  { k: "loans", no: ["31(a) to (e)", "45(a), (d)"], en: "Loans and deposits taken and paid back", hi: "लिए और लौटाए loan और deposit" },
  { k: "receipts", no: ["31(ba) to (bd)", "45(b), (c)"], en: "₹2,00,000 or more received in cash", hi: "नक़द में मिले ₹2,00,000 या ज़्यादा" },
  { k: "losses", no: ["32", "37"], en: "Losses and depreciation of earlier years", hi: "पिछले सालों का नुक़सान और घिसावट" },
  { k: "deductions", no: ["33", "38"], en: "Deductions such as 80C and 80G", hi: "80C, 80G जैसी छूट", ca: true },
  { k: "tds", no: ["34", "49, 50"], en: "TDS and TCS: numbers, amounts, statements, interest", hi: "TDS और TCS: नंबर, रक़म, statement, ब्याज" },
  { k: "goods", no: ["35", "53"], en: "Quantities of the goods", hi: "माल की गिनती" },
  { k: "dividend", no: ["36A", "48"], en: "Loans to a shareholder that count as dividend", hi: "Shareholder को दिया loan जो dividend माना जाता है", ca: true, only: "company" },
  { k: "mat", no: ["–", "39"], en: "Credit for minimum tax (MAT)", hi: "MAT का credit", ca: true, only: "company" },
  { k: "shares", no: ["–", "47"], en: "Shares that are not quoted", hi: "Share जो बाज़ार में नहीं बिकते", ca: true, only: "company" },
  { k: "audits", no: ["37 to 39", "12"], en: "Cost audit and other audits", hi: "Cost audit और दूसरे audit", ca: true },
  { k: "demand", no: ["41", "–"], en: "Demands and refunds under other tax laws", hi: "दूसरे tax क़ानूनों की माँग या refund", ca: true },
  { k: "forms", no: ["42", "46"], en: "Statements for large cash dealings and buyers without PAN", hi: "बड़े नक़द लेन-देन और बिना PAN वाले ग्राहकों के statement", ca: true },
  { k: "split", no: ["44", "52(b)"], en: "Expenses split by the supplier's GST registration", hi: "ख़र्चे, सप्लायर के GST registration के हिसाब से" },
];

/* ---------------- items of the return forms ---------------- */

export type ItrForm = "ITR-3" | "ITR-4" | "ITR-5" | "ITR-6";
/** Trading account and profit and loss: the number of an item in [ITR-3, ITR-5, ITR-6] of the assessment year 2026-27 (YEAR_LAW itr3, itr5,
 *  itr6). Which account of the books goes to which item is this app's reading (lib/books-itr.ts), for the CA to check once. */
export const ITR_PL = {
  goods: { no: ["4A(i)", "4A(i)", "4A(i)"], en: "Sale of goods, without GST", hi: "माल की बिक्री, बिना GST" }, services: { no: ["4A(ii)", "4A(ii)", "4A(ii)"], en: "Sale of services", hi: "Service की बिक्री" }, operating: { no: ["4A(iii)", "4A(iii)", "4A(iii)"], en: "Other operating income", hi: "कारोबार की दूसरी कमाई" },
  close: { no: ["5", "5", "5"], en: "Closing stock", hi: "आख़िर का माल" }, open: { no: ["7", "7", "7"], en: "Opening stock", hi: "शुरू का माल" }, purchases: { no: ["8", "8", "8"], en: "Purchases, less what went back", hi: "ख़रीद, लौटाया हुआ घटाकर" },
  inward: { no: ["9(i)", "9(i)", "9(i)"], en: "Carriage inward", hi: "ख़रीद का भाड़ा" }, direct: { no: ["9(iii)", "9(iii)", "9(iii)"], en: "Other direct expenses", hi: "दूसरे सीधे ख़र्चे" }, taxes: { no: ["10", "10", "10"], en: "GST on purchases that does not come back", hi: "ख़रीद का GST जो वापस नहीं मिलता" }, gross: { no: ["12", "12", "12"], en: "Gross profit", hi: "Gross profit" },
  commissionIn: { no: ["14(ii)", "14(ii)", "14(ii)"], en: "Commission received", hi: "मिला हुआ commission" }, interestIn: { no: ["14(iv)", "14(iv)", "14(iv)"], en: "Interest received", hi: "मिला हुआ ब्याज" }, assetGain: { no: ["14(v)", "14(v)", "14(v)"], en: "Profit on fixed assets sold", hi: "बेची गई मशीन, गाड़ी का फ़ायदा" }, otherIn: { no: ["14(xi)", "14(xi)", "14(xi)"], en: "Any other income", hi: "कोई और कमाई" }, credits: { no: ["15", "15", "15"], en: "Total of gross profit and other income", hi: "Gross profit और दूसरी कमाई का जोड़" },
  outward: { no: ["16", "16", "16"], en: "Freight outward", hi: "भेजने का भाड़ा" }, power: { no: ["18", "18", "18"], en: "Power and fuel", hi: "बिजली और fuel" }, rents: { no: ["19", "19", "19"], en: "Rents", hi: "किराया" }, repairs: { no: ["20, 21", "20, 21", "20, 21"], en: "Repairs: building in 20, machinery in 21", hi: "मरम्मत: building की 20 में, मशीन की 21 में" },
  wages: { no: ["22(i)", "22(i)", "22(i)"], en: "Salaries and wages", hi: "तनख़्वाह और मज़दूरी" }, pf: { no: ["22(vii)", "22(vii)", "22(vii)"], en: "Contribution to provident fund", hi: "PF में दुकान का हिस्सा" }, staff: { no: ["22(x)", "22(x)", "22(x)"], en: "Other benefits to employees", hi: "Staff को दूसरे फ़ायदे" }, insurance: { no: ["23(iv)", "23(iv)", "23(iv)"], en: "Other insurance (factory, shop, car)", hi: "बीमा (दुकान, गाड़ी वग़ैरह)" }, welfare: { no: ["24", "24", "24"], en: "Staff welfare", hi: "चाय-नाश्ता, staff का ख़र्च" },
  ads: { no: ["29", "29", "29"], en: "Advertisement", hi: "प्रचार" }, commission: { no: ["30(ii)", "30(ii)", "30(ii)"], en: "Commission paid", hi: "दिया हुआ commission" }, fees: { no: ["32(ii)", "32(ii)", "32(ii)"], en: "Professional and technical fees", hi: "Professional fees" }, travel: { no: ["34", "34", "34"], en: "Travelling", hi: "आना-जाना" }, phone: { no: ["37", "37", "37"], en: "Telephone", hi: "फ़ोन और internet" }, rates: { no: ["44(ix)", "44(ix)", "44(ix)"], en: "Rates and taxes: any other", hi: "Licence, सरकारी fee" }, audit: { no: ["45", "45", "45"], en: "Audit fee", hi: "Audit fee" },
  partnerPay: { no: ["–", "46", "–"], en: "Salary to partners", hi: "Partners की तनख़्वाह" }, other: { no: ["46", "47", "46"], en: "Other expenses", hi: "बाक़ी ख़र्चे" }, badDebts: { no: ["47", "48", "47"], en: "Bad debts", hi: "डूबा हुआ पैसा" }, before: { no: ["50", "51", "50"], en: "Profit before interest, depreciation and tax", hi: "ब्याज, घिसावट और tax से पहले का मुनाफ़ा" },
  interest: { no: ["51(ii)", "52(ii)", "51(ii)"], en: "Interest paid", hi: "दिया हुआ ब्याज" }, wear: { no: ["52", "53", "52"], en: "Depreciation", hi: "घिसावट" }, net: { no: ["53", "54", "53"], en: "Net profit before tax", hi: "Tax से पहले का मुनाफ़ा" }, tax: { no: ["54", "55", "54"], en: "Provision for current tax", hi: "इस साल के tax का provision" }, after: { no: ["56", "57", "56"], en: "Profit after tax", hi: "Tax के बाद का मुनाफ़ा" },
} as const satisfies Record<string, { no: readonly [string, string, string]; en: string; hi: string }>;
/** Balance sheet: the number of an item in [ITR-3, ITR-4, ITR-5, ITR-6]; `side`: in ITR-3 and ITR-5 what is owed in the short run (`minus`)
 *  comes off the money and goods instead of standing among the sources. */
export const ITR_BS = {
  capital: { side: "from", no: ["1a", "E11", "A-1A", "I-1A(ii)"], en: "Capital", hi: "पूँजी" }, reserves: { side: "from", no: ["1b", "E11", "A-1B", "I-1B"], en: "Reserves and surplus", hi: "Reserves और surplus" }, loans: { side: "from", no: ["2", "E12, E13", "A-2", "I-3A, I-4A"], en: "Loans: secured or not, from a bank or others", hi: "Loan: secured या नहीं, bank का या किसी और का" }, deferred: { side: "from", no: ["3", "E16", "A-3", "I-3B"], en: "Deferred tax liability", hi: "Deferred tax (देना)" }, advances: { side: "from", no: ["4", "E14", "A-4", "I-4C"], en: "Advances from customers and others", hi: "ग्राहकों के advance" },
  creditors: { side: "minus", no: ["3d(i)A", "E15", "B-3D(i)A", "I-4B"], en: "Sundry creditors", hi: "सप्लायर को देना" }, owed: { side: "minus", no: ["3d(ii)C", "E16", "B-3D(i)F", "I-4C(x)"], en: "Other amounts to pay", hi: "बाक़ी देना" }, taxProv: { side: "minus", no: ["3d(ii)A", "E16", "B-3D(ii)A", "I-4D(ii)"], en: "Provision for income tax", hi: "Income tax का provision" }, prov: { side: "minus", no: ["3d(ii)C", "E16", "B-3D(ii)C", "I-3D, I-4D(v)"], en: "Other provisions", hi: "दूसरे provision" },
  fixed: { side: "has", no: ["1a to 1c", "E18", "B-1A to 1C", "II-1A(i), (ii)"], en: "Fixed assets, after depreciation", hi: "मशीन, furniture, गाड़ी वग़ैरह, घिसावट के बाद" }, building: { side: "has", no: ["1d", "E18", "B-1D", "II-1A(iii)"], en: "Capital work in progress", hi: "जो अभी बन रहा है" }, investLong: { side: "has", no: ["2a", "E18a", "B-2A", "II-1B"], en: "Long-term investments", hi: "लंबे समय के निवेश" }, investShort: { side: "has", no: ["2b", "E18a", "B-2B", "II-2A"], en: "Short-term investments", hi: "एक साल के अंदर के निवेश" },
  stock: { side: "has", no: ["3a(i)D", "E19", "B-3A(i)D", "II-2B(iv)"], en: "Stock of goods", hi: "माल का stock" }, debtors: { side: "has", no: ["3a(ii)", "E20", "B-3A(ii)", "II-2C"], en: "Sundry debtors", hi: "ग्राहकों से लेना" }, bank: { side: "has", no: ["3a(iii)B", "E21", "B-3A(iii)A", "II-2D(i)"], en: "Balance with banks", hi: "Bank में" }, cash: { side: "has", no: ["3a(iii)A", "E22", "B-3A(iii)B", "II-2D(iii)"], en: "Cash in hand", hi: "हाथ में नक़द" }, otherNow: { side: "has", no: ["3a(iv)", "E24", "B-3A(iv)", "II-2F"], en: "Other current assets", hi: "बाक़ी आने वाला पैसा" },
  given: { side: "has", no: ["3b(i)", "E23", "B-3B(i)", "II-2E(ii)"], en: "Advances and loans given", hi: "दिए हुए advance और उधार" }, deposits: { side: "has", no: ["3b(ii)", "E23", "B-3B(ii)", "II-1D"], en: "Deposits given", hi: "दिए हुए deposit" }, taxes: { side: "has", no: ["3b(iii)", "E24", "B-3B(iii)", "II-2E(ii)"], en: "Balance with the tax authorities: GST credit, TDS, advance tax", hi: "सरकार के पास जमा: GST credit, TDS, advance tax" }, deferredHas: { side: "has", no: ["4b", "E24", "B-4B", "II-1C"], en: "Deferred tax asset", hi: "Deferred tax (लेना)" },
} as const satisfies Record<string, { side: "from" | "minus" | "has"; no: readonly [string, string, string, string]; en: string; hi: string }>;
/** Schedule BP of ITR-4: turnover by the way the money came, the income on it, GST; and the items that may not be left empty. */
export const ITR4 = { bank: "E1a", cash: "E1b", rest: "E1c", six: "E2a", eight: "E2b", income: "E2c", prof: "E3", profIncome: "E4", gstin: "E9", outward: "E10", from: "E17", has: "E25", must: ["creditors", "stock", "debtors", "bank", "cash"] } as const;
/** Part A "Other information" of ITR-3, ITR-5 and ITR-6: which item asks for what was not allowed. */
export const ITR_OI = { notds: "8", partner: "8", cash: "9", dues: "10, 11", credit: "12", earlier: "15", small: "17" } as const;

/* ---------------- the year of a private company: meetings, forms, papers ---------------- */
// "Within n days of" a meeting is counted in two ways, one day apart (Delhi High Court of 27 January 2025; Supreme Court of 26 August 2013).
// The app shows the earlier day everywhere: the day of the meeting plus n - 1. A Bill that changes company law (Corporate Laws (Amendment)
// Bill, 2026) was before Parliament when this was read: look again before every release.
export const CO_LAW = {
  small: { title: "Small company: G.S.R. 880(E) of 1 December 2025 with section 2(85) of the Companies Act, 2013", url: "https://egazette.gov.in/writeReadData/2025/268124.pdf", read: "2026-12-28", how: "official" },
  agm: { title: "Companies Act, 2013, section 96: the yearly meeting of the members", url: "https://indiacode.gov.in/handle/123456789/514826", read: "2026-12-28", how: "official" },
  aoc4: { title: "Companies Act, 2013, section 137: accounts to the Registrar (AOC-4)", url: "https://indiacode.gov.in/handle/123456789/515136", read: "2026-12-28", how: "official" },
  mgt7: { title: "Companies Act, 2013, section 92: annual return (MGT-7, MGT-7A)", url: "https://indiacode.gov.in/handle/123456789/514782", read: "2026-12-28", how: "official" },
  adt1: { title: "Companies Act, 2013, section 139: appointment of the auditor (ADT-1)", url: "https://indiacode.gov.in/handle/123456789/515139", read: "2026-12-28", how: "official" },
  days: { title: "Delhi High Court, 27 January 2025, W.P.(C) 16085/2023: AOC-4 after a meeting on 30 September is due on 29 October", url: "https://delhihighcourt.nic.in/app/showFileJudgment/NBK27012025CW160312023_110651.pdf", read: "2026-12-28", how: "official" },
  more: { title: "Ministry of Corporate Affairs, General Circular 05/2026 of 24 October 2026: more time for AOC-4 and MGT-7 of 2025-26 (copy and three reports)", url: "https://blog.saginfotech.com/wp-content/uploads/2026/10/mca-due-date-general-circular.pdf", read: "2026-12-28", how: "two" },
  fee: { title: "Companies (Registration Offices and Fees) Second Amendment Rules, 2018: 100 rupees a day", url: "https://indiacode.gov.in/handle/123456789/508741", read: "2026-12-28", how: "official" },
  board: { title: "Companies Act, 2013, section 173: meetings of the Board", url: "https://indiacode.gov.in/handle/123456789/537732", read: "2026-12-28", how: "official" },
  ss1: { title: "Secretarial Standard SS-1, meetings of the Board, in force since 1 April 2024", url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/ss-1-1-2024.pdf", read: "2026-12-28", how: "official" },
  ss2: { title: "Secretarial Standard SS-2, general meetings, in force since 1 April 2024", url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/ss-2-1-2024.pdf", read: "2026-12-28", how: "official" },
  minutes: { title: "Companies Act, 2013, section 118: minutes within 30 days", url: "https://indiacode.gov.in/handle/123456789/515070", read: "2026-12-28", how: "official" },
  notice: { title: "Companies Act, 2013, section 101: 21 clear days' notice to the members", url: "https://indiacode.gov.in/handle/123456789/514882", read: "2026-12-28", how: "official" },
  report: { title: "Companies Act, 2013, section 134: accounts and the Board's report", url: "https://indiacode.gov.in/handle/123456789/515133", read: "2026-12-28", how: "official" },
  rule8: { title: "Companies (Accounts) Rules, 2014, rules 8 and 8A, with the changes up to 14 July 2025 (consolidated copy, compared with the gazette pages)", url: "https://ca2013.com/rule-8-companies-accounts-rules2014/", read: "2026-12-28", how: "two" },
  forms: { title: "Forms AOC-4, AOC-2 and the two Extracts of 14 July 2025, G.S.R. 357(E) (two copies of the gazette)", url: "https://ca2013.com/wp-content/uploads/2025/06/MCA-Notification-regarding-Companies-Accounts-Second-Amendment-Rules-2025-dated-30.05.2025.pdf", read: "2026-12-28", how: "two" },
  form7a: { title: "Forms MGT-7A and MGT-7 of 14 July 2025, G.S.R. 358(E) (copy of the gazette and a second text)", url: "https://ca2013.com/wp-content/uploads/2025/06/Eform-MGT-7A-30.05.20205.pdf", read: "2026-12-28", how: "two" },
  dpt3: { title: "Companies (Acceptance of Deposits) Rules, 2014, rule 16: DPT-3 by 30 June", url: "https://ca2013.com/rule-16-companies-acceptance-of-deposits-rules-2014/", read: "2026-12-28", how: "two" },
  msme1: { title: "S.O. 2751(E) of 15 July 2024: half-yearly return MSME-1", url: "https://egazette.gov.in/writeReadData/2024/255437.pdf", read: "2026-12-28", how: "official" },
  kyc: { title: "G.S.R. 943(E) of 31 December 2025: KYC of directors every third year", url: "https://egazette.gov.in/writeReadData/2025/268970.pdf", read: "2026-12-28", how: "official" },
  begin: { title: "Companies Act, 2013, section 10A: INC-20A before the business begins", url: "https://indiacode.gov.in/handle/123456789/538123", read: "2026-12-28", how: "official" },
  demat: { title: "G.S.R. 802(E) of 27 October 2023, rule 9B: shares of a private company that is not small in demat form", url: "https://egazette.gov.in/writeReadData/2023/249772.pdf", read: "2026-12-28", how: "official" },
  ratios: { title: "ICAI, Guidance Note on Division I of Schedule III (January 2022): how the ratios are worked out", url: "https://resource.cdn.icai.org/68981clcgc55147-gnd1.pdf", read: "2026-12-28", how: "official" },
  dir12: { title: "Companies Act, 2013, section 170(2): change among the directors (DIR-12)", url: "https://indiacode.gov.in/handle/123456789/515173", read: "2026-12-28", how: "official" },
  mgt14: { title: "Companies Act, 2013, section 117: special resolutions to the Registrar (MGT-14)", url: "https://indiacode.gov.in/handle/123456789/515059", read: "2026-12-28", how: "official" },
  dividend: { title: "Companies Act, 2013, sections 123 to 127: dividend within 30 days (123(4): the bank account; 127: the days)", url: "https://indiacode.gov.in/handle/123456789/515125", read: "2026-12-28", how: "official" },
  deposits: { title: "Companies (Acceptance of Deposits) Rules, 2014, rule 2: whose loans are no deposits", url: "https://ca2013.com/rule-2-companies-acceptance-of-deposits-rules-2014/", read: "2026-12-28", how: "two" },
} satisfies Record<string, LawSource>;
/** Not above either of these (paid-up capital; turnover of the year before), not public, no holding or subsidiary company. */
export const SMALL_CO = { capital: 1000 * L, sales: 10_000 * L };
/** Days: forms after the members' meeting; for a One Person Company, which has none, from the end of the year; at the start of a company;
 *  minutes and notices. */
export const CO_DAYS = { aoc4: 30, mgt7: 60, adt1: 15, opcAoc4: 180, opcMgt7: 240, begin: 180, board: 30, auditor: 30, kept: 30, draft: 15, notice: 7, post: 2, members: 21, pas6: 60, dir12: 30, mgt14: 30, dividend: 30, divBank: 5 };
/** The yearly meeting of the members: months after the end of the first year, of every later one, and at most after the last meeting. */
export const AGM = { first: 9, later: 6, gap: 15 };
/** Board meetings. Small company or OPC: one in each half of the calendar year, `apart` days between them. Others: `year` of them, never more than `most` days between two. */
export const BOARD = { apart: 90, year: 4, most: 120 };
/** Additional fee for AOC-4 and MGT-7 / MGT-7A: so much a day for each form, without an upper limit. */
export const CO_FEE = 100_00;
/** Years for which a circular gave more time without that fee. After it the fee counts from the day of the Act. */
export const CO_MORE: Record<number, { aoc4: string; mgt7: string }> = { 2025: { aoc4: "2026-12-31", mgt7: "2027-01-31" } };
/** Directors' KYC: by 30 June after every third year; holds for a KYC or a DIN from this day on. */
export const CO_KYC = { from: "2025-04-01", last: "06-30", every: 3 };
/** Bills of micro and small enterprises older than this go into MSME-1. */
export const MSME1_DAYS = 45;
/** Limits above which more is asked for: CSR, certificate MGT-8, a company secretary, CARO, the auditor's word on internal controls. */
export const CO_LIMITS = { csr: { worth: 50_000 * L, sales: 100_000 * L, profit: 500 * L }, mgt8: { capital: 1000 * L, sales: 5000 * L }, secretary: 1000 * L, caro: { own: 100 * L, loans: 100 * L, income: 1000 * L }, ifc: { sales: 5000 * L, loans: 2500 * L } };
/** Named in the note on the share capital: whoever holds more than 5 %. A ratio that moved by more than 25 % is explained. */
export const HOLDER_BP = 500, RATIO_BP = 2500;
/** What the texts leave open, what depends on the company's own articles, and what the app does not watch. The page names it under "The company". */
export const CO_CHECK: Say[] = [
  { en: "The days after a meeting are counted from the meeting's own day, because two courts count differently. The date shown is the safe one.", hi: "Meeting के बाद के दिन उसी दिन से गिने हैं, क्योंकि दो अदालतों ने अलग-अलग गिना है। दिखाई गई तारीख़ सुरक्षित वाली है।" },
  { en: "Small company: capital up to ₹10 crore and sales of the year before up to ₹100 crore. From which year the new limits count, the rule does not say.", hi: "Small company: capital ₹10 करोड़ तक और पिछले साल की बिक्री ₹100 करोड़ तक। नई सीमाएँ किस साल से गिनी जाएँ, नियम में साफ़ नहीं है।" },
  { en: "A small company with sales of ₹50 crore or more: the rule asks for the certificate MGT-8, but the short form MGT-7A has no place for it.", hi: "₹50 करोड़ या ज़्यादा बिक्री वाली small company: नियम MGT-8 certificate माँगता है, पर छोटे form MGT-7A में उसकी जगह नहीं है।" },
  { en: "One Person Company: the law names no day for MGT-7A. The earliest possible one is shown.", hi: "One Person Company: MGT-7A की तारीख़ क़ानून में साफ़ नहीं है। सबसे पहली वाली दिखाई गई है।" },
  { en: "A director whose last KYC was before April 2025: the sources differ on the next day. The state of the DIN on the MCA portal decides.", hi: "जिस director की पिछली KYC अप्रैल 2025 से पहले की है: अगली तारीख़ पर जानकारी अलग-अलग मिलती है। MCA portal पर DIN की हालत देखें।" },
  { en: "The first auditor, named by the Board: whether ADT-1 has to be given for that is not clear in the law.", hi: "Board का चुना पहला auditor: उसके लिए ADT-1 देना है या नहीं, क़ानून में साफ़ नहीं है।" },
  { en: "When only the function of a director changes, for instance from additional director to director, the app does not remind of DIR-12.", hi: "Director का सिर्फ़ पद बदले, जैसे additional director से director, तो app DIR-12 की याद नहीं दिलाता।" },
  { en: "Contract with a related party: the draft says that the interested director was not there for that item. For a private company the law allows more.", hi: "अपनों के साथ contract: मसौदे में लिखा है कि जिस director का हित है वे उस बात पर बाहर रहे। Private company को क़ानून इससे ज़्यादा छूट देता है।" },
  { en: "The company's own articles may say something else on notice, quorum and proxies. The drafts follow the Act and the Secretarial Standards.", hi: "Notice, quorum और proxy पर company के अपने articles में कुछ और लिखा हो सकता है। मसौदे Act और Secretarial Standards से चलते हैं।" },
  { en: "A company that is not small: from which half-year PAS-6 is due for its demat shares, and whether it may stop once it is small again.", hi: "जो company small नहीं है: demat share का PAS-6 किस छह महीने से देना है, और फिर small हो जाए तो रुक सकता है या नहीं।" },
  { en: "Suppliers who only buy and sell: whether the 45 days and MSME-1 hold for them is not settled.", hi: "जो सप्लायर सिर्फ़ ख़रीद-बिक्री करते हैं: 45 दिन और MSME-1 का नियम उन पर लगता है या नहीं, यह तय नहीं है।" },
  { en: "A Bill that changes company law was before Parliament on 28 December 2026. See whether it has become law.", hi: "Company law बदलने वाला एक Bill 28 दिसंबर 2026 को संसद में था। देखें कि वह क़ानून बना या नहीं।" },
];
