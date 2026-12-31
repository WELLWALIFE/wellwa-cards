"use client";
// What the pages of the books (/poster/mobile/books/…, docs/ca-books.md) share: the menu on top, reading and saving, the period, choosing an
// account and a person, and the list of entries. Nothing is kept on the device: the answers come from /api/mobile/books/….
import { noLoad } from "@/lib/say";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, LoaderCircle } from "lucide-react";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { chipOf, dayOf, money, small, type Words } from "@/components/mobile/gst-parts";
import { MsHelp } from "@/components/mobile/page-help";
import { useWorkspace, WorkspaceSwitch } from "@/components/orders/orders-common";
import { ErrNote } from "@/components/poster/err-note";
import { GROUPS, nameKey, type Acc, type Entity, type Say } from "@/lib/books-accounts";
import { fyName, fyOf, fyStart } from "@/lib/books-assets";
import type { AccMap, RowView } from "@/lib/books-view";
import { entryTitle, WARN_SAY } from "@/lib/books-words";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { BOOKS_OWN, caFoldAuto, foldOpen } from "@/lib/shop-easy";

export type BooksBase = { ready: boolean; today: string; begin: string; entity: Entity; /** has the owner said how the books begin? */ saved: boolean; owner: boolean; /** may write, not only look */ write: boolean; /** the CA's login: sees all, writes journal entries, asks, ticks and locks */ ca: boolean; /** the last day that is locked, "" = none */ locked: string; /** the first day something can be written on */ free: string; name: string };
export type Ui = { hi: boolean; lang: string; T: Words; /** "?as=…" of the shop that is open, or "" */ q: string; /** the same after another "?" */ amp: string };
type Answer = { error?: string; hi?: string };
export const S = (s: Say, hi: boolean) => (hi ? s.hi : s.en);

/** Reads one answer of the books and keeps it fresh. `save` sends a change and reads again: null = saved, else what went wrong. */
export function useBooks<D extends { ready: boolean }>(path: string, query = "") {
  const router = useRouter(), { lang } = useT(), hi = lang !== "en", ws = useWorkspace();
  const ui: Ui = useMemo(() => ({ hi, lang, T: (en, h) => (hi ? h : en), q: ws.q ? `?${ws.q}` : "", amp: ws.q ? `&${ws.q}` : "" }), [hi, lang, ws.q]);
  const url = `/api/mobile/books${path}?${[query, ws.q].filter(Boolean).join("&")}`;
  const [got, setGot] = useState<{ url: string; d: D } | null>(null), [bad, setBad] = useState<{ url: string; err: string } | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await api<D & Answer>(url, { fresh: true });
      if (!r.ok) { setBad({ url, err: (hi && r.data?.hi) || r.data?.error || noLoad() }); return; }
      const kind = (r.data as Partial<BooksBase>).entity; if (kind) { seen.entity = kind; seen.ca = !!(r.data as Partial<BooksBase>).ca; } setBad(null); setGot({ url, d: r.data });
    } catch { setBad({ url, err: hi ? "इंटरनेट नहीं है।" : "No internet." }); }
  }, [url, hi]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); })(); }, [router]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const send = useCallback(async <R,>(to: string, body: Record<string, unknown>): Promise<{ ok: true; data: R } | { ok: false; err: string }> => {
    try {
      const r = await api<R & Answer>(`/api/mobile/books${to}`, { method: "POST", json: { as: ws.as || undefined, ...body } });
      return r.ok ? { ok: true, data: r.data } : { ok: false, err: (hi && r.data?.hi) || r.data?.error || (hi ? "Save नहीं हुआ।" : "Could not save.") };
    } catch { return { ok: false, err: hi ? "इंटरनेट नहीं है।" : "No internet." }; }
  }, [ws.as, hi]);
  const save = useCallback(async (to: string, body: Record<string, unknown>) => { const r = await send(to, body); if (r.ok) await load(); return r.ok ? null : r.err; }, [send, load]);
  return { ui, ws, d: got?.url === url ? got.d : null, /** the answer before a change of period, to keep the page still */ last: got?.d ?? null, err: bad?.url === url ? bad.err : "", load, send, save };
}
export type BooksApi = ReturnType<typeof useBooks>;

