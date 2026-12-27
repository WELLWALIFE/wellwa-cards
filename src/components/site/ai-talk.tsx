"use client";
// The AI Manager at work, played by itself on the public pages (owner, 27 Dec 2026: a visitor must see what Shubhora is). It goes as in the
// app: the owner says it, a card says exactly what will change, nothing happens before "Yes, do it", then it is done. Only things the
// manager really does (lib/gm-tell-calc.ts). The names and figures are samples. Stands still for "reduce motion" and off the screen.
import { useEffect, useRef, useState } from "react";
import { Check, Mic, SendHorizontal, Sparkles } from "lucide-react";

type Scene = { chip: string; say: string; card: string; lines: string[]; done: string };
const SCENES: Scene[] = [
  { chip: "Make a bill", say: "Sharma ji ka 2 ceiling fan ka bill banao", card: "A bill for Sharma ji", lines: ["Ceiling fan × 2 at ₹1,800", "Total ₹3,600, not paid yet"], done: "The bill is ready. Open it, or send it on WhatsApp." },
  { chip: "Collect dues", say: "Jinka paisa baaki hai sabko yaad dila do", card: "A payment reminder to 3 customers", lines: ["Mahesh ₹9,200 · Kavita ₹5,600 · Imran ₹3,600", "From your shop's WhatsApp"], done: "Reminders sent to 3 customers." },
  { chip: "Change the website", say: "Website par cotton saree ka daam 950 kar do", card: "Change the price: Cotton saree", lines: ["Now ₹900", "New price ₹950"], done: "Cotton saree is ₹950 on your website now." },
  { chip: "Give work", say: "Ramesh ko bolo shaam 5 baje tak naya board laga de", card: "Work for Ramesh", lines: ["Put up the new board", "Today, by 5 PM"], done: "Given to Ramesh. I will ask if it is done." },
];
// 0 being said · 1 thinking · 2 the card · 3 yes pressed · 4 done
const STAY = [0, 900, 2300, 700, 3200];
const TYPE = 42;

export function AiTalk({ className = "" }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  // It opens on a card that waits, so the first picture (and the page without scripts) already tells the story.
  const [at, setAt] = useState({ scene: 0, step: 2, typed: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const o = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { threshold: 0.25 });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const s = SCENES[at.scene];
  useEffect(() => {
    if (!live) return;
    const wait = at.step === 0 ? (at.typed < s.say.length ? TYPE : 450) : STAY[at.step];
    const t = setTimeout(() => setAt((a) => {
      if (a.step === 0 && a.typed < SCENES[a.scene].say.length) return { ...a, typed: a.typed + 1 };
      if (a.step < 4) return { ...a, step: a.step + 1 };
      return { scene: (a.scene + 1) % SCENES.length, step: 0, typed: 0 };
    }), wait);
    return () => clearTimeout(t);
  }, [live, at, s]);
  const said = at.step > 0;

  return (
    <div ref={box} className={className}>
      <div className="overflow-hidden rounded-[2rem] border border-border bg-surface shadow-float">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-full grad-brand text-white"><Sparkles className="h-5 w-5" /></span>
          <span><b className="block text-[15px] font-semibold leading-tight text-ink">AI Manager</b><span className="text-xs text-muted">Ask me, or tell me what to do</span></span>
        </div>
        <p className="sr-only">{`Example. You say: ${s.say}. The AI Manager shows a card: ${s.card}; ${s.lines.join("; ")}. You press Yes, do it. ${s.done}`}</p>
        <div className="flex h-[312px] flex-col justify-end gap-3 bg-bg px-4 py-4 text-[14px] leading-snug" aria-hidden>
          {said && <div className="animate-rise ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-white">{s.say}</div>}
          {at.step === 1 && <div className="animate-rise flex w-fit gap-1 rounded-2xl rounded-bl-md border border-border bg-surface px-4 py-3.5">{[0, 1, 2].map((i) => <i key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 160}ms` }} />)}</div>}
          {at.step >= 2 && (
            <div className="animate-rise w-[92%] rounded-2xl rounded-bl-md border border-border bg-surface p-3.5 shadow-card">
              <b className="block font-semibold text-ink">{s.card}</b>
              <ul className="mt-1.5 space-y-1 text-muted">{s.lines.map((l) => <li key={l} className="flex gap-1.5"><span className="text-brand">•</span>{l}</li>)}</ul>
              {at.step < 4 ? (
                <div className="mt-3 flex gap-2">
                  <span className="rounded-xl border border-border px-4 py-2 font-medium text-muted">No</span>
                  <span className={`flex-1 rounded-xl grad-brand px-3 py-2 text-center font-semibold text-white transition-transform duration-200 ${at.step === 3 ? "scale-95 opacity-80" : ""}`}>Yes, do it</span>
                </div>
              ) : <p className="mt-2.5 flex items-start gap-1.5 font-medium text-good"><Check className="mt-0.5 h-4 w-4 shrink-0" />{s.done}</p>}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-border p-3" aria-hidden>
          <span className={`flex min-h-11 min-w-0 flex-1 items-center rounded-2xl border border-border bg-bg px-4 text-[14px] ${said ? "text-faint" : "text-ink"}`}>
            <span className="truncate" dir={said ? undefined : "auto"}>{said ? "Type or speak…" : s.say.slice(0, at.typed)}</span>{!said && <i className="ml-0.5 h-4 w-px shrink-0 animate-pulse bg-ink" />}
          </span>
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${said ? "bg-surface2 text-muted" : "bg-danger text-white"}`}><Mic className="h-5 w-5" /></span>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-white"><SendHorizontal className="h-5 w-5" /></span>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {SCENES.map((x, i) => (
          <button key={x.chip} type="button" aria-pressed={i === at.scene} onClick={() => setAt({ scene: i, step: live ? 0 : 4, typed: 0 })}
            className={`rounded-full border px-3.5 py-2 text-[13px] font-medium transition ${i === at.scene ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted hover:text-ink"}`}>{x.chip}</button>
        ))}
      </div>
    </div>
  );
}
