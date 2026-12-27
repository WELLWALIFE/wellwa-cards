"use client";
// What the parts of the GST page (/poster/mobile/gst) share: the answer of the server, the look, and saving a file on the device.
import type { ReactNode } from "react";
import type { Amt, Basis, BookRow, CostLine, Gst3b, Heads, MatchRow } from "@/lib/gst";
import type { FileNote } from "@/lib/gst-server";
import { inr } from "@/lib/jewellery";
import type { Range } from "@/lib/jewellery-reports";
import type { MsReport } from "@/lib/mobile-reports";

export type GstHead = { month: string; today: string; gstOn: boolean; gstin: string; stateCode: string; /** the signed-in owner of the account, not a staff login */ owner: boolean; /** false = migration 0143 is not run yet */ ready: boolean; error?: string; hi?: string };
export type GstData = GstHead & {
  shop: string; sum: Gst3b; gstr1: MsReport["gstr1"]; hsn: MsReport["hsn"]; range: Range; books: BookRow[]; lines: Record<string, CostLine[]>;
  match: MatchRow[] | null; file: FileNote | null; file_at: string | null; opening: Heads; basis: Basis;
  /** returns of this month that are filed, or may be (unsure): what is in them is not changed here any more */ filed: { gstr1: boolean; gstr3b: boolean; unsure: string[] };
};
export type GstTab = "pay" | "sales" | "buy" | "match" | "return";
export type Words = (en: string, hi: string) => string;
/** Sends one change, then the page is read again. Null = saved; else what went wrong, in the person's language. */
export type GstSave = (body: Record<string, unknown>) => Promise<string | null>;
export type TabProps = { d: GstData; hi: boolean; T: Words; q: string; save: GstSave; go: (tab: GstTab) => void };

export const card = "space-y-2 rounded-2xl border border-border bg-surface p-3";
export const tile = "rounded-2xl border border-border bg-surface p-3";
export const small = "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm";
export const lab = "block text-[12px] font-semibold text-muted";
export const plainBtn = "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold disabled:opacity-50";
export const mainBtn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-bold text-white disabled:opacity-50";
export const chipOf = (on: boolean) => `min-h-10 shrink-0 rounded-xl border px-3 text-[13px] font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface"}`;
export const money = (p: number) => inr(p, true);
export const dayOf = (day: string, hi: boolean) => (day ? new Date(`${day}T00:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
/** "IGST ₹180.00" or "CGST ₹90.00 + SGST ₹90.00", only what is there. */
export const headsText = (h: Heads) => [["IGST", h.igst], ["CGST", h.cgst], ["SGST", h.sgst]].filter(([, v]) => v).map(([k, v]) => `${k} ${money(v as number)}`).join(" + ") || money(0);

export function saveFile(name: string, text: string) {
  const type = name.endsWith(".json") ? "application/json" : "text/csv;charset=utf-8", url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** The amounts by table number. A cell left out shows a dash: the return has no box there. */
export type HeadRow = { no?: string; name: ReactNode; taxable?: number | null; tax?: Heads | null; strong?: boolean };
export function HeadTable({ rows, T, taxable = true }: { rows: HeadRow[]; T: Words; taxable?: boolean }) {
  const cell = (v: number | null | undefined) => <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{v === null || v === undefined ? "–" : money(v)}</td>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead><tr className="text-left text-[12px] text-muted"><th className="py-1 font-semibold">{T("Table", "Table")}</th>{taxable && <th className="pl-3 text-right font-semibold">{T("Value", "रकम")}</th>}<th className="pl-3 text-right font-semibold">IGST</th><th className="pl-3 text-right font-semibold">CGST</th><th className="pl-3 text-right font-semibold">SGST</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i} className={`border-t border-border align-top ${r.strong ? "font-bold" : ""}`}>
            <td className="min-w-40 py-1.5">{r.no && <span className="mr-1 font-mono text-[12px] text-muted">{r.no}</span>}{r.name}</td>
            {taxable && cell(r.taxable)}{cell(r.tax?.igst)}{cell(r.tax?.cgst)}{cell(r.tax?.sgst)}
          </tr>))}</tbody>
      </table>
    </div>
  );
}
export const minusOf = (a: Amt | Heads): Heads => ({ igst: -a.igst, cgst: -a.cgst, sgst: -a.sgst });
export function AskCa({ T }: { T: Words }) {
  return <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{T("These figures come from the bills and purchases entered here. Let your CA check them before a return is filed.", "ये आँकड़े यहाँ डाले गए बिल और ख़रीद से बने हैं। Return भरने से पहले अपने CA से जँचवा लें।")}</p>;
}
