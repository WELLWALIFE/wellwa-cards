// The bank and the books (docs/ca-books.md). GET ?acc=<bank account>&tab=open | done | check | files: the lines still to settle with a
// proposal for each (&show=all | sure | ask, &n=), the settled ones, the bank against the books on a day (&day=), the statements read in;
// ?view=line&id= other payments a line could be. POST { action: "do", items } settles lines, "sure" all clear ones of an account, a part at a
// time (call again while `left` goes down), "undo" takes one back, "opening" sets the account's first balance so that it agrees with the
// bank, "drop" removes a statement read in by mistake. The file itself comes to ./file.
import { NextResponse } from "next/server";
import { ideasFor, isOpen, nearby, takenBy, moneyFor } from "@/lib/books-bank";
import { F_COLS, chequesOf, dropFile, loadBank, rulesOf, settle, takeBack, type Bank, type FileRow } from "@/lib/books-bank-server";
import { banksOf, ctxOf, doneView, doOf, moneyView, openView, reconView, type Do, type Show } from "@/lib/books-bank-view";
import { isDay } from "@/lib/books-assets";
import { lockedPaper } from "@/lib/books-locks";
import { baseOf, booksCtx, byOf, failSay, headOf0, leaveTrace, list, nowIso } from "@/lib/books-server";
import { isUuid } from "@/lib/jewellery-server";
import { restAsService } from "@/lib/poster-server";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noLoad = () => fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502), noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), noLine = () => fail("This line was not found.", "यह line नहीं मिली।", 404);
const txt = (v: unknown, n: number) => String(v ?? "").slice(0, n);
/** Lines written in one request; those that are only tied to an entry go in one piece and are not counted. */
const AT_ONCE = 20;

const ctx = async (o: string, k: Bank, account: string) => { const [rules, cheques] = await Promise.all([rulesOf(o), chequesOf(o)]); return ctxOf(k.x.b, k.x.facts, k.x.head.accounts, k.lines, account, rules, cheques, k.x.head.locks.to); };

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup } = c, k = await loadBank(o, setup, today); if (k === "off") return NextResponse.json({ ready: false, today }); if (!k) return noLoad();
  const { b, head } = k.x, most = Math.min(400, Math.max(20, Number(sp.get("n")) || 40));
  if (sp.get("view") === "line") {
    const l = k.lines.find((x) => x.id === sp.get("id")); if (!l) return noLine(); const get = new Map(b.entries.map((e) => [e.id, e])), ms = nearby(l, moneyFor(b, l.account, takenBy(k.lines)));
    return NextResponse.json({ ready: true, today, rows: ms.map((m) => moneyView(b, (id) => get.get(id), m)) });
  }
  const banks = banksOf(b, head.accounts, k.lines), acc = (banks.find((x) => x.id === sp.get("acc")) ?? banks.find((x) => x.open) ?? banks.find((x) => x.id === b.setup.main) ?? banks[0])?.id ?? "";
  const tab = (["done", "check", "files"] as const).find((t) => t === sp.get("tab")) ?? "open", base = { ...baseOf(c, head), banks, acc, tab, accounts: [...b.accs.values()] };
  if (!acc) return NextResponse.json(base);
  if (tab === "done") return NextResponse.json({ ...base, done: doneView(b, k.lines, acc, most) });
  if (tab === "check") { const last = banks.find((x) => x.id === acc)?.day ?? "", ask = sp.get("day"), day = isDay(ask) ? ask : last; return NextResponse.json({ ...base, check: last ? reconView(b, k.lines, acc, day) : null, day }); }
  if (tab === "files") return NextResponse.json({ ...base, files: list(await restAsService<FileRow[]>(`ms_bank_files?owner_id=eq.${o}&account=eq.${acc}&select=${F_COLS}&order=to_day.desc,created_at.desc&limit=200`)) });
  const show = (["sure", "ask"] as const).find((s) => s === sp.get("show")) ?? "all";
  return NextResponse.json({ ...base, open: openView(b, k.lines, acc, await ctx(o, k, acc), head.accounts, k.x.facts.vouchers, show as Show, most), show });
}

