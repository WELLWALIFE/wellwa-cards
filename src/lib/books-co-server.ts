import "server-only";
// The papers of a private company — the database side (docs/ca-books.md, "Company"): keeps the company's details (ms_books.setup.co), its
// people, shares and meetings (ms_book_company) and what is said about a year (ms_book_years.data.co), and makes the files. Everything that
// is worked out is in the pure files lib/books-co*.ts. Every change leaves a line in the history. A locked month does not stop these: they
// change no figure of the books, and a shareholder of 2019 has to be written down in 2026. Nothing is filed or sent from here.
import type { Say } from "@/lib/books";
import { fyEnd, fyName, fyOf, isDay } from "@/lib/books-assets";
import { cinSays, CO_SAY, cleanCo, cleanMeeting, cleanMove, cleanPerson, companyOf, coYearOf, cleanYear, namedIn, nextNo, patchYear, shortOn, type CoPrefs, type Company, type CoRow, type CoYear } from "@/lib/books-co";
import { asksFor } from "@/lib/books-co-asks";
import { aoc4Sheets, mgt7Sheets, returnForm } from "@/lib/books-co-forms";
import { listReports, moveReport } from "@/lib/books-co-notes";
import { PAPERS, papersOf, type PaperKind } from "@/lib/books-co-papers";
import { reportDoc } from "@/lib/books-co-report";
import { coBook, meetingPaper, type CoBook } from "@/lib/books-co-view";
import { finalIn, type Parts } from "@/lib/books-file-server";
import { companyRows, leaveTrace, list, loadBooks, nowIso, saveHead, type By, type Head } from "@/lib/books-server";
import { isSay } from "@/lib/books-setup";
import type { Doc } from "@/lib/doc-blocks";
import { isUuid } from "@/lib/jewellery-server";
import type { MsSetup } from "@/lib/mobile";
import { restAsService } from "@/lib/poster-server";

const say = (en: string, hi: string): Say => ({ en, hi });
const NOT_SAVED = say("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।"), GONE = say("This was not found.", "यह नहीं मिला।");
export async function coBooks(o: string, ms: MsSetup, today: string): Promise<CoBook | "off" | "other" | null> {
  const x = await loadBooks(o, ms, today); return !x || x === "off" ? x : x.b.setup.entity !== "company" ? "other" : coBook(x, ms, finalIn(x));
}
/** The year asked for; else the last one that is over, because its papers are made now. */
export function coYearAsked(k: CoBook, typed: string | null): number { const n = Number(typed); return typed && k.years.includes(n) ? n : k.years.find((y) => fyEnd(y) < k.paper.today) ?? k.years[0]; }

/* ---------------- files ---------------- */

export type CoFile = { doc: Doc; name: string } | { parts: Parts; name: string };
/** ?what=co-report | co-aoc4 | co-mgt7 (&y=) | co-people (&day=) | co-meeting (&id=&p=notice | minutes | consent). */
export function coFile(k: CoBook, what: string, sp: URLSearchParams): CoFile | null {
  const y = coYearAsked(k, sp.get("y")), day = sp.get("day"), at = isDay(day) && day <= k.paper.today ? day : k.paper.today;
  switch (what) {
    case "co-report": { const doc = reportDoc(k.facts(y), k.paper); return { doc, name: doc.name }; }
    case "co-aoc4": return { parts: aoc4Sheets(k.facts(y), k.paper).reports, name: `AOC-4 figures ${fyName(y)}` };
    case "co-mgt7": { const v = k.facts(y); return { parts: mgt7Sheets(v, k.paper).reports, name: `${returnForm(v)} figures ${fyName(y)}` }; }
    case "co-people": return { parts: [...listReports(k.paper, at), moveReport(k.paper)], name: `Shareholders and directors ${at}` };
    case "co-meeting": { const p = String(sp.get("p") ?? ""), doc = Object.hasOwn(PAPERS, p) ? meetingPaper(k, String(sp.get("id") ?? ""), p as PaperKind) : null; return doc ? { doc, name: doc.name } : null; }
  }
  return null;
}
/** For the year's pack: the lists, the figures of both forms, the report, and the papers of every meeting for or in that year. */
export function coPack(k: CoBook, y: number): { docs: Doc[]; sheets: { parts: Parts; name: string }[] } {
  if (!k.years.includes(y)) return { docs: [], sheets: [] }; const v = k.facts(y), at = v.to, mine = k.paper.c.meetings.filter((m) => (m.kind === "agm" ? m.y === y : m.day >= `${y}-04-01` && m.day <= fyEnd(y)));
  return { docs: [reportDoc(v, k.paper), ...mine.flatMap((m) => papersOf(k.paper, m).filter((p) => p !== "minutes" || m.held).flatMap((p) => { const d = meetingPaper(k, m.id, p); return d ? [d] : []; }))], sheets: [{ parts: [...listReports(k.paper, at), moveReport(k.paper)], name: "Shareholders and directors" }, { parts: aoc4Sheets(v, k.paper).reports, name: "AOC-4 figures" }, { parts: mgt7Sheets(v, k.paper).reports, name: `${returnForm(v)} figures` }] };
}

