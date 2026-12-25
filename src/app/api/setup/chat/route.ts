// Setting up a new business by talking to the AI Manager (src/lib/setup-chat.ts; the screen is /poster/hello). Bearer: the signed-in
// account's own.
//   GET                                   → { name, facts, hasProfile }           what the account already knows
//   POST { action:"say", text, facts, history, lang } → { facts, reply, done, picked, choices }   one answer read; NOTHING is saved
//   POST { action:"save", facts, category, lang }     → { ok, next }               on the owner's yes: the business is written on the
//        account, the poster profile is made when there is none, and the set-up moves to "Make" (the website and card).
// The same places the form writes (user_metadata.business, the poster profile, card_facts): the form and every later screen read them.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete, type GeminiMessage } from "@/lib/gemini";
import { categoryOf } from "@/lib/poster-categories";
import { loadSavedFacts, saveFacts } from "@/lib/card-inputs";
import { businessOf, cleanFacts, collectSystem, mergeFacts, missingOf, nextQuestion, readCollected, tradeChoices, type SetupFacts } from "@/lib/setup-chat";

export const maxDuration = 60;
type Meta = Record<string, unknown> & { business?: Record<string, unknown> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const S = (v: unknown, n: number) => (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, n);
const metaOf = async (id: string): Promise<Meta | null> => {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { headers: serviceHeaders(), cache: "no-store" }).catch(() => null);
  return r?.ok ? ((await r.json().catch(() => null)) as { user_metadata?: Meta } | null)?.user_metadata ?? {} : null;
};
const known = (md: Meta): SetupFacts => { const b = md.business ?? {}; return cleanFacts({ business: b.name, trade: b.trade || categoryOf(S(b.category, 40))?.en, city: b.city, address: b.address }); };
const firstName = (md: Meta) => S(md.display_name || md.full_name, 60).split(" ")[0];

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const md = await metaOf(me.id);
  if (!md) return bad("Could not read your account just now.", 502);
  const saved = await loadSavedFacts(me.id).catch(() => null);
  return NextResponse.json({ name: firstName(md), facts: known(md), hasProfile: !!saved?.profileId }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (rateLimited(`setup-chat:${me.id}`, 150, 60 * 60_000)) return bad("Too many messages in an hour. Try again in a little while.", 429);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const hi = b.lang !== "en", had = cleanFacts(b.facts);

  if (b.action === "say") {
    const text = S(b.text, 800);
    if (!text) return bad("Write or say something.");
    const history: GeminiMessage[] = (Array.isArray(b.history) ? b.history : []).slice(-10).map((m) => (m && typeof m === "object" ? (m as Record<string, unknown>) : {}))
      .map((m) => ({ role: m.role === "assistant" ? ("model" as const) : ("user" as const), parts: [{ text: S(m.text, 800) }] })).filter((m) => m.parts[0].text);
    while (history.length && history[0].role !== "user") history.shift();          // the talk must open with the owner's words
    history.push({ role: "user", parts: [{ text }] });
    const md = await metaOf(me.id);
    const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", tag: "setup-chat", system: collectSystem(had, md ? firstName(md) : "", hi), contents: history, maxOutputTokens: 500, temperature: 0.3, json: true }).catch(() => null);
    const got = r && !r.blocked && r.text ? readCollected(r.text) : { facts: {}, reply: "" };
    const facts = mergeFacts(had, got.facts), done = missingOf(facts).length === 0;
    const pick = done ? tradeChoices(facts.trade ?? "", facts.business ?? "") : { picked: "", choices: [] };
    // No answer from the AI: the plain next question, and a word that it did not catch this one (nothing is guessed from the text).
    const reply = got.reply || (r ? "" : hi ? "मैं यह अभी समझ नहीं पाया। " : "I could not read that just now. ") + nextQuestion(facts, hi);
    return NextResponse.json({ facts, reply, done, ...pick });
  }

  if (b.action === "save") {
    if (missingOf(had).length) return bad(hi ? "नाम, काम और शहर तीनों चाहिए।" : "The name, what you do and the city are all needed.");
    const md = await metaOf(me.id);
    if (!md) return bad("Could not read your account just now.", 502);
    const cat = categoryOf(S(b.category, 40)) ?? categoryOf("other");
    const business = businessOf(md.business ?? {}, had, cat?.key ?? "other");
    const phone = S(md.phone, 20), stamp = new Date().toISOString();
    const put = await fetch(`${SUPA_URL}/auth/v1/admin/users/${me.id}`, { method: "PUT", headers: { ...serviceHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ user_metadata: { ...md, business, setup_pos: "make", ...(!md.you_done_at && firstName(md) && phone ? { you_done_at: stamp } : {}), setup_by: "chat" } }) }).catch(() => null);
    if (!put?.ok) return bad(hi ? "Save नहीं हुआ। फिर कोशिश करें।" : "Could not save. Please try again.", 502);
    // The poster profile (the app needs one; card_facts live on it): made here when there is none, through the app's own route.
    let saved = await loadSavedFacts(me.id).catch(() => null);
    if (!saved?.profileId) {
      const origin = new URL(request.url).origin;
      await fetch(`${origin}/api/poster/profiles`, { method: "POST", headers: { Authorization: `Bearer ${me.token}`, "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({ persona: cat?.persona ?? "business", name: had.business, phone: phone.replace(/\D/g, "").slice(-10), city: had.city, category: cat?.key ?? "other", lang: hi ? "hi" : "en", is_default: true, mode: "greeting", layout: { showName: true } }) }).catch(() => null);
      saved = await loadSavedFacts(me.id).catch(() => null);
    }
    if (!saved?.profileId) return bad(hi ? "आपकी जानकारी रख ली, पर profile नहीं बन पाई। ‘कुछ details भरें’ से आगे बढ़ें।" : "Your details are kept, but the profile could not be made. Go on with “Fill in a few details”.", 502);
    // Timings and the starting year go where the form keeps them; only what is still empty there.
    const more = { ...(had.hours && !saved.facts.hours ? { hours: had.hours } : {}), ...(had.since && !saved.facts.since ? { since: had.since } : {}) };
    if (Object.keys(more).length) await saveFacts(me.id, saved.profileId, { ...saved.facts, ...more }).catch(() => false);
    return NextResponse.json({ ok: true, next: "/poster/card/build?make=1" });
  }
  return bad("Unknown action.");
}
