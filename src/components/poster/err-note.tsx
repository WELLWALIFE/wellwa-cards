"use client";
// In place of a page whose data did not come: the reason in the reader's language and the one button that helps (the plan, My Shop, once more).
import Link from "next/link";
import { useT } from "@/lib/poster-i18n";
import { errWords } from "@/lib/err-words";

export function ErrNote({ err, again, tight }: { err: string; /** loads the data once more; without it the page is opened again */ again?: () => void; /** under a form or a head: less empty space */ tight?: boolean }) {
  const { lang } = useT(); const hi = lang !== "en";
  const w = errWords(err, hi);
  return (
    <div role="alert" className={`space-y-3 text-center print:hidden ${tight ? "py-6" : "py-16"}`}>
      <p className="font-semibold">{w.text}</p>
      {w.to && <Link href={w.to.href} className="inline-block rounded-xl grad-brand px-4 py-2.5 text-sm font-bold text-white">{w.to.label}</Link>}
      {w.again && <button type="button" onClick={() => { if (again) again(); else if (navigator.onLine) location.reload(); }} className="inline-flex min-h-10 items-center rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold">{hi ? "दोबारा कोशिश करें" : "Try again"}</button>}
    </div>
  );
}
