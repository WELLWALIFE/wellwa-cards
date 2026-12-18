"use client";
// One "are you sure" box before credits are spent: balance now − this cost = what is left. Learned from Scalio (Dec 2026).
// confirmSpend() resolves true on "Yes, make it", false on cancel. With no balance known it still shows the cost.
// A balance below the cost resolves true at once: the server answers 402 and the page shows its own Add credits box.
import { createRoot } from "react-dom/client";
import { Coins } from "lucide-react";

type Opts = { cost: number; have?: number | null; what?: string; hi?: boolean; maxCost?: number };

function Box({ cost, have, what, hi, maxCost, done }: Opts & { done: (ok: boolean) => void }) {
  const left = typeof have === "number" ? have - (maxCost ?? cost) : null;
  const range = maxCost && maxCost > cost ? `${cost}–${maxCost}` : `${cost}`;
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/50 p-4" onClick={() => done(false)}>
      <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2"><Coins className="h-5 w-5 text-brand" /><p className="text-base font-bold">{what || (hi ? "बनाना शुरू करें?" : "Start making?")}</p></div>
        <div className="rounded-xl bg-brand-soft/60 p-3 text-sm space-y-1.5">
          {typeof have === "number" && <div className="flex justify-between"><span className="text-muted">{hi ? "अभी आपके पास" : "You have now"}</span><span className="font-semibold">{have}</span></div>}
          <div className="flex justify-between"><span className="text-muted">{hi ? "इसमें लगेंगे" : "This uses"}</span><span className="font-semibold">− {range}</span></div>
          {left !== null && <div className="flex justify-between border-t border-border pt-1.5"><span className="font-semibold">{hi ? "बाद में बचेंगे" : "Left after"}</span><span className="font-bold">{Math.max(0, left)}</span></div>}
        </div>
        {maxCost && maxCost > cost && <p className="text-[11px] text-muted">{hi ? "जो न लगे वो credits अपने-आप वापस आ जाते हैं।" : "Any credits not used come back by themselves."}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => done(false)} className="flex-1 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold">{hi ? "रुकें" : "Cancel"}</button>
          <button type="button" autoFocus onClick={() => done(true)} className="flex-1 rounded-xl grad-brand px-3 py-2.5 text-sm font-bold text-white">{hi ? "हाँ, बनाओ" : "Yes, make it"}</button>
        </div>
      </div>
    </div>
  );
}

export function confirmSpend(o: Opts): Promise<boolean> {
  if (typeof window === "undefined" || !(o.cost > 0)) return Promise.resolve(true);
  if (typeof o.have === "number" && o.have < o.cost) return Promise.resolve(true);
  return new Promise((resolve) => {
    const el = document.createElement("div"); document.body.appendChild(el);
    const root = createRoot(el);
    const done = (ok: boolean) => { root.unmount(); el.remove(); resolve(ok); };
    root.render(<Box {...o} done={done} />);
  });
}