/* ---------------- keeping ---------------- */

export type CoDesk = { o: string; by: By; head: Head; today: string };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
async function rowsOf(o: string): Promise<Company | null> { const r = await companyRows(o); return r && companyOf(r); }
/** The same tap twice (a slow network): the row that the first one made. */
async function twinOf(d: CoDesk, v: { id?: unknown; client_id?: unknown }): Promise<{ id: string } | null> {
  return !isUuid(v.id) && isUuid(v.client_id) ? list(await restAsService<{ id: string }[]>(`ms_book_company?owner_id=eq.${d.o}&client_id=eq.${v.client_id}&select=id&limit=1`))[0] ?? null : null;
}
/** A new row, or the changed one. */
async function keepRow(d: CoDesk, kind: CoRow["kind"], id: unknown, client: unknown, day: string | null, data: Record<string, unknown>): Promise<string | null> {
  if (isUuid(id)) return list(await restAsService<{ id: string }[]>(`ms_book_company?id=eq.${id}&owner_id=eq.${d.o}&kind=eq.${kind}&cancelled_at=is.null&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ day, data, updated_by_name: d.by.name, updated_at: nowIso() }) }))[0]?.id ?? null;
  const r = await restAsService<{ id: string }[]>("ms_book_company?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: d.o, kind, day, data, client_id: isUuid(client) ? client : null, created_by: d.by.id, created_by_name: d.by.name }) }); if (r.ok) return list(r)[0]?.id ?? null;
  const again = await twinOf(d, { client_id: client }); if (!again) console.error("[books] company", r.status, r.text.slice(0, 200)); return again?.id ?? null;
}
type Got = Say | { id: string };
export async function savePerson(d: CoDesk, v: Record<string, unknown>): Promise<Got> {
  const p = cleanPerson(v.person, d.today); if (isSay(p)) return p; const twice = await twinOf(d, v); if (twice) return twice; const c = await rowsOf(d.o); if (!c) return NOT_SAVED; const others = c.people.filter((q) => q.id !== v.id), had = c.people.find((q) => q.id === v.id);
  const twin = others.find((q) => (p.dir?.din && q.dir?.din === p.dir.din) || (p.pan && q.pan === p.pan)); if (twin) return say(`${twin.name} has this number already.`, `यह नंबर ${twin.name} का पहले से है।`); if (c.people.length >= 300 && !had) return say("That is too many people.", "इतने सारे लोग नहीं जोड़े जा सकते।");
  const id = await keepRow(d, "person", v.id, v.client_id, null, p); if (!id) return NOT_SAVED; if (!had || !same({ ...p, id }, { ...had, id })) await leaveTrace(d.o, d.by, "coPerson", { note: p.name, data: { new: !had } }); return { id };
}
export async function saveMove(d: CoDesk, v: Record<string, unknown>): Promise<Got> {
  const twice = await twinOf(d, v); if (twice) return twice; const c = await rowsOf(d.o); if (!c) return NOT_SAVED; const had = c.moves.find((m) => m.id === v.id), m = cleanMove(v.move, { people: c.people, moves: c.moves.filter((q) => q.id !== v.id), today: d.today }); if (isSay(m)) return m;
  const { day, ...data } = m, id = await keepRow(d, "shares", v.id, v.client_id, day, data); if (!id) return NOT_SAVED; const name = (k: string) => c.people.find((p) => p.id === k)?.name ?? "";
  await leaveTrace(d.o, d.by, "coShares", { note: [name(m.from), name(m.to)].filter(Boolean).join(" → "), data: { new: !had, way: m.way, n: m.n, day } }); return { id };
}
export async function saveMeeting(d: CoDesk, v: Record<string, unknown>): Promise<Got> {
  const twice = await twinOf(d, v); if (twice) return twice; const c = await rowsOf(d.o), co = d.head.prefs.co; if (!c) return NOT_SAVED; const had = c.meetings.find((m) => m.id === v.id), m = cleanMeeting(v.meeting, { people: c.people, today: d.today, born: co?.born ?? "" }); if (isSay(m)) return m;
  if (m.kind === "agm" && c.meetings.some((q) => q.kind === "agm" && q.y === m.y && q.id !== v.id)) return say(`The yearly meeting for ${fyName(m.y)} is written down already.`, `${fyName(m.y)} की सालाना meeting पहले से लिखी है।`); if (had && had.kind !== m.kind) return say("Another kind of meeting is a new meeting.", "दूसरी तरह की meeting नई meeting है।");
  if (!m.no) m.no = nextNo({ meetings: c.meetings.filter((q) => q.id !== v.id) }, m.kind, m.day, co?.born ?? "", m.y); const { day, ...data } = m, id = await keepRow(d, "meeting", v.id, v.client_id, day, data); if (!id) return NOT_SAVED;
  await leaveTrace(d.o, d.by, "coMeeting", { note: m.no, data: { new: !had, kind: m.kind, day, held: m.held && !had?.held } }); return { id };
}
/** Taken off the list. Nobody goes while shares or a meeting still name them, and no movement whose shares were passed on. */
export async function dropRow(d: CoDesk, id: unknown): Promise<Say | null> {
  if (!isUuid(id)) return GONE; const c = await rowsOf(d.o); if (!c) return NOT_SAVED; const p = c.people.find((q) => q.id === id), m = c.moves.find((q) => q.id === id), t = c.meetings.find((q) => q.id === id); if (!p && !m && !t) return GONE;
  if (p && namedIn(c, id)) return say("Shares or a meeting still name them. A director who left gets a last day instead.", "Shares या किसी meeting में इनका नाम है। जो director हट गए, उनका आख़िरी दिन लिखें।"); if (m && shortOn(c.moves.filter((q) => q.id !== id))) return say("These shares were passed on later. Take the later one off first.", "ये share आगे जा चुके हैं। पहले बाद वाला हटाएँ।");
  const r = await restAsService<{ id: string }[]>(`ms_book_company?id=eq.${id}&owner_id=eq.${d.o}&cancelled_at=is.null&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ cancelled_at: nowIso(), cancelled_by_name: d.by.name, updated_at: nowIso() }) }); if (!list(r).length) return NOT_SAVED;
  await leaveTrace(d.o, d.by, "coOff", { note: p?.name ?? t?.no ?? "", data: { kind: p ? "person" : m ? "shares" : t?.kind, day: m?.day ?? t?.day ?? null, n: m?.n ?? null } }); return null;
}

