// The TDS and TCS of a year as papers (docs/ca-books.md): register, challans and the statement of a quarter as tables for Excel and print,
// and the statement as the text file for the department's checking program (FVU): Form 140, Form 138 for quarters 1 to 3, Form 143. The
// layout is the published one of Protean (lib/books-law.ts, TDS_LAW.file140 …). No file of this kind has been run through that program yet,
// and the pages say so. Pure. Tested in books-tds-file.test.mjs.
import type { Entity, Say } from "@/lib/books-accounts";
import { fyName } from "@/lib/books-assets";
import { FILE_PAYER, FILE_STATES, TDS_CHECK } from "@/lib/books-law";
import { daySay, moneyText, spanSay, type Cell, type Column, type Report, type ReportRow } from "@/lib/books-report";
import { okPan, okTan, type TdsPrefs } from "@/lib/books-setup";
import { kindName, kindOf, type Challan, type Cut, type Statement, type TdsForm } from "@/lib/books-tds";

const say = (en: string, hi: string): Say => ({ en, hi }), col = (en: string, hi: string, k: Column["k"], w: number): Column => ({ en, hi, k, w });
export type FilePayer = TdsPrefs & { tan: string; pan: string; name: string; entity: Entity; gstin: string };
export const FORM_SAY: Record<TdsForm, Say> = {
  "138": say("Form 138: TDS on salaries (old 24Q)", "Form 138: salary का TDS (पुराना 24Q)"), "140": say("Form 140: TDS on other payments (old 26Q)", "Form 140: बाक़ी भुगतान का TDS (पुराना 26Q)"),
  "141": say("Form 141: rent, contract or property without a TAN (old 26QB, 26QC, 26QD)", "Form 141: किराया, ठेका या property, बिना TAN (पुराना 26QB, 26QC, 26QD)"), "143": say("Form 143: TCS (old 27EQ)", "Form 143: TCS (पुराना 27EQ)"),
};

/* ---------------- the text file ---------------- */

