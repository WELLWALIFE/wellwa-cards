"use client";
// What the parts of the page "Year end" share (docs/ca-books.md): the kinds of answers, a link that stays inside the page or leaves it, and
// a list that opens under its own line. One list is open at a time; which one stands in the address (?open=).
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { BOOKS, S, type BooksBase, type Ui } from "@/components/mobile/books-parts";
import { ReportTable } from "@/components/mobile/books-reports";
import { Fold, Hint } from "@/components/mobile/books-tds-parts";
import type { Report } from "@/lib/books-report";
import type { YearTop } from "@/lib/books-year-view";

export type Sheet = "match" | "tax" | "itr" | "audit" | "ask";
export type YearD = BooksBase & { years: number[]; y: number; top: YearTop };
/** Another part, another year, or another list of the same part. */
export type Go = (to: { r?: Sheet; y?: number; open?: string }) => void;
/** A table cut for the screen; the files have all of it. */
export type Short = Report & { more: number };
export type Part = { ui: Ui; go: Go; /** the list that is open */ open: string };

const OWN = `${BOOKS}/year?`;
/** An address inside the shop that is open. */
export const inShop = (href: string, ui: Ui) => `${href}${href.includes("?") ? ui.amp : ui.q}`;
/** Leads to another page, or to another part of this one without leaving it. */
export function To({ href, ui, go, className, children }: { href: string; ui: Ui; go: Go; className: string; children: ReactNode }) {
  if (!href.startsWith(OWN)) return <Link href={inShop(href, ui)} className={className}>{children}</Link>;
  const q = new URLSearchParams(href.slice(OWN.length)); return <button type="button" onClick={() => go({ r: (q.get("r") ?? "match") as Sheet, open: q.get("open") ?? "" })} className={`${className} w-full text-left`}>{children}</button>;
}
/** One line of a list: words, a remark under them, an amount; it opens something when there is something to open. */
export function Row({ href, ui, go, label, sub, value, bold, tone }: { href?: string; ui: Ui; go: Go; label: string; sub?: string; value?: string; bold?: boolean; tone?: "good" | "danger" }) {
  const inner = <><span className="min-w-0 flex-1"><span className={`block break-words text-sm ${bold ? "font-bold" : "font-semibold"}`}>{label}</span>{sub && <span className="block break-words text-[12px] text-muted">{sub}</span>}</span>{value !== undefined && <span className={`shrink-0 text-sm tabular-nums ${bold ? "font-bold" : "font-semibold"} ${tone === "good" ? "text-good" : tone === "danger" ? "text-danger" : ""}`}>{value}</span>}{href ? <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden /> : <span className="w-4 shrink-0" aria-hidden />}</>;
  const look = "flex min-h-12 items-center gap-3 px-3 py-2"; return href ? <To href={href} ui={ui} go={go} className={look}>{inner}</To> : <div className={look}>{inner}</div>;
}
/** A table that opens under its name. Instead of the table a part may show its own list. */
export function ListFold({ t, name = t.key, d, ui, go, open, sub, value, tone, children, own }: Part & { t: Short; /** its word in the address */ name?: string; d: YearD; sub?: string; value?: string; tone?: "danger" | "good"; /** under the table */ children?: ReactNode; own?: ReactNode }) {
  const { T, hi } = ui, on = open === name;
  return (
    <div id={`list-${name}`} className="scroll-mt-20">
      <Fold on={on} flip={() => go({ open: on ? "" : name })} label={S(t.title, hi)} sub={sub} value={value} tone={tone}>
        {own ?? <ReportTable t={t} ui={ui} keep={`&from=${d.top.from}&to=${d.top.to}`} least={1} />}
        {t.more > 0 && <Hint>{T(`${t.more} more ${t.more === 1 ? "line stands" : "lines stand"} in the Excel file.`, `${t.more} और लाइनें Excel file में हैं।`)}</Hint>}
        {children}
      </Fold>
    </div>
  );
}
/** A figure on top of a part. */
export const Tile = ({ say, value, sub, tone }: { say: string; value: string; sub?: string; tone?: "good" | "danger" }) => <div className="min-w-0 rounded-2xl border border-border bg-surface p-3"><p className="text-[12px] font-semibold leading-tight text-muted">{say}</p><p className={`mt-0.5 break-words text-base font-bold tabular-nums ${tone === "good" ? "text-good" : tone === "danger" ? "text-danger" : ""}`}>{value}</p>{sub && <p className="text-[12px] text-muted">{sub}</p>}</div>;