/** The company's own details. The CIN says the NIC code and whether it is a One Person Company, as long as nobody says it otherwise. */
export async function saveAbout(d: CoDesk, v: Record<string, unknown>): Promise<Say | null> {
  const h = d.head; if (!h.saved) return say("First save the first day in Settings.", "पहले Settings में पहला दिन save करें।"); const typed = String((v.co as { cin?: unknown } | undefined)?.cin ?? "").trim(), had = cleanCo(h.prefs.co), co: CoPrefs = cleanCo(v.co), says = cinSays(co.cin);
  if (typed && !co.cin) return say("This CIN is not right: 21 letters and digits, beginning with U or L.", "यह CIN सही नहीं है: U या L से शुरू, कुल 21 अक्षर और अंक।"); if (co.born > d.today) return say("The day of the incorporation is still to come.", "Company बनने की यह तारीख़ अभी आई नहीं है।"); if (says && co.cin !== had.cin) { co.nic ||= says.nic; co.opc ||= says.opc; }
  const what = (Object.keys(CO_SAY) as (keyof CoPrefs)[]).filter((k) => !same(had[k], co[k])); if (!what.length) return null;
  if (!(await saveHead(d.o, { begin: h.setup.begin, entity: h.setup.entity, opening: h.opening, prefs: { ...h.prefs, co } }, d.by.name))) return NOT_SAVED; await leaveTrace(d.o, d.by, "coAbout", { data: { what } }); return null;
}

