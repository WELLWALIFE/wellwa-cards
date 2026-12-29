// E-way bill and e-invoice of one bill, credit note or challan (?bill= or ?paper=): what is missing, and what was typed before. POST
// keeps the address, the transport and the numbers received. The files themselves are made in the browser (lib/gst-files.ts); nothing
// is sent to a government site from here. Messages come in both languages: { error, hi }.
import { NextResponse } from "next/server";
import { cleanGov, cleanSeller, numWrong, startGov } from "@/lib/gst-files";
import { govBefore, govSource, saveSeller, sellerOf } from "@/lib/gst-server";
import { NOT_READ } from "@/lib/shop-settings";
import { istDay } from "@/lib/jewellery-server";
import { msCtx, msDenied, msHas, shopOf } from "@/lib/mobile-server";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const none = () => fail("This bill or challan was not found.", "यह बिल या चालान नहीं मिला।", 404);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, x = await govSource(scope, setup, access, { bill: sp.get("bill"), paper: sp.get("paper") });
  if (!x) return none();
  if (x === "off") return NextResponse.json({ ready: false });
  const [own, before] = await Promise.all([shopOf(scope.ownerId, setup).then((shop) => sellerOf(scope.ownerId, setup, shop)), x.saved ? null : govBefore(scope.ownerId, x.doc.to.gstin)]);
  if (!own) return NextResponse.json({ error: NOT_READ }, { status: 503 });
  return NextResponse.json({ ready: true, doc: x.doc, gov: startGov(x.doc, x.saved, before), saved: !!x.saved, seller: own.seller, sellerSaved: own.saved, canSeller: msHas(access, "setup") || !own.saved, mine: x.mine, canCancel: msHas(access, "cancel"), cancelled: x.cancelled, back: x.back, today: istDay() });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const c = await msCtx(request, typeof b?.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, x = await govSource(scope, setup, access, { bill: b?.bill, paper: b?.paper });
  if (!x) return none();
  if (x === "off") return fail("This page is not switched on yet.", "यह page अभी चालू नहीं हुआ है।", 503);
  if (!x.mine) return msDenied("change this bill or challan");
  const gov = cleanGov(b?.gov), wrong = numWrong(gov.num);
  if (wrong) return fail(wrong.en, wrong.hi);
  if (b?.seller) {
    const own = await sellerOf(scope.ownerId, setup, "");
    if (!own) return NextResponse.json({ error: NOT_READ }, { status: 503 });
    // The business's own address: anyone who makes bills may fill it in the first time; later only those who may change the settings.
    if (msHas(access, "setup") || !own.saved) { if (!(await saveSeller(scope.ownerId, cleanSeller(b.seller)))) return fail("Your address could not be saved. Try again.", "आपका पता save नहीं हुआ। दोबारा कोशिश करें।", 502); }
  }
  return (await x.write(gov)) ? NextResponse.json({ ok: true, gov }) : fail("Could not save. It may have been changed a moment ago: open the page again.", "Save नहीं हुआ। शायद अभी-अभी किसी ने बदला है: page दोबारा खोलें।", 409);
}
