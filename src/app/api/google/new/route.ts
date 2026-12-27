// A new Google Business Profile, made from the app on the owner's own Google login (src/lib/gbp-make-server.ts). Owner only.
//   GET                    → { ready, from, linked, made, existing, form }  where it stands, and the form filled in from the account
//   GET ?cat=<words>[&whole=<all the words>] → { categories }                                Google's own list
//   GET ?verify=1          → { state }                                     has Google approved it, and which ways to prove it
//   POST { do: "check", form }              → { ok, same }   Google checks it without saving; look-alikes on the map
//   POST { do: "make", form, request_id }   → { ok, made }   creates it and links it here
//   POST { do: "use", name }                → { ok }         links a profile that is on this login already
//   POST { do: "send", method, to } / { do: "code", id, pin } → Google's code, asked for and typed back
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { googleConfigured } from "@/lib/google-server";
import { checkForm, makeError } from "@/lib/gbp-make";
import { categoriesFor, finishVerify, makeLogin, makePrefill, makeProfile, onLogin, startVerify, tryMake, useExisting as linkExisting, verifyState } from "@/lib/gbp-make-server";

export const maxDuration = 60;
const DAY = 24 * 60 * 60_000;

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (me.staff) return NextResponse.json({ error: "Only the owner can do this." }, { status: 403 });
  const sp = new URL(request.url).searchParams, hi = sp.get("lang") !== "en", bad = (e: unknown) => { console.error("[google/new]", (e as Error)?.message); return NextResponse.json({ error: makeError((e as Error)?.message ?? "", hi) }, { status: 502 }); };
  const g = await makeLogin(me.id);
  try {
    // Only letters and numbers: Google refuses a search with "/" in it ("Water ionizer / purifier").
    const words = (v: string | null) => (v ?? "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().slice(0, 80), cat = sp.get("cat"), q = words(cat);
    if (cat !== null) return NextResponse.json({ categories: q.length < 2 ? [] : (await categoriesFor(await g.token(), q, words(sp.get("whole")) || q)).slice(0, 30) });
    if (sp.get("verify")) return NextResponse.json({ state: g.made ? await verifyState(await g.token(), g.made) : null });
  } catch (e) { return bad(e); }
  const [form, configured] = await Promise.all([makePrefill(me.id), googleConfigured(me.id)]);
  let existing: { name: string; title: string; address: string }[] = [], error = "";
  if (g.from === "work" && !g.made) { try { existing = (await onLogin(await g.token())).slice(0, 10).map((l) => ({ name: l.name, title: l.title, address: l.address })); } catch (e) { error = makeError((e as Error)?.message ?? "", hi); } }
  return NextResponse.json({ ready: g.ready, configured, from: g.from, linked: g.linked, made: g.made, existing, form, ...(error ? { error } : {}) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (me.staff) return NextResponse.json({ error: "Only the owner can do this." }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>, hi = b.lang !== "en", T = (h: string, e: string) => (hi ? h : e);
  const no = (error: string, status = 400, field = "") => NextResponse.json({ error, ...(field ? { field } : {}) }, { status });
  if (rateLimited(`gbp-new:${me.id}`, 40, DAY)) return no(T("आज बहुत बार हो गया। कल फिर करें।", "Too many tries today. Do it again tomorrow."), 429);
  const g = await makeLogin(me.id);
  if (!g.ready) return no(T("यह सुविधा कुछ देर में चालू होगी।", "This will be ready in a little while."), 503);
  if (g.from === "none") return no(T("पहले Google से login करें।", "Log in to Google first."), 409);
  try {
    if (b.do === "check" || b.do === "make") {
      const c = checkForm(b.form, hi);
      if ("no" in c) return no(c.no, 400, c.field);
      const token = await g.token();
      if (b.do === "check") return NextResponse.json({ ok: true, same: await tryMake(token, c.form) });
      if (typeof b.request_id !== "string" || !/^[0-9a-f-]{36}$/i.test(b.request_id)) return no("Bad request.");
      if (rateLimited(`gbp-make:${me.id}`, 5, DAY)) return no(T("आज इतनी profiles काफ़ी हैं।", "That is enough profiles for one day."), 429);
      return NextResponse.json({ ok: true, made: await makeProfile(me.id, token, c.form, b.request_id) });
    }
    if (b.do === "use") return typeof b.name === "string" && (await linkExisting(me.id, await g.token(), b.name)) ? NextResponse.json({ ok: true }) : no(T("वह profile नहीं मिली।", "That profile was not found."), 404);
    if (!g.made) return no(T("पहले profile बनाएँ।", "Make the profile first."), 409);
    if (b.do === "send") {
      const method = String(b.method ?? ""), to = typeof b.to === "string" ? b.to.slice(0, 160) : "", token = await g.token();
      // Only a way Google itself offers for this shop: a code never goes to a number typed into the request.
      const way = (await verifyState(token, g.made)).ways.find((w) => w.method === method && w.to === to);
      return way ? NextResponse.json({ ok: true, ...(await startVerify(me.id, token, g.made, way)) }) : no(T("यह तरीका अभी नहीं मिल रहा।", "This way is not offered now."), 409);
    }
    if (b.do === "code") {
      const pin = String(b.pin ?? "").replace(/\s/g, "");
      if (!/^[A-Za-z0-9]{4,10}$/.test(pin)) return no(T("Google का code डालें।", "Type Google's code."));
      return NextResponse.json({ ok: true, done: await finishVerify(await g.token(), g.made.name, g.made.code ?? "", pin) });
    }
    return no("Bad request.");
  } catch (e) { console.error("[google/new]", (e as Error)?.message); return no(makeError((e as Error)?.message ?? "", hi), 502); }
}
