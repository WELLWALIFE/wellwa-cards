"use client";
// TDS of the books (docs/ca-books.md). ?tab= todo (what is to be done now) | list (the register) | challans | quarters | people | mine (what
// the statements need), one list at a time; ?entry= one payment, opened from its own page. The app works out and keeps the register; the
// owner deposits and the CA files on the department's site. The CA sees all of it and may only mark a statement as filed.
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { BOOKS, BooksShell, useBooks } from "@/components/mobile/books-parts";
import { OneEntry, TodoTab, type TodoD } from "@/components/mobile/books-tds";
import { ListTab, MineTab, PeopleTab, QuartersTab } from "@/components/mobile/books-tds-lists";
import type { Tab, TdsD } from "@/components/mobile/books-tds-parts";
import { ChallansTab } from "@/components/mobile/books-tds-pay";
import { chipOf } from "@/components/mobile/gst-parts";
import { fyName } from "@/lib/books-assets";

const TABS: [Tab, string, string][] = [["todo", "To do", "करना है"], ["list", "Register", "Register"], ["challans", "Challans", "Challan"], ["quarters", "Quarters", "Quarter"], ["people", "People", "लोग"], ["mine", "Your details", "आपका ब्यौरा"]];
/** The answer a part of the page works with; the server sends what belongs to the list that is open. */
type Of<F extends (p: never) => unknown> = Parameters<F>[0] extends { d: infer D } ? D : never;

function Tds() {
  const sp = useSearchParams(), router = useRouter(), entry = sp.get("entry") ?? "", [kind, setKind] = useState(""), tab = TABS.find(([k]) => k === sp.get("tab"))?.[0] ?? "todo", y = Number(sp.get("y")) || 0;
  const x = useBooks<TdsD>("/tds", entry ? `entry=${encodeURIComponent(entry)}${kind ? `&kind=${kind}` : ""}` : `tab=${tab}${y ? `&y=${y}` : ""}`), { d, ui, save } = x, { T, amp } = ui, go = (t: Tab, year?: number) => router.replace(`${BOOKS}/tds?tab=${t}${year ? `&y=${year}` : ""}${amp}`, { scroll: false });
  const title = { en: "TDS", hi: "TDS" };
  if (entry) return <BooksShell at="tds" title={title} help="booksTds" x={x}>{d && "one" in d && <OneEntry d={d as Of<typeof OneEntry>} ui={ui} save={save} setKind={setKind} />}</BooksShell>;
  return (
    <BooksShell at="tds" title={title} help="booksTds" x={x}>
      <div role="tablist" className="flex flex-wrap gap-2">{TABS.map(([k, en, h]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => go(k)} className={chipOf(tab === k)}>{T(en, h)}</button>)}</div>
      {d && d.years.length > 1 && ["list", "challans", "quarters", "people"].includes(tab) && <div className="flex flex-wrap gap-2">{d.years.map((v) => <button key={v} type="button" aria-pressed={v === d.y} onClick={() => go(tab, v)} className={chipOf(v === d.y)}>{fyName(v)}</button>)}</div>}
      {d && tab === "todo" && "todo" in d && <TodoTab d={d as TodoD} ui={ui} save={save} />}
      {d && tab === "list" && "rows" in d && <ListTab d={d as Of<typeof ListTab>} ui={ui} save={save} />}
      {d && tab === "challans" && "challans" in d && <ChallansTab d={d as Of<typeof ChallansTab>} ui={ui} save={save} />}
      {d && tab === "quarters" && "stats" in d && <QuartersTab d={d as Of<typeof QuartersTab>} ui={ui} save={save} />}
      {d && tab === "people" && "list" in d && <PeopleTab d={d as Of<typeof PeopleTab>} ui={ui} save={save} />}
      {d && tab === "mine" && "prefs" in d && <MineTab d={d as Of<typeof MineTab>} ui={ui} save={save} />}
    </BooksShell>
  );
}
export default function BooksTdsPage() { return <Suspense><Tds /></Suspense>; }
