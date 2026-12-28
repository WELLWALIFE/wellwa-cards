"use client";
// Small pieces of the longer forms of the books (Year end, Company; docs/ca-books.md): a card with its heading, a tick, a choice by chips, a
// button that adds a line and one that takes it off.
import type { ReactNode } from "react";
import { Plus, X } from "lucide-react";
import type { Ui } from "@/components/mobile/books-parts";
import { card, chipOf, lab, plainBtn } from "@/components/mobile/gst-parts";
import { FieldTip } from "@/components/field-tip";
import type { Say } from "@/lib/books-accounts";

export const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className={`${card} space-y-3`}><h2 className="text-sm font-bold">{title}</h2>{children}</section>;
export const Tick = ({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) => <label className="flex min-h-10 items-start gap-2 text-[13px]"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" /><span>{children}</span></label>;
export function Chips<K extends string>({ label, tip, of, at, set, ui }: { label: string; tip?: Say; of: [K, string, string][]; at: K; set: (k: K) => void; ui: Ui }) {
  return <div role="group" aria-label={label}><span className={lab}>{label}{tip && <FieldTip lang={ui.lang} en={tip.en} hi={tip.hi} />}</span><div className="mt-1 flex flex-wrap gap-2">{of.map(([k, en, hi]) => <button key={k || "none"} type="button" aria-pressed={at === k} onClick={() => set(k)} className={chipOf(at === k)}>{ui.T(en, hi)}</button>)}</div></div>;
}
export const Add = ({ say, go }: { say: string; go: () => void }) => <button type="button" onClick={go} className={plainBtn}><Plus className="h-4 w-4" aria-hidden />{say}</button>;
export const Off = ({ say, go }: { say: string; go: () => void }) => <button type="button" aria-label={say} onClick={go} className="grid h-11 w-9 shrink-0 place-items-center text-muted"><X className="h-4 w-4" aria-hidden /></button>;
