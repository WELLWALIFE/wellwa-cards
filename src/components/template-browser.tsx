"use client";
// The samples page. First the one question that was unclear (owner, 27 Dec 2026): a website, or a visiting card? Two big buttons; only one
// kind is ever on the page. Then the line of work: search, the families, the trades of a family.
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Contact, Globe, MapPin, MessageCircle, Phone, Search } from "lucide-react";
import { countBy, type TemplateLite } from "@/lib/template-lite";
import { FullSites } from "@/components/full-sites";

export type SampleView = "site" | "card";
const PAGE = 24;

/** A visiting card as a phone shows it: cover, round mark, name, the three buttons. It can not be taken for a website. */
function CardTile({ t }: { t: TemplateLite }) {
  return (
    <Link href={`/templates/${t.key}`} aria-label={`${t.name}, sample visiting card`} className="group block">
      <span className="block overflow-hidden rounded-[1.6rem] border-[5px] border-[#10182f] bg-surface shadow-card transition-all group-hover:-translate-y-1 group-hover:shadow-float">
        <span className="relative block h-24" style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent}bb)` }}>
          {t.cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <span className="absolute -bottom-6 left-1/2 grid h-14 w-14 -translate-x-1/2 place-items-center rounded-full bg-surface text-2xl shadow-card ring-4 ring-surface">{t.emoji}</span>
        </span>
        <span className="block px-3 pb-4 pt-8 text-center">
          <b className="line-clamp-2 min-h-[2.5em] text-[14px] font-semibold leading-tight text-ink">{t.trade}</b>
          <span className="mt-2.5 flex justify-center gap-2" aria-hidden>
            {[Phone, MessageCircle, MapPin].map((I, i) => <span key={i} className="grid h-8 w-8 place-items-center rounded-full text-white" style={{ background: t.accent }}><I className="h-3.5 w-3.5" /></span>)}
          </span>
        </span>
      </span>
      <span className="mt-2.5 flex items-center justify-center gap-1 text-[13px] font-semibold text-brand-ink"><Contact className="h-3.5 w-3.5" /> Open card <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>
    </Link>
  );
}

export function TemplateBrowser({ items, initial = "", view: first = "site" }: { items: TemplateLite[]; initial?: string; view?: SampleView }) {
  const [view, setView] = useState<SampleView>(first);
  const all = useMemo(() => (view === "site" ? items.filter((t) => t.full) : items), [items, view]);
  const sites = useMemo(() => items.filter((t) => t.full).length, [items]);
  const at = items.find((t) => t.trade === initial);
  const [trade, setTrade] = useState(at ? initial : "");
  const [group, setGroup] = useState(at?.group ?? (items.some((t) => t.group === initial) ? initial : ""));
  const groups = useMemo(() => countBy(all, "group"), [all]);
  const trades = useMemo(() => countBy(all.filter((t) => t.group === group), "trade"), [all, group]);
  const [q, setQ] = useState("");
  const [more, setMore] = useState(PAGE);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((t) => (!group || t.group === group) && (!trade || t.trade === trade) && words.every((w) => `${t.name} ${t.trade} ${t.full ?? ""} ${t.category} ${t.description}`.toLowerCase().includes(w)));
  }, [all, group, trade, q]);
  const pick = (g: string, t = "") => { setGroup(g); setTrade(t); setMore(PAGE); };
  // The line of work chosen stays when the kind is changed; the address says which kind is open, so a link can be sent.
  const show = (v: SampleView) => {
    setView(v); setMore(PAGE);
    const p = new URLSearchParams(window.location.search); if (v === "card") p.set("v", "card"); else p.delete("v");
    window.history.replaceState(null, "", `/templates${p.size ? `?${p}` : ""}`);
  };
  const chip = (on: boolean) => `shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium transition ${on ? "border-brand bg-brand text-white" : "border-border bg-surface text-muted hover:text-ink"}`;
  const kinds = [
    { v: "site" as const, icon: Globe, name: "See websites", hi: "Website देखें", note: `${sites} complete websites, every page in place` },
    { v: "card" as const, icon: Contact, name: "See visiting cards", hi: "Visiting card देखें", note: `${items.length} digital cards for the phone` },
  ];
  const word = view === "site" ? "website" : "visiting card";
  return (
    <div>
      <div role="tablist" aria-label="What to look at" className="mx-auto mt-8 grid max-w-3xl grid-cols-2 gap-3">
        {kinds.map(({ v, icon: Icon, name, hi, note }) => {
          const on = view === v;
          return (
            <button key={v} type="button" role="tab" aria-selected={on} onClick={() => show(v)}
              className={`flex flex-col items-center gap-2.5 rounded-2xl border-2 p-4 text-center transition sm:flex-row sm:gap-4 sm:p-5 sm:text-left ${on ? "border-brand bg-brand text-white shadow-glow" : "border-border bg-surface text-ink hover:border-brand"}`}>
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${on ? "bg-white/20" : "bg-brand-soft text-brand-ink"}`}><Icon className="h-6 w-6" /></span>
              <span className="min-w-0">
                <b className="block text-base font-semibold leading-tight sm:text-lg">{name}</b>
                <span className={`block text-sm font-medium ${on ? "text-white/90" : "text-brand-ink"}`}>{hi}</span>
                <span className={`mt-0.5 hidden text-xs sm:block ${on ? "text-white/80" : "text-muted"}`}>{note}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="relative mx-auto mt-7 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setMore(PAGE); }} placeholder="Search your work: salon, doctor, shop…" aria-label={`Search a ${word}`}
          className="w-full rounded-full border border-border bg-surface py-3 pl-10 pr-4 text-base outline-none focus:border-brand sm:text-sm" />
      </div>
      <div className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
        <button type="button" onClick={() => pick("")} className={chip(!group)}>All <span className="opacity-70">{all.length}</span></button>
        {groups.map((g) => <button key={g.name} type="button" onClick={() => pick(g.name)} className={chip(group === g.name)}>{g.name} <span className="opacity-70">{g.count}</span></button>)}
      </div>
      {group && trades.length > 1 && (
        <div className="mt-3 flex flex-wrap justify-center gap-2 rounded-2xl bg-surface2 p-3">
          <button type="button" onClick={() => pick(group)} className={chip(!trade)}>All {group}</button>
          {trades.map((c) => <button key={c.name} type="button" onClick={() => pick(group, c.name)} className={chip(trade === c.name)}>{c.name}</button>)}
        </div>
      )}
      <p className="mt-6 text-center text-sm text-muted" aria-live="polite">{list.length} {word}{list.length === 1 ? "" : "s"}{trade ? ` · ${trade}` : group ? ` · ${group}` : ""}</p>

      <div className="mt-4">
        {view === "site" ? <FullSites items={list.slice(0, more)} />
          : <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">{list.slice(0, more).map((t) => <CardTile key={t.key} t={t} />)}</div>}
      </div>
      {list.length > more && <div className="mt-9 text-center"><button type="button" onClick={() => setMore((m) => m + PAGE)} className="rounded-full border border-border bg-surface px-6 py-3 text-sm font-semibold hover:shadow-card">Show more {word}s</button></div>}
      {!list.length && <p className="mt-10 text-center text-sm text-muted">Nothing found. Try another word, or <button type="button" className="font-semibold text-brand-ink" onClick={() => { setQ(""); pick(""); }}>see all</button>.</p>}
    </div>
  );
}
