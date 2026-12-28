"use client";
// The papers of a private limited company (docs/ca-books.md, "Company"). ?r= dates (what has to be done by which day) | people (directors,
// shareholders, movements of shares) | meet (meetings with notice and minutes) | report (the directors' report of a year) | forms (figures for
// AOC-4 and the annual return) | about (the company itself); ?y= the year, ?open= the line that is open. One part at a time. The app makes
// drafts and counts days; the CA or CS reads them, the directors sign, and nothing is filed or sent from here.
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { AboutTab, type AboutD } from "@/components/mobile/books-co-about";
import { DatesTab, type DatesD } from "@/components/mobile/books-co-dates";
import { FormsTab, type FormsD } from "@/components/mobile/books-co-forms";
import { MeetTab, type MeetD } from "@/components/mobile/books-co-meet";
import type { CoD, CoGo, CoTab } from "@/components/mobile/books-co-parts";
import { PeopleTab, type PeopleD } from "@/components/mobile/books-co-people";
import { ReportTab, type ReportD } from "@/components/mobile/books-co-report";
import { BOOKS, BooksShell, useBooks, type BooksApi } from "@/components/mobile/books-parts";
import { useRun } from "@/components/mobile/books-tds-parts";
import { chipOf } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { fyName } from "@/lib/books-assets";

const TABS: [CoTab, string, string][] = [["dates", "Dates", "तारीख़ें"], ["people", "People and shares", "लोग और share"], ["meet", "Meetings", "Meetings"], ["report", "Directors' report", "Directors' report"], ["forms", "Forms", "Forms"], ["about", "The company", "Company का ब्योरा"]];
const ID = /^[0-9a-f-]{36}$/i, SHUTS = ["off", "person", "shares", "done"];

function Company() {
  const sp = useSearchParams(), router = useRouter(), r = TABS.find(([k]) => k === sp.get("r"))?.[0] ?? "dates", y = Number(sp.get("y")) || 0, open = sp.get("open") ?? "";
  const x = useBooks<CoD>("/company", `r=${r}${y ? `&y=${y}` : ""}${r === "meet" && ID.test(open) ? `&open=${open}` : ""}`), { d, ui, send, load } = x, { T, hi, amp } = ui, year = d?.y ?? y, typed = useRef(false), touch = (on: boolean) => { typed.current = on; };
  const move: CoGo = (to) => router.replace(`${BOOKS}/company?r=${to.r ?? r}${to.y ?? year ? `&y=${to.y ?? year}` : ""}${to.open ? `&open=${encodeURIComponent(to.open)}` : ""}${amp}`, { scroll: (!!to.r && to.r !== r && !to.open) || (to.r ?? r) === "meet" });
  // What was typed and not saved is not thrown away by a tap on the wrong tab.
  const go: CoGo = async (to) => {
    const stays = r === "report" && (!to.r || to.r === r) && !to.y;
    if (typed.current && !stays && !(await confirmSheet({ hi, danger: true, title: T("Leave without saving?", "बिना save किए जाएँ?"), body: T("What you typed here is not saved yet.", "यहाँ जो लिखा है, वह अभी save नहीं हुआ है।"), ok: T("Leave", "जाएँ") }))) return;
    if (!stays) touch(false); move(to);
  };
  // A saved line closes; a new meeting opens, because its papers are ready then.
  const keep: BooksApi["save"] = async (to, body) => {
    const a = await send<{ id?: string }>(to, body), did = String(body.action); if (!a.ok) return a.err; touch(false);
    const next = SHUTS.includes(did) ? "" : did === "meeting" ? a.data.id ?? open : open; if (next !== open) void move({ open: next }); if (next === open || r !== "meet") await load(); return null;
  };
  const run = useRun(keep, "/company"), part = { ui, go, open, r: run, may: !!d && (d.write || d.ca), touch }, tab = (k: CoTab) => { run.clear(); void go({ r: k }); };
  // A line opened from another part may stand far below: bring it into view, but never move the page under a finger that just opened it.
  useEffect(() => { if (!open || !d) return; const el = document.getElementById(`list-${open}`), top = el?.getBoundingClientRect().top ?? 0; if (el && (top < 0 || top > window.innerHeight - 80)) el.scrollIntoView({ block: "start", behavior: "smooth" }); }, [open, d]);
  return (
    <BooksShell at="company" title={{ en: "Company", hi: "Company के काग़ज़" }} help="booksCompany" x={x}>
      <div role="tablist" className="flex flex-wrap gap-2">{TABS.map(([k, en, h]) => <button key={k} role="tab" type="button" aria-selected={r === k} onClick={() => tab(k)} className={chipOf(r === k)}>{T(en, h)}</button>)}</div>
      {d && (r === "report" || r === "forms") && <div className="flex flex-wrap gap-2">{d.years.map((v) => <button key={v} type="button" aria-pressed={v === d.y} onClick={() => { run.clear(); void go({ y: v }); }} className={chipOf(v === d.y)}>{fyName(v)}</button>)}</div>}
      <div className="space-y-3" onChange={() => touch(true)}>
        {d && r === "dates" && "dates" in d && <DatesTab d={d as CoD & DatesD} {...part} />}
        {d && r === "people" && "people" in d && <PeopleTab d={d as CoD & PeopleD} {...part} />}
        {d && r === "meet" && "meet" in d && <MeetTab d={d as CoD & MeetD} {...part} />}
        {d && r === "report" && "report" in d && <ReportTab key={d.y} d={d as CoD & ReportD} {...part} />}
        {d && r === "forms" && "forms" in d && <FormsTab d={d as CoD & FormsD} {...part} />}
        {d && r === "about" && "about" in d && <AboutTab d={d as CoD & AboutD} {...part} />}
      </div>
    </BooksShell>
  );
}
export default function BooksCompanyPage() { return <Suspense><Company /></Suspense>; }
