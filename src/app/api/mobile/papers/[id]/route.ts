// One paper: GET it with the papers and bills around it; PATCH to change its details (never its lines), send it on WhatsApp (only on
// a tap), take goods of a challan back, or cancel it with a reason. A paper is never deleted.
import { NextResponse } from "next/server";
import { stopLocked } from "@/lib/books-lock-server";
import { closedMonths } from "@/lib/gst-filing-server";
import { istDate } from "@/lib/jewellery-reports";
import { cleanPhone } from "@/lib/jobs";
import { msCtx, msDenied, msHas, shopOf } from "@/lib/mobile-server";
import { restAsService } from "@/lib/poster-server";
import { advanceLeft, cleanBroken, cleanMeta, paperDef, restLines, takeBack, type PaperMeta } from "@/lib/papers";
import { around, cancelPaper, claimPaper, goodsBack, hidePaper, mayMake, mayOpen, openAdvances, paperById, paperLink, sendPaper, type Fail } from "@/lib/papers-server";

type Ctx = { params: Promise<{ id: string }> };
const no = (f: Fail) => NextResponse.json({ error: f.error }, { status: f.status ?? 400 });
const NOT = () => NextResponse.json({ error: "Paper not found." }, { status: 404 });

export async function GET(request: Request, { params }: Ctx) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  const o = c.scope.ownerId, p = await paperById(o, (await params).id);
  if (!p || !mayOpen(c.access, c.scope, p)) return NOT();
  const a = await around(o, p), of = (x: { id: string; code: string; status: string }) => ({ id: x.id, code: x.code, status: x.status });
  const advance = (p.kind === "order" || p.kind === "proforma") && p.party_phone ? (await openAdvances(o, p.party_phone)).filter((x) => x.from_id === p.id).reduce((n, x) => n + advanceLeft(x), 0) : 0;
  return NextResponse.json({
    paper: hidePaper(p, c.access), setup: c.setup, access: c.access, shop: await shopOf(o, c.setup), link: paperLink(p), gone: a.gone, left: p.kind === "order" ? restLines(p, a.gone).length : 0, advance,
    up: a.up ? { ...of(a.up), kind: a.up.kind } : null, est: a.est ? of(a.est) : null, bill: a.bill ? of(a.bill) : null, bills: a.bills.map(of), papers: a.papers.map((x) => ({ ...of(x), kind: x.kind })),
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, p = await paperById(scope.ownerId, (await params).id);
  if (!p || !mayOpen(access, scope, p)) return NOT();
  if (!mayMake(access, p.kind)) return msDenied(`change this paper (${paperDef(p.kind).en})`);
  const text = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  switch (b.action) {
    case "send": return p.status === "cancelled" ? no({ error: "This paper is cancelled." }) : NextResponse.json(await sendPaper(scope, setup, p));
    case "edit": {
      if (p.status === "cancelled") return no({ error: "This paper is cancelled." });
      const raw = text(b.party_phone, 20), phone = cleanPhone(raw);
      if (raw && !phone) return no({ error: "The mobile number needs 10 digits." });
      // The app's own marks stay; what a person types replaces the rest. How the money came is not changed afterwards.
      const typed = cleanMeta(b.meta), keep: PaperMeta = {};
      for (const k of ["advance", "uses", "adjusted", "pay_at", "quote", "mode", "hold", "gov", "gst"] as const) if (p.meta[k] !== undefined) Object.assign(keep, { [k]: p.meta[k] });
      const money = paperDef(p.kind).money, tied = !!p.bill_id || !!p.purchase_id || !!p.expense_id;
      const next = await claimPaper(p, { ...(tied ? {} : { party_phone: phone }), party_address: String(b.party_address ?? "").trim().slice(0, 300), ship_to: String(b.ship_to ?? "").trim().slice(0, 300), notes: text(b.notes, 400),
        meta: { ...(money ? p.meta : {}), ...typed, ...keep }, ...(p.kind === "grn" ? { lines: cleanBroken(p.lines, b.broken) } : {}) });
      return next ? NextResponse.json({ paper: hidePaper(next, access) }) : no({ error: "This paper was changed a moment ago. Open it again.", status: 409 });
    }
    case "back": {
      const n = takeBack(p.lines ?? [], Array.isArray(b.qty) ? b.qty.map(Number) : []);
      if (!n) return no({ error: "Type how many pieces came back (not more than are out)." });
      const r = await goodsBack(p, n);
      return "error" in r ? no(r) : NextResponse.json({ paper: hidePaper(r.paper, access) });
    }
    case "cancel": {
      if (!msHas(access, "cancel")) return msDenied("cancel papers");
      const reason = text(b.reason, 200);
      if (!reason) return no({ error: "Write why it is cancelled." });
      if (p.kind === "debit" && p.meta.gst) {
        // The credit of these goods is already taken off in a filed GSTR-3B.
        const closed = await closedMonths(scope.ownerId);
        if (!closed) return no({ error: "Could not save. Try again.", status: 502 });
        if (closed.gstr3b.includes(istDate(p.created_at).slice(0, 7))) return NextResponse.json({ error: "GSTR-3B of that month is filed, so this paper can no longer be cancelled. Ask your CA how to put it right.", hi: "उस महीने की GSTR-3B भरी जा चुकी है, इसलिए यह काग़ज़ अब रद्द नहीं हो सकता। इसे कैसे ठीक करें, अपने CA से पूछें।" }, { status: 409 });
      }
      // Money and goods of a month that is locked in the books stay as they are (docs/ca-books.md).
      if (p.kind === "debit" || p.kind === "voucher" || (p.kind === "receipt" && p.meta.advance)) {
        const e = p.kind === "voucher" && p.expense_id ? (await restAsService<{ day: string; created_at: string }[]>(`ms_expenses?id=eq.${p.expense_id}&owner_id=eq.${scope.ownerId}&select=day,created_at&limit=1`)).data?.[0] : undefined;
        const stop = await stopLocked(scope.ownerId, [e ? { day: e.day, written: e.created_at } : { day: istDate(p.created_at) }]); if (stop) return stop;
      }
      const r = await cancelPaper(scope.ownerId, p, reason, access.name);
      return "error" in r ? no(r) : NextResponse.json({ paper: hidePaper(r.paper, access) });
    }
    default: return no({ error: "Unknown action." });
  }
}
