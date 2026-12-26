"use client";
// The app's one "are you sure" (launch plan F5). A sheet at the bottom on a phone, a box in the middle on a computer.
//   if (!(await confirmSheet({ title: T("Remove Ravi?", "रवि को हटाएँ?"), body: T("…cannot come back.", "…वापस नहीं आएगा।"), ok: T("Remove", "हटाएँ"), danger: true }))) return;
// The caller gives the words in the person's language; this file only knows Cancel / Yes. It changes nothing by itself:
// it resolves true on the action button, false on Cancel, the backdrop, Back or Escape.
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { TriangleAlert } from "lucide-react";

export type ConfirmOpts = {
  title: string;
  /** What will be removed, and whether it can come back. */
  body?: string;
  /** Words on the action button. Default: Yes / हाँ. */
  ok?: string;
  /** Words on the other button. Default: Cancel / रहने दें. */
  cancel?: string;
  /** A delete: red button, and the first focus is on Cancel. */
  danger?: boolean;
  /** Language for the default button words. Default: the app language saved on this device. */
  hi?: boolean;
};

function savedHindi(): boolean {
  try { return localStorage.getItem("akp-ui-lang") === "hi"; } catch { return false; }
}

function Sheet({ title, body, ok, cancel, danger, hi, done }: ConfirmOpts & { done: (ok: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); done(false); return; }
      if (e.key !== "Tab") return;
      // Keep Tab inside the sheet.
      const btns = Array.from(box.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
      if (!btns.length) return;
      const first = btns[0], last = btns[btns.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === first || !box.current?.contains(at))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !box.current?.contains(at))) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", key, true);
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key, true); document.body.style.overflow = scroll; };
  }, [done]);
  const h = hi ?? savedHindi();
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => done(false)}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="confirm-sheet-title" aria-describedby={body ? "confirm-sheet-body" : undefined}
        className="w-full max-w-md rounded-t-2xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-left shadow-xl sm:max-w-sm sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-2.5">
          {danger && <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden />}
          <p id="confirm-sheet-title" className="min-w-0 break-words text-base font-bold leading-snug text-ink">{title}</p>
        </div>
        {body && <p id="confirm-sheet-body" className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{body}</p>}
        <div className="mt-4 flex gap-2">
          <button type="button" autoFocus={!!danger} onClick={() => done(false)} className="min-h-12 flex-1 rounded-xl border border-border px-3 text-sm font-semibold text-ink">{cancel || (h ? "रहने दें" : "Cancel")}</button>
          <button type="button" autoFocus={!danger} onClick={() => done(true)} className={`min-h-12 flex-1 rounded-xl px-3 text-sm font-bold text-white ${danger ? "bg-danger" : "grad-brand"}`}>{ok || (h ? "हाँ" : "Yes")}</button>
        </div>
      </div>
    </div>
  );
}

/** Ask once. Resolves true only when the person taps the action button. On the server it resolves false (nothing is removed unasked). */
export function confirmSheet(o: ConfirmOpts): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const before = document.activeElement as HTMLElement | null;
    const el = document.createElement("div"); document.body.appendChild(el);
    const root = createRoot(el);
    let closed = false;
    const done = (ok: boolean) => {
      if (closed) return; closed = true;
      root.unmount(); el.remove();
      try { before?.focus?.(); } catch { /* the button may be gone */ }
      resolve(ok);
    };
    root.render(<Sheet {...o} done={done} />);
  });
}
