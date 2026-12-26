"use client";
// Credits in one box (owner, 27 Dec 2026: "Home par add credit ka option, aur wo My plan se connect ho"): what is left and what it is
// enough for, the packs to buy right here, and the newest lines of where they went. Home's button opens My plan on this box
// (?go=credits); the credits page (/poster/credits) shows the same box beside the whole history.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Coins } from "lucide-react";
import { AddCredits } from "@/components/poster/add-credits";
import { LineBox } from "@/components/poster/line-box";
import { api } from "@/lib/poster-client";
import { ledgerLine, type LedgerRow } from "@/lib/credit-ledger";
import { adCredits, reelCredits } from "@/lib/media/ad-pricing";
import { useT } from "@/lib/poster-i18n";

export function CreditsBox({ total, bonus = 0, bonusTill = "", order, ring, history = true, onDone }: {
  total: number; /** the part that came with the plan; used first */ bonus?: number; bonusTill?: string; order?: string; ring?: boolean; /** the newest lines and the way to all of them (not on that page itself) */ history?: boolean; onDone: () => void;
}) {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const n = (x: number) => x.toLocaleString("en-IN");
  const reels = Math.floor(total / reelCredits(15)), ads = Math.floor(total / adCredits(10));
  const [rows, setRows] = useState<LedgerRow[]>([]);
  useEffect(() => { if (history) api<{ rows?: LedgerRow[] }>("/api/poster/credits").then((r) => { if (r.ok) setRows(r.data.rows ?? []); }).catch(() => undefined); }, [history, total]);
  return (
    <LineBox title="Credits" id="credits" order={order} ring={ring}>
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><Coins className="h-6 w-6" /></span>
          <div className="min-w-0">
            <p className="text-3xl font-extrabold leading-none tabular-nums">{n(total)}</p>
            <p className="mt-1 text-[13px] text-muted">{bonus > 0
              ? T(`${n(bonus)} bonus${bonusTill ? ` till ${bonusTill}` : ""}, used first · ${n(total - bonus)} bought`, `${n(bonus)} bonus${bonusTill ? ` ${bonusTill} तक` : ""}, पहले यही लगते हैं · ${n(total - bonus)} ख़रीदे हुए`)
              : T("credits you have now", "credits अभी आपके पास")}</p>
          </div>
        </div>
        <p className="rounded-xl bg-surface2 px-3 py-2 text-[13px] text-ink">{ads > 0
          ? T(`Enough for about ${n(reels)} reels of 15 seconds, or ${n(ads)} product ${ads === 1 ? "video" : "videos"} of 10 seconds.`, `इनसे 15 second की क़रीब ${n(reels)} reel, या 10 second के ${n(ads)} product video बन सकते हैं।`)
          : T(`A 15-second reel takes ${reelCredits(15)} credits, a 10-second product video ${adCredits(10)}.`, `15 second की reel में ${reelCredits(15)} credits लगते हैं, 10 second के product video में ${adCredits(10)}।`)}</p>
        <AddCredits bare onDone={onDone} />
      </div>
      {history && rows.slice(0, 3).map((r, i) => <LedgerLineRow key={i} r={r} hi={hi} />)}
      {history && <Link href="/poster/credits" className="flex min-h-12 items-center justify-between gap-2 px-4 text-sm font-semibold text-brand-ink">{T("Where all my credits went", "सारे credits कहाँ लगे")} <ChevronRight className="h-4 w-4 text-faint" /></Link>}
    </LineBox>
  );
}

/** One line of the history: what it was, when, and how many. */
export function LedgerLineRow({ r, hi }: { r: LedgerRow; hi: boolean }) {
  const x = ledgerLine(r.reason), d = new Date(r.at);
  const when = isNaN(+d) ? "" : d.toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-2 text-sm">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface2 text-lg">{x.emoji}</span>
      <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug">{hi ? x.hi : x.en}</span><span className="block text-xs text-muted">{x.back ? (hi ? "वापस मिले · " : "came back · ") : ""}{when}</span></span>
      <b className={`shrink-0 tabular-nums ${r.delta > 0 ? "text-good" : "text-ink"}`}>{r.delta > 0 ? `+${r.delta}` : `−${Math.abs(r.delta)}`}</b>
    </div>
  );
}
