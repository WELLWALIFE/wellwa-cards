"use client";
// The one Reports door (lib/reports-door.ts): the same short list on top of every report page, so the shop's figures, the books
// with the CA's files, the marketing report and the staff board are one tap from each other. On top, never a left column.
import Link from "next/link";
import { REPORT_DOORS, doorHref, type DoorKey } from "@/lib/reports-door";

export function ReportsDoor({ at, hi, as }: { at: DoorKey; hi: boolean; /** the shop that is open in Bills & accounts, if another's */ as?: string | null }) {
  return (
    <nav aria-label={hi ? "सारी reports" : "All reports"} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 print:hidden">
      {REPORT_DOORS.map((d) => <Link key={d.key} href={doorHref(d, as)} aria-current={d.key === at ? "page" : undefined} className={`inline-flex min-h-10 shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold ${d.key === at ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted"}`}>{hi ? d.hi : d.en}</Link>)}
    </nav>
  );
}
