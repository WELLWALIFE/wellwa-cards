// "Loan readiness" — the one-page report a bank asks a small shop for, worked out from the shop's own books (29 Dec 2026; the comparison
// row "Loan और payment की आवाज़"). THE LAW: only a bank or an RBI-licensed NBFC may lend. Shubhora lends nothing, promises nothing and takes
// no fee for it: this page only puts the shop's own figures in the shape a lender reads, says what banks TYPICALLY lend against such
// turnover (marked "indicative, not an offer"), lists the government schemes with their official addresses, and drafts the WhatsApp the
// owner sends to their own CA or bank. No partner links. Pure; nothing here reads or writes. Tested in loan-ready.test.mjs.
import type { Say } from "@/lib/gst";
import { inrIndian } from "@/lib/payment-sound";

export type LoanBill = { kind: string; status: string; total_paise: number; balance_paise: number; created_at: string; payments: { paise: number; at?: string }[] | null };
export type LoanFacts = {
  /** today, IST */ today: string;
  /** the first day the business is known from: the account's first day, the books' first day or the first bill, whichever is earliest */ since: string | null;
  bills: LoanBill[];
  /** lines of the bank statement that were read in (ms_bank_lines); plus = came in */ bank: { day: string; paise: number }[];
  gst: { on: boolean; gstin: string; /** months whose GSTR-3B the app saw filed */ filed: string[] };
  shop: { name: string; city: string };
};
export type MonthRow = { month: string; sales: number; returns: number; net: number; /** sold on udhaar: not paid on the bill's own day */ credit: number; bankIn: number; bills: number; gstFiled: boolean | null };
export type Line = Say & { key: string; ok: boolean | null; points: number; of: number };
export type Scheme = { key: string; name: string; en: string; hi: string; whoEn: string; whoHi: string; url: string; /** fits what the figures show */ fit: boolean };
export type Readiness = {
  months: MonthRow[]; turnover12: number; avgMonth: number; activeMonths: number;
  bankIn12: number; bankAvg: number; /** bank credits against sales, in basis points (null without bank lines) */ bankBp: number | null; bankMonths: number;
  creditBp: number; udhaarOpen: number;
  ageMonths: number | null;
  gst: { on: boolean; gstin: string; due: string[]; filed: string[]; missing: string[] };
  /** what banks typically lend as working capital against such a turnover: indicative, never an offer */ range: { low: number; high: number } | null;
  score: { points: number; lines: Line[] };
  checklist: Say[]; schemes: Scheme[];
};

