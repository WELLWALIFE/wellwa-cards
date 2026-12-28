// Made-up bank statements for the tests, in the shapes Indian banks give them (headings, dates and marks as printed there; every name and
// number is invented), and an old ".xls" file built byte by byte, so that the reader is tested against the real format.

const two = (n) => String(n).padStart(2, "0"), MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d = { slash: (x) => x.split("-").reverse().join("/"), short: (x) => { const [y, m, a] = x.split("-"); return `${a}/${m}/${y.slice(2)}`; }, dash: (x) => x.split("-").reverse().join("-"), mon: (x) => { const [y, m, a] = x.split("-"); return `${Number(a)} ${MON[m - 1]} ${y}`; }, monDash: (x) => { const [y, m, a] = x.split("-"); return `${a}-${MON[m - 1].toUpperCase()}-${y}`; } };
/** 12345678 paise → "1,23,456.78" */
export const indian = (p) => { const s = String(Math.floor(Math.abs(p) / 100)), last = s.slice(-3), rest = s.slice(0, -3).replace(/\B(?=(\d\d)+(?!\d))/g, ","); return `${rest ? `${rest},` : ""}${last}.${two(Math.abs(p) % 100)}`; };
const flat = (p) => (Math.abs(p) / 100).toFixed(2), crore = (p) => `${indian(p)}${p < 0 ? " Dr" : " Cr"}`;

/** Lines with their running balance: [day, text, ref, paise]. */
export const withBal = (open, rows) => { let bal = open; return rows.map(([day, text, ref, paise]) => { bal += paise; return { day, text, ref, paise, bal }; }); };
export const LINES = withBal(25_000_00, [
  ["2026-11-01", "UPI-TEST CUSTOMER 1-TESTC1@OKSBI-SBIN0001234-633412345671-PAYMENT", "633412345671", 1_500_00],
  ["2026-11-02", "NEFT DR-ICIC0000104-TEST TRADERS-NETBANK MUM-N306260001234567-INV 22", "N306260001234567", -18_250_50],
  ["2026-11-02", "UPI-TEST CUSTOMER 2-TESTC2@YBL-YESB0000001-633412345672-PAYMENT", "633412345672", 499_00],
  ["2026-11-05", "ATW-416000XXXXXX1234-S1ANTEST-TEST CITY", "000000012345", -5_000_00],
  ["2026-11-07", "SMS CHARGES JUL-SEP 26 INCL GST", "", -17_70],
  ["2026-11-13", "CASH DEPOSIT BY SELF TEST BRANCH", "", 1_23_456_00],
  ["2026-11-20", "ACH D- TEST FINANCE LTD-LN0012345", "LN0012345", -11_250_00],
  ["2026-11-30", "INT.PD 01-09-2026 TO 30-11-2026", "", 212_35],
]);