export type At = "home" | "bank" | "dues" | "reports" | "tds" | "year" | "company" | "ca" | "setup";
const MENU: { at: At; href: string; en: string; hi: string }[] = [
  { at: "home", href: "", en: "Overview", hi: "एक नज़र में" }, { at: "bank", href: "/bank", en: "Bank", hi: "Bank" }, { at: "dues", href: "/dues", en: "Dues", hi: "लेना-देना" }, { at: "reports", href: "/reports", en: "Reports", hi: "Reports" }, { at: "tds", href: "/tds", en: "TDS", hi: "TDS" }, { at: "year", href: "/year", en: "Year end", hi: "साल का अंत" }, { at: "company", href: "/company", en: "Company", hi: "Company" }, { at: "ca", href: "/ca", en: "CA", hi: "CA" }, { at: "setup", href: "/setup", en: "Settings", hi: "Settings" },
];
export const BOOKS = "/poster/mobile/books";
const COLS: Record<number, string> = { 5: "grid-cols-5", 6: "grid-cols-3", 9: "grid-cols-5" };
/** What kind of business was open last: the menu of a company keeps its extra line while the next page loads. Set when an answer comes. */
const seen: { entity: Entity | null; ca: boolean } = { entity: null, ca: false };
/** The shopkeeper's own part of the books (final review D11): cash, bank and dues. The rest of the menu is the CA's work and stands
 *  under the fold "For your CA": closed for the owner, open for a CA's login and on a page that is itself under the fold. */
const OWN: readonly string[] = BOOKS_OWN;
export type CaFold = { open: boolean; set: (open: boolean) => void };
/** Whether "For your CA" is open. Kept only while the page is open: nothing is written on the device. */
export function useCaFold(at: At, d: { ca?: boolean } | null): CaFold {
  const [chosen, set] = useState<boolean | null>(null);
  return { open: foldOpen(chosen, caFoldAuto(d ? !!d.ca : seen.ca, at)), set };
}

/** The frame of every page of the books. The parts below stand only when the answer is there. */
export function BooksShell({ at, title, help, x, fold, children }: { at: At; title?: Say; help: string; x: Pick<BooksApi, "ui" | "ws" | "err" | "load"> & { d: { ready: boolean; ca?: boolean; entity?: Entity } | null }; /** the page's own "For your CA" fold, when its body folds with the menu */ fold?: CaFold; children: ReactNode }) {
  const { ui, ws, d, err, load } = x, { T, hi, q } = ui, g = useGeneral(), company = at === "company" || (d ? d.entity : seen.entity) === "company", menu = MENU.filter((m) => m.at !== "company" || company);
  const own = useCaFold(at, d), ca = fold ?? own, top = menu.filter((m) => OWN.includes(m.at)), rest = menu.filter((m) => !OWN.includes(m.at));
  const item = (m: (typeof MENU)[number]) => <Link key={m.at} href={`${BOOKS}${m.href}${q}`} aria-current={m.at === at ? "page" : undefined} className={`inline-flex min-h-11 items-center justify-center rounded-xl px-1 text-center text-[13px] font-semibold leading-tight sm:whitespace-nowrap sm:px-4 sm:text-sm ${m.at === at ? "bg-brand-soft text-brand-ink" : "text-muted"}`}>{hi ? m.hi : m.en}</Link>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        {/* The CA has nothing to do among the bills: back leads to their own Home. */}
        <Link href={d?.ca ? "/poster" : `/poster/mobile${q}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {d?.ca ? T("Home", "Home") : shopLabel(g, hi)}</Link>
        <WorkspaceSwitch as={ws.as} setAs={ws.setAs} teams={ws.teams} hi={hi} />
      </div>
      <h1 className="text-lg font-bold print:hidden">{title ? S(title, hi) : T("Books for your CA", "बही-खाता (CA के लिए)")} <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-800">{T("NEW — check with your CA", "नया — CA से जँचवाएँ")}</span></h1>
      <nav aria-label={T("Parts of the books", "बही-खाता के हिस्से")} className="space-y-1 rounded-2xl border border-border bg-surface p-1 print:hidden">
        <div className="grid grid-cols-4 gap-1 sm:flex sm:flex-wrap">
          {top.map(item)}
          <button type="button" data-fold="ca" aria-expanded={ca.open} aria-controls="books-ca-menu" onClick={() => ca.set(!ca.open)} className={`inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl px-1 text-center text-[13px] font-semibold leading-tight sm:whitespace-nowrap sm:px-4 sm:text-sm ${!ca.open && !OWN.includes(at) ? "bg-brand-soft text-brand-ink" : "text-muted"}`}>{d?.ca ? T("CA's work", "CA का काम") : T("For your CA", "CA के लिए")}<ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${ca.open ? "rotate-180" : ""}`} aria-hidden /></button>
        </div>
        {ca.open && <div id="books-ca-menu" className={`grid ${COLS[rest.length] ?? "grid-cols-3"} gap-1 border-t border-border pt-1 sm:flex sm:flex-wrap`}>{rest.map(item)}</div>}
      </nav>
      <MsHelp k={help} />
      {err ? <ErrNote err={err} again={() => void load()} tight /> : !d ? <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>
        : !d.ready ? <p className="rounded-2xl border border-border bg-surface p-4 text-center text-sm">{T("This page is being switched on. Your bills and purchases work as before.", "यह page चालू किया जा रहा है। आपके बिल और ख़रीद पहले की तरह चल रहे हैं।")}</p> : children}
    </div>
  );
}

