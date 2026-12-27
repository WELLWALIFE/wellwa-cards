// Google Forms made from the app (src/lib/gform-server.ts). Owner only.
//   GET                               → { ready, configured, login, draft, forms }
//   POST { do: "draft", words }       → { draft }   the AI writes the questions; kept until the form is made
//   POST { do: "save", draft }        → { ok }      the owner's changes, kept before the way to Google's login
//   POST { do: "make", draft }        → { form }    made in the owner's Drive, open for answers
//   POST { do: "sheet", id }          → { sheet }   a Google Sheet that every answer goes into
//   POST { do: "pull" }               → { added }   the new answers now (else every 15 minutes, /api/cron/lead-pull)
//   POST { do: "on" | "off" | "forget", id }
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { platformCreds } from "@/lib/google-server";
import { webBiz } from "@/lib/web-biz";
import { cleanForm, gformError } from "@/lib/gform-calc";
import { draftForm, forgetForm, formsState, keepDraft, makeForm, makeSheet, pullForms, setForm } from "@/lib/gform-server";

export const maxDuration = 60;
const DAY = 24 * 60 * 60_000;
export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (me.staff) return NextResponse.json({ error: "Only the owner can do this." }, { status: 403 });
  const [st, c] = await Promise.all([formsState(me.id), platformCreds()]);
  return NextResponse.json({ ...st, configured: c.source !== "none" });
}
export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (me.staff) return NextResponse.json({ error: "Only the owner can do this." }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>, hi = b.lang !== "en", T = (h: string, e: string) => (hi ? h : e);
  const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (rateLimited(`gform:${me.id}`, 80, DAY)) return no(T("आज बहुत बार हो गया। कल फिर करें।", "Too many tries today. Do it again tomorrow."), 429);
  const id = typeof b.id === "string" && /^[\w-]{10,120}$/.test(b.id) ? b.id : "";
  try {
    if (b.do === "draft") {
      const words = typeof b.words === "string" ? b.words.replace(/\s+/g, " ").trim().slice(0, 600) : "";
      if (words.length < 3) return no(T("लिखें कि form किसलिए चाहिए।", "Write what the form is for."));
      if (rateLimited(`gform-ai:${me.id}`, 20, DAY)) return no(T("आज इतने form काफ़ी हैं। कल फिर करें।", "That is enough forms for today. Do it again tomorrow."), 429);
      const draft = await draftForm(me.id, words, await webBiz(me.id, words));
      if (!draft) return no(T("अभी लिख नहीं पाया। एक बार फिर करें।", "I could not write it just now. Try once more."), 502);
      await keepDraft(me.id, draft);
      return NextResponse.json({ draft });
    }
    if (b.do === "save" || b.do === "make") {
      const draft = cleanForm(b.draft);
      if (!draft) return no(T("Form का नाम और कम से कम एक सवाल लिखें।", "Write the form's name and at least one question."));
      if (!(await keepDraft(me.id, draft))) return no(T("यह सुविधा कुछ देर में चालू होगी।", "This will be ready in a little while."), 503);
      if (b.do === "save") return NextResponse.json({ ok: true });
      if (rateLimited(`gform-make:${me.id}`, 10, DAY)) return no(T("आज इतने form काफ़ी हैं। कल फिर करें।", "That is enough forms for today. Do it again tomorrow."), 429);
      const f = await makeForm(me.id, draft);
      return NextResponse.json({ form: { id: f.id, link: f.link, title: f.title } });
    }
    if (b.do === "pull") return NextResponse.json(await pullForms(me.id));
    if (!id) return no("Bad request.");
    if (b.do === "sheet") return NextResponse.json({ sheet: await makeSheet(me.id, id, hi) });
    if (b.do === "on" || b.do === "off") return NextResponse.json({ ok: await setForm(me.id, id, b.do === "on") });
    if (b.do === "forget") return NextResponse.json({ ok: await forgetForm(me.id, id) });
    return no("Bad request.");
  } catch (e) { const m = (e as Error)?.message ?? ""; console.error("[google/forms]", m); return no(gformError(m, hi), /reconnect|invalid_grant/i.test(m) ? 409 : 502); }
}
