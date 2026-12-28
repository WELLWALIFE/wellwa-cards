import "server-only";
// The CA's page of the books, the database side (docs/ca-books.md): questions and answers, months ticked and locked, the history, and who
// has the CA's login. Tables ms_book_notes, ms_book_months, ms_book_trace (migration 0144). Who may do what is decided in the route.
import { restAsService } from "@/lib/poster-server";
import { fyEnd } from "@/lib/books-assets";
import { MOST_REPLIES, turnAfter, turnOf, type Note, type Reply, type TraceRow, type Turn } from "@/lib/books-ca";
import { monthSum, monthsView, snapOf, toLock, toOpen, yearsIn, type MonthRow, type MonthView } from "@/lib/books-months";
import { allRows, enc, leaveTrace, list, nowIso, saveHead, type By, type Loaded } from "@/lib/books-server";
import { closedMonths } from "@/lib/gst-filing-server";
import { isUuid } from "@/lib/jewellery-server";
import type { MsSetup } from "@/lib/mobile";

const TELL = { Prefer: "return=representation" }, UPSERT = { Prefer: "resolution=merge-duplicates,return=minimal" };

/* ---------------- questions ---------------- */

type NRow = { id: string; entry: string; title: string; day: string | null; text: string; by_name: string; ca: boolean; turn: Turn; replies: Reply[] | null; done_by_name: string; done_at: string | null; created_at: string; updated_at: string };
const N_COLS = "id,entry,title,day,text,by_name,ca,turn,replies,done_by_name,done_at,created_at,updated_at";
const noteOf = (r: NRow): Note => ({ id: r.id, entry: r.entry, title: r.title, day: r.day, text: r.text, by: r.by_name, ca: r.ca, turn: r.turn, replies: Array.isArray(r.replies) ? r.replies : [], doneBy: r.done_by_name, doneAt: r.done_at, at: r.created_at });
/** All that is open and the last settled ones; with `entry` those on it. null = not read. */
export async function notesOf(o: string, entry?: string): Promise<Note[] | null> {
  const own = `ms_book_notes?owner_id=eq.${o}&select=${N_COLS}`; if (entry !== undefined) { const r = await restAsService<NRow[]>(`${own}&entry=eq.${enc(entry)}&order=created_at&limit=200`); return r.ok ? list(r).map(noteOf) : null; }
  const [open, done] = await Promise.all([allRows<NRow>(`${own}&turn=neq.done&order=created_at.desc,id`, 5), restAsService<NRow[]>(`${own}&turn=eq.done&order=done_at.desc&limit=200`)]); return open && done.ok ? [...open, ...list(done)].map(noteOf) : null;
}
/** Open questions that wait for this side; 0 when they cannot be read, because a page never fails for it. */
export const asksFor = async (o: string, ca: boolean): Promise<number> => list(await restAsService<{ id: string }[]>(`ms_book_notes?owner_id=eq.${o}&turn=eq.${turnOf(ca)}&select=id&limit=200`).catch(() => ({ data: null }))).length;
export async function ask(o: string, by: By, x: { entry: string; title: string; day: string | null; text: string }): Promise<Note | null> {
  const r = await restAsService<NRow[]>(`ms_book_notes?select=${N_COLS}`, { method: "POST", headers: TELL, body: JSON.stringify({ owner_id: o, entry: x.entry, title: x.title.slice(0, 200), day: x.day, text: x.text, by_id: by.id, by_name: by.name, ca: by.ca, turn: turnAfter(by.ca) }) }), n = list(r)[0]; return n ? noteOf(n) : null;
}
export async function noteById(o: string, id: unknown): Promise<(Note & { stamp: string }) | null> {
  const r = isUuid(id) ? list(await restAsService<NRow[]>(`ms_book_notes?id=eq.${id}&owner_id=eq.${o}&select=${N_COLS}&limit=1`))[0] : undefined; return r ? { ...noteOf(r), stamp: r.updated_at } : null;
}
/** The new stamp is always later than the old one, also within one thousandth of a second. */
const after = (stamp: string) => new Date(Math.max(Date.now(), (Date.parse(stamp) || 0) + 1)).toISOString();
/** Changes a question only as it was read, so that two answers at the same moment both stay. */
async function change(o: string, id: string, next: (n: Note) => Record<string, unknown>): Promise<boolean> {
  for (let i = 0; i < 4; i++) {
    const n = await noteById(o, id); if (!n) return false;
    const r = await restAsService<{ id: string }[]>(`ms_book_notes?id=eq.${n.id}&owner_id=eq.${o}&updated_at=eq.${enc(n.stamp)}&select=id`, { method: "PATCH", headers: TELL, body: JSON.stringify({ ...next(n), updated_at: after(n.stamp) }) }); if (!r.ok) return false; if (list(r).length) return true;
  }
  return false;
}
export const answer = (o: string, by: By, id: string, text: string) => change(o, id, (n) => ({ replies: [...n.replies, { at: nowIso(), by: by.name, ca: by.ca, text }].slice(-MOST_REPLIES), turn: turnAfter(by.ca), done_by_name: "", done_at: null }));
export const settleNote = (o: string, by: By, id: string, done: boolean) => change(o, id, () => (done ? { turn: "done", done_by_name: by.name, done_at: nowIso() } : { turn: turnAfter(by.ca), done_by_name: "", done_at: null }));