/* ---------------- period ---------------- */

export type Span = { from: string; to: string };
const monthStart = (d: string) => `${d.slice(0, 8)}01`;
export const thisYear = (today: string, begin: string): Span => { const f = fyStart(fyOf(today)); return { from: f < begin ? begin : f, to: today }; };
export function PeriodBar({ today, begin, span, set, ui }: { today: string; begin: string; span: Span; set: (s: Span) => void; ui: Ui }) {
  const { T } = ui, y = fyOf(today), cut = (d: string) => (d < begin ? begin : d);
  const quick: { key: string; say: string; s: Span }[] = [
    { key: "m", say: T("This month", "इस महीने"), s: { from: cut(monthStart(today)), to: today } }, { key: "y", say: T(`This year (${fyName(y)})`, `इस साल (${fyName(y)})`), s: thisYear(today, begin) },
    ...(fyStart(y) > begin ? [{ key: "l", say: T(`Last year (${fyName(y - 1)})`, `पिछले साल (${fyName(y - 1)})`), s: { from: cut(fyStart(y - 1)), to: `${y}-03-31` } }] : []),
  ];
  const day = (k: "from" | "to", label: string) => <label className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted">{label}<input type="date" value={span[k]} min={begin} max={today} onChange={(e) => { const v = e.target.value; if (v) set(k === "from" ? { from: v, to: v > span.to ? today : span.to } : { from: v < span.from ? cut(monthStart(v)) : span.from, to: v }); }} className={`${small} min-h-10 text-ink`} /></label>;
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {quick.map((x) => { const on = x.s.from === span.from && x.s.to === span.to; return <button key={x.key} type="button" aria-pressed={on} onClick={() => set(x.s)} className={chipOf(on)}>{x.say}</button>; })}
      {day("from", T("From", "से"))}{day("to", T("to", "तक"))}
    </div>
  );
}

/* ---------------- an amount, with its side ---------------- */

