"use client";
// On the Reports screen: what the stock in hand is worth at the last saved rate (by metal and purity, the metal's value only),
// and, for the owner, the profit on the tagged pieces sold in the days picked whose cost was typed. Reads only
// (GET /api/jewellery/reports/stock; the maths is lib/jewellery-stock-value.ts).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { api } from "@/lib/poster-client";
import { grams, inr } from "@/lib/jewellery";
import { toCsv } from "@/lib/jewellery-reports";
import { stockValueRows, type StockValue, type TagProfit } from "@/lib/jewellery-stock-value";

type Ans = { value: StockValue; rateDay: string | null; today: string; range: { from: string; to: string }; owner: boolean; profit: TagProfit | null; profitComplete: boolean; error?: string };

function save(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function StockValueCard({ q, from, to, hi }: { /** the workspace query ("as=…" or "") */ q: string; from: string; to: string; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [got, setGot] = useState<{ key: string; d: Ans | null; err: string } | null>(null);
  const key = `${q}|${from}|${to}`;
  useEffect(() => {
    let live = true;
    void (async () => {
      const p = new URLSearchParams(q); p.set("from", from); p.set("to", to);
      const r = await api<Ans>(`/api/jewellery/reports/stock?${p}`, { fresh: true });
      if (live) setGot({ key, d: r.ok ? r.data : null, err: r.ok ? "" : r.data?.error || "" });
    })();
    return () => { live = false; };
  }, [key, q, from, to]);
  const card = "rounded-2xl border border-border bg-surface p-3";
  const th = "px-2 py-1.5 text-left text-[11px] font-semibold text-muted";
  const td = "px-2 py-1.5 tabular-nums";
  if (!got) return null;
  if (!got.d) return <p className="text-xs font-semibold text-danger">{got.err || T("Could not load the stock value.", "स्टॉक की कीमत नहीं खुली।")}</p>;
  const d = got.d, v = d.value, p = d.profit;
  const stale = got.key !== key;
  const metalName: Record<string, string> = { gold: T("Gold", "सोना"), silver: T("Silver", "चाँदी"), platinum: T("Platinum", "प्लैटिनम") };
  const asQ = q ? `?${q}` : "";
  return (
    <>
      <section className={`${card} space-y-2 ${stale ? "opacity-60" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">{T("Stock in hand today", "आज हाथ में स्टॉक")}</h2>
          {v.rows.length > 0 && <button type="button" onClick={() => save(`stock_value_${d.today}.csv`, toCsv(stockValueRows(v, d.owner)))} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"><Download className="h-3.5 w-3.5" /> CSV</button>}
        </div>
        {v.rows.length === 0 ? (
          <p className="text-xs text-muted">{T("No tagged stock yet. Add your pieces in Stock and their weight and value show here.", "अभी टैग वाला स्टॉक नहीं। Stock में पीस चढ़ाएँ, तो उनका वज़न और कीमत यहाँ दिखेगी।")} <Link href={`/poster/jewellery/stock/new${asQ}`} className="font-semibold text-brand-ink underline">{T("Add stock", "स्टॉक चढ़ाएँ")}</Link></p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {v.byMetal.map((m) => (
                <div key={m.metal} className="rounded-xl bg-surface2/60 p-2">
                  <p className="text-[11px] text-muted">{metalName[m.metal] ?? m.metal} · {m.pieces} {T("pcs", "पीस")}</p>
                  <p className="text-base font-bold tabular-nums">{inr(m.value)}</p>
                  <p className="text-[11px] text-muted">{T("net", "शुद्ध वज़न")} {grams(m.netMg)} · fine {grams(m.fineMg)}</p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm"><thead><tr><th className={th}>Purity</th><th className={th}>{T("Pcs", "पीस")}</th><th className={th}>{T("Net", "शुद्ध")}</th><th className={th}>Fine</th><th className={th}>{T("Rate / 10 g", "रेट / 10 g")}</th><th className={th}>{T("Value", "कीमत")}</th>{d.owner && <th className={th}>{T("Cost typed", "लिखी लागत")}</th>}</tr></thead>
                <tbody>
                  {v.rows.map((r) => <tr key={r.purity} className="border-t border-border"><td className={td}>{r.label}</td><td className={td}>{r.pieces}</td><td className={td}>{grams(r.netMg)}</td><td className={td}>{grams(r.fineMg)}</td><td className={td}>{r.rate ? inr(r.rate * 10) : "-"}</td><td className={td}>{r.rate ? inr(r.value) : "-"}</td>{d.owner && <td className={td}>{r.costPieces ? `${inr(r.cost)} (${r.costPieces})` : "-"}</td>}</tr>)}
                  <tr className="border-t-2 border-border font-bold"><td className={td}>{T("Total", "कुल")}</td><td className={td}>{v.total.pieces}</td><td className={td} /><td className={td} /><td className={td} /><td className={td}>{inr(v.total.value)}</td>{d.owner && <td className={td}>{v.total.costPieces ? `${inr(v.total.cost)} (${v.total.costPieces})` : "-"}</td>}</tr>
                </tbody></table>
            </div>
            <p className="text-[11px] text-muted">
              {d.rateDay ? T(`Net weight at the rate saved on ${d.rateDay}${d.rateDay !== d.today ? " (today's rate is not set)" : ""}. `, `शुद्ध वज़न, ${d.rateDay} को डाले रेट पर${d.rateDay !== d.today ? " (आज का रेट नहीं डला)" : ""}। `) : T("No rate is saved yet, so there is no value. Set today's rate. ", "अभी कोई रेट नहीं डला, इसलिए कीमत नहीं बनी। आज का रेट डालें। ")}
              {T("It is the value of the metal only: making, stones and GST are not counted. Pieces out on approval are counted.", "यह सिर्फ़ धातु की कीमत है: मेकिंग, नग और GST नहीं जुड़े। पसंद के लिए बाहर गए पीस गिने गए हैं।")}
              {v.total.unpriced > 0 ? T(` ${v.total.unpriced} pieces have no rate for their purity and are not in the value.`, ` ${v.total.unpriced} पीस की purity का रेट नहीं है, वे कीमत में नहीं जुड़े।`) : ""}
              {d.owner && v.total.costPieces < v.total.pieces ? T(` Cost is typed on ${v.total.costPieces} of ${v.total.pieces} pieces.`, ` लागत ${v.total.pieces} में से ${v.total.costPieces} पीस पर लिखी है।`) : ""}
            </p>
          </>
        )}
      </section>

      {d.owner && p && (
        <section className={`${card} space-y-2 ${stale ? "opacity-60" : ""}`}>
          <h2 className="text-sm font-bold">{T("Profit on tagged pieces", "टैग वाले पीस पर मुनाफ़ा")} <span className="font-normal text-muted">· {d.range.from === d.range.to ? d.range.from : `${d.range.from} → ${d.range.to}`}</span></h2>
          {p.pieces === 0 ? (
            <p className="text-xs text-muted">{T("No tagged piece with a typed cost was sold in these days. Type the cost when you add a piece to stock, and its profit shows here after it is billed by its tag.", "इन दिनों में लागत लिखा कोई टैग वाला पीस नहीं बिका। स्टॉक चढ़ाते समय लागत लिखें, और टैग से बिल बनने पर उसका मुनाफ़ा यहाँ दिखेगा।")}</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <p><span className="block text-[11px] text-muted">{T("Sold for (before GST)", "बिका (GST से पहले)")} · {p.pieces} {T("pcs", "पीस")}</span><b className="tabular-nums">{inr(p.sale)}</b></p>
                <p><span className="block text-[11px] text-muted">{T("Cost typed", "लिखी लागत")}</span><b className="tabular-nums">{inr(p.cost)}</b></p>
                <p><span className="block text-[11px] text-muted">{p.profit < 0 ? T("Loss", "घाटा") : T("Profit", "मुनाफ़ा")}</span><b className={`tabular-nums ${p.profit < 0 ? "text-danger" : "text-good"}`}>{inr(p.profit)}</b></p>
              </div>
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-sm"><thead><tr><th className={th}>{T("Tag", "टैग")}</th><th className={th}>{T("Bill", "बिल")}</th><th className={th}>{T("Sold for", "बिका")}</th><th className={th}>{T("Cost", "लागत")}</th><th className={th}>{T("Profit", "मुनाफ़ा")}</th></tr></thead>
                  <tbody>{p.rows.slice(0, 200).map((r) => <tr key={`${r.code}:${r.tag}`} className="border-t border-border"><td className={td}>{r.tag}</td><td className={td}>{r.code}</td><td className={td}>{inr(r.sale)}</td><td className={td}>{inr(r.cost)}</td><td className={`${td} ${r.profit < 0 ? "text-danger" : ""}`}>{inr(r.profit)}</td></tr>)}</tbody></table>
              </div>
            </>
          )}
          <p className="text-[11px] text-muted">
            {T("Only pieces billed by their tag whose cost you typed are counted. Sold for = the piece's share of the bill before GST, after the discount.", "सिर्फ़ वे पीस गिने हैं जो टैग से बिके और जिनकी लागत आपने लिखी। बिका = बिल में उस पीस का हिस्सा, GST से पहले, छूट के बाद।")}
            {p.noCost > 0 ? T(` ${p.noCost} tagged pieces sold have no cost typed.`, ` ${p.noCost} बिके टैग वाले पीस की लागत नहीं लिखी।`) : ""}
            {p.untagged > 0 ? T(` ${p.untagged} bill lines had no tag.`, ` ${p.untagged} बिल लाइन बिना टैग की थीं।`) : ""}
            {!d.profitComplete ? T(" Very many bills: pick fewer days for the exact figure.", " बहुत ज़्यादा बिल: सही आँकड़े के लिए कम दिन चुनें।") : ""}
            {p.rows.length > 200 ? T(" The first 200 pieces are listed.", " पहले 200 पीस दिख रहे हैं।") : ""}
          </p>
        </section>
      )}
    </>
  );
}
