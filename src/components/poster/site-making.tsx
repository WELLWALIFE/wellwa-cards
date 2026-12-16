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
      // It was being made and is not any more: made (or failed) — the page reads itself again.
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
