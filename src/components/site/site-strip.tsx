"use client";
// "Websites we make": a line of real sample websites that moves by itself (owner, 27 Dec 2026). It is an ordinary sideways list that is
// pushed along slowly, so a finger can still pull it; it waits under the mouse, a finger or the keyboard, and has a pause button.
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { SiteWindow } from "@/components/full-sites";
import type { TemplateLite } from "@/lib/template-lite";

const SPEED = 45;   // px a second

export function SiteStrip({ items }: { items: TemplateLite[] }) {
  const line = useRef<HTMLDivElement>(null), half = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(true);
  useEffect(() => {
    const el = line.current, first = half.current;
    if (!on || !el || !first || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, last = 0, held = false, seen = false, wake: ReturnType<typeof setTimeout> | undefined, x = el.scrollLeft;
    const step = (now: number) => {
      const dt = last ? Math.min(now - last, 60) : 0; last = now;
      if (!held && seen) {
        if (Math.abs(el.scrollLeft - x) > 2) x = el.scrollLeft;   // pulled by hand meanwhile: go on from there
        x += (SPEED * dt) / 1000;
        if (x >= first.offsetWidth) x -= first.offsetWidth;
        el.scrollLeft = x;
      }
      raf = requestAnimationFrame(step);
    };
    const hold = () => { held = true; clearTimeout(wake); };
    const go = (ms: number) => () => { clearTimeout(wake); wake = setTimeout(() => { x = el.scrollLeft; held = false; }, ms); };
    const enter = (e: PointerEvent) => { if (e.pointerType === "mouse") hold(); }, leave = (e: PointerEvent) => { if (e.pointerType === "mouse") go(200)(); };
    const late = go(2500), soon = go(400);
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    watch.observe(el);
    el.addEventListener("pointerenter", enter); el.addEventListener("pointerleave", leave);
    el.addEventListener("touchstart", hold, { passive: true }); el.addEventListener("touchend", late); el.addEventListener("touchcancel", late);
    el.addEventListener("focusin", hold); el.addEventListener("focusout", soon);
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf); clearTimeout(wake); watch.disconnect();
      el.removeEventListener("pointerenter", enter); el.removeEventListener("pointerleave", leave);
      el.removeEventListener("touchstart", hold); el.removeEventListener("touchend", late); el.removeEventListener("touchcancel", late);
      el.removeEventListener("focusin", hold); el.removeEventListener("focusout", soon);
    };
  }, [on]);
  const row = items.map((t) => <div key={t.key} className="w-[270px] shrink-0 sm:w-[340px]"><SiteWindow t={t} /></div>);
  return (
    <div className="relative">
      <div ref={line} className="flex overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div ref={half} className="flex shrink-0 gap-5 pr-5">{row}</div>
        <div className="flex shrink-0 gap-5 pr-5" aria-hidden inert>{row}</div>
      </div>
      <button type="button" onClick={() => setOn((v) => !v)} aria-label={on ? "Stop the moving line" : "Move the line again"} className="absolute -top-10 right-5 hidden h-10 w-10 place-items-center rounded-full border border-border bg-surface text-muted hover:text-ink motion-safe:grid">{on ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
    </div>
  );
}
