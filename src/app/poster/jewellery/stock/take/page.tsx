"use client";
// Stock-take by tag: scan (a USB scanner types the tag and Enter) or type the tag of every piece on the counter. The screen shows
// how many pieces of the stock were seen, which were NOT seen, and which scanned tags should not be here (sold, melted, of
// another counter, not a tag of this shop). It is a check list only: no piece is changed. The count is kept on this device, so a
// long count is not lost when the page is closed; "Start again" clears it.
import { noLoad } from "@/lib/say";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, LoaderCircle, RotateCcw, ScanBarcode, X } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { grams, type ItemType, type Purity } from "@/lib/jewellery";
import { toCsv } from "@/lib/jewellery-reports";
import { addScans, countersOf, missingRows, stockTake, tagsFrom, type OddWhy, type TakePiece } from "@/lib/jewellery-stock-take";

type Ans = { pieces: TakePiece[]; goneComplete: boolean; purities: Purity[]; items: ItemType[]; error?: string };

const keyOf = (as: string) => `jw-stock-take:${as || "me"}`;
function readSaved(as: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(keyOf(as)) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 50000) : []; } catch { return []; }
}
function writeSaved(as: string, list: string[]) {
  try { if (list.length) localStorage.setItem(keyOf(as), JSON.stringify(list)); else localStorage.removeItem(keyOf(as)); } catch { /* a full or closed store: the count still works on the screen */ }
}
function save(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Take() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const as = ws.as || "";
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [scanned, setScanned] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [counter, setCounter] = useState("");
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);
  const [showSeen, setShowSeen] = useState(false);

  const load = useCallback(async () => {
    const r = await api<Ans>(`/api/jewellery/stock/take${ws.q ? `?${ws.q}` : ""}`, { fresh: true });
    if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
    setErr(""); setD(r.data);
    // The count left on this device (a page closed in the middle of a long count).
    setScanned(readSaved(as));
  }, [ws.q, as]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  const res = useMemo(() => (d ? stockTake(d.pieces, scanned, counter) : null), [d, scanned, counter]);
  const counters = useMemo(() => (d ? countersOf(d.pieces) : []), [d]);
  const label = useMemo(() => Object.fromEntries((d?.purities ?? []).map((p) => [p.key, p.label])), [d]);
  const typeName = useMemo(() => Object.fromEntries((d?.items ?? []).map((i) => [i.key, hi ? i.hi : i.en])), [d, hi]);

  if (err && !d) return <ErrNote err={err} />;
  if (!d || !res) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const asQ = ws.q ? `?${ws.q}` : "";
  const what = (p: TakePiece) => [typeName[p.item_type] ?? p.item_type, label[p.purity] ?? p.purity, p.descr].filter(Boolean).join(" · ");
  const whyText = (w: OddWhy) => ({
    sold: T("the books say it is SOLD", "हिसाब में यह बिक चुका है"),
    melted: T("the books say it was melted / broken", "हिसाब में यह गलाया / तोड़ा गया है"),
    returned: T("the books say it went back to the supplier", "हिसाब में यह सप्लायर को वापस गया है"),
    approval: T("the books say it is out on approval", "हिसाब में यह पसंद के लिए बाहर है"),
    other_counter: T("it belongs to another counter", "यह दूसरे काउंटर का है"),
    unknown: T("not a tag of your stock", "यह आपके स्टॉक का टैग नहीं"),
  })[w];

  function add() {
    const tags = tagsFrom(text);
    if (!tags.length || !d) return;
    const a = addScans(scanned, tags);
    setScanned(a.list); writeSaved(as, a.list); setText("");
    // What the last scan was: found, seen before, or odd.
    const last = tags[tags.length - 1];
    const now = stockTake(d.pieces, a.list, counter);
    const odd = now.odd.find((o) => o.tag === last);
    const piece = d.pieces.find((p) => p.tag === last);
    if (tags.length > 1) setNote({ ok: true, t: T(`${a.fresh.length} tags added${a.repeats.length ? `, ${a.repeats.length} were already counted` : ""}.`, `${a.fresh.length} टैग जुड़े${a.repeats.length ? `, ${a.repeats.length} पहले से गिने थे` : ""}।`) });
    else if (odd) setNote({ ok: false, t: `${last}: ${whyText(odd.why)}` });
    else if (a.repeats.length) setNote({ ok: true, t: T(`${last} was already counted.`, `${last} पहले ही गिना जा चुका है।`) });
    else setNote({ ok: true, t: `✓ ${last}${piece ? ` · ${what(piece)} · ${grams(piece.net_mg)}` : ""}` });
  }
  function remove(tag: string) {
    const list = scanned.filter((t) => t !== tag);
    setScanned(list); writeSaved(as, list);
  }
  async function reset() {
    if (!(await confirmSheet({ title: T("Start the count again?", "गिनती दोबारा शुरू करें?"), body: T(`The ${scanned.length} tags counted so far are cleared from this screen. The stock itself does not change.`, `अब तक गिने ${scanned.length} टैग इस screen से हट जाएँगे। स्टॉक में कुछ नहीं बदलता।`), ok: T("Yes, start again", "हाँ, दोबारा शुरू"), danger: true }))) return;
    setScanned([]); writeSaved(as, []); setNote(null);
  }
  const done = res.expected > 0 && res.missing.length === 0;
  const row = "flex items-center justify-between gap-2 px-3 py-2";

  return (
    <div className="space-y-3">
      <Link href={`/poster/jewellery/stock${asQ}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Stock", "स्टॉक")}</Link>
      <h1 className="text-lg font-bold">{T("Stock-take by tag", "टैग से स्टॉक मिलान")}</h1>
      <p className="text-xs text-muted">{T("Scan or type the tag of every piece you can see. The list below shows the pieces not seen yet. Nothing in your stock is changed here: it is only a check list.", "जो भी पीस सामने है उसका टैग scan करें या लिखें। नीचे वे पीस दिखेंगे जो अभी नहीं दिखे। यहाँ आपके स्टॉक में कुछ नहीं बदलता: यह सिर्फ़ जाँच की सूची है।")}</p>
      {err && <p className="text-sm font-semibold text-danger">{err}</p>}

      {counters.length > 0 && (
        <label className="flex items-center gap-2 text-sm"><span className="text-muted">{T("Count", "गिनें")}</span>
          <select value={counter} onChange={(e) => setCounter(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-2 text-sm">
            <option value="">{T("The whole shop", "पूरी दुकान")}</option>
            {counters.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      )}

      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl border-2 border-dashed border-brand/40 bg-surface px-3"><ScanBarcode className="h-4 w-4 text-brand" /><input autoFocus value={text} onChange={(e) => setText(e.target.value.toUpperCase())} placeholder={T("Scan or type the tag (e.g. RI00017)", "टैग scan करें या लिखें (जैसे RI00017)")} className="w-full bg-transparent py-2.5 text-sm outline-none" /></label>
        <button type="submit" disabled={!text.trim()} className="rounded-xl grad-brand px-4 text-sm font-semibold text-white disabled:opacity-50">{T("Count", "गिनें")}</button>
      </form>
      {note && <p className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-border bg-surface p-3"><p className="text-[11px] text-muted">{T("Seen", "दिखे")}</p><p className="text-base font-bold tabular-nums text-good">{res.seen.length} <span className="text-xs font-normal text-muted">/ {res.expected}</span></p></div>
        <div className="rounded-2xl border border-border bg-surface p-3"><p className="text-[11px] text-muted">{T("Not seen yet", "अभी नहीं दिखे")}</p><p className={`text-base font-bold tabular-nums ${res.missing.length ? "text-danger" : ""}`}>{res.missing.length}</p></div>
        <div className="rounded-2xl border border-border bg-surface p-3"><p className="text-[11px] text-muted">{T("Should not be here", "यहाँ नहीं होने चाहिए")}</p><p className={`text-base font-bold tabular-nums ${res.odd.length ? "text-amber-700" : ""}`}>{res.odd.length}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {res.missing.length > 0 && <button type="button" onClick={() => save(`stock_not_seen${counter ? `_${counter.replace(/[^A-Za-z0-9]+/g, "_")}` : ""}.csv`, toCsv(missingRows(res.missing, (k) => label[k] ?? k)))} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><Download className="h-3.5 w-3.5" /> {T("Download the not-seen list", "न दिखे पीस की सूची डाउनलोड")}</button>}
        {scanned.length > 0 && <button type="button" onClick={() => void reset()} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-danger"><RotateCcw className="h-3.5 w-3.5" /> {T("Start again", "दोबारा शुरू")}</button>}
      </div>
      {!d.goneComplete && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{T("Very many old pieces: a very old sold tag may show as “not a tag of your stock”.", "बहुत सारे पुराने पीस: बहुत पुराना बिका टैग “आपके स्टॉक का टैग नहीं” दिख सकता है।")}</p>}

      {res.expected === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">{T("No pieces in stock here. Add your pieces in Stock first: each gets a tag to scan.", "यहाँ स्टॉक में कोई पीस नहीं। पहले Stock में पीस चढ़ाएँ: हर पीस को scan करने का टैग मिलेगा।")}</p>
      ) : done ? (
        <p className="rounded-xl bg-good/10 px-3 py-2 text-sm font-semibold text-good">{T(`All ${res.expected} pieces were seen.`, `सारे ${res.expected} पीस दिख गए।`)}</p>
      ) : null}

      {res.odd.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-bold text-amber-800">{T("Scanned, but should not be here", "Scan हुए, पर यहाँ नहीं होने चाहिए")}</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-amber-300 bg-amber-50/50">
            {res.odd.map((o) => (
              <li key={o.tag} className={row}>
                <span className="min-w-0"><span className="block text-sm font-bold">{o.tag}</span><span className="block text-[11px] text-muted">{whyText(o.why)}{o.piece ? ` · ${what(o.piece)}${o.piece.counter ? ` · ${o.piece.counter}` : ""}` : ""}</span></span>
                <button type="button" onClick={() => remove(o.tag)} aria-label={T(`Remove ${o.tag} from the count`, `${o.tag} गिनती से हटाएँ`)} className="shrink-0 text-muted"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-muted">{T("Open the piece in Stock to correct its status, or the bill it was sold on.", "पीस को Stock में खोलकर उसका status ठीक करें, या वह बिल देखें जिस पर वह बिका।")}</p>
        </section>
      )}

      {res.missing.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-bold">{T("Not seen yet", "अभी नहीं दिखे")} <span className="font-normal text-muted">· {res.missing.length} · {grams(res.missing.reduce((a, p) => a + p.net_mg, 0))}</span></h2>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
            {res.missing.slice(0, 500).map((p) => (
              <li key={p.tag} className={row}>
                <span className="min-w-0"><span className="block text-sm font-bold">{p.tag}</span><span className="block truncate text-[11px] text-muted">{what(p)}{p.counter ? ` · ${p.counter}` : ""}</span></span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{grams(p.net_mg)}</span>
              </li>
            ))}
          </ul>
          {res.missing.length > 500 && <p className="text-[11px] text-muted">{T("The first 500 are shown. The download has all of them.", "पहले 500 दिख रहे हैं। डाउनलोड में सब हैं।")}</p>}
        </section>
      )}

      {res.onApproval.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-bold">{T("Out on approval (not counted as missing)", "पसंद के लिए बाहर (गायब में नहीं गिने)")} <span className="font-normal text-muted">· {res.onApproval.length}</span></h2>
          <p className="text-[11px] text-muted">{res.onApproval.slice(0, 60).map((p) => p.tag).join(", ")}{res.onApproval.length > 60 ? "…" : ""}</p>
        </section>
      )}

      {res.seen.length > 0 && (
        <section className="space-y-1">
          <button type="button" onClick={() => setShowSeen(!showSeen)} className="text-xs font-semibold text-brand-ink">{showSeen ? "−" : "+"} {T(`Seen: ${res.seen.length} pieces`, `दिखे: ${res.seen.length} पीस`)}</button>
          {showSeen && (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {res.seen.slice(0, 500).map((p) => (
                <li key={p.tag} className={row}>
                  <span className="min-w-0"><span className="block text-sm font-bold">{p.tag}</span><span className="block truncate text-[11px] text-muted">{what(p)}</span></span>
                  <button type="button" onClick={() => remove(p.tag)} aria-label={T(`Remove ${p.tag} from the count`, `${p.tag} गिनती से हटाएँ`)} className="shrink-0 text-muted"><X className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default function StockTakePage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Take /></Suspense>;
}