/** Only letters the file may have, without its separator. */
const plain = (v: string, n: number) => v.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/\^/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const named = (v: string) => /[A-Za-z]{2}/.test(plain(v, 75)), mail = (v: string) => /^[^\s@^]+@[^\s@^]+\.[A-Za-z]{2,}$/.test(v);
const two = (p: number) => (p / 100).toFixed(2), dmy = (d: string) => `${d.slice(8)}${d.slice(5, 7)}${d.slice(0, 4)}`;
/** One line: the fields by their number, everything else empty. */
const line = (n: number, f: Record<number, string | number>) => Array.from({ length: n }, (_, i) => String(f[i + 1] ?? "")).join("^");
export const hasFile = (s: Pick<Statement, "form" | "q">) => s.form === "140" || s.form === "143" || (s.form === "138" && s.q < 4);
/** What has to be put right before the file can be made. */
export function fileStops(s: Statement, p: FilePayer, today: string): Say[] {
  const out: Say[] = [], miss: [boolean, string, string][] = [
    [okTan(p.tan), "the TAN", "TAN"], [okPan(p.pan), "the PAN of the business", "कारोबार का PAN"], [named(p.name), "the name of the business in English letters", "कारोबार का नाम English अक्षरों में"], [named(p.person), "who signs the statement, in English letters", "statement पर sign कौन करेगा, English अक्षरों में"], [named(p.role), "that person's post (owner, partner, director …)", "उनका पद (owner, partner, director …)"], [okPan(p.ppan), "that person's PAN", "उनका PAN"],
    [/[A-Za-z0-9]/.test(plain(p.flat, 25)), "shop or flat number", "दुकान या flat नंबर"], [FILE_STATES.some((x) => x.gst === p.state), "the state", "राज्य"], [/^[1-9]\d{5}$/.test(p.pin), "the PIN code", "PIN code"], [mail(p.email), "an e-mail address", "e-mail"], [/^\d{10}$/.test(p.phone), "a mobile number of 10 digits", "10 अंकों का मोबाइल नंबर"],
  ];
  const no = miss.filter(([ok]) => !ok); if (no.length) out.push(say(`Missing in “Your details”: ${no.map((m) => m[1]).join(", ")}.`, `“आपका ब्यौरा” में बाक़ी है: ${no.map((m) => m[2]).join(", ")}।`));
  if (today <= s.to) out.push(say(`The quarter runs until ${daySay(s.to).en}: the file is made after it.`, `यह quarter ${daySay(s.to).hi} तक है: file उसके बाद बनेगी।`)); if (!s.rows.length) out.push(say("There is nothing in this quarter.", "इस quarter में कुछ नहीं है।"));
  const open = s.rows.filter((r) => r.tax > 0 && !r.challan); if (open.length) out.push(say(`${open.length} entries are not on a challan yet: ${names(open)}.`, `${open.length} entry अभी किसी challan में नहीं हैं: ${names(open)}।`));
  const bad = s.challans.filter((c) => !/^\d{7}$/.test(c.bsr) || !/^\d{5}$/.test(c.serial)); if (bad.length) out.push(say(`BSR code or challan number missing: challan of ${bad.map((c) => daySay(c.day).en).join(", ")}.`, `BSR code या challan नंबर नहीं लिखा: ${bad.map((c) => daySay(c.day).hi).join(", ")} का challan।`));
  const odd = s.rows.filter((r) => !named(r.name)); if (odd.length) out.push(say(`Write these names in English letters: ${names(odd)}.`, `ये नाम English अक्षरों में लिखें: ${names(odd)}।`));
  const low = s.rows.filter((r) => s.form === "138" && !r.pan && r.tax * 5 < r.paise); if (low.length) out.push(say(`Without a PAN the tax on a salary is at least 20 %: ${names(low)}.`, `PAN न हो तो salary पर कम से कम 20% tax लगता है: ${names(low)}।`));
  const cert = s.rows.filter((r) => (r.flag === "A" && !/^([A-Za-z0-9]{10}|[A-Za-z0-9]{15})$/.test(r.cert)) || (r.flag === "B" && !/^D\d{15}[A-Z0-9]{10}$/.test(r.cert)) || (r.flag === "T" && !r.pan)); if (cert.length) out.push(say(`The number of the certificate (10 or 15 characters), of Form 121 (26 characters) or the transporter's PAN is missing: ${names(cert)}.`, `Certificate का नंबर (10 या 15 अक्षर), Form 121 का नंबर (26 अक्षर) या transporter का PAN नहीं है: ${names(cert)}।`));
  return out;
}
const names = (xs: { name: string }[]) => { const all = [...new Set(xs.map((x) => x.name || "?"))]; return `${all.slice(0, 5).join(", ")}${all.length > 5 ? ` +${all.length - 5}` : ""}`; };
/** Who bought, by the letter in the PAN: company, person, HUF, AOP, firm, BOI, juridical person, others. */
const BUYER: Record<string, number> = { C: 1, P: 2, H: 3, A: 4, F: 7, B: 8, J: 9 };
const buyer = (c: Cut) => (c.pan ? BUYER[c.pan[3]] ?? 10 : c.type === "co" ? 1 : c.type === "own" ? 2 : 10);
function payeeLine(n: number, k: number, c: Cut, at: number, day: string, form: TdsForm): string {
  const base: Record<number, string | number> = { 1: n, 2: "DD", 3: 1, 4: k, 5: at, 6: "O", 8: c.pan || "PANNOTAVBL", 9: plain(c.name, 75), 15: c.code, 18: c.tax > 0 ? "Y" : "N", 19: dmy(c.day), 20: two(c.paise), 24: two(c.tax), 25: two(c.tax), 27: c.tax > 0 ? dmy(c.cut_day) : "", 32: c.flag };
  if (form === "138") return line(45, { ...base, 29: dmy(day) }); const rate = (c.tax > 0 ? c.bp / 100 : 0).toFixed(4);
  return form === "143" ? line(45, { ...base, 11: "N", 12: buyer(c), 14: "N", 28: rate }) : line(45, { ...base, 28: rate, 31: c.flag === "B" ? c.cert : "", 33: c.flag === "A" ? c.cert : "" });
}
type Group = { c: Challan | null; rows: Cut[] };
/** Each challan with whose tax is in it. What had no tax stands with the first one; without any challan a nil one is made. */
export function groupsOf(s: Statement): Group[] {
  const cs = [...s.challans].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.serial < b.serial ? -1 : 1)), out: Group[] = cs.map((c) => ({ c, rows: s.rows.filter((r) => r.challan === c.id && r.tax > 0) })), none = s.rows.filter((r) => r.tax <= 0);
  if (none.length) { if (out.length) out[0].rows.push(...none); else out.push({ c: null, rows: none }); } return out;
}
function challanLine(n: number, at: number, g: Group, to: string): string {
  const c = g.c, tax = g.rows.reduce((a, r) => a + r.tax, 0), all = c ? c.tax_paise + c.interest_paise + c.fee_paise + c.other_paise : 0;
  const paid: Record<number, string> = c ? { 13: "C", 15: c.bsr, 17: c.serial, 23: c.minor } : {};
  return line(30, { 1: n, 2: "CD", 3: 1, 4: at, 5: g.rows.length, 6: c ? "N" : "Y", 8: two(c?.tax_paise ?? 0), 9: two(c?.interest_paise ?? 0), 10: two(c?.fee_paise ?? 0), 11: two(c?.other_paise ?? 0), 12: two(all), ...paid, 19: dmy(c?.day ?? to), 21: two(tax), 22: two(tax), 24: two(c?.interest_paise ?? 0), 25: two(c?.other_paise ?? 0) });
}
/** `last`: the token number of the last statement of this form that was filed for an earlier quarter, "" = there is none. */
export function statementFile(s: Statement, p: FilePayer, x: { y: number; today: string; last: string }): string {
  const gs = groupsOf(s), sum = gs.reduce((a, { c }) => a + (c ? c.tax_paise + c.interest_paise + c.fee_paise + c.other_paise : 0), 0), years = (y: number) => `${y}${String((y + 1) % 100).padStart(2, "0")}`, state = FILE_STATES.find((v) => v.gst === p.state)?.no ?? "";
  const home = { flat: plain(p.flat, 25), road: plain(p.road, 25), area: plain(p.area, 25), district: plain(p.district, 25) }, out = [
    line(18, { 1: 1, 2: "FH", 3: { "138": "SL1", "140": "NS1", "143": "TC1", "141": "" }[s.form], 4: "R", 5: dmy(x.today), 6: `${x.today.replace(/-/g, "").slice(2)}${s.form.slice(2)}${s.q}`, 7: "D", 8: p.tan, 9: 1, 10: "Shubhora" }),
    line(72, { 1: 2, 2: "BH", 3: 1, 4: gs.length, 5: s.form, 9: x.last, 13: p.tan, 15: p.pan, 16: years(x.y + 1), 17: years(x.y), 18: `Q${s.q}`, 19: plain(p.name, 75), 20: "INDIA", 21: home.flat, 23: home.road, 24: home.area, 25: home.district, 26: state, 27: p.pin, 28: p.email, 29: 91, 30: p.phone, 32: FILE_PAYER[p.entity] ?? "Q",
      33: plain(p.person, 75), 34: plain(p.role, 20), 35: home.flat, 37: home.road, 38: home.area, 39: home.district, 40: state, 41: p.pin, 42: p.email, 43: "INDIA", 44: 91, 45: p.phone, 47: two(sum), 52: x.last ? "Y" : "N", 59: p.ppan, 69: p.gstin }),
  ];
  let k = 0; gs.forEach((g, i) => { out.push(challanLine(out.length + 1, i + 1, g, s.to)); for (const r of g.rows) out.push(payeeLine(out.length + 1, ++k, r, i + 1, g.c?.day ?? s.to, s.form)); });
  return out.map((l) => `${l}\r\n`).join("");
}
export const fileNameTxt = (s: Pick<Statement, "form" | "q">, y: number) => `${s.form}RQ${s.q}_${fyName(y)}.txt`;

