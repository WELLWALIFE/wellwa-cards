// One customer's account ("khaata"): GET ?phone= → every bill and payment for that mobile number with the running balance
// (lib/ledger.ts); GET ?phone=&f=pdf → the statement as a PDF (lib/ledger-pdf.ts; 503 with a plain word when this box has no browser);
// POST { as?, phone, action: "send", hi? } → the PDF goes to the customer on WhatsApp as a file (lib/ledger-server.ts), or a wa.me link
// comes back when the shop's WhatsApp cannot send. Needs the "reports" right.
import { NextResponse } from "next/server";
import { cleanPhone } from "@/lib/jobs";
import { msCtx, msDenied, msHas, shopOf } from "@/lib/mobile-server";
import { ledgerFor, sendStatement, statementPdf } from "@/lib/ledger-server";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "reports")) return msDenied("see reports");
  const phone = cleanPhone(sp.get("phone"));
  if (!phone) return NextResponse.json({ error: "Type the customer's 10-digit mobile number." }, { status: 400 });
  if (sp.get("f") === "pdf") {
    const made = await statementPdf(c.scope.ownerId, c.setup, phone, sp.get("hi") === "1").catch(() => null);
    if (!made) return NextResponse.json({ error: "The PDF could not be made just now. Print the statement instead." }, { status: 503 });
    return new Response(new Uint8Array(made.pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${made.name}"`, "cache-control": "no-store" } });
  }
  const { name, ledger } = await ledgerFor(c.scope.ownerId, phone);
  return NextResponse.json({ phone, name, shop: await shopOf(c.scope.ownerId, c.setup), ledger });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { as?: string; phone?: unknown; action?: string; hi?: boolean } | null;
  if (!b || b.action !== "send") return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, b.as ?? null);
  if (!c.ok) return c.res;
  if (!msHas(c.access, "reports")) return msDenied("send a statement");
  const phone = cleanPhone(b.phone);
  if (!phone) return NextResponse.json({ error: "Type the customer's 10-digit mobile number." }, { status: 400 });
  const r = await sendStatement(c.scope, c.setup, phone, b.hi !== false).catch(() => ({ sent: false, url: "", link: "", error: "Could not send just now. Please try again." }));
  return NextResponse.json({ ok: r.sent || !!r.url, ...r });
}
