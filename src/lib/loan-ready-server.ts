import "server-only";
// Loan readiness — the reading part (lib/loan-ready.ts has the sums): the shop's bills of the last twelve months, the lines of its bank
// statement, which GST months the app saw filed, how old the account is; and the two files the owner carries to the bank (Excel, PDF).
// Everything read-only, from what the shop already has. A database without the books or GST tables simply has no bank lines / no filings.
import { restAsService } from "@/lib/poster-server";
import { istDay } from "@/lib/jewellery-server";
import type { MsSetup } from "@/lib/mobile";
import { inrIndian } from "@/lib/payment-sound";
import { lastMonths, monthWord, readinessOf, type LoanBill, type LoanFacts, type Readiness } from "@/lib/loan-ready";
import type { OutCell, OutSheet } from "@/lib/sheet-write";

const list = <T,>(r: { data: T[] | null } | null) => (r && Array.isArray(r.data) ? r.data : []);
const from0 = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();

/** What the report is worked out from. */
export async function loanFacts(o: string, setup: MsSetup, today = istDay()): Promise<LoanFacts> {
  const first = `${lastMonths(today)[0]}-01`, since = from0(first);
  const [bills, open, bank, filed, prof, books, firstBill] = await Promise.all([
    restAsService<LoanBill[]>(`ms_bills?owner_id=eq.${o}&kind=in.(sale,return)&status=neq.cancelled&created_at=gte.${since}&select=kind,status,total_paise,balance_paise,created_at,payments&limit=10000`).catch(() => null),
    // Udhaar older than the twelve months is still money to come.
    restAsService<LoanBill[]>(`ms_bills?owner_id=eq.${o}&kind=eq.sale&status=eq.open&balance_paise=gt.0&created_at=lt.${since}&select=kind,status,total_paise,balance_paise,created_at,payments&limit=5000`).catch(() => null),
    restAsService<{ day: string; paise: number }[]>(`ms_bank_lines?owner_id=eq.${o}&day=gte.${first}&select=day,paise&limit=20000`).catch(() => null),
    restAsService<{ month: string }[]>(`ms_gst_returns?owner_id=eq.${o}&kind=eq.gstr3b&state=eq.filed&test=is.false&select=month&limit=100`).catch(() => null),
    restAsService<{ created_at: string }[]>(`profiles?id=eq.${o}&select=created_at&limit=1`).catch(() => null),
    restAsService<{ begin_day: string }[]>(`ms_books?owner_id=eq.${o}&select=begin_day&limit=1`).catch(() => null),
    restAsService<{ created_at: string }[]>(`ms_bills?owner_id=eq.${o}&select=created_at&order=created_at&limit=1`).catch(() => null),
  ]);
  const days = [list(prof)[0]?.created_at, list(books)[0]?.begin_day, list(firstBill)[0]?.created_at].filter((d): d is string => !!d).map((d) => (d.length > 10 ? new Date(Date.parse(d) + 330 * 60_000).toISOString().slice(0, 10) : d)).sort();
  return {
    today, since: days[0] ?? null,
    bills: [...list(bills), ...list(open)],
    bank: list(bank).map((l) => ({ day: l.day, paise: Number(l.paise) || 0 })),
    gst: { on: setup.gstOn, gstin: setup.gstin, filed: [...new Set(list(filed).map((r) => r.month))] },
    shop: { name: setup.shopName, city: "" },
  };
}

export async function readinessFor(o: string, setup: MsSetup, today = istDay()): Promise<{ facts: LoanFacts; r: Readiness }> {
  const facts = await loanFacts(o, setup, today);
  return { facts, r: readinessOf(facts) };
}

/* ---------------- the files ---------------- */

