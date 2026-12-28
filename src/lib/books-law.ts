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