function cleanDo(v: unknown): Do | null {
  const x = (v ?? {}) as Record<string, unknown>, m = x.make as Record<string, unknown> | undefined; if (!isUuid(x.line)) return null;
  if (Array.isArray(x.same)) return { line: x.line, same: x.same.slice(0, 600).map((s) => txt(s, 120)), rest: txt(x.rest, 60) }; if (isUuid(x.cheque)) return { line: x.line, cheque: x.cheque }; if (x.skip === true) return { line: x.line, skip: true, ...(isUuid(x.pair) ? { pair: x.pair } : {}) };
  return m ? { line: x.line, make: { acc: txt(m.acc, 60), party: txt(m.party, 120), name: txt(m.name, 120), phone: txt(m.phone, 20), note: txt(m.note, 200), bill: isUuid(m.bill) ? m.bill : "" }, remember: true } : null;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, body?.as, true); if (!c.ok) return c.res;
  const { o, today, setup, access, scope } = c, head = await headOf0(o, today);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  const desk = { scope, setup, access, o, today, head };
  if (body?.action === "drop") { const r = isUuid(body.id) ? await dropFile(o, body.id) : null; return r === true ? NextResponse.json({ ok: true }) : r ? fail(r.en, r.hi, 409) : fail("This statement was not found.", "यह statement नहीं मिली।", 404); }
  const k = await loadBank(o, setup, today, head); if (!k || k === "off") return noSave();
  switch (body?.action) {
    case "do": {
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 60).map(cleanDo).filter((x): x is Do => !!x); if (!items.length) return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
      const r = await settle(desk, k, items), bad = r.failed[0]; return !r.done.length && bad ? fail(bad.why.en, bad.why.hi, 409) : NextResponse.json({ ok: true, ...r });
    }
    case "sure": {
      const acc = String(body.acc ?? ""), not = new Set(Array.isArray(body.not) ? body.not.map(String) : []), ideas = ideasFor(k.lines.filter((l) => l.account === acc), await ctx(o, k, acc)), all: Do[] = [], twin = new Set<string>(); let write = 0, left = 0;
      for (const l of k.lines) { const i = ideas.get(l.id); if (l.account !== acc || !isOpen(l) || !i?.sure || not.has(l.id) || twin.has(l.id)) continue; const tied = i.k === "same" && !l.lost; if (i.k === "pair") twin.add(i.id); if (tied ? all.length < 600 : write < AT_ONCE) { all.push(doOf(l.id, i)); if (!tied) write++; } else left += i.k === "pair" ? 2 : 1; }
      const r = all.length ? await settle(desk, k, all) : { done: [], failed: [] }; return NextResponse.json({ ok: true, ...r, left });
    }
    case "undo": { const l = k.lines.find((x) => x.id === body.id); if (!l) return noLine(); if (isOpen(l) && !l.lost) return NextResponse.json({ ok: true }); const why = await takeBack(desk, l, k.x); return why ? fail(why.en, why.hi, 409) : NextResponse.json({ ok: true }); }
    case "opening": {
      if (head.locks.to) return failSay(lockedPaper(head.setup.begin), 409);
      const own = head.accounts.find((a) => a.kind === "bank" && a.id === body.acc), last = k.lines.filter((l) => l.account === own?.id).at(-1), r = own && last ? reconView(k.x.b, k.lines, own.id, last.day) : null; if (!own || !r || r.bank === null) return fail("There is no balance in the statement to go by.", "Statement में balance नहीं है जिससे मिलाया जाए।"); if (!r.start) return NextResponse.json({ ok: true });
      const x = await restAsService<{ id: string }[]>(`ms_book_accounts?id=eq.${own.id}&owner_id=eq.${o}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ opening_paise: (own.opening ?? 0) + r.start, updated_at: nowIso() }) }); if (!list(x).length) return noSave();
      await leaveTrace(o, byOf(c), "opening", { note: own.name, data: { was: own.opening ?? 0, now: (own.opening ?? 0) + r.start } }); return NextResponse.json({ ok: true });
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
