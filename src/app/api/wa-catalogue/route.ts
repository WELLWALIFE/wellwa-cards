// "Catalogue and orders on WhatsApp" (bearer, owner only; lib/wa-catalogue.ts).
//   GET → { settings: { on, catalogId, payConfig }, products, payable, razorpay, cloud }   (503 when the settings could not be read)
//   PUT { on?, catalogId?, payConfig? } → the same, saved. Off for every shop until the owner switches it on here.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { catalogueState, saveCatalogueSettings } from "@/lib/wa-catalogue";
import { NOT_READ } from "@/lib/shop-settings";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const s = await catalogueState(me.id);
  return s ? NextResponse.json(s) : NextResponse.json({ error: NOT_READ }, { status: 503 });
}

export async function PUT(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { on?: unknown; catalogId?: unknown; payConfig?: unknown };
  const r = await saveCatalogueSettings(me.id, {
    ...(typeof b.on === "boolean" ? { on: b.on } : {}),
    ...(typeof b.catalogId === "string" ? { catalogId: b.catalogId } : {}),
    ...(typeof b.payConfig === "string" ? { payConfig: b.payConfig } : {}),
  });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  const s = await catalogueState(me.id);
  return NextResponse.json(s ?? { settings: r.settings });
}