/* ---------------- a year ---------------- */

async function keepYear(d: CoDesk, y: number, co: CoYear): Promise<boolean> {
  const had = d.head.years.find((r) => r.year === y); return (await restAsService("ms_book_years", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: d.o, year: y, stock_paise: had?.stock_paise ?? null, stock_by_name: had?.stock_by_name ?? "", stock_at: had?.stock_at ?? null, data: { ...(had?.data ?? {}), co }, updated_at: nowIso() }) })).ok;
}
const okYear = (d: CoDesk, y: number) => Number.isInteger(y) && y >= fyOf(d.head.setup.begin) - 2 && y <= fyOf(d.today) + 1;
/** Answers, own words, directors' pay, dividend and the rest of a year: only what was touched is sent. */
export async function saveYear(d: CoDesk, year: unknown, v: unknown): Promise<Say | null> {
  const y = Number(year); if (!okYear(d, y)) return say("Choose the year.", "साल चुनें।"); const had = coYearOf(d.head.years, y), t = patchYear(had, { ...(v as Record<string, unknown>), done: undefined }); if (same(had, t)) return null;
  for (const k of ["audit", "signed"] as const) if (t[k] && (t[k] <= fyEnd(y) || t[k] > d.today)) return say("This day lies after 31 March of the year, and not after today.", "यह तारीख़ साल के 31 मार्च के बाद की, और आज तक की होती है।");
  if (!(await keepYear(d, y, t))) return NOT_SAVED; const what = asksFor(false).filter((a) => !same(had.ask[a.k], t.ask[a.k])).map((a) => a.k), rest = (["own", "pay", "dividend", "staff", "harass", "small", "audit", "signed"] as const).filter((k) => !same(had[k], t[k])); await leaveTrace(d.o, d.by, "coYear", { data: { year: y, ask: what, what: rest, small: t.small } }); return null;
}
/** A date is done: the day and the number the form got (SRN), or it is not needed, and why. */
export async function saveDone(d: CoDesk, v: Record<string, unknown>): Promise<Say | null> {
  const y = Number(v.year), key = String(v.key ?? ""); if (!okYear(d, y) || !/^[a-z0-9]{1,16}(:[a-z0-9-]{1,60}){0,3}$/i.test(key)) return GONE; const had = coYearOf(d.head.years, y), day = v.day, no = v.no === true, off = v.on === false, ref = String(v.ref ?? "");
  if (!off && !no && (!isDay(day) || day > d.today)) return say("Choose the day it was done, not after today.", "जिस दिन हुआ वह तारीख़ चुनें, आज तक की।"); const done = { ...had.done }; if (off) delete done[key]; else done[key] = { day: no ? "" : String(day), ref, ...(no ? { no: true as const } : {}) };
  if (!(await keepYear(d, y, cleanYear({ ...had, done })))) return NOT_SAVED; await leaveTrace(d.o, d.by, off ? "coOpen" : "coDone", { note: key.split(":")[0], data: { year: y, day: no || off ? null : day, ref: ref.slice(0, 160), no } }); return null;
}