/* ---------------- months ---------------- */

const M_COLS = "month,checked_at,checked_by_name,checked_sum,locked_at,locked_by_name,snap";
export async function monthRows(o: string): Promise<MonthRow[] | null> { const r = await restAsService<MonthRow[]>(`ms_book_months?owner_id=eq.${o}&select=${M_COLS}&order=month&limit=1000`); return r.ok ? list(r) : null; }
const perMonth = (rows: { day: string }[]) => { const m: Record<string, number> = {}; for (const r of rows) { const k = r.day.slice(0, 7); m[k] = (m[k] ?? 0) + 1; } return m; };
export async function monthsFor(o: string, x: Loaded): Promise<MonthView[] | null> {
  const own = `owner_id=eq.${o}&day=gte.${x.b.setup.begin}&select=day&order=day,id`, [rows, bank, asks, filed] = await Promise.all([monthRows(o), allRows<{ day: string }>(`ms_bank_lines?${own}&state=in.(open,busy)`), allRows<{ day: string }>(`ms_book_notes?${own}&turn=neq.done`), closedMonths(o)]);
  return rows && bank && asks ? monthsView({ b: x.b, rows, bank: perMonth(bank), asks: perMonth(asks), filed }) : null;
}
export async function checkMonth(o: string, by: By, x: Loaded, month: string, on: boolean): Promise<boolean> {
  const row = on ? { checked_at: nowIso(), checked_by_name: by.name, checked_sum: monthSum(x.b, month) } : { checked_at: null, checked_by_name: "", checked_sum: "" };
  if (!(await restAsService("ms_book_months", { method: "POST", headers: UPSERT, body: JSON.stringify({ owner_id: o, month, ...row, updated_at: nowIso() }) })).ok) return false; await leaveTrace(o, by, on ? "check" : "uncheck", { month }); return true;
}
/** Closes a month and all before it. `at` = the moment before the books were read: what is written after it counts later. The item list goes
 *  on, so each month keeps what its goods were worth (snapOf), a year that ends inside too, and with the first lock the goods of the first
 *  morning go among the opening balances, 0 as well. Empty = nothing was open; null = not saved. */
