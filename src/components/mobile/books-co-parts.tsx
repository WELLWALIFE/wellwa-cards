"use client";
// What the parts of the page Company share (docs/ca-books.md, "Company"): the kinds of answers, how one part leads to another, and a draft on
// the screen. A draft is the same list of blocks as in its PDF and Word file (lib/doc-blocks.ts); what is still missing is yellow.
import { Fragment } from "react";
import type { BooksBase, Ui } from "@/components/mobile/books-parts";
import type { Run } from "@/components/mobile/books-tds-parts";
import { runsOf, type Block } from "@/lib/doc-blocks";

export type CoTab = "dates" | "people" | "meet" | "report" | "forms" | "about";
export type CoD = BooksBase & { years: number[]; y: number };
/** Another part, another year, or another line of the same part. */
export type CoGo = (to: { r?: CoTab; y?: number; open?: string }) => void | Promise<void>;
export type CoPart<D> = { d: CoD & D; ui: Ui; go: CoGo; /** the line that is open */ open: string; r: Run; /** the owner's side and the CA */ may: boolean; /** something is typed and not saved */ touch: (on: boolean) => void };
/** "r=meet&open=…&y=…", as lib/books-co-dates.ts says it. */
export const follow = (go: CoGo, to: string) => { const q = new URLSearchParams(to), y = Number(q.get("y")); go({ r: (q.get("r") ?? "dates") as CoTab, open: q.get("open") ?? "", ...(y ? { y } : {}) }); };
export const count = (n: number) => n.toLocaleString("en-IN");

const Words = ({ s }: { s: string }) => <>{runsOf(s).map((r, i) => { const t = r.gap ? <mark className="rounded bg-amber-200 px-0.5 text-black">{r.s}</mark> : r.s; return r.b ? <b key={i}>{t}</b> : <Fragment key={i}>{t}</Fragment>; })}</>;
function Piece({ b }: { b: Block }) {
  switch (b.t) {
    case "title": return <div className="pt-1 text-center"><p className="text-sm font-bold"><Words s={b.s} /></p>{b.sub && <p className="text-[12px] text-muted"><Words s={b.sub} /></p>}</div>;
    case "h": return <p className="pt-1 font-bold"><Words s={b.s} /></p>;
    case "p": return <p className={`whitespace-pre-line ${b.in ? "ml-4" : ""} ${b.mid ? "text-center" : ""} ${b.small ? "text-[12px] text-muted" : ""}`}><Words s={b.s} /></p>;
    case "n": return <p className="flex gap-2"><span className="min-w-5 shrink-0"><Words s={b.no} /></span><span className="min-w-0 whitespace-pre-line"><Words s={b.s} /></span></p>;
    case "table": return <div className="overflow-x-auto"><table className="w-full border-collapse text-[12px] [overflow-wrap:break-word]">{b.cols.some((c) => c.s) && <thead><tr>{b.cols.map((c, i) => <th key={i} scope="col" className={`border border-border bg-bg px-2 py-1 align-bottom font-semibold ${c.right ? "text-right" : "text-left"}`}>{c.s}</th>)}</tr></thead>}<tbody>{b.rows.map((r, n) => <tr key={n}>{b.cols.map((c, i) => <td key={i} className={`border border-border px-2 py-1 align-top ${c.right ? "whitespace-nowrap text-right tabular-nums" : ""}`}><Words s={r[i] ?? ""} /></td>)}</tr>)}</tbody></table></div>;
    case "signs": return <div className="grid gap-3 pt-6 sm:grid-cols-2">{b.who.map((w, i) => <div key={i} className="border-t border-border pt-1">{w.map((l, n) => <p key={n}><Words s={l} /></p>)}</div>)}</div>;
    case "break": return <hr className="border-dashed border-border" />;
  }
}
/** The words are English on every screen: the bank, the Registrar and the CA read them. */
export const DocBlocks = ({ blocks }: { blocks: Block[] }) => <div lang="en" className="space-y-2 text-[13px] leading-relaxed [overflow-wrap:anywhere]">{blocks.map((b, i) => <Piece key={i} b={b} />)}</div>;
/** What a draft still waits for: the first few by name. */
export const Gaps = ({ gaps, ui }: { gaps: string[]; ui: Ui }) => (gaps.length ? <p className="text-[12px] text-amber-800"><b>{ui.T("Still open (yellow in the draft):", "अभी ख़ाली है (मसौदे में पीला):")}</b> <span lang="en">{gaps.slice(0, 4).join(" · ")}</span>{gaps.length > 4 && ui.T(` and ${gaps.length - 4} more`, ` और ${gaps.length - 4} और जगह`)}</p> : null);