const out = (r) => (r.paise < 0 ? -r.paise : 0), came = (r) => (r.paise > 0 ? r.paise : 0), txt = (p) => (p ? indian(p) : "");
/** Name → rows of cells. Amounts are numbers where the bank's Excel file has numbers. */
export const SHAPES = {
  "HDFC (Excel)": (L) => [["HDFC BANK Ltd.", "", "", "", "Page No .:   1", "Statement of accounts"], [], ["TEST SHOP", "", "", "", "Account Branch :TEST"], ["Joint Holders :", "", "", "", "Account No :50100000005678   OTHER"], ["Nomination : Registered"], ["Statement From : 01/11/2026 To : 30/11/2026"], [], ["*******", "********", "*****", "****", "****", "***", "****"], ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"], ["*******", "********", "*****", "****", "****", "***", "****"],
    ...L.map((r) => [d.short(r.day), r.text, r.ref || "000000000000000", d.short(r.day), r.paise < 0 ? out(r) / 100 : "", r.paise > 0 ? came(r) / 100 : "", r.bal / 100]), ["*******", "********", "*****", "****", "****", "***", "****"], [], ["STATEMENT SUMMARY  :-"], ["Opening Balance", "", "Dr Count", "Cr Count", "Debits", "Credits", "Closing Bal"], [45000, "", 4, 4, 34518.2, 125667.35, L[L.length - 1].bal / 100], [], ["Generated On:", "28-Dec-2026 10:05:00"], ["This is a computer generated statement and does not require signature."]],
  "HDFC (CSV)": (L) => [["Date", "Narration", "Value Dat", "Debit Amount", "Credit Amount", "Chq/Ref Number", "Closing Balance"], ...L.map((r) => [d.short(r.day), r.text, d.short(r.day), flat(out(r)), flat(came(r)), r.ref || "000000000000000", flat(r.bal)])],
  "SBI (text named .xls)": (L) => [["Account Name", ":", "TEST SHOP"], ["Address", ":", "TEST ROAD, TEST CITY, 100001"], ["Date", ":", "28 Dec 2026"], ["Account Number", ":", "_00000030000005678"], ["MOD Balance", ":", "0.00"], ["Balance as on 1 Nov 2026", ":", "25,000.00"], ["Start Date", ":", "1 Nov 2026"], [], ["Txn Date", "Value Date", "Description", "Ref No./Cheque No.", "        Debit", "Credit", "Balance"], ...L.map((r) => [d.mon(r.day), d.mon(r.day), `   ${r.text}`, r.ref, txt(out(r)) || " ", txt(came(r)) || " ", indian(r.bal)]), ["**This is a computer generated statement and does not require a signature"]],
  "ICICI (Excel)": (L) => [["", "Account Number", "", "000000005678 ( INR )  - TEST SHOP"], ["", "Transaction Date from", "", "01/11/2026", "to", "30/11/2026"], [], ["", "S No.", "Value Date", "Transaction Date", "Cheque Number", "Transaction Remarks", "Withdrawal Amount (INR )", "Deposit Amount (INR )", "Balance (INR )"], ...L.map((r, i) => ["", String(i + 1), d.slash(r.day), d.slash(r.day), "-", `${r.text}/${r.ref}`, flat(out(r)), flat(came(r)), flat(r.bal)]), [], ["", "Legends Used in Account Statement"], ["", "1. VAT/MAT/NFS - Cash withdrawal at other bank ATM"]],
  "ICICI (business)": (L) => [["", "DETAILED STATEMENT"], ["", "Transactions List - TEST SHOP (INR) - 000000005678"], [], ["No.", "Transaction ID", "Value Date", "Txn Posted Date", "ChequeNo.", "Description", "Cr/Dr", "Transaction Amount(INR)", "Available Balance(INR)"], ...L.map((r, i) => [String(i + 1), `S${1000 + i}`, d.slash(r.day), `${d.slash(r.day)} 10:0${i}:00 AM`, "-", r.text, r.paise < 0 ? "DR" : "CR", indian(r.paise), indian(r.bal)])],
  "Axis (CSV)": (L) => [["Name :- TEST SHOP"], ["Statement of Account No - 912010000005678 for the period (From : 01-11-2026 To : 30-11-2026)"], [], ["Tran Date", "CHQNO", "PARTICULARS", "DR", "CR", "BAL", "SOL"], ...L.map((r) => [d.dash(r.day), "-", r.text, r.paise < 0 ? `        ${flat(r.paise)}` : " ", r.paise > 0 ? `     ${flat(r.paise)}` : " ", flat(r.bal), "123"]), [], ["Unless the constituent notifies the bank immediately of any discrepancy it will be taken that the constituent has found the account correct."]],
  "Axis (one amount)": (L) => [["S.No", "Transaction Date (dd/mm/yyyy)", "Value Date (dd/mm/yyyy)", "Particulars", "Amount(INR)", "Debit/Credit", "Balance(INR)", "Cheque Number", "Branch Name(SOL)"], ...L.map((r, i) => [i + 1, d.slash(r.day), d.slash(r.day), r.text, indian(r.paise), r.paise < 0 ? "DR" : "CR", indian(r.bal), "", "TEST (123)"])],
  "Kotak (two Dr/Cr)": (L) => [["Account No.", "1234005678"], ["Sl. No.", "Transaction Date", "Value Date", "Description", "Chq / Ref No.", "Amount", "Dr / Cr", "Balance", "Dr / Cr"], ...L.map((r, i) => [String(i + 1), `${d.dash(r.day)} 11:2${i}`, d.dash(r.day), r.text, r.ref, indian(r.paise), r.paise < 0 ? "DR" : "CR", indian(r.bal), "CR"]), ["Opening balance", "", "", "", "", "as on 01/11/2026", "INR 25,000.00"]],
  "Kotak (one column)": (L) => [["Date", "Narration", "Chq/Ref No.", "Withdrawal (Dr)/Deposit (Cr)", "Balance"], ["", "B/F", "", "", "25,000.00(Cr)"], ...L.map((r) => [d.dash(r.day), r.text, r.ref, `${indian(r.paise)}(${r.paise < 0 ? "Dr" : "Cr"})`, `${indian(r.bal)}(Cr)`])],
  "PNB": (L) => [["Transaction Date", "Cheque Number", "Withdrawal", "Deposit", "Balance", "Narration"], ...L.map((r) => [d.slash(r.day), "", txt(out(r)), txt(came(r)), `${indian(r.bal)} Cr.`, r.text])],
  "Bank of Baroda": (L) => [["", "TRAN DATE", "VALUE DATE", "NARRATION", "CHQ.NO.", "WITHDRAWAL(DR)", "DEPOSIT(CR)", "BALANCE(INR)"], ["", "01/11/2026", "", "Opening Balance", "", "", "", "25000.00Cr"], ...L.map((r) => ["", d.slash(r.day), d.slash(r.day), r.text, "", r.paise < 0 ? flat(r.paise) : "", r.paise > 0 ? flat(r.paise) : "", `${flat(r.bal)}Cr`])],
  "Canara (=\"…\")": (L) => [["Txn Date", "Value Date", "Cheque No.", "Description", "Branch Code", "Debit", "Credit", "Balance"], ...L.map((r) => [`="${d.dash(r.day)} 12:00:00"`, `="${d.mon(r.day)}"`, "", r.text, `="0123"`, r.paise < 0 ? `="${indian(r.paise)}"` : "", r.paise > 0 ? `="${indian(r.paise)}"` : "", `="${indian(r.bal)}"`])],
  "Union": (L) => [["S.No", "Date", "Transaction Id", "Remarks", "Amount(Rs.)", "Balance(Rs.)"], ...L.map((r, i) => [i + 1, d.slash(r.day), `S${2000 + i}`, r.text, `${indian(r.paise)} ${r.paise < 0 ? "(Dr)" : "(Cr)"}`, `${indian(r.bal)} (Cr)`])],
  "Yes": (L) => [["Transaction Date", "Value Date", "Cheque No/Reference No", "Description", "Withdrawals", "Deposits", "Running Balance"], ...L.map((r) => [d.mon(r.day), d.mon(r.day), r.ref, r.text, flat(out(r)), flat(came(r)), flat(r.bal)])],
  "IndusInd (Type is a word)": (L) => [["Date", "Type", "Description", "Debit", "Credit", "Balance"], ...L.map((r) => [d.monDash(r.day), r.paise < 0 ? "Transfer Debit" : "Transfer Credit", r.text, r.paise < 0 ? indian(r.paise) : "-", r.paise > 0 ? indian(r.paise) : "-", indian(r.bal)])],
  "Federal (side of the balance)": (L) => [["Date", "Value Date", "Particulars", "Tran Type", "Tran ID", "Cheque Details", "Withdrawals", "Deposits", "Balance", "DR/CR"], ...L.map((r, i) => [d.monDash(r.day), d.monDash(r.day), r.text, "TFR", `S${i}`, "", txt(out(r)), txt(came(r)), indian(r.bal), "CR"])],
  "Newest first": (L) => [["Date", "Description", "Debit", "Credit", "Balance"], ...[...L].reverse().map((r) => [d.dash(r.day), r.text, txt(out(r)), txt(came(r)), indian(r.bal)])],
  "One signed amount": (L) => [["Date", "Details", "Amount", "Balance"], ...L.map((r) => [r.day, r.text, r.paise / 100, r.bal / 100])],
  "No side printed": (L) => [["Date", "Details", "Amount", "Balance"], ["2026-11-01", "Opening Balance", "", 25000], ...L.map((r) => [r.day, r.text, Math.abs(r.paise) / 100, r.bal / 100])],
  "Overdraft without a mark": (L) => [["Date", "Particulars", "Debit", "Credit", "Balance"], ...L.map((r) => [d.dash(r.day), r.text, txt(out(r)), txt(came(r)), indian(r.bal - 5_00_000_00)])],
  "Overdraft with Dr": (L) => [["Date", "Particulars", "Debit", "Credit", "Balance"], ...L.map((r) => [d.dash(r.day), r.text, txt(out(r)), txt(came(r)), crore(r.bal - 5_00_000_00)])],
  "Saved by an American Excel": (L) => [["Date", "Particulars", "Debit", "Credit", "Balance"], ...L.map((r) => { const [y, m, a] = r.day.split("-"); return [`${Number(m)}/${Number(a)}/${y}`, r.text, txt(out(r)), txt(came(r)), indian(r.bal)]; })],
  "Long words go on below": (L) => [["Date", "Particulars", "Debit", "Credit", "Balance"], ...L.flatMap((r) => { const at = Math.floor(r.text.length / 2); return [[d.dash(r.day), r.text.slice(0, at), txt(out(r)), txt(came(r)), indian(r.bal)], ["", r.text.slice(at), "", "", ""]]; }), ["", "Closing Balance", "", "", "1,16,149.15"]],
};
export const csvOf = (rows, sep = ",") => rows.map((r) => r.map((c) => (typeof c === "string" && (c.includes(sep) || c.includes('"') || c.includes("\n")) && !/^="/.test(c) ? `"${c.replace(/"/g, '""')}"` : String(c))).join(sep)).join("\r\n") + "\r\n";
export const htmlOf = (rows) => `<html><head><style>td{mso-number-format:"\\@"}</style></head><body><table><tr><td><b>TEST BANK</b></td></tr></table><!-- <table><tr><td>no</td></tr></table> --><table border=1>${rows.map((r) => `<tr>${r.map((c) => `<td nowrap>&nbsp;${String(c).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</td>`).join("")}</tr>`).join("\n")}</table></body></html>`;
export const xml2003 = (rows) => `<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Statement"><Table>${rows.map((r) => `<Row>${r.map((c, i) => (c === "" ? "" : `<Cell ss:Index="${i + 1}"><Data ss:Type="${typeof c === "number" ? "Number" : /^\d{4}-\d\d-\d\d$/.test(c) ? "DateTime" : "String"}">${typeof c === "number" ? c : /^\d{4}-\d\d-\d\d$/.test(c) ? `${c}T00:00:00.000` : c.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</Data></Cell>`)).join("")}</Row>`).join("")}</Table></Worksheet></Workbook>`;

/* ---------------- an old .xls, byte by byte ---------------- */

const rec = (type, ...parts) => { const body = Buffer.concat(parts), h = Buffer.alloc(4); h.writeUInt16LE(type, 0); h.writeUInt16LE(body.length, 2); return Buffer.concat([h, body]); };
const u16 = (...n) => { const b = Buffer.alloc(n.length * 2); n.forEach((v, i) => b.writeUInt16LE(v, i * 2)); return b; }, u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32LE(v >>> 0, i * 4)); return b; }, f64 = (n) => { const b = Buffer.alloc(8); b.writeDoubleLE(n); return b; };
const isWide = (s) => /[^\x00-\xff]/.test(s), str = (s) => Buffer.concat([u16(s.length), Buffer.from([isWide(s) ? 1 : 0]), Buffer.from(s, isWide(s) ? "utf16le" : "latin1")]);
/** The table of texts, cut into records of `cut` bytes in the middle of words, as Excel does it: the next record says the width again. */
function sst(texts, cut) {
  const recs = [Buffer.concat([u32(texts.length, texts.length)])];
  for (const s of texts) {
    const wide = isWide(s), head = Buffer.concat([u16(s.length), Buffer.from([wide ? 1 : 0])]), w = wide ? 2 : 1, all = Buffer.from(s, wide ? "utf16le" : "latin1");
    if (recs[recs.length - 1].length + head.length + w > cut) recs.push(Buffer.alloc(0));
    recs[recs.length - 1] = Buffer.concat([recs[recs.length - 1], head]);
    for (let p = 0; p < all.length;) { const room = cut - recs[recs.length - 1].length, k = Math.min(all.length - p, room - (room % w)); if (k <= 0) { recs.push(Buffer.from([wide ? 1 : 0])); continue; } recs[recs.length - 1] = Buffer.concat([recs[recs.length - 1], all.subarray(p, p + k)]); p += k; }
  }
  return Buffer.concat(recs.map((b, i) => rec(i ? 0x003c : 0x00fc, b)));
}
/** Rows → the bytes of an ".xls" (Excel 97). Dates "2026-11-01" become real dates; {f} is a formula's result. */
export function xlsOf(rows, { cut = 8224, locked = false, name = "Statement", small = false } = {}) {
  const texts = [], at = new Map(), textNo = (s) => { if (!at.has(s)) { at.set(s, texts.length); texts.push(s); } return at.get(s); }, cells = [];
  rows.forEach((row, r) => row.forEach((c, i) => {
    if (c === "" || c === undefined) return; const pos = u16(r, i), day = typeof c === "string" && /^\d{4}-\d\d-\d\d$/.test(c);
    if (day) cells.push(rec(0x0203, pos, u16(1), f64((Date.parse(`${c}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000)));
    else if (typeof c === "object") cells.push(typeof c.f === "string" ? Buffer.concat([rec(0x0006, pos, u16(0), Buffer.from([0, 0, 0, 0, 0, 0, 0xff, 0xff]), u16(0), u32(0), u16(0)), rec(0x0207, str(c.f))]) : rec(0x0006, pos, u16(0), f64(c.f), u16(0), u32(0), u16(0)));
    else if (typeof c === "string") cells.push(rec(0x00fd, pos, u16(0), u32(textNo(c))));
    else if (Number.isInteger(Math.round(c * 1e6) / 1e4) && Math.abs(c) < 5e6) cells.push(rec(0x027e, pos, u16(0), u32((Math.round(c * 100) << 2) | 3)));
    else cells.push(rec(0x0203, pos, u16(0), f64(c)));
  }));
  const bof = (what) => rec(0x0809, u16(0x0600, what, 0x0dbb, 0x07cc), u32(0, 6)), eof = rec(0x000a), sheet = Buffer.concat([bof(0x0010), ...cells, eof]);
  const before = Buffer.concat([bof(0x0005), ...(locked ? [rec(0x002f, u16(1, 1, 1))] : []), rec(0x0042, u16(1200)), rec(0x041e, u16(164), str("dd\\/mm\\/yyyy")), rec(0x00e0, u16(0, 0), Buffer.alloc(16)), rec(0x00e0, u16(0, 164), Buffer.alloc(16))]), after = Buffer.concat([sst(texts, cut), eof]);
  const bs = (pos) => rec(0x0085, u32(pos), Buffer.from([0, 0, name.length, 0]), Buffer.from(name, "latin1")), start = before.length + bs(0).length + after.length;
  let book = Buffer.concat([before, bs(start), after, sheet]); if (!small && book.length < 4096) book = Buffer.concat([book, Buffer.alloc(4096 - book.length)]);
  return oleOf(small ? { Workbook: book } : { Workbook: book });
}
/** Streams in the old Office container: big ones in sectors of 512, small ones (< 4096) in the little sectors of 64. */
export function oleOf(streams) {
  const S = 512, END = 0xfffffffe, sectors = [], fat = [], add = (b) => { const first = sectors.length, n = Math.max(1, Math.ceil(b.length / S)); for (let i = 0; i < n; i++) { const s = Buffer.alloc(S); b.copy(s, 0, i * S, Math.min(b.length, (i + 1) * S)); sectors.push(s); fat.push(i === n - 1 ? END : first + i + 1); } return first; };
  const items = [], mini = [], miniFat = [];
  for (const [name, b] of Object.entries(streams)) { if (b.length >= 4096) items.push({ name, type: 2, at: add(b), size: b.length }); else { const first = miniFat.length, n = Math.max(1, Math.ceil(b.length / 64)), pad = Buffer.alloc(n * 64); b.copy(pad); mini.push(pad); for (let i = 0; i < n; i++) miniFat.push(i === n - 1 ? END : first + i + 1); items.push({ name, type: 2, at: first, size: b.length }); } }
  const small = Buffer.concat(mini), root = { name: "Root Entry", type: 5, at: small.length ? add(small) : END, size: small.length }, miniAt = miniFat.length ? add(u32(...miniFat, ...new Array((128 - (miniFat.length % 128)) % 128).fill(0xffffffff))) : END;
  const dir = Buffer.concat([root, ...items].map((x) => { const e = Buffer.alloc(128), n = Buffer.from(x.name, "utf16le"); n.copy(e); e.writeUInt16LE(n.length + 2, 64); e[66] = x.type; e[67] = 1; e.writeUInt32LE(0xffffffff, 68); e.writeUInt32LE(0xffffffff, 72); e.writeUInt32LE(0xffffffff, 76); e.writeUInt32LE(x.at >>> 0, 116); e.writeUInt32LE(x.size, 120); return e; })), dirAt = add(dir);
  let nFat = 1; while (nFat * 128 < sectors.length + nFat) nFat++; const fatAt = []; for (let i = 0; i < nFat; i++) { fatAt.push(sectors.length); sectors.push(Buffer.alloc(S)); fat.push(0xfffffffd); }
  while (fat.length < nFat * 128) fat.push(0xffffffff); fatAt.forEach((s, i) => { sectors[s] = u32(...fat.slice(i * 128, (i + 1) * 128)); });
  const h = Buffer.alloc(S); Buffer.from("d0cf11e0a1b11ae1", "hex").copy(h); h.writeUInt16LE(0x3e, 24); h.writeUInt16LE(3, 26); h.writeUInt16LE(0xfffe, 28); h.writeUInt16LE(9, 30); h.writeUInt16LE(6, 32); h.writeUInt32LE(nFat, 44); h.writeUInt32LE(dirAt, 48); h.writeUInt32LE(4096, 56); h.writeUInt32LE(miniAt >>> 0, 60); h.writeUInt32LE(miniAt === END ? 0 : Math.ceil(miniFat.length / 128), 64); h.writeUInt32LE(END, 68);
  for (let i = 0; i < 109; i++) h.writeUInt32LE(fatAt[i] ?? 0xffffffff, 76 + i * 4);
  return Buffer.concat([h, ...sectors]);
}

/* ---------------- the bank of the made-up shop (lib/books-sample.mjs) ---------------- */

const plus = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const SAYS = { rent: "RENT", power: "TEST ELECTRICITY BILL", tea: "TEST TEA", transport: "TEST COURIER", phone: "AIRTEL TEST", outside: "TEST REPAIRER", upkeep: "TEST CARPENTER", ads: "FACEBOOK ADS TEST", misc: "TEST SHOPPING" };
/** What the bank would print for the money of the books, day by day: every way with its own words, card payments as one sum of the day less
 *  the machine's charges, cheques some days later, and lines the books do not know. Each line carries what it truly is. */
export function bankOf(b, account, rnd, { from, to, open = 0, cardFee = 0.0118 } = {}) {
  const key = `bank:${account}`, r = rnd(4711), yes = (p) => r() < p, int = (a, z) => a + Math.floor(r() * (z - a + 1)), rrn = () => `6${String(int(10, 99))}${String(int(100000000, 999999999))}`, L = [], cards = new Map();
  const add = (day, text, ref, paise, truth) => L.push({ day, text, ref, paise, truth, o: r() }), name = (s, n = 14) => (s || "TEST PERSON").toUpperCase().replace(/[^A-Z ]/g, "").slice(0, n).trim();
  for (const e of b.entries) {
    if (e.day < from || e.day > to) continue; const own = e.lines.filter((l) => l.acc === key).reduce((a, l) => a + l.p, 0), guess = !own && e.warn?.includes("mode"), p = own || (guess && yes(0.5) ? e.lines.find((l) => l.acc === "cash").p : 0); if (!p) continue;
    const mode = e.mode ?? "", head = e.lines.find((l) => l.acc !== key)?.acc ?? "", who = e.src === "expense" ? SAYS[head] ?? "TEST SHOP X" : name(e.who), side = p > 0 ? "CR" : "DR", t = { ids: [e.id], gap: 0 };
    if (mode === "card" && p > 0) { const c = cards.get(e.day) ?? { p: 0, ids: [] }; c.p += p; c.ids.push(e.id); cards.set(e.day, c); }
    else if (mode === "card") add(plus(e.day, 1), `POS 416000XXXXXX1234 ${who}`, "", p, t);
    else if (mode === "upi") { const n = rrn(); add(yes(0.9) ? e.day : plus(e.day, 1), `UPI/${side}/${n}/${who}/HDFC/${yes(0.5) ? "TESTPAY" : "x"}${int(1000, 9999)}@okaxis/PAYMENT`, n, p, t); }
    else if (mode === "cheque") add(plus(e.day, int(1, 6)), p > 0 ? `CLG DEP CTS ${who}` : `CHQ PAID-MICR CTS-${who}`, String(int(100000, 999999)), p, t);
    else add(yes(0.8) ? e.day : plus(e.day, 1), `NEFT ${side}-ICIC0000104-${who}-N${int(1e8, 9e8)}`, "", p, t);
  }
  for (const [day, c] of cards) { const fee = Math.round(c.p * cardFee); add(plus(day, 1), `TEST PINE LABS SETTLEMENT TID 7${int(1e6, 9e6)}`, "", c.p - fee, { ids: c.ids, gap: -fee }); }
  for (let day = from; day <= to; day = plus(day, int(5, 11))) {
    const k = int(0, 5), amount = int(2, 90) * 100_00 + int(1, 99);
    if (k === 0) add(day, "SMS CHRG FOR QTR INCL GST", "", -(17_70 + int(0, 500)), { acc: "charges" }); if (k === 1) add(day, "INT.PD 01 TO 31", "", int(50, 900) * 100 + 7, { acc: "interest_in" }); if (k === 2) add(day, "ATW-416000XXXXXX1234-S1TEST", "", -amount, { acc: "cash" }); if (k === 3) add(day, "CASH DEPOSIT BY SELF", "", amount, { acc: "cash" });
    if (k === 4) { const n = rrn(), sum = amount + 1; add(day, `UPI/DR/${n}/TEST ONCE/x@ybl/FAILED LATER`, n, -sum, { pair: n }); add(plus(day, 1), `REV UPI/${n}/TEST ONCE`, n, sum, { pair: n }); } if (k === 5) add(day, `UPI/CR/${rrn()}/SOMEBODY NEW/new${int(1, 9)}@ybl`, "", amount + 3, { none: true });
  }
  L.sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.o - z.o)); let bal = open;
  return L.filter((l) => l.day <= to).map(({ o: _o, ...l }, i) => ({ ...l, id: `l${i}`, account, seq: i, n: 1, bal: (bal += l.paise), state: "open", money: [], data: {} }));
}
