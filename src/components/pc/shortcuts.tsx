"use client";
// The keyboard on the bill screens (29 Dec 2026, "Shubhora on the PC"): Ctrl+N new bill, Ctrl+P print, F2 search item, Ctrl+S save
// (src/lib/pc.ts has the map). `useBillShortcuts` listens on the window while the screen is open; the screen passes only the actions it
// has, and a key with no action is left to the browser. `ShortcutsHint` is the small "⌨ Shortcuts" pill drawn on a computer only
// (a phone has no keyboard): one click lists the keys, in Hindi or English; a Mac reads ⌘ for Ctrl.
import { useEffect, useRef, useState } from "react";
import { Keyboard, X } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { BILL_SHORTCUTS, ctrlWord, matchShortcut, platformOf, type BillAction } from "@/lib/pc";

type Handlers = Partial<Record<BillAction, () => void>>;

/** Keys that are typed into a text box still reach us (Ctrl+S in the name box saves), but a bare F2 in a box only when it is the search. */
export function useBillShortcuts(handlers: Handlers, on = true) {
  const ref = useRef(handlers);
  useEffect(() => { ref.current = handlers; });
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      const action = matchShortcut(e);
      if (!action) return;
      const fn = ref.current[action];
      if (!fn) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);
}

export function ShortcutsHint({ only }: { only?: BillAction[] }) {
  const { lang } = useT(); const hi = lang !== "en";
  const [open, setOpen] = useState(false);
  const [mac, setMac] = useState(false);
  useEffect(() => { setMac(platformOf(navigator.userAgent) === "mac"); }, []);
  const word = ctrlWord(mac ? "mac" : "windows");
  const rows = BILL_SHORTCUTS.filter((s) => !only || only.includes(s.action));
  return (
    <span className="relative hidden lg:inline-flex print:hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[12px] font-semibold text-muted hover:text-ink">
        <Keyboard className="h-3.5 w-3.5" /> {hi ? "Keyboard shortcuts" : "Shortcuts"}
      </button>
      {open && (
        <div role="dialog" className="absolute right-0 top-full z-40 mt-1 w-72 rounded-2xl border border-border bg-surface p-3 text-sm shadow-float">
          <div className="flex items-center justify-between"><p className="font-bold">{hi ? "Keyboard से काम" : "Keyboard shortcuts"}</p><button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-7 w-7 place-items-center rounded-full bg-surface2"><X className="h-3.5 w-3.5" /></button></div>
          <ul className="mt-2 space-y-1.5">
            {rows.map((s) => (
              <li key={s.label} className="flex items-center justify-between gap-2">
                <span className={s.hint ? "text-muted" : ""}>{hi ? s.hi : s.en}</span>
                <kbd className="rounded-md border border-border bg-bg px-1.5 py-0.5 font-mono text-[12px]">{s.label.replace("Ctrl", word)}</kbd>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-muted">{hi ? "Barcode scanner भी यहीं काम करता है: खोज के box पर click करके scan करें।" : "A barcode scanner works here too: click the search box and scan."}</p>
        </div>
      )}
    </span>
  );
}
