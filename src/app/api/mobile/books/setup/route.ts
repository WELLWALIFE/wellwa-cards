// How the books begin (docs/ca-books.md): GET what is kept, with what the app already knows of the first day; POST { action: "begin" }
// the first day, the kind of business, where UPI, card and cheque money goes and the balances of that day; "one" adds or changes a bank
// account, a loan, a machine, a partner or an account of one's own; "off" puts one away (it stays in old entries).
import { NextResponse } from "next/server";
import { addDays } from "@/lib/books-assets";
import type { BookAccount, OpenLine } from "@/lib/books";
import { accsOf, baseOf, booksCtx, byOf, headOf0, holds, leaveTrace, list, loadBooks, nowIso, saveAccount, saveHead, type Head } from "@/lib/books-server";
import { monthSay } from "@/lib/books-locks";
import { cleanAccount, cleanBegin, cleanEntity, cleanOpening, cleanPrefs, isSay, keepPast, type BookPrefs } from "@/lib/books-setup";
import { ledgerView } from "@/lib/books-view";
import { isUuid } from "@/lib/jewellery-server";
import { restAsService } from "@/lib/poster-server";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502);

export async function GET(request: Request) {
  const c = await booksCtx(request, new URL(request.url).searchParams.get("as")); if (!c.ok) return c.res;
  const x = await loadBooks(c.o, c.setup, c.today); if (x === "off") return NextResponse.json({ ready: false, today: c.today });
  if (!x) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  const { head, b, st } = x, begin = head.setup.begin, typed = (key: string) => head.opening.filter((l) => l.acc === key).reduce((a, l) => a + l.p, 0);
  const people = (s: "c" | "s" | "e") => [...b.parties[s].values()].filter((p) => p.name || p.phone).map((p) => ({ key: p.key, name: p.name, phone: p.phone }));
  // What the bills and purchases of before that day say by themselves: shown beside the boxes, so that nobody types it a second time.
  const known = Object.fromEntries((["customers", "suppliers", "salary_pay"] as const).map((k) => [k, ledgerView(b, k, null, begin, begin).open - typed(k)]));
  return NextResponse.json({ ...baseOf(c, head), prefs: head.prefs, opening: head.opening, accounts: head.accounts, all: [...b.accs.values()], people: { c: people("c"), s: people("s"), e: people("e") }, known, stock: st.on(addDays(begin, -1)).total, capital: b.opening.filter((l) => l.acc === "capital" || l.acc === "open_diff").reduce((a, l) => a + l.p, 0) });
}

/** Changes that would move a locked month are refused; what only counts from now on goes through (where bank money goes, a new loan). */
const shut = (h: Head) => { const m = monthSay(h.locks.to.slice(0, 7)); return fail(`This would change months that are locked in the books (up to ${m.en}). If it has to be, open them again under CA first.`, `इससे वे महीने बदल जाएँगे जिनका हिसाब बंद (lock) है (${m.hi} तक)। ज़रूरी हो तो पहले CA में जाकर उन्हें दोबारा खोलें।`, 409); };
/** How bank money is spread, with what held up to the lock kept beside it. Never taken from the page: only the server knows it. The TAN
 *  and what the TDS statements need are changed on the TDS page alone, a company's own details on the page Company. */