export async function lockMonths(o: string, by: By, x: Loaded, month: string, at: string): Promise<string[] | null> {
  const rows = await monthRows(o); if (!rows) return null; const months = toLock(month, x.b.setup.begin, rows); if (!months.length) return [];
  const goods = yearsIn(months).filter((y) => (x.head.years.find((r) => r.year === y)?.stock_paise ?? null) === null).map((y) => ({ owner_id: o, year: y, stock_paise: Math.max(0, Math.round(x.b.stockAt(fyEnd(y)))), stock_by_name: by.name, stock_at: at, data: { ...(x.head.years.find((r) => r.year === y)?.data ?? {}), kept: true }, updated_at: nowIso() }));
  if (goods.length && !(await restAsService("ms_book_years", { method: "POST", headers: UPSERT, body: JSON.stringify(goods) })).ok) return null;
  if (!x.head.opening.some((l) => l.acc === "stock") && !(await saveHead(o, { begin: x.head.setup.begin, entity: x.head.setup.entity, prefs: x.head.prefs, opening: [...x.head.opening, { acc: "stock", p: x.b.opening.find((l) => l.acc === "stock")?.p ?? 0 }] }, by.name))) return null;
  const put = months.map((m) => ({ owner_id: o, month: m, locked_at: at, locked_by_name: by.name, snap: snapOf(x.b, m), updated_at: nowIso() }));
  if (!(await restAsService("ms_book_months", { method: "POST", headers: UPSERT, body: JSON.stringify(put) })).ok) return null; await leaveTrace(o, by, "lock", { month, data: { months } }); return months;
}
/** Opens a month and all after it. The trace is written first: without it nothing opens. The goods of a 31 March that only the lock had
 *  written down follow the item list again; a value that somebody counted and typed stays. */
export async function openMonths(o: string, by: By, month: string, reason: string): Promise<string[] | null> {
  const rows = await monthRows(o); if (!rows) return null; const months = toOpen(month, rows); if (!months.length) return [];
  if (!(await leaveTrace(o, by, "unlock", { month, note: reason, data: { months } }))) return null;
  const ends = yearsIn(months), kept = ends.length ? await restAsService<{ year: number; stock_paise: number; data: Record<string, unknown> }[]>(`ms_book_years?owner_id=eq.${o}&year=in.(${ends.join(",")})&data->>kept=eq.true&select=year,stock_paise,data`) : null; if (kept && !kept.ok) return null;
  for (const y of kept ? list(kept) : []) {
    const data = { ...y.data }; delete data.kept;
    if (!(await restAsService(`ms_book_years?owner_id=eq.${o}&year=eq.${y.year}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ stock_paise: null, stock_by_name: "", stock_at: null, data, updated_at: nowIso() }) })).ok) return null;
    await leaveTrace(o, by, "stock", { month: fyEnd(y.year).slice(0, 7), data: { was: y.stock_paise, now: null } });
  }
  return (await restAsService(`ms_book_months?owner_id=eq.${o}&month=gte.${month}&locked_at=not.is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ locked_at: null, locked_by_name: "", updated_at: nowIso() }) })).ok ? months : null;
}

/* ---------------- history, and who has the login ---------------- */

export async function traceOf(o: string, most = 200): Promise<TraceRow[] | null> { const r = await restAsService<TraceRow[]>(`ms_book_trace?owner_id=eq.${o}&select=id,at,by_name,ca,what,month,note,data&order=at.desc,id&limit=${most}`); return r.ok ? list(r) : null; }
/** Logins with the CA's right: a staff login with the tick, or a person who joined by code and got the right in Settings. */
export async function casOf(o: string, ms: Pick<MsSetup, "staff">): Promise<{ id: string; name: string }[] | null> {
  const r = await restAsService<{ id: string; name: string; phone: string; tasks: string[] | null }[]>(`crm_agents?owner_id=eq.${o}&active=is.true&select=id,name,phone,tasks&order=created_at&limit=500`);
  return r.ok ? list(r).filter((a) => (a.tasks ? a.tasks.includes("ca") : ms.staff[a.id]?.rights.includes("books"))).map((a) => ({ id: a.id, name: a.name || a.phone || "CA" })) : null;
}
