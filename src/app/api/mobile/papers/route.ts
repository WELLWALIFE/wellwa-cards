// Business papers (lib/papers.ts): GET the list (?kind=&q=&party=), or a new paper already filled in (?draft=paper|bill|quote|copy:<id>).
// POST makes one: proforma, order, challan, debit note, receipt, voucher; { purchase_id, kind: "po" | "grn" } gives a purchase its
// paper; { action: "bill", ids } makes one bill from an order, a proforma or challans. Sums, tax and cost always come from the server.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { cleanPhone } from "@/lib/jobs";
import { isUuid } from "@/lib/jewellery-server";
import { EXPENSE_CATS } from "@/lib/mobile";
import { hideBillCost, msCtx, msDenied, msHas } from "@/lib/mobile-server";
import { PAPERS, PAPER_COLS, cleanMeta, cleanPaperLine, isPaperKind, paperDef, paperTotals, type PaperRow } from "@/lib/papers";
import { billFromPapers, draftOf, hidePaper, makePaper, mayMake, maySee, payOut, purchasePaper, takeMoney, type Fail } from "@/lib/papers-server";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const long = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const no = (f: Fail) => NextResponse.json({ error: f.error }, { status: f.status ?? 400 });

export async function GET(request: Request) {
  const u = new URL(request.url).searchParams, c = await msCtx(request, u.get("as"));
  if (!c.ok) return c.res;
  const { scope, access, setup } = c, o = scope.ownerId, base = { access, setup };
  const draft = u.get("draft");
  if (draft) {
    const d = await draftOf(scope, access, draft);
    return d ? NextResponse.json({ ...base, draft: { ...d, lines: d.lines.map((l) => (msHas(access, "cost") ? l : { ...l, cost: 0 })) } }) : NextResponse.json({ error: "The paper this comes from was not found." }, { status: 404 });
  }
  const seen = PAPERS.filter((p) => maySee(access, p.key)).map((p) => p.key), kind = u.get("kind");
  const want = isPaperKind(kind) ? (seen.includes(kind) ? [kind] : []) : seen;
  if (!want.length) return NextResponse.json({ ...base, kinds: seen, papers: [] });
  const p = [`owner_id=eq.${o}`, `kind=in.(${want.join(",")})`, `select=${PAPER_COLS}`, "order=created_at.desc", "limit=200"];
  if (!msHas(access, "reports")) p.push(`and=(or(kind.in.(po,grn,debit),created_by.eq.${scope.userId}))`);
  if (u.get("open") === "1") p.push("status=in.(open,part)");
  const q = (u.get("q") ?? "").replace(/[^A-Za-z0-9 ऀ-ॿ/]/g, "").trim().slice(0, 30);
  if (q) p.push(`or=(party_name.ilike.*${encodeURIComponent(q)}*,party_phone.ilike.*${encodeURIComponent(q.replace(/\D/g, "") || q)}*,code.ilike.*${encodeURIComponent(q)}*)`);
  const r = await restAsService<PaperRow[]>(`ms_papers?${p.join("&")}`);
  if (!r.ok) return NextResponse.json({ error: "Could not load. Please try again." }, { status: 502 });
  return NextResponse.json({ ...base, kinds: seen, papers: list(r).map((x) => hidePaper(x, access)) });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c;
  if (b.action === "bill") {
    if (!msHas(access, "bill")) return msDenied("make bills");
    const r = await billFromPapers(scope, setup, access, (Array.isArray(b.ids) ? b.ids : []).map(String));
    return "error" in r ? no(r) : NextResponse.json({ bill: hideBillCost(r.bill, access), advance: r.advance });
  }
  if (!isPaperKind(b.kind)) return NextResponse.json({ error: "Which paper?" }, { status: 400 });
  const kind = b.kind, purchase_id = isUuid(b.purchase_id) ? b.purchase_id : "";
  if (!mayMake(access, kind)) return msDenied(`make this paper (${paperDef(kind).en})`);
  if (kind === "po" || kind === "grn") {
    if (!purchase_id) return NextResponse.json({ error: "Write the order in Purchase; its paper is made there." }, { status: 400 });
    const r = await purchasePaper(scope, setup, access, purchase_id, kind);
    return "error" in r ? no(r) : NextResponse.json({ paper: hidePaper(r.paper, access) });
  }
  const asked = typeof b.store === "string" ? b.store : "", store = access.store || (setup.stores.some((s) => s.id === asked) ? asked : "");
  const gstin = txt(b.party_gstin, 15).toUpperCase(), rawPhone = txt(b.party_phone, 20), party_phone = cleanPhone(rawPhone);
  if (rawPhone && !party_phone) return NextResponse.json({ error: "The mobile number needs 10 digits." }, { status: 400 });
  if (gstin && !/^\d{2}[0-9A-Z]{13}$/.test(gstin)) return NextResponse.json({ error: "The GSTIN needs 15 letters and digits. Correct it or leave it empty." }, { status: 400 });
  const party = {
    party_name: txt(b.party_name, 80), party_phone, party_gstin: gstin, party_state: gstin ? gstin.slice(0, 2) : /^\d{2}$/.test(String(b.party_state ?? "")) ? String(b.party_state) : "",
    party_address: long(b.party_address, 300), ship_to: long(b.ship_to, 300), notes: txt(b.notes, 400), store, meta: cleanMeta(b.meta),
    client_id: typeof b.client_id === "string" && /^[A-Za-z0-9-]{8,60}$/.test(b.client_id) ? b.client_id : null,
    from: typeof b.from === "string" && /^(paper|bill|quote):[0-9a-f-]{36}$/i.test(b.from) ? b.from : "",
  };
  const paise = Math.max(0, Math.min(1e12, Math.round(Number(b.paise) || 0)));
  if (kind === "receipt" || kind === "voucher") {
    const r = kind === "receipt" ? await takeMoney(scope, setup, access, { ...party, paise, bill_id: isUuid(b.bill_id) ? b.bill_id : "" })
      : await payOut(scope, setup, access, { ...party, paise, purchase_id, category: EXPENSE_CATS.some((x) => x.key === b.category) ? String(b.category) : "other" });
    return "error" in r ? no(r) : NextResponse.json({ paper: hidePaper(r.paper, access) });
  }
  if (!party.party_name && !party_phone) return NextResponse.json({ error: kind === "debit" ? "Write the supplier's name." : "Write the customer's name or mobile." }, { status: 400 });
  const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 200).map(cleanPaperLine).filter((l) => l.name || l.itemId);
  if (!lines.length) return NextResponse.json({ error: "Add at least one item." }, { status: 400 });
  const discount_paise = Math.max(0, Math.round(Number(b.discount_paise) || 0));
  // The counter's discount limit holds here too: the bill takes these prices as they are.
  const t = paperTotals({ lines, discount_paise, party_state: "", gst_on: false }, "");
  if (kind !== "debit" && t.lineDiscount + t.billDiscount > Math.round((t.gross * setup.counterDiscountBp) / 10000) && !msHas(access, "discount")) return NextResponse.json({ error: `This discount is more than you may give (${setup.counterDiscountBp / 100}%). Ask the owner.` }, { status: 403 });
  const r = await makePaper(scope, setup, access, { ...party, kind, lines, discount_paise, purchase_id });
  return "error" in r ? no(r) : NextResponse.json({ paper: hidePaper(r.paper, access) });
}
