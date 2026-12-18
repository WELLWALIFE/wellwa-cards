"use client";
// "Your website is being made" (owner's new-user test, 16 Dec 2026): for the minute the server makes a paid website (lib/site-order.ts),
// Card & Website said "Make your website first" and the editor "Make your card first" — two different orders for one thing that was
// already happening. Both pages ask the order where it stands (GET /api/site/order) while there is no card, show this instead, and
// read again by themselves; `onReady` reloads the page the moment the website is there.
import { useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { api } from "@/lib/poster-client";
import type { OrderState } from "@/lib/site-order";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_SITE } from "@/lib/help-texts";

/** Paid and being made: a build running, or a paid order waiting for its build (the order page starts it). A Fresh start's order
 *  waits for its own Make button, so it is not "being made". */
const isMaking = (o: OrderState) => o.stage === "building" || (o.stage === "queued" && !o.fresh && !o.review);

/** null while asking; true while the website is being made. Only asks while `watch` (the page has no card). */
export function useSiteMaking(watch: boolean, onReady: () => void): boolean | null {
  const [making, setMaking] = useState<boolean | null>(null);
  useEffect(() => {
    if (!watch) return;
    let stop = false; let timer: ReturnType<typeof setTimeout> | undefined;
    let was = false;
    const look = async () => {
      const r = await api<OrderState>("/api/site/order").catch(() => null);
      if (stop) return;
      const now = !!r?.ok && isMaking(r.data);
      // It was being made and is not any more: made (or failed) — the page reads itself again (a whole reload: the api helper keeps
      // its last answer a moment, and re-reading got the old "no card" one — Card & Website said "Make your website first", 17 Dec 2026).
      if (was && !now) { setMaking(false); onReady(); return; }
      was = now; setMaking(now);
      if (now) timer = setTimeout(look, 5_000);
    };
    void look();
    return () => { stop = true; if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch]);
  return watch ? making : false;
}

export function SiteMakingNote({ hi }: { hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  return (
    <section className="space-y-3 rounded-xl border border-border p-4 text-center">
      <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-brand" />
      <p className="text-base font-bold">{T("Your website is being made — about a minute", "आपकी website बन रही है — लगभग एक मिनट")}</p>
      <p className="text-sm text-muted">{T("This page opens it by itself when it is ready.", "तैयार होते ही ये page उसे अपने आप खोल देगा।")}</p>
      <Link href="/poster/site/order" className="inline-block text-sm font-semibold text-brand-ink underline underline-offset-2">{T("See my order", "मेरा order देखें")}</Link>
    </section>
  );
}

/** "I want my website now" (owner, 16 Dec 2026): a made website that waits out its 24–48 hours goes live at once; whatever is still left
 *  the owner finishes himself in the editor. POST /api/site/order { op: "live" }. Shown on the order page and on Card & Website. */
export function LiveNowButton({ hi, onLive, className = "" }: { hi: boolean; onLive: () => void; className?: string }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true); setErr("");
    const r = await api<{ ok?: boolean; error?: string }>("/api/site/order", { method: "POST", json: { op: "live" } }).catch(() => null);
    setBusy(false);
    if (r?.ok) onLive(); else setErr(r?.data?.error || T("Could not do it now. Please try again.", "अभी नहीं हो पाया। फिर से कोशिश करें।"));
  };
  return (
    <div className={`space-y-1.5 ${className}`}>
      <button type="button" onClick={() => void go()} disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand px-4 py-3.5 text-base font-bold text-white disabled:opacity-60">
        {busy && <LoaderCircle className="h-5 w-5 animate-spin" />} {T("Make my website live now", "मेरी website अभी live करें")}
      </button>
      <p className="text-center text-xs text-muted">{T("Need it today? It goes live at once — whatever is left, you finish yourself in Edit website.", "आज ही चाहिए? अभी live हो जाएगी — जो बाकी है, वो आप Edit website में खुद पूरा कर लें।")}<HelpTip e={HELP_SITE.liveNow} hi={hi} /></p>
      {err && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-1.5 text-center text-xs font-semibold text-danger">{err}</p>}
    </div>
  );
}
