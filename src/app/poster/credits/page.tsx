"use client";
// "My credits": the balance with the packs (the same box as My plan's) and every credit spent, returned or added, month by month.
// First made 19 Dec 2026; the new look 27 Dec 2026 (owner: "Add credit ke saath naya credit wala page bhi").
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { CreditsBox, LedgerLineRow } from "@/components/poster/credits-box";
import { LineBox } from "@/components/poster/line-box";
import { byMonth, ledgerLine, thisMonth, type LedgerRow } from "@/lib/credit-ledger";
import { goBack } from "@/lib/nav-back";

type Show = "all" | "used" | "added";
export default function CreditsPage() {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const [data, setData] = useState<{ balance: number; rows: LedgerRow[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [show, setShow] = useState<Show>("all");
  const [now] = useState(() => Date.now());
  const load = useCallback(async () => {
    setFailed(false);
    const r = await api<{ balance: number; rows: LedgerRow[] }>("/api/poster/credits", { fresh: true }).catch(() => null);
    if (r?.ok) setData(r.data); else setFailed(true);
  }, []);
  useEffect(() => { void (async () => { if (!(await isLoggedIn())) { router.replace("/login?next=/poster/credits"); return; } void load(); })(); }, [router, load]);

  const head = (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => goBack(router, "/poster/plan")} aria-label={T("Back", "पीछे")} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
      <h1 className="flex-1 text-lg font-bold">{T("My credits", "मेरे credits")}</h1>
    </div>
  );
  if (!data) return (
    <div className="space-y-4">{head}
      {failed
        ? <div className="space-y-3 py-16 text-center"><p role="alert" className="text-sm text-danger">{T("Your credits could not be read. Check your internet and try again.", "आपके credits नहीं खुल पाए। Internet देखकर दोबारा try करें।")}</p><button type="button" onClick={() => void load()} className="grad-brand min-h-11 rounded-xl px-5 text-sm font-semibold text-white">{T("Try again", "दोबारा try करें")}</button></div>
        : <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
    </div>
  );
  const m = thisMonth(data.rows, now);
  const seen = data.rows.filter((r) => show === "all" || (show === "used" ? r.delta < 0 : r.delta > 0));
  const month = (k: string) => (k ? new Date(`${k}-15T00:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) : "");
  const chips: [Show, string][] = [["all", T("All", "सब")], ["used", T("Used", "लगे")], ["added", T("Came in", "आए")]];
  return (
    <div className="space-y-4 pb-2">
      {head}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <CreditsBox total={data.balance} history={false} onDone={() => void load()} />
        <LineBox title={T("Where they went and came from", "कहाँ लगे, कहाँ से आए")}>
          {m && data.rows.length > 0 && (
            <div className="grid grid-cols-2 divide-x divide-border">
              <div className="p-4"><p className="text-2xl font-extrabold tabular-nums">{m.used}</p><p className="text-xs text-muted">{T("used this month", "इस महीने लगे")}</p></div>
              <div className="p-4"><p className="text-2xl font-extrabold tabular-nums text-good">+{m.added}</p><p className="text-xs text-muted">{T("added this month", "इस महीने जुड़े")}</p></div>
            </div>
          )}
          {data.rows.some((r) => r.delta > 0) && data.rows.some((r) => r.delta < 0) && (
            <div role="group" aria-label={T("Which lines", "कौन-सी lines")} className="flex gap-2 px-4 py-2">
              {chips.map(([k, label]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`min-h-10 rounded-full px-4 text-sm font-semibold ${show === k ? "grad-brand text-white" : "border border-border text-muted"}`}>{label}</button>)}
            </div>
          )}
          {!data.rows.length && <p className="px-4 py-6 text-center text-sm text-muted">{T("Nothing yet. Make a reel or a product video and it is written here.", "अभी कुछ नहीं। Reel या product video बनाते ही यहाँ लिखा जाएगा।")}</p>}
          {byMonth(seen).map((g) => (
            <div key={g.key} className="divide-y divide-border">
              <p className="bg-surface2 px-4 py-1.5 text-xs font-bold text-muted">{month(g.key)}</p>
              {g.rows.map((r, i) => <LedgerLineRow key={i} r={r} hi={hi} />)}
            </div>
          ))}
          {data.rows.length >= 100 && <p className="px-4 py-3 text-xs text-muted">{T("The newest 100 lines are shown.", "सबसे नई 100 lines दिख रही हैं।")}</p>}
        </LineBox>
      </div>
      {data.rows.some((r) => ledgerLine(r.reason).back) && <p className="px-1.5 text-xs text-muted">{T("When something could not be made, its credits come back by themselves.", "कोई चीज़ नहीं बन पाई तो उसके credits अपने-आप वापस आ जाते हैं।")}</p>}
    </div>
  );
}