const istDayOf = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
export const monthAfter = (m: string) => { const [y, mm] = m.split("-").map(Number); return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`; };
const monthBefore = (m: string) => { const [y, mm] = m.split("-").map(Number); return mm === 1 ? `${y - 1}-12` : `${y}-${String(mm - 1).padStart(2, "0")}`; };
/** The last twelve months, the oldest first, ending with the month of `today`. */
export function lastMonths(today: string, n = 12): string[] { const out: string[] = []; let m = today.slice(0, 7); for (let i = 0; i < n; i++) { out.unshift(m); m = monthBefore(m); } return out; }
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], MONTHS_HI = ["जन", "फ़र", "मार्च", "अप्रैल", "मई", "जून", "जुला", "अग", "सित", "अक्टू", "नव", "दिस"];
export const monthWord = (m: string, hi: boolean) => `${(hi ? MONTHS_HI : MONTHS_EN)[Number(m.slice(5)) - 1]} ${m.slice(2, 4)}`;
/** Whole months between two days. */
export const monthsBetween = (from: string, to: string) => Math.max(0, (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) - (to.slice(8, 10) < from.slice(8, 10) ? 1 : 0));

/** The money of a sale bill that did not come on the bill's own day: sold on udhaar. */
export function creditOf(b: LoanBill): number {
  const day = istDayOf(b.created_at), same = (b.payments ?? []).filter((p) => p.paise > 0 && (!p.at || istDayOf(p.at) === day)).reduce((a, p) => a + p.paise, 0);
  return Math.max(0, b.total_paise - same);
}

/** Working capital the way banks size it for a small business (the Nayak committee's turnover method, still the norm for limits up to
 *  ₹5 crore): about 20 % of the year's turnover, of which the business brings a part itself. Shown as a band of 15 to 25 %. */
export const RANGE_BP = { low: 1500, high: 2500 };
/** Nothing below this a year: the band would mean nothing. */
const LEAST = 60_000_00;

export function readinessOf(f: LoanFacts): Readiness {
  const months = lastMonths(f.today), set = new Set(months), filed = new Set(f.gst.filed), rows = new Map(months.map((m): [string, MonthRow] => [m, { month: m, sales: 0, returns: 0, net: 0, credit: 0, bankIn: 0, bills: 0, gstFiled: null }]));
  let udhaarOpen = 0;
  for (const b of f.bills) {
    if (b.status === "cancelled" || (b.kind !== "sale" && b.kind !== "return")) continue;
    if (b.kind === "sale" && b.status === "open" && b.balance_paise > 0) udhaarOpen += b.balance_paise;
    const m = istDayOf(b.created_at).slice(0, 7), r = rows.get(m); if (!r || !set.has(m)) continue;
    if (b.kind === "return") { r.returns += b.total_paise; continue; }
    r.sales += b.total_paise; r.bills += 1; r.credit += creditOf(b);
  }
  for (const l of f.bank) { const r = rows.get(l.day.slice(0, 7)); if (r && l.paise > 0) r.bankIn += l.paise; }
  const thisMonth = f.today.slice(0, 7), due: string[] = [], missing: string[] = [];
  for (const r of rows.values()) {
    r.net = Math.max(0, r.sales - r.returns);
    // A month's GSTR-3B is due on the 20th of the next: a month is asked for once that day has passed.
    if (f.gst.on && r.month < thisMonth && !(r.month === monthBefore(thisMonth) && f.today.slice(8) <= "20")) { due.push(r.month); r.gstFiled = filed.has(r.month); if (!r.gstFiled) missing.push(r.month); }
  }
  const list = [...rows.values()], turnover12 = list.reduce((a, r) => a + r.net, 0), sales12 = list.reduce((a, r) => a + r.sales, 0), credit12 = list.reduce((a, r) => a + r.credit, 0);
  const activeMonths = list.filter((r) => r.bills > 0).length, bankMonths = list.filter((r) => r.bankIn > 0).length, bankIn12 = list.reduce((a, r) => a + r.bankIn, 0);
  const avgMonth = activeMonths ? Math.round(turnover12 / activeMonths) : 0, bankAvg = bankMonths ? Math.round(bankIn12 / bankMonths) : 0;
  const bankBp = f.bank.length && sales12 ? Math.round((bankIn12 * 10_000) / sales12) : null, creditBp = sales12 ? Math.round((credit12 * 10_000) / sales12) : 0;
  const ageMonths = f.since ? monthsBetween(f.since, f.today) : null;
  // The year's turnover, grown to twelve months when the business is younger than that (what a bank would project), never from one month alone.
  const yearly = activeMonths >= 12 ? turnover12 : activeMonths >= 3 ? Math.round((turnover12 * 12) / activeMonths) : 0;
  const range = yearly >= LEAST ? { low: Math.round((yearly * RANGE_BP.low) / 10_000), high: Math.round((yearly * RANGE_BP.high) / 10_000) } : null;

  const L = (key: string, ok: boolean | null, of: number, en: string, hi: string): Line => ({ key, ok, points: ok ? of : 0, of, en, hi });
  const lines: Line[] = [
    L("age", ageMonths === null ? null : ageMonths >= 12, 20, ageMonths === null ? "How old the business is: not known yet" : ageMonths >= 12 ? `Business running ${ageMonths} months (banks ask for 12 or more)` : `Business ${ageMonths} month(s) old: most banks ask for 12 or more, Mudra Shishu does not`, ageMonths === null ? "कारोबार कितना पुराना है: अभी पता नहीं" : ageMonths >= 12 ? `कारोबार ${ageMonths} महीने से चल रहा है (बैंक 12 या ज़्यादा माँगते हैं)` : `कारोबार ${ageMonths} महीने का है: ज़्यादातर बैंक 12 या ज़्यादा माँगते हैं, Mudra Shishu नहीं`),
    L("months", activeMonths >= 6, 15, `Bills in ${activeMonths} of the last 12 months (6 or more read well)`, `पिछले 12 में से ${activeMonths} महीनों में बिल बने (6 या ज़्यादा अच्छे लगते हैं)`),
    L("turnover", avgMonth >= 50_000_00, 15, `Sales about ${inrIndian(avgMonth)} a month`, `बिक्री क़रीब ${inrIndian(avgMonth)} महीने की`),
    L("gst", !f.gst.on ? null : missing.length === 0, 20, !f.gst.on ? "No GST registration (fine below the limit; a GSTIN opens more schemes)" : missing.length ? `GST returns not seen filed for ${missing.length} month(s): ${missing.join(", ")}` : `GST returns filed for all ${due.length} due month(s)`, !f.gst.on ? "GST registration नहीं (limit से नीचे ठीक है; GSTIN से और schemes खुलती हैं)" : missing.length ? `${missing.length} महीने की GST return भरी नहीं दिखी: ${missing.join(", ")}` : `सब ${due.length} महीनों की GST return भरी हुई`),
    L("bank", bankBp === null ? null : bankBp >= 5000, 20, bankBp === null ? "Bank statement not read in yet (Books → Bank): a bank wants to see the money reach the account" : `${Math.round(bankBp / 100)} % of sales came through the bank (50 % or more reads well)`, bankBp === null ? "Bank statement अभी पढ़ी नहीं (बही-खाता → Bank): बैंक देखना चाहता है कि पैसा खाते में पहुँचा" : `बिक्री का ${Math.round(bankBp / 100)} % bank से आया (50 % या ज़्यादा अच्छा लगता है)`),
    L("credit", creditBp <= 3000, 10, `${Math.round(creditBp / 100)} % of sales on udhaar (under 30 % reads well)`, `बिक्री का ${Math.round(creditBp / 100)} % उधार पर (30 % से कम अच्छा लगता है)`),
  ];
  const got = lines.filter((l) => l.ok !== null), points = got.length ? Math.round((got.reduce((a, l) => a + l.points, 0) * 100) / got.reduce((a, l) => a + l.of, 0)) : 0;
  return { months: list, turnover12, avgMonth, activeMonths, bankIn12, bankAvg, bankBp, bankMonths, creditBp, udhaarOpen, ageMonths, gst: { on: f.gst.on, gstin: f.gst.gstin, due, filed: due.filter((m) => filed.has(m)), missing }, range, score: { points, lines }, checklist: CHECKLIST(f.gst.on), schemes: schemesFor({ ageMonths, range, gstOn: f.gst.on }) };
}

const CHECKLIST = (gst: boolean): Say[] => [
  { en: "Udyam registration certificate (free, udyamregistration.gov.in)", hi: "Udyam registration certificate (मुफ़्त, udyamregistration.gov.in)" },
  { en: "PAN and Aadhaar of the owner (of every partner in a firm)", hi: "मालिक का PAN और Aadhaar (firm में हर partner का)" },
  { en: "Shop address proof: rent agreement or electricity bill, and a photo of the shop", hi: "दुकान के पते का सबूत: किराये का agreement या बिजली का बिल, और दुकान की photo" },
  { en: "Bank statement of the last 12 months (stamped from the branch, or the PDF from the app)", hi: "पिछले 12 महीनों की bank statement (branch की मोहर वाली, या app की PDF)" },
  ...(gst ? [{ en: "GST certificate and the GSTR-3B of the last 12 months", hi: "GST certificate और पिछले 12 महीनों की GSTR-3B" }] : []),
  { en: "Income tax return of the last 2 years (or a line on why none was filed)", hi: "पिछले 2 साल की income tax return (या एक line कि क्यों नहीं भरी)" },
  { en: "This report: sales month by month, udhaar list, stock in hand", hi: "यह report: महीने-दर-महीने बिक्री, उधार की list, स्टॉक" },
  { en: "For a term loan: the quotation of the machine, vehicle or stock to be bought", hi: "Term loan के लिए: जो मशीन, गाड़ी या माल ख़रीदना है उसका quotation" },
  { en: "Statements of any loan already running", hi: "जो loan पहले से चल रहा हो उसकी statement" },
];

/** The government schemes a small shop can ask its bank about; the lines say who they are for, in the scheme's own words. Official
 *  addresses only; nothing here pays Shubhora. Limits as published in 2025: check the portal before relying on a figure. */
export function schemesFor(x: { ageMonths: number | null; range: { low: number; high: number } | null; gstOn: boolean }): Scheme[] {
  const high = x.range?.high ?? 0, young = x.ageMonths !== null && x.ageMonths < 12;
  return [
    { key: "mudra", name: "PM Mudra Yojana", en: "Loans to small non-farm businesses through banks, NBFCs and MFIs, without collateral: Shishu up to ₹50,000, Kishor ₹50,001 to ₹5 lakh, Tarun ₹5 to 10 lakh, Tarun Plus ₹10 to 20 lakh (for those who repaid a Tarun loan).", hi: "छोटे ग़ैर-खेती कारोबार को bank, NBFC और MFI से बिना गिरवी loan: Shishu ₹50,000 तक, Kishor ₹50,001 से ₹5 लाख, Tarun ₹5 से 10 लाख, Tarun Plus ₹10 से 20 लाख (जिन्होंने Tarun loan चुका दिया)।", whoEn: "Any small shop, service or trader; new businesses too (Shishu).", whoHi: "कोई भी छोटी दुकान, service या व्यापारी; नया कारोबार भी (Shishu)।", url: "https://www.mudra.org.in", fit: high <= 20_00_000_00 || young },
    { key: "svanidhi", name: "PM SVANidhi", en: "Working capital for street vendors: ₹10,000 first, then ₹20,000 and ₹50,000 on timely repayment, with an interest subsidy and cashback on digital payments.", hi: "रेहड़ी-पटरी वालों के लिए working capital: पहले ₹10,000, समय पर चुकाने पर ₹20,000 और ₹50,000, ब्याज में छूट और digital payment पर cashback।", whoEn: "Street and footpath vendors with a vending certificate or a letter from the urban body.", whoHi: "Vending certificate या नगर निकाय की चिट्ठी वाले रेहड़ी-पटरी विक्रेता।", url: "https://pmsvanidhi.mohua.gov.in", fit: high < 1_00_000_00 },
    { key: "cgtmse", name: "CGTMSE", en: "A government guarantee so that the bank lends to a micro or small enterprise WITHOUT collateral; the bank applies, the borrower pays a small guarantee fee. Cover announced up to ₹10 crore (Budget 2025).", hi: "सरकार की guarantee, ताकि bank micro या small enterprise को बिना गिरवी loan दे; bank apply करता है, लेने वाला छोटी guarantee fee देता है। Cover ₹10 करोड़ तक घोषित (Budget 2025)।", whoEn: "Any micro or small enterprise with Udyam registration, through a member bank.", whoHi: "Udyam registration वाला कोई भी micro या small enterprise, member bank के ज़रिये।", url: "https://www.cgtmse.in", fit: high >= 5_00_000_00 },
    { key: "standup", name: "Stand-Up India", en: "₹10 lakh to ₹1 crore for a NEW (greenfield) enterprise of a woman or an SC/ST entrepreneur, from every bank branch.", hi: "महिला या SC/ST उद्यमी के NAYE (greenfield) कारोबार के लिए ₹10 लाख से ₹1 करोड़, हर bank branch से।", whoEn: "Women and SC/ST entrepreneurs starting a new unit (51 % share in a partnership).", whoHi: "नई इकाई शुरू करने वाली महिलाएँ और SC/ST उद्यमी (partnership में 51 % हिस्सा)।", url: "https://www.standupmitra.in", fit: young },
    { key: "pmegp", name: "PMEGP (KVIC)", en: "A subsidy of 15 to 35 % on the bank loan for a NEW unit: manufacturing up to ₹50 lakh, services up to ₹20 lakh.", hi: "NAYI इकाई के bank loan पर 15 से 35 % subsidy: manufacturing ₹50 लाख तक, service ₹20 लाख तक।", whoEn: "Anyone above 18 starting a new unit; not for an existing business.", whoHi: "18 साल से ऊपर कोई भी, नई इकाई के लिए; चल रहे कारोबार के लिए नहीं।", url: "https://www.kviconline.gov.in/pmegpeportal", fit: young },
    { key: "jansamarth", name: "Jan Samarth portal", en: "The government's one portal to check eligibility for these schemes and apply to a bank online.", hi: "सरकार का एक portal, जहाँ इन schemes की पात्रता देखें और bank में online apply करें।", whoEn: "Everyone.", whoHi: "सब।", url: "https://www.jansamarth.in", fit: true },
    { key: "udyam", name: "Udyam registration", en: "Free registration of a micro, small or medium enterprise; most schemes and the bank ask for its number first.", hi: "Micro, small या medium enterprise की मुफ़्त registration; ज़्यादातर schemes और bank सबसे पहले इसका नंबर माँगते हैं।", whoEn: "Every business, with PAN and Aadhaar; GSTIN where GST applies.", whoHi: "हर कारोबार, PAN और Aadhaar से; GST लगता हो तो GSTIN।", url: "https://udyamregistration.gov.in", fit: true },
  ];
}

/** The WhatsApp the owner sends to their CA or bank, in their own name. Nothing is sent by us. */
export function askText(r: Readiness, shop: string, hi: boolean): string {
  const m = (p: number) => inrIndian(p);
  if (hi) return [
    `नमस्ते, मैं ${shop || "अपनी दुकान"} के लिए loan की तैयारी कर रहा/रही हूँ। मेरे हिसाब से (Shubhora app):`,
    `• पिछले 12 महीने की बिक्री: ${m(r.turnover12)} (क़रीब ${m(r.avgMonth)} महीने की, ${r.activeMonths} महीनों में बिल)`,
    r.bankBp !== null ? `• Bank में आया: ${m(r.bankIn12)} (बिक्री का ${Math.round(r.bankBp / 100)} %)` : "• Bank statement अभी app में नहीं पढ़ी",
    r.gst.on ? `• GST: ${r.gst.gstin || "registered"}, ${r.gst.due.length} में से ${r.gst.filed.length} महीनों की return भरी` : "• GST registration नहीं",
    `• उधार बाक़ी: ${m(r.udhaarOpen)} · बिक्री का ${Math.round(r.creditBp / 100)} % उधार पर`,
    r.ageMonths !== null ? `• कारोबार ${r.ageMonths} महीने से` : "",
    r.range ? `• ऐसी turnover पर working capital का आम दायरा ${m(r.range.low)} – ${m(r.range.high)} (सिर्फ़ अंदाज़ा, offer नहीं)` : "",
    "क्या आप बता सकते हैं कि मुझे कौन सा loan या scheme देखनी चाहिए और कौन से काग़ज़ लाने हैं? धन्यवाद।",
  ].filter(Boolean).join("\n");
  return [
    `Hello, I am preparing for a business loan for ${shop || "my shop"}. From my books (Shubhora app):`,
    `• Sales of the last 12 months: ${m(r.turnover12)} (about ${m(r.avgMonth)} a month, bills in ${r.activeMonths} months)`,
    r.bankBp !== null ? `• Came through the bank: ${m(r.bankIn12)} (${Math.round(r.bankBp / 100)} % of sales)` : "• Bank statement not read into the app yet",
    r.gst.on ? `• GST: ${r.gst.gstin || "registered"}, returns filed for ${r.gst.filed.length} of ${r.gst.due.length} months` : "• No GST registration",
    `• Udhaar outstanding: ${m(r.udhaarOpen)} · ${Math.round(r.creditBp / 100)} % of sales on credit`,
    r.ageMonths !== null ? `• Business running ${r.ageMonths} months` : "",
    r.range ? `• Typical working-capital band at this turnover: ${m(r.range.low)} – ${m(r.range.high)} (indicative only, not an offer)` : "",
    "Could you tell me which loan or scheme I should look at and which papers to bring? Thank you.",
  ].filter(Boolean).join("\n");
}