/* ---------------- tables ---------------- */

const FLAG: Record<string, Say> = { A: say("certificate for a lower rate", "कम rate का certificate"), B: say("declaration, Form 121", "घोषणा, Form 121"), C: say("no PAN: higher rate", "PAN नहीं: ज़्यादा rate"), T: say("transporter, ten or fewer vehicles", "Transporter, 10 या कम गाड़ियाँ") };
const rate = (bp: number) => (bp ? `${bp / 100} %` : ""), challanNo = (c: Challan | undefined) => (c ? [c.bsr, c.day.split("-").reverse().join("-"), c.serial].filter(Boolean).join(" / ") : ""), total = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
const note = (c: Cut): Cell => { const f = FLAG[c.flag]; return f ? say([f.en, c.cert].filter(Boolean).join(" "), [f.hi, c.cert].filter(Boolean).join(" ")) : c.row?.note || null; };
const checks = (): Say[] => [say("For your CA to check before anything is deposited or filed:", "जमा या file करने से पहले CA यह देख लें:"), ...TDS_CHECK];
/** Every deduction of the year (or of some days). */
export function registerReport(cuts: Cut[], challans: Challan[], from: string, to: string): Report {
  const by = new Map(challans.map((c) => [c.id, c])), rows = cuts.filter((c) => c.day >= from && c.day <= to);
  return {
    key: "tds", title: say("TDS and TCS register", "TDS और TCS का register"), sub: spanSay(from, to), notes: checks(),
    cols: [col("Date", "तारीख़", "day", 13), col("Name", "नाम", "text", 26), col("PAN", "PAN", "text", 16), col("For", "किस बात का", "text", 30), col("Code", "Code", "text", 7), col("Amount", "रकम", "money", 15), col("Rate", "Rate", "text", 8), col("Tax", "Tax", "money", 13), col("Kept back on", "कब काटा", "day", 13), col("Challan (BSR / date / no.)", "Challan (BSR / तारीख़ / नंबर)", "text", 32), col("Remark", "टिप्पणी", "text", 16)],
    rows: [...rows.map((c): ReportRow => ({ c: [c.day, c.name, c.pan || say("not given", "नहीं दिया"), kindName(c.kind), c.code, c.paise, rate(c.bp), c.tax, c.tax ? c.cut_day : null, c.tax ? challanNo(by.get(c.challan)) || say("not deposited", "जमा नहीं") : null, note(c)] })), { c: [null, say("Total", "जोड़"), null, null, null, total(rows.map((c) => c.paise)), null, total(rows.map((c) => c.tax)), null, null, null], s: "total" }],
  };
}
export function challanReport(challans: Challan[], cuts: Cut[], from: string, to: string): Report {
  const rows = challans.filter((c) => c.day >= from && c.day <= to || cuts.some((x) => x.challan === c.id && x.day >= from && x.day <= to)), all = (c: Challan) => c.tax_paise + c.interest_paise + c.fee_paise + c.other_paise, used = (c: Challan) => total(cuts.filter((x) => x.challan === c.id).map((x) => x.tax));
  return {
    key: "challans", title: say("Challans", "Challan"), sub: spanSay(from, to), notes: [],
    cols: [col("Deposited on", "जमा की तारीख़", "day", 13), col("Statement", "Form", "text", 11), col("BSR code", "BSR code", "text", 11), col("Challan no.", "Challan नंबर", "text", 12), col("Tax", "Tax", "money", 15), col("Interest", "ब्याज", "money", 12), col("Fee", "Fee", "money", 12), col("Other", "बाक़ी", "money", 12), col("Total", "जोड़", "money", 15), col("Entered against it", "इसमें गिना tax", "money", 16)],
    rows: [...rows.map((c): ReportRow => ({ c: [c.day, `Form ${c.form}`, c.bsr, c.serial, c.tax_paise, c.interest_paise, c.fee_paise, c.other_paise, all(c), used(c)] })), { c: [null, say("Total", "जोड़"), null, null, ...(["tax_paise", "interest_paise", "fee_paise", "other_paise"] as const).map((k) => total(rows.map((c) => c[k]))), total(rows.map(all)), total(rows.map(used))], s: "total" }],
  };
}
/** The statement of a quarter in the columns of the form: whoever types it into the department's own program copies it from here. */
export function statementReport(s: Statement, y: number): Report {
  const rows: ReportRow[] = [], open = s.rows.filter((r) => r.tax > 0 && !r.challan); let n = 0;
  const put = (r: Cut, c: Challan | null) => rows.push({ c: [++n, r.pan || "PANNOTAVBL", r.name, r.code, r.day, r.paise, r.tax || null, r.tax ? r.cut_day : null, r.form === "138" ? null : rate(r.bp), c && r.tax ? r.tax : null, r.flag || null, r.cert || null] });
  const sum = (p: number) => (p ? moneyText(p) : "0");
  for (const g of groupsOf(s)) { const t = g.c ? `Challan ${challanNo(g.c)}: tax ${sum(g.c.tax_paise)}, interest ${sum(g.c.interest_paise)}, fee ${sum(g.c.fee_paise)}, other ${sum(g.c.other_paise)}` : "Nil challan"; rows.push({ c: [null, null, t, ...Array<Cell>(9).fill(null)], s: "head" }); for (const r of g.rows) put(r, g.c); }
  if (open.length) { rows.push({ c: [null, null, say("Not deposited yet", "अभी जमा नहीं"), ...Array<Cell>(9).fill(null)], s: "head" }); for (const r of open) put(r, null); }
  return {
    key: `form${s.form}`, title: say(`${FORM_SAY[s.form].en}, quarter ${s.q}, tax year ${fyName(y)}`, `${FORM_SAY[s.form].hi}, quarter ${s.q}, tax year ${fyName(y)}`), sub: spanSay(s.from, s.to),
    notes: [say(`To be filed by ${daySay(s.due).en}. These are the figures for the statement, not the statement itself.`, `${daySay(s.due).hi} तक file करना है। ये statement के आँकड़े हैं, statement ख़ुद नहीं।`), ...checks()],
    cols: [col("No.", "क्र.", "num", 6), col("PAN", "PAN", "text", 13), col("Name", "नाम", "text", 34), col("Code", "Code", "text", 7), col("Paid or credited on", "भुगतान की तारीख़", "day", 13), col("Amount", "रकम", "money", 15), col(s.form === "143" ? "Tax collected" : "Tax deducted", s.form === "143" ? "लिया TCS" : "काटा TDS", "money", 14), col("On", "कब", "day", 12), col("Rate", "Rate", "text", 8), col("Tax deposited", "जमा tax", "money", 14), col("Flag", "Flag", "text", 6), col("Certificate / Form 121", "Certificate / Form 121", "text", 20)],
    rows: [...rows, { c: [null, null, say("Total", "जोड़"), null, null, s.paid, s.tax, null, null, s.deposited, null, null], s: "total" }],
  };
}
/** What goes into Form 141, one by one, on the department's site. */
export function form141Report(cuts: Cut[], challans: Challan[], from: string, to: string): Report {
  const by = new Map(challans.map((c) => [c.id, c])), rows = cuts.filter((c) => c.form === "141" && c.day >= from && c.day <= to);
  return {
    key: "form141", title: say(FORM_SAY["141"].en, FORM_SAY["141"].hi), sub: spanSay(from, to), notes: [say("Challan and statement in one: typed on the income-tax site for each person, within 30 days after the end of the month in which the tax was kept back.", "Challan और statement एक ही: income-tax की site पर हर व्यक्ति के लिए, जिस महीने tax काटा उसके ख़त्म होने के 30 दिन के अंदर।"), ...checks()],
    cols: [col("Date", "तारीख़", "day", 13), col("Name", "नाम", "text", 28), col("PAN", "PAN", "text", 15), col("For", "किस बात का", "text", 32), col("Section", "धारा", "text", 16), col("Amount", "रकम", "money", 15), col("Rate", "Rate", "text", 8), col("Tax", "Tax", "money", 13), col("Kept back on", "कब काटा", "day", 13), col("Deposited", "जमा", "text", 24)],
    rows: [...rows.map((c): ReportRow => ({ c: [c.day, c.name, c.pan || say("not given", "नहीं दिया"), kindName(c.kind), kindOf(c.kind)?.at ?? "", c.paise, rate(c.bp), c.tax, c.cut_day, challanNo(by.get(c.challan)) || say("not deposited", "जमा नहीं")] })), { c: [null, say("Total", "जोड़"), null, null, null, total(rows.map((c) => c.paise)), null, total(rows.map((c) => c.tax)), null, null], s: "total" }],
  };
}
