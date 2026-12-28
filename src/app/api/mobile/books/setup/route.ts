// How the books begin (docs/ca-books.md): GET what is kept, with what the app already knows of the first day; POST { action: "begin" }
// the first day, the kind of business, where UPI, card and cheque money goes and the balances of that day; "one" adds or changes a bank
// account, a loan, a machine, a partner or an account of one's own; "off" puts one away (it stays in old entries).
import { NextResponse } from "next/server";
import { addDays } from "@/lib/books-assets";
import { accsOf, booksCtx, headOf0, list, loadBooks, nowIso, saveAccount, saveHead, writeBooks } from "@/lib/books-server";
import { cleanAccount, cleanBegin, cleanEntity, cleanOpening, cleanPrefs, isSay } from "@/lib/books-setup";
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
  return NextResponse.json({ ready: true, today: c.today, saved: head.saved, owner: c.access.owner, write: writeBooks(c.access), begin, entity: head.setup.entity, prefs: head.prefs, opening: head.opening, accounts: head.accounts, all: [...b.accs.values()], people: { c: people("c"), s: people("s"), e: people("e") }, name: head.prefs.legal || c.setup.shopName, known, stock: st.on(addDays(begin, -1)).total, capital: b.opening.filter((l) => l.acc === "capital" || l.acc === "open_diff").reduce((a, l) => a + l.p, 0) });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, true); if (!c.ok) return c.res;
  const { o, today, access } = c, head = await headOf0(o, today);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  switch (b?.action) {
    case "begin": {
      const begin = b.begin === undefined ? head.setup.begin : cleanBegin(b.begin, today); if (!begin) return fail("Choose a first day that is not after today and not more than five years back.", "पहला दिन आज के बाद का या पाँच साल से पुराना नहीं हो सकता।");
      const prefs = b.prefs === undefined ? head.prefs : cleanPrefs(b.prefs), bank = (id: string | undefined) => !id || head.accounts.some((a) => a.kind === "bank" && a.id === id);
      if (![prefs.main, ...Object.values(prefs.modes)].every(bank)) return fail("That bank account was not found.", "वह bank खाता नहीं मिला।");
      return (await saveHead(o, { begin, entity: b.entity === undefined ? head.setup.entity : cleanEntity(b.entity), prefs, opening: b.opening === undefined ? head.opening : cleanOpening(b.opening, accsOf(head)) }, access.name)) ? NextResponse.json({ ok: true }) : noSave();
    }
    case "one": {
      const a = cleanAccount(b.one); if (isSay(a)) return fail(a.en, a.hi);
      const id = (b.one as { id?: unknown }).id, twin = head.accounts.find((x) => x.kind === a.kind && x.id !== id && x.active && x.name.toLowerCase() === a.name.toLowerCase()); if (twin) return fail("There is already one with this name.", "इस नाम का पहले से है।");
      if (head.accounts.length >= 500 && !isUuid(id)) return fail("That is too many accounts.", "इतने सारे खाते नहीं बन सकते।");
      const saved = await saveAccount(o, id, a); if (!saved) return noSave();
      // The first bank account is where bank money goes until something else is chosen.
      if (a.kind === "bank" && !head.setup.main) await saveHead(o, { begin: head.setup.begin, entity: head.setup.entity, prefs: { ...head.prefs, main: saved }, opening: head.opening }, access.name);
      return NextResponse.json({ ok: true, id: saved });
    }
    case "off": {
      if (!isUuid(b.id)) return fail("This was not found.", "यह नहीं मिला।", 404); if (b.id === head.setup.main && head.accounts.filter((a) => a.kind === "bank" && a.active).length > 1) return fail("This is the main bank account. Choose another main one first.", "यह मुख्य bank खाता है। पहले कोई और मुख्य चुनें।");
      const r = await restAsService<{ id: string }[]>(`ms_book_accounts?id=eq.${b.id}&owner_id=eq.${o}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ active: b.on === true, updated_at: nowIso() }) }); return list(r).length ? NextResponse.json({ ok: true }) : noSave();
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