const p = (paise: number): OutCell => ({ p: paise }), t = (s: string, b = false): OutCell => ({ t: s, b }), pc = (bp: number | null) => (bp === null ? "—" : `${Math.round(bp / 100)} %`);
/** The Excel the bank can read: a summary, the twelve months, the papers, the schemes. */
export function readinessSheets(r: Readiness, shop: string, today: string, hi: boolean): OutSheet[] {
  const T = (en: string, h: string) => (hi ? h : en);
  const sum: OutCell[][] = [
    [t(T("Loan readiness report", "Loan की तैयारी की report"), true), t(shop, true)],
    [t(T("Made on", "बनाई")), t(today)],
    [t(T("Source", "स्रोत")), t(T("The shop's own bills, bank statement and GST returns in Shubhora. Indicative only — not an offer, not advice; only a bank or an RBI-licensed NBFC can lend.", "Shubhora में दुकान के अपने बिल, bank statement और GST return। सिर्फ़ अंदाज़ा — offer नहीं, सलाह नहीं; loan सिर्फ़ bank या RBI-licensed NBFC दे सकता है।"))],
    [],
    [t(T("Sales of the last 12 months", "पिछले 12 महीनों की बिक्री"), true), p(r.turnover12)],
    [t(T("Average a month (months with bills)", "महीने का औसत (जिन महीनों में बिल बने)")), p(r.avgMonth)],
    [t(T("Months with bills", "बिल वाले महीने")), t(String(r.activeMonths))],
    [t(T("Came through the bank (12 months)", "Bank से आया (12 महीने)")), r.bankBp === null ? t(T("bank statement not read in", "bank statement नहीं पढ़ी")) : p(r.bankIn12)],
    [t(T("Bank credits against sales", "बिक्री के मुक़ाबले bank में आया")), t(pc(r.bankBp))],
    [t(T("Sold on udhaar (share of sales)", "उधार पर बिका (बिक्री का हिस्सा)")), t(pc(r.creditBp))],
    [t(T("Udhaar outstanding today", "आज उधार बाक़ी")), p(r.udhaarOpen)],
    [t("GST"), t(!r.gst.on ? T("not registered", "registered नहीं") : `${r.gst.gstin} · ${T(`${r.gst.filed.length} of ${r.gst.due.length} months filed`, `${r.gst.due.length} में से ${r.gst.filed.length} महीनों की return भरी`)}${r.gst.missing.length ? ` · ${T("missing", "बाक़ी")}: ${r.gst.missing.join(", ")}` : ""}`)],
    [t(T("Business running since (months)", "कारोबार कितने महीनों से")), t(r.ageMonths === null ? "—" : String(r.ageMonths))],
    [t(T("Typical working-capital band at this turnover (indicative, NOT an offer)", "ऐसी turnover पर working capital का आम दायरा (अंदाज़ा, offer नहीं)"), true), t(r.range ? `${inrIndian(r.range.low)} – ${inrIndian(r.range.high)}` : T("too little data", "आँकड़े कम हैं"), true)],
    [t(T("Readiness", "तैयारी"), true), t(`${r.score.points} / 100`, true)],
    ...r.score.lines.map((l): OutCell[] => [t(`  ${l.ok === null ? "·" : l.ok ? "✓" : "✗"} ${hi ? l.hi : l.en}`), t(l.ok === null ? "—" : `${l.points}/${l.of}`)]),
  ];
  const months: OutCell[][] = [
    [T("Month", "महीना"), T("Sales", "बिक्री"), T("Returns", "वापसी"), T("Net", "शुद्ध"), T("Bills", "बिल"), T("On udhaar", "उधार पर"), T("Bank credits", "Bank में आया"), T("GSTR-3B", "GSTR-3B")].map((s) => t(s, true)),
    ...r.months.map((m): OutCell[] => [t(monthWord(m.month, hi)), p(m.sales), p(m.returns), p(m.net), { n: m.bills }, p(m.credit), p(m.bankIn), t(m.gstFiled === null ? "—" : m.gstFiled ? T("filed", "भरी") : T("not seen", "नहीं दिखी"))]),
    [t(T("Total", "कुल"), true), p(r.months.reduce((a, m) => a + m.sales, 0)), p(r.months.reduce((a, m) => a + m.returns, 0)), p(r.turnover12), { n: r.months.reduce((a, m) => a + m.bills, 0), b: true }, p(r.months.reduce((a, m) => a + m.credit, 0)), p(r.bankIn12), null],
  ];
  const papers: OutCell[][] = [[t(T("Papers a bank asks for", "Bank जो काग़ज़ माँगता है"), true)], ...r.checklist.map((c): OutCell[] => [t(`☐ ${hi ? c.hi : c.en}`)])];
  const schemes: OutCell[][] = [[t(T("Scheme", "Scheme"), true), t(T("What it is", "क्या है"), true), t(T("For whom", "किसके लिए"), true), t(T("Official address", "सरकारी पता"), true)], ...r.schemes.map((s): OutCell[] => [t(s.name, s.fit), t(hi ? s.hi : s.en), t(hi ? s.whoHi : s.whoEn), t(s.url)])];
  return [
    { name: T("Summary", "सार"), cols: [48, 40], rows: sum },
    { name: T("12 months", "12 महीने"), cols: [12, 14, 12, 14, 8, 14, 14, 12], rows: months, top: 1 },
    { name: T("Papers", "काग़ज़"), cols: [90], rows: papers },
    { name: T("Schemes", "Schemes"), cols: [20, 70, 50, 36], rows: schemes, top: 1 },
  ];
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
/** The one page for the PDF. */
export function readinessHtml(r: Readiness, shop: string, today: string, hi: boolean): string {
  const T = (en: string, h: string) => (hi ? h : en), row = (k: string, v: string, b = false) => `<tr><td>${esc(k)}</td><td class="r${b ? " b" : ""}">${esc(v)}</td></tr>`;
  const sum = [
    row(T("Sales of the last 12 months", "पिछले 12 महीनों की बिक्री"), inrIndian(r.turnover12), true), row(T("Average a month", "महीने का औसत"), inrIndian(r.avgMonth)), row(T("Months with bills", "बिल वाले महीने"), String(r.activeMonths)),
    row(T("Came through the bank", "Bank से आया"), r.bankBp === null ? T("statement not read in", "statement नहीं पढ़ी") : `${inrIndian(r.bankIn12)} (${pc(r.bankBp)})`), row(T("Sold on udhaar", "उधार पर बिका"), pc(r.creditBp)), row(T("Udhaar outstanding", "उधार बाक़ी"), inrIndian(r.udhaarOpen)),
    row("GST", !r.gst.on ? T("not registered", "registered नहीं") : `${r.gst.gstin} · ${r.gst.filed.length}/${r.gst.due.length} ${T("months filed", "महीने भरे")}`), row(T("Business running (months)", "कारोबार (महीने)"), r.ageMonths === null ? "—" : String(r.ageMonths)),
  ].join("");
  const months = r.months.map((m) => `<tr><td>${monthWord(m.month, hi)}</td><td class="r">${inrIndian(m.net)}</td><td class="r">${m.bills}</td><td class="r">${inrIndian(m.credit)}</td><td class="r">${inrIndian(m.bankIn)}</td><td>${m.gstFiled === null ? "—" : m.gstFiled ? "✓" : "✗"}</td></tr>`).join("");
  return `<!doctype html><html lang="${hi ? "hi" : "en"}"><head><meta charset="utf-8"><style>
  body{font:11px/1.4 "Noto Sans","Noto Sans Devanagari",Arial,sans-serif;color:#111;margin:24px}h1{font-size:18px;margin:0 0 2px}h2{font-size:13px;margin:14px 0 4px}.m{color:#555;font-size:10px}
  table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:3px 6px;text-align:left;vertical-align:top}th{background:#f3f4f6}.r{text-align:right}.b{font-weight:700}.box{border:1px solid #c7d2fe;background:#eef2ff;padding:8px 10px;border-radius:6px;margin-top:8px}.note{font-size:9.5px;color:#444;margin-top:10px}
  </style></head><body>
  <h1>${esc(T("Loan readiness report", "Loan की तैयारी की report"))}</h1><div class="m">${esc(shop)} · ${esc(T("made on", "बनाई"))} ${today} · Shubhora</div>
  <h2>${esc(T("The figures", "आँकड़े"))}</h2><table>${sum}</table>
  <div class="box"><b>${esc(T("Typical working-capital band at this turnover", "ऐसी turnover पर working capital का आम दायरा"))}: ${r.range ? `${inrIndian(r.range.low)} – ${inrIndian(r.range.high)}` : esc(T("too little data yet", "अभी आँकड़े कम हैं"))}</b><br><span class="m">${esc(T("Indicative only, NOT an offer: banks commonly size working capital near 20 % of yearly turnover (turnover method); the bank decides on its own rules. Only a bank or an RBI-licensed NBFC can lend. Shubhora lends nothing.", "सिर्फ़ अंदाज़ा, offer नहीं: बैंक अक्सर working capital साल की turnover के क़रीब 20 % के पास रखते हैं (turnover method); फ़ैसला bank अपने नियमों से करता है। Loan सिर्फ़ bank या RBI-licensed NBFC दे सकता है। Shubhora कुछ नहीं देता।"))}</span></div>
  <h2>${esc(T("Readiness", "तैयारी"))}: ${r.score.points} / 100</h2><table>${r.score.lines.map((l) => `<tr><td>${l.ok === null ? "·" : l.ok ? "✓" : "✗"}</td><td>${esc(hi ? l.hi : l.en)}</td><td class="r">${l.ok === null ? "—" : `${l.points}/${l.of}`}</td></tr>`).join("")}</table>
  <h2>${esc(T("Month by month", "महीने-दर-महीने"))}</h2><table><tr><th>${esc(T("Month", "महीना"))}</th><th class="r">${esc(T("Net sales", "शुद्ध बिक्री"))}</th><th class="r">${esc(T("Bills", "बिल"))}</th><th class="r">${esc(T("On udhaar", "उधार पर"))}</th><th class="r">${esc(T("Bank credits", "Bank में आया"))}</th><th>GSTR-3B</th></tr>${months}</table>
  <h2>${esc(T("Papers to carry", "ले जाने के काग़ज़"))}</h2><table>${r.checklist.map((c) => `<tr><td>☐ ${esc(hi ? c.hi : c.en)}</td></tr>`).join("")}</table>
  <h2>${esc(T("Government schemes (official addresses)", "सरकारी schemes (सरकारी पते)"))}</h2><table>${r.schemes.map((s) => `<tr><td class="${s.fit ? "b" : ""}">${esc(s.name)}</td><td>${esc(hi ? s.hi : s.en)}<br><span class="m">${esc(hi ? s.whoHi : s.whoEn)} · ${esc(s.url)}</span></td></tr>`).join("")}</table>
  <p class="note">${esc(T("Figures are the shop's own entries in Shubhora, not audited accounts. Check scheme limits on the portal named; they change.", "आँकड़े Shubhora में दुकान की अपनी entries हैं, audited हिसाब नहीं। Scheme की limit बताए गए portal पर जाँचें; वे बदलती हैं।"))}</p>
  </body></html>`;
}
