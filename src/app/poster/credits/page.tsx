"use client";
// "My credits" (19 Dec 2026, learned from Scalio's Billing): the balance, the packs, and every credit spent or returned.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ChevronLeft, Coins } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { AddCredits } from "@/components/poster/add-credits";
import { goBack } from "@/lib/nav-back";

type Row = { delta: number; reason: string; at: string };

/** A ledger reason ("reel", "photoshoot-refund", "purchase") in plain words. */
function label(reason: string, hi: boolean): string {
  const r = reason.replace(/[:].*$/, "");
  const refund = /-refund$|-unused$|^failed$|cancel/.test(r);
  const base = r.replace(/-(refund|unused)$/, "");
  const T: [RegExp, string, string][] = [
    [/^purchase/, "Credits ख़रीदे", "Credits bought"], [/^welcome/, "Welcome bonus", "Welcome bonus"], [/^(manual|admin|franchise|grant|topup|bonus)/, "Shubhora ने जोड़े", "Added by Shubhora"],
    [/^partner/, "Partner bonus", "Partner bonus"], [/^(monthly|plan|subscription)/, "Plan के credits", "Plan credits"],
    [/^poster-remake/, "Poster में बदलाव", "Poster change"], [/^idea-post/, "Idea से post", "Post from my idea"], [/^photoshoot/, "Product photoshoot", "Product photoshoot"],
    [/^reel/, "Reel", "Reel"], [/^explainer/, "लंबा video", "Long video"], [/^(ad-|ad$|banner)/, "Product video / ad", "Product video / ad"],
    [/write-again/, "AI से दोबारा लिखा", "AI rewrite"], [/(site|website)/, "Website photo / AI", "Website photo / AI"], [/product/, "Product photo", "Product photo"],
    [/logo/, "Logo", "Logo"], [/premium-design/, "Premium design", "Premium design"], [/ai-card/, "AI card", "AI card"],
  ];
  const m = T.find(([re]) => re.test(base));
  const name = m ? (hi ? m[1] : m[2]) : base.replace(/[-_]/g, " ");
  return refund ? (hi ? `${name} — वापस मिले` : `${name} — returned`) : name;
}

export default function CreditsPage() {
  const { lang } = useT(); const hi = lang !== "en";
  const router = useRouter();
  const [data, setData] = useState<{ balance: number; rows: Row[] } | null>(null);
  const load = () => api<{ balance: number; rows: Row[] }>("/api/poster/credits", { fresh: true }).then((r) => setData(r.ok ? r.data : { balance: 0, rows: [] })).catch(() => setData({ balance: 0, rows: [] }));
  useEffect(() => { void (async () => { if (!(await isLoggedIn())) { router.replace("/login?next=/poster/credits"); return; } void load(); })(); }, [router]);

  if (!data) return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const when = (s: string) => { const d = new Date(s); return isNaN(+d) ? "" : d.toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/settings")} aria-label={hi ? "पीछे" : "Back"} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="text-lg font-bold flex-1">{hi ? "मेरे credits" : "My credits"}</h1>
      </div>
      <div className="rounded-xl border border-border p-4 text-center">
        <Coins className="mx-auto h-6 w-6 text-brand" />
        <p className="mt-1 text-3xl font-bold">{data.balance}</p>
        <p className="text-xs text-muted">{hi ? "credits अभी आपके पास" : "credits you have now"}</p>
      </div>
      <AddCredits have={data.balance} onDone={() => void load()} />
      <div className="rounded-xl border border-border">
        <p className="border-b border-border px-3 py-2 text-sm font-semibold">{hi ? "Credits कहाँ लगे, कहाँ से आए" : "Where credits went and came from"}</p>
        {!data.rows.length && <p className="px-3 py-4 text-sm text-muted">{hi ? "अभी कुछ नहीं।" : "Nothing yet."}</p>}
        <ul className="divide-y divide-border">
          {data.rows.map((r, i) => (
            <li key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="min-w-0"><span className="block truncate">{label(r.reason, hi)}</span><span className="block text-[11px] text-muted">{when(r.at)}</span></span>
              <b className={r.delta > 0 ? "text-good" : ""}>{r.delta > 0 ? `+${r.delta}` : r.delta}</b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
