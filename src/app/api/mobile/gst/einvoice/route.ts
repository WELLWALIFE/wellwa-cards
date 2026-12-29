// E-invoice and e-way bill straight from a bill, and the shop's GSP set-up (owner, 29 Dec 2026). GET ?gsp=1 = the set-up as the owner
// may see it (never the secret or the password); GET ?bill= = where this bill stands. POST actions: gsp / forget (owner only), irn,
// look, cancel-irn, ewb, vehicle, cancel-ewb (whoever may make bills; cancelling needs the right "cancel"). The steps and every lock
// are in lib/einvoice-server.ts; OFF until the shop's GSP credentials are whole. Messages come in both languages: { error, hi }.
import { NextResponse } from "next/server";
import { billSide, billState, cancelEwb, cancelIrn, changeVehicle, directState, forgetGsp, gspShown, lookIrn, makeEwb, makeIrn, saveGsp, type Ctx, type Done } from "@/lib/einvoice-server";
import { cleanGov, cleanSeller } from "@/lib/gst-files";
import { govSource, sellerOf } from "@/lib/gst-server";
import { msCtx, msDenied, msHas, shopOf } from "@/lib/mobile-server";
import { NOT_READ, readCrm } from "@/lib/shop-settings";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const answer = <T,>(d: Done<T>) => (d.ok ? NextResponse.json({ ok: true, data: d.data, note: d.note ?? null }) : NextResponse.json({ error: d.say.en, hi: d.say.hi, missing: d.missing ?? null }, { status: d.status }));

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, o = scope.ownerId, owner = scope.role === "owner" && o === scope.userId;
  if (sp.get("gsp")) {
    if (!owner) return msDenied("see the e-invoice set-up");
    const crm = await readCrm(o); if (!crm) return NextResponse.json({ error: NOT_READ }, { status: 503 });
    return NextResponse.json({ gsp: gspShown(crm), gstin: setup.gstin, gstOn: setup.gstOn });
  }
  const x = await govSource(scope, setup, access, { bill: sp.get("bill") });
  if (!x || x === "off") return fail("This bill was not found.", "यह बिल नहीं मिला।", 404);
  const [st, direct] = await Promise.all([billState(o, x.id), directState(o, setup.gstin)]);
  if (st === null) return fail("Could not read. Try again.", "पढ़ा नहीं जा सका। दोबारा कोशिश करें।", 502);
  return NextResponse.json({ direct, ready: st !== "off", side: st === "off" ? null : billSide(x.doc, cleanGov(x.saved), st) });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const c = await msCtx(request, typeof b?.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, o = scope.ownerId, owner = scope.role === "owner" && o === scope.userId, action = String(b?.action ?? "");
  if (action === "gsp" || action === "forget") {
    if (!owner) return fail("Only the owner of the account can change the e-invoice set-up, from their own login.", "E-invoice का set-up सिर्फ़ account के मालिक, अपने login से बदल सकते हैं।", 403);
    return answer(action === "gsp" ? await saveGsp(o, b ?? {}) : await forgetGsp(o));
  }
  if (!setup.gstOn || !setup.gstin) return fail("Turn GST on and write your GSTIN in the settings first.", "पहले settings में GST चालू करें और अपना GSTIN लिखें।", 409);
  const x = await govSource(scope, setup, access, { bill: b?.bill });
  if (!x) return fail("This bill was not found.", "यह बिल नहीं मिला।", 404);
  if (x === "off") return fail("This page is not switched on yet.", "यह page अभी चालू नहीं हुआ है।", 503);
  if (!x.mine) return msDenied("change this bill");
  if (/^cancel-/.test(action) && !msHas(access, "cancel")) return msDenied("cancel this");
  const ctx: Ctx = { o, gstin: setup.gstin, who: access.name, src: x };
  switch (action) {
    case "irn": case "ewb": {
      const own = await shopOf(o, setup).then((shop) => sellerOf(o, setup, shop)); if (!own) return NextResponse.json({ error: NOT_READ }, { status: 503 });
      const seller = b?.seller && (msHas(access, "setup") || !own.saved) ? cleanSeller(b.seller) : own.seller, gov = cleanGov(b?.gov);
      return action === "irn" ? answer(await makeIrn(ctx, { gov, withMove: b?.withMove === true, seller })) : answer(await makeEwb(ctx, { gov, seller }));
    }
    case "look": return answer(await lookIrn(ctx));
    case "cancel-irn": return answer(await cancelIrn(ctx, b?.reason, b?.remark));
    case "vehicle": return answer(await changeVehicle(ctx, (b?.change ?? {}) as Record<string, unknown>));
    case "cancel-ewb": return answer(await cancelEwb(ctx, b?.reason, b?.remark));
  }
  return fail("Unknown request.", "यह काम समझ नहीं आया।");
}
