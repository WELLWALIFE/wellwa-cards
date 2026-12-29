// A customer's account statement as a sheet (owner, 29 Dec 2026: Vyapar's strongest — the party statement as a PDF on WhatsApp in one
// tap). The pure part: the HTML of the statement from the ledger (lib/ledger.ts); lib/ledger-server.ts turns it into a PDF and sends it.
// Tested in ledger-pdf.test.mjs.
import type { Ledger } from "@/lib/ledger";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
const rs = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const nice = (d: string) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
export type StatementShop = { name: string; address?: string; phone?: string; gstin?: string };
export type StatementOf = { name: string; phone: string };

/** The statement: the shop on top, the customer, every bill and payment with the running balance, the totals, and what is due in words. */
export function ledgerHtml(l: Ledger, who: StatementOf, shop: StatementShop, today: string, hi = false): string {
  const T = (en: string, h: string) => (hi ? h : en);
  const rows = l.rows.map((r) => `<tr><td>${nice(r.day)}</td><td>${esc(r.code)}${r.note ? `<br><small>${esc(r.note)}</small>` : ""}</td><td class="n">${r.debit ? rs(r.debit) : ""}</td><td class="n">${r.credit ? rs(r.credit) : ""}</td><td class="n b">${rs(r.balance)}</td></tr>`).join("");
  const due = l.balance > 0 ? `<p class="due">${T("Balance to pay", "बाक़ी")}: <b>${rs(l.balance)}</b></p>` : `<p class="ok">${T("Nothing to pay — thank you.", "कुछ बाक़ी नहीं — धन्यवाद।")}</p>`;
  return `<!doctype html><html lang="${hi ? "hi" : "en"}"><head><meta charset="utf-8"><title>${esc(T("Account statement", "खाते का विवरण"))} — ${esc(who.name || who.phone)}</title>
<style>
  body { font-family: Arial, "Noto Sans", "Noto Sans Devanagari", sans-serif; color: #111; font-size: 11pt; margin: 0; }
  h1 { font-size: 15pt; margin: 0 0 2mm; } h2 { font-size: 12pt; margin: 6mm 0 2mm; } .muted { color: #555; font-size: 9.5pt; }
  .head { display: flex; justify-content: space-between; gap: 8mm; border-bottom: 2px solid #111; padding-bottom: 3mm; }
  table { width: 100%; border-collapse: collapse; margin-top: 4mm; font-size: 10pt; } th, td { padding: 1.6mm 2mm; border-bottom: 1px solid #ddd; text-align: left; vertical-align: top; }
  th { background: #f3f3f3; font-size: 9pt; } td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; } td.b { font-weight: bold; } small { color: #666; }
  tfoot td { border-top: 2px solid #111; border-bottom: 0; font-weight: bold; }
  .due { font-size: 13pt; margin: 5mm 0 0; } .ok { font-size: 12pt; color: #15803d; margin: 5mm 0 0; } .foot { margin-top: 8mm; font-size: 9pt; color: #666; }
</style></head><body>
<div class="head"><div><h1>${esc(shop.name)}</h1>${shop.address ? `<div class="muted">${esc(shop.address)}</div>` : ""}<div class="muted">${[shop.phone ?? "", shop.gstin ? `GSTIN ${shop.gstin}` : ""].filter(Boolean).map((v) => esc(v)).join(" · ")}</div></div>
<div style="text-align:right"><h1>${esc(T("Account statement", "खाते का विवरण"))}</h1><div class="muted">${T("As on", "तारीख़")} ${nice(today)}</div></div></div>
<h2>${esc(who.name || T("Customer", "ग्राहक"))} <span class="muted">· ${esc(who.phone.replace(/^\+91/, ""))}</span></h2>
<table><thead><tr><th>${T("Date", "तारीख़")}</th><th>${T("Bill", "बिल")}</th><th class="n">${T("Bill amount", "बिल की रक़म")}</th><th class="n">${T("Received", "जमा")}</th><th class="n">${T("Balance", "बाक़ी")}</th></tr></thead>
<tbody>${rows || `<tr><td colspan="5" class="muted">${T("No bill yet.", "अभी कोई बिल नहीं।")}</td></tr>`}</tbody>
<tfoot><tr><td colspan="2">${T("Total", "कुल")}</td><td class="n">${rs(l.billed)}</td><td class="n">${rs(l.paid)}</td><td class="n">${rs(l.balance)}</td></tr></tfoot></table>
${due}
<p class="foot">${T("Made by Shubhora for", "Shubhora से बना, के लिए")} ${esc(shop.name)} · ${l.rows.length} ${T("entries", "entries")}</p>
</body></html>`;
}
/** The WhatsApp line that goes with the file. */
export function statementCaption(l: Ledger, who: StatementOf, shop: string, hi = true): string {
  const r = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  return hi ? `🙏 ${who.name || "ग्राहक"} जी, ${shop} में आपके खाते का विवरण (PDF)। कुल बिल ${r(l.billed)} · जमा ${r(l.paid)} · ${l.balance > 0 ? `*बाक़ी ${r(l.balance)}*` : "कुछ बाक़ी नहीं ✅"}`
    : `Hello ${who.name || ""}, your account statement at ${shop} (PDF). Billed ${r(l.billed)} · received ${r(l.paid)} · ${l.balance > 0 ? `*balance ${r(l.balance)}*` : "nothing to pay ✅"}`;
}
export const statementFileName = (phone: string, today: string) => `statement_${phone.replace(/\D/g, "").slice(-10)}_${today}.pdf`;