const withPast = (h: Head, p: BookPrefs): BookPrefs => { const past = keepPast(h.prefs, p, h.locks.to), rest: BookPrefs = { ...p, tan: h.prefs.tan }; delete rest.past; delete rest.tds; delete rest.co; if (h.prefs.tds) rest.tds = h.prefs.tds; if (h.prefs.co) rest.co = h.prefs.co; return past.length ? { ...rest, past } : rest; };
const setupOf = (h: Head, begin: string, entity: Head["setup"]["entity"], p: BookPrefs): Head["setup"] => { const s = { ...h.setup, begin, entity, modes: p.modes, main: p.main, unknown: p.unknown }; delete s.past; return p.past ? { ...s, past: p.past } : s; };
const sum = (ls: OpenLine[]) => Object.fromEntries([...new Set(ls.map((l) => l.acc))].map((k) => [k, ls.filter((l) => l.acc === k).reduce((a, l) => a + l.p, 0)]));

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, true); if (!c.ok) return c.res;
  const { o, today, setup, access } = c, head = await headOf0(o, today), by = byOf(c);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  switch (b?.action) {
    case "begin": {
      const begin = b.begin === undefined ? head.setup.begin : cleanBegin(b.begin, today); if (!begin) return fail("Choose a first day that is not after today and not more than five years back.", "पहला दिन आज के बाद का या पाँच साल से पुराना नहीं हो सकता।");
      const prefs = withPast(head, b.prefs === undefined ? head.prefs : cleanPrefs(b.prefs)), entity = b.entity === undefined ? head.setup.entity : cleanEntity(b.entity), opening = b.opening === undefined ? head.opening : cleanOpening(b.opening, accsOf(head)), bank = (id: string | undefined) => !id || head.accounts.some((a) => a.kind === "bank" && a.id === id);
      // The goods of the first morning, kept there by a lock (lib/books-ca-server.ts): a page opened before it does not know of them.
      const goods = head.locks.to ? head.opening.find((l) => l.acc === "stock") : undefined; if (goods && !opening.some((l) => l.acc === "stock")) opening.push(goods);
      if (![prefs.main, ...Object.values(prefs.modes)].every(bank)) return fail("That bank account was not found.", "वह bank खाता नहीं मिला।");
      const ok = await holds(o, setup, today, head, { setup: setupOf(head, begin, entity, prefs), opening }); if (ok === null) return noSave(); if (!ok) return shut(head);
      if (!(await saveHead(o, { begin, entity, prefs, opening }, access.name))) return noSave();
      if (head.saved && (begin !== head.setup.begin || entity !== head.setup.entity || JSON.stringify(opening) !== JSON.stringify(head.opening))) await leaveTrace(o, by, "begin", { data: { begin: [head.setup.begin, begin], entity: [head.setup.entity, entity], was: sum(head.opening), now: sum(opening) } });
      return NextResponse.json({ ok: true });
    }
    case "one": {
      const a = cleanAccount(b.one); if (isSay(a)) return fail(a.en, a.hi);
      const id = (b.one as { id?: unknown }).id, twin = head.accounts.find((x) => x.kind === a.kind && x.id !== id && x.active && x.name.toLowerCase() === a.name.toLowerCase()); if (twin) return fail("There is already one with this name.", "इस नाम का पहले से है।");
      if (head.accounts.length >= 500 && !isUuid(id)) return fail("That is too many accounts.", "इतने सारे खाते नहीं बन सकते।");
      const had = isUuid(id) ? head.accounts.find((x) => x.id === id) : undefined, one: BookAccount = { id: had?.id ?? "new", kind: a.kind as BookAccount["kind"], name: a.name, opening: a.opening, data: a.data, active: true };
      const first = a.kind === "bank" && !head.setup.main ? withPast(head, { ...head.prefs, main: one.id }) : null;
      const ok = await holds(o, setup, today, head, { accounts: had ? head.accounts.map((x) => (x.id === had.id ? one : x)) : [...head.accounts, one], ...(first ? { setup: setupOf(head, head.setup.begin, head.setup.entity, first) } : {}) }); if (ok === null) return noSave(); if (!ok) return shut(head);
      const saved = await saveAccount(o, id, a); if (!saved) return noSave();
      if (!had || (had.opening ?? 0) !== (a.opening ?? 0) || had.name !== a.name || JSON.stringify(had.data) !== JSON.stringify(a.data)) await leaveTrace(o, by, "account", { note: `${a.name}`, data: { kind: a.kind, new: !had, was: had?.opening ?? null, now: a.opening } });
      // The first bank account is where bank money goes until something else is chosen.
      if (first) await saveHead(o, { begin: head.setup.begin, entity: head.setup.entity, prefs: { ...first, main: saved }, opening: head.opening }, access.name);
      return NextResponse.json({ ok: true, id: saved });
    }
    case "off": {
      if (!isUuid(b.id)) return fail("This was not found.", "यह नहीं मिला।", 404); if (b.id === head.setup.main && head.accounts.filter((a) => a.kind === "bank" && a.active).length > 1) return fail("This is the main bank account. Choose another main one first.", "यह मुख्य bank खाता है। पहले कोई और मुख्य चुनें।");
      // A loan put away: from today on the bank takes no EMI any more. Taken back it goes on as if it had never stopped; a day that was typed as its last stays.
      const had = head.accounts.find((a) => a.id === b.id), { until, off, ...rest } = had?.data ?? {}, data = had?.kind !== "loan" ? null : b.on === true ? (off === true || !until ? rest : { ...rest, until }) : until ? had.data : { ...rest, until: today, off: true };
      if (had && data && b.on === true && off === true) { const ok = await holds(o, setup, today, head, { accounts: head.accounts.map((a) => (a.id === had.id ? { ...a, active: true, data } : a)) }); if (ok === null) return noSave(); if (!ok) return shut(head); }
      const r = await restAsService<{ id: string }[]>(`ms_book_accounts?id=eq.${b.id}&owner_id=eq.${o}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ active: b.on === true, ...(data ? { data } : {}), updated_at: nowIso() }) }); if (!list(r).length) return noSave();
      await leaveTrace(o, by, b.on === true ? "accountOn" : "accountOff", { note: head.accounts.find((a) => a.id === b.id)?.name ?? "" }); return NextResponse.json({ ok: true });
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
