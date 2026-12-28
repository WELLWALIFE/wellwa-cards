"use client";
// On the receipt of an order that is not paid yet, or that nobody could look up just now (app/wo/[id]): asks how it stands, often at first and
// then less, and draws the page again when that changes. Asks at once when the customer comes back to the page from their UPI app.
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

export function OrderWait({ id, t, state, hi }: { id: string; t: string; state: "open" | "off" | "silent"; hi: boolean }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    let timer = 0, turn = 0, gone = false, busy = false;
    const ask = async () => {
      if (busy) return;
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") {
        turn += 1; busy = true;
        const j = (await fetch(`/api/shop/pay?id=${id}&t=${t}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null)) as { state?: string } | null;
        busy = false;
        if (gone) return;
        if (j?.state && j.state !== state) { location.reload(); return; }
      }
      // Every 5 seconds for a minute and a half, then every half minute for about ten minutes.
      if (turn >= 38) { setOn(false); return; }
      timer = window.setTimeout(() => void ask(), turn < 18 ? 5000 : 30_000);
    };
    const back = () => { if (document.visibilityState === "visible") void ask(); };
    timer = window.setTimeout(() => void ask(), 5000);
    document.addEventListener("visibilitychange", back);
    return () => { gone = true; window.clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
  }, [id, t, state]);
  return on
    ? <p role="status" className="flex items-center justify-center gap-2 text-[15px] text-neutral-700"><Loader2 className="h-4 w-4 animate-spin" />{hi ? "Payment check हो रहा है…" : "Checking the payment…"}</p>
    : <button type="button" onClick={() => location.reload()} className="mx-auto block min-h-[44px] px-4 text-[15px] font-semibold underline">{hi ? "फिर से check करें" : "Check again"}</button>;
}
