// Filing GSTR-1 and GSTR-3B of a month (lib/gst-filing-server.ts). GET ?month= → what stops each return, where it stands, and whether
// direct filing is switched on; with &file=gstr1 → the GSTR-1 file for the GST portal, which works without any provider. POST = one step,
// and only for the signed-in owner of the account: a staff login, a team member and a partner are refused here. The figures are made
// from the books on the server each time; an OTP and a PAN are passed on and kept nowhere. Messages come in both languages: { error, hi }.
import { NextResponse } from "next/server";
import { isMonth, okGstin } from "@/lib/gst";
import { gstr1File, isCompany, ownPan, type R1, type R3b, type ReturnKind } from "@/lib/gst-filing";
import { askFileOtp, askOtp, checkReturn, connect, disconnect, fileReturn, filingState, lookFiled, sendReturn, shown, type Done, type FilingAnswer, type FilingSide, type FilingState, type FilingView } from "@/lib/gst-filing-server";
import { returnsOf } from "@/lib/gst-server";
import { istDay } from "@/lib/jewellery-server";
import { msCtx, msDenied, msHas } from "@/lib/mobile-server";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const NOT_READ = () => fail("Could not load this month. Try again.", "यह महीना नहीं खुला। दोबारा कोशिश करें।", 502);
const NOT_ON = () => fail("This page is being switched on.", "यह page चालू किया जा रहा है।", 409);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, o = scope.ownerId, owner = scope.role === "owner" && o === scope.userId;
  if (!msHas(access, "reports") || !msHas(access, "cost")) return msDenied("see the GST page");
  const today = istDay(), month = sp.get("month");
  if (!isMonth(month) || month > today.slice(0, 7)) return fail("Choose the month first.", "पहले महीना चुनें।");
  const wantFile = sp.get("file") === "gstr1";
  const [built, at] = await Promise.all([returnsOf(o, setup, month, today), wantFile ? null : filingState(o, setup.gstin, month, owner)]);
  if (built === null) return NOT_READ();
  if (built === "off") return NOT_ON();
  const { r1, r3 } = built;
  if (wantFile) {
    if (r1.stops.length) return fail("Put right first what is listed under “Before you file”.", "पहले “भरने से पहले” में लिखी बातें ठीक करें।", 409);
    if (r1.nil) return fail("There are no sales in this month, so there is no file to upload.", "इस महीने कोई बिक्री नहीं है, इसलिए upload करने की कोई file नहीं है।", 409);
    const f = gstr1File(r1);
    return f.tooBig ? fail("This month's file is bigger than the 5 MB the GST portal takes. Ask your CA.", "इस महीने की file 5 MB से बड़ी है, GST portal इतनी बड़ी नहीं लेता। अपने CA से पूछें।", 409) : NextResponse.json({ name: f.name, text: f.text });
  }
  const s = at as FilingState, side = (r: R1 | R3b, row: FilingState["gstr1"]): FilingSide => ({ nil: r.nil, stops: r.stops, looks: r.looks, at: row && shown(row, r) });
  const view: FilingView = { month, owner, on: s.on, test: s.test, company: isCompany(setup.gstin), pan: owner ? ownPan(setup.gstin) : "", link: s.link, gstr1: { ...side(r1, s.gstr1), secs: r1.secs }, gstr3b: side(r3, s.gstr3b) };
  return NextResponse.json(view);
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const c = await msCtx(request, typeof b?.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, o = scope.ownerId, gstin = setup.gstin;
  if (scope.role !== "owner" || o !== scope.userId) return fail("Only the owner of the account can file a return, from their own login.", "Return सिर्फ़ account के मालिक, अपने login से भर सकते हैं।", 403);
  if (!setup.gstOn || !okGstin(gstin)) return fail("Turn GST on and write your GSTIN in the settings first.", "पहले settings में GST चालू करें और अपना GSTIN लिखें।", 409);
  const out = (d: Done, r?: R1 | R3b) => (d.ok ? NextResponse.json({ ok: true, ...(d.row ? { at: shown(d.row, r) } : {}), ...(d.note ? { note: d.note } : {}) } satisfies FilingAnswer) : fail(d.say.en, d.say.hi, d.status));
  switch (b?.action) {
    case "otp": return out(await askOtp(o, gstin, b.username));
    case "connect": return out(await connect(o, gstin, b.otp));
    case "disconnect": return out(await disconnect(o));
  }
  const kind: ReturnKind | null = b?.kind === "gstr1" || b?.kind === "gstr3b" ? b.kind : null, month = b?.month, today = istDay();
  if (!kind || !isMonth(month) || month >= today.slice(0, 7)) return fail("Choose a month that is over.", "वह महीना चुनें जो ख़त्म हो चुका है।");
  switch (b?.action) {
    case "check": return out(await checkReturn(o, gstin, kind, month));
    case "look": return out(await lookFiled(o, gstin, access.name, kind, month));
    case "fileOtp": return out(await askFileOtp(o, gstin, kind, month, b.pan));
    case "send": case "file": {
      const built = await returnsOf(o, setup, month, today);
      if (built === null) return NOT_READ();
      if (built === "off") return NOT_ON();
      const r = kind === "gstr1" ? built.r1 : built.r3;
      // "No business this month" is said by the owner, never found out by the server on its own.
      if (r.nil !== (b.nil === true)) return fail("Your bills or purchases have changed. Look at this page again first.", "आपके बिल या ख़रीद बदल गए हैं। पहले यह page दोबारा देखें।", 409);
      return out(b.action === "send" ? await sendReturn(o, gstin, kind, month, built) : await fileReturn(o, gstin, access.name, kind, month, { pan: b.pan, otp: b.otp, yes: b.yes }, built), r);
    }
  }
  return fail("Unknown request.", "यह काम समझ नहीं आया।");
}