/** ₹ 1,200 Dr — the way a ledger writes it. */
export const drCr = (p: number) => (p === 0 ? money(0) : `${money(Math.abs(p))} ${p > 0 ? "Dr" : "Cr"}`);
/** Bare amounts for forms: "1250.5" → paise, "" → 0. */
export const paiseIn = (s: string) => { const n = Number(s.replace(/[,\s₹]/g, "")); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
export const rupees = (p: number) => (p ? String(p / 100) : "");

/* ---------------- choosing ---------------- */

/** Accounts by their group. `first` stand on top in the order given; the rest only when `all`. */
export function AccPick({ accs, first, all, value, set, ui, label }: { accs: Acc[]; first?: string[]; all?: boolean; value: string; set: (key: string) => void; ui: Ui; label: string }) {
  const { hi, T } = ui, by = new Map(accs.map((a) => [a.key, a])), top = (first ?? []).map((k) => by.get(k)).filter((a): a is Acc => !!a), rest = all || !first ? accs.filter((a) => !first?.includes(a.key)) : [];
  return (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)} className={`${small} min-h-11 w-full`}>
      <option value="">{T("Choose", "चुनें")}</option>
      {top.map((a) => <option key={a.key} value={a.key}>{hi ? a.hi : a.en}</option>)}
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((g) => { const list = rest.filter((a) => a.g === g); return list.length ? <optgroup key={g} label={hi ? GROUPS[g].hi : GROUPS[g].en}>{list.map((a) => <option key={a.key} value={a.key}>{hi ? a.hi : a.en}</option>)}</optgroup> : null; })}
    </select>
  );
}
export type Person = { key: string; name: string; phone: string };
/** The person of an account: typed letters bring the ones the app knows; a new name is taken as it is. */
export function WhoPick({ people, value, set, ui, label }: { people: Person[]; value: { party: string; name: string }; set: (v: { party: string; name: string }) => void; ui: Ui; label: string }) {
  const { T } = ui, [open, setOpen] = useState(false), k = nameKey(value.name), digits = value.name.replace(/\D/g, "");
  const hits = value.party ? [] : people.filter((p) => !k || nameKey(p.name).includes(k) || (digits.length >= 3 && p.phone.includes(digits))).slice(0, 8);
  return (
    <div className="relative">
      <input aria-label={label} value={value.name} placeholder={T("Name or mobile number", "नाम या mobile number")} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)} onChange={(e) => { setOpen(true); set({ party: "", name: e.target.value }); }} className={`${small} min-h-11 w-full`} />
      {open && hits.length > 0 && <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-surface shadow-lg">{hits.map((p) => <li key={p.key}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { set({ party: p.key, name: p.name || p.phone }); setOpen(false); }} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm hover:bg-bg"><span className="truncate">{p.name || p.phone}</span>{p.name && p.phone && <span className="shrink-0 text-[12px] text-muted">{p.phone}</span>}</button></li>)}</ul>}
    </div>
  );
}
/** What is sent for a person: the known key, else the name or number typed. */
export const whoOf = (v: { party: string; name: string }) => (v.party ? v : { name: v.name, ...(/^\+?[\d\s-]{10,15}$/.test(v.name.trim()) ? { phone: v.name } : {}) });

/* ---------------- entries ---------------- */

export const nameIn = (accs: AccMap) => (acc: string): Say => accs[acc] ?? { en: acc, hi: acc };
/** One entry in a list; a tap opens it. */
export function EntryRow({ r, accs, ui, amount, side }: { r: RowView; accs: AccMap; ui: Ui; /** beside the amount: the running balance */ amount?: ReactNode; /** words under the title */ side?: string }) {
  const { hi, amp } = ui, name = nameIn(accs), title = S(entryTitle({ ...r, lines: r.with.map((acc) => ({ acc, p: 0 })) }, name), hi);
  return (
    <Link href={`${BOOKS}/entry?id=${encodeURIComponent(r.id)}${amp}`} className="flex min-h-12 items-center gap-3 px-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold">{title}{r.ca && <span className="ml-1 rounded bg-brand-soft px-1 text-[11px] font-bold text-brand-ink">CA</span>}</span>
        <span className="block break-words text-[12px] text-muted">{[dayOf(r.day, hi), r.who, side].filter((s) => s && s !== title).join(" · ")}</span>
        {r.warn?.map((w) => <span key={w} className="mt-0.5 block text-[12px] text-amber-800">{S(WARN_SAY[w], hi)}</span>)}
      </span>
      <span className="shrink-0 text-right text-sm font-semibold tabular-nums">{amount ?? money(r.p)}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
    </Link>
  );
}
export const listBox = "divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface";
/** A line that opens something: words on the left, a figure on the right. */
export function LineLink({ href, label, sub, value, tone }: { href: string; label: string; sub?: string; value?: string; tone?: "good" | "danger" }) {
  return (
    <Link href={href} className="flex min-h-12 items-center gap-3 px-3 py-2">
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span>{sub && <span className="block text-[12px] text-muted">{sub}</span>}</span>
      {value !== undefined && <span className={`shrink-0 text-sm font-bold tabular-nums ${tone === "good" ? "text-good" : tone === "danger" ? "text-danger" : ""}`}>{value}</span>}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
    </Link>
  );
}
