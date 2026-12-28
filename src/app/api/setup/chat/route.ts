// Setting up a new business by talking to the AI Manager (src/lib/setup-chat.ts; the screen is /poster/hello). Bearer: the signed-in
// account's own.
//   GET                                   → { name, facts, hasProfile }           what the account already knows
//   POST { action:"say", text, facts, history, lang } → { facts, reply, choices }   one answer read; NOTHING is saved. reply = an answer
//        to something they asked, else ""; choices = the nearest kinds when what they do does not name one clearly
//   POST { action:"save", facts, lang }               → { ok, next }               on the owner's yes: the business is written on the
//        account, the poster profile is made when there is none, and the set-up moves to "Make" (the website and card).
// The same places the form writes (user_metadata.business, the poster profile, card_facts): the form and every later screen read them.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete, type GeminiMessage } from "@/lib/gemini";
import { changeFacts, loadSavedFacts } from "@/lib/card-inputs";
import { afterAnswer, asSaid, businessOf, cleanFacts, clearCategory, collectSystem, missingOf, profileOf, readCollected, tradeChoices, type SetupFacts } from "@/lib/setup-chat";
import { ownName } from "@/lib/who-kind";
import { saveProfile } from "@/lib/poster-profile-save";

export const maxDuration = 60;
type Meta = Record<string, unknown> & { business?: Record<string, unknown> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const S = (v: unknown, n: number) => (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, n);
const metaOf = async (id: string): Promise<Meta | null> => {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { headers: serviceHeaders(), cache: "no-store" }).catch(() => null);
  return r?.ok ? ((await r.json().catch(() => null)) as { user_metadata?: Meta } | null)?.user_metadata ?? {} : null;
};
const known = (md: Meta): SetupFacts => { const b = md.business ?? {}; return cleanFacts({ category: b.category, business: b.name, trade: b.trade, city: b.city, address: b.address }); };
const fullName = (md: Meta) => S(md.display_name || md.full_name, 60);

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const [md, saved] = await Promise.all([metaOf(me.id), loadSavedFacts(me.id)]);
  if (!md || !saved) return bad("Could not read your account just now.", 502);
  return NextResponse.json({ name: fullName(md), facts: known(md), hasProfile: !!saved.profileId }, { headers: { "Cache-Control": "no-store" } });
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
    // "Politician", "sweets shop": the words name one kind clearly, so no AI is needed to read them.
    const ask = missingOf(had)[0];
    if ((ask === "trade" || ask === "kind") && text.length <= 40 && clearCategory(text)) return NextResponse.json({ facts: afterAnswer(had, { trade: text }), reply: "", choices: [] });
    const md = await metaOf(me.id);
    const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", tag: "setup-chat", system: collectSystem(had, md ? fullName(md) : "", hi), contents: history, maxOutputTokens: 500, temperature: 0.3, json: true }).catch(() => null);
    const got = r && !r.blocked && r.text ? readCollected(r.text) : { facts: asSaid(had, text), reply: "", kind: "" };
    const facts = afterAnswer(had, Object.keys(got.facts).length || got.reply ? got.facts : asSaid(had, text));
    const choices = missingOf(facts)[0] === "kind" ? tradeChoices(facts.trade ?? "", facts.business ?? "", "", got.kind).choices : [];
    return NextResponse.json({ facts, reply: got.reply, choices });
  }

  if (b.action === "save") {
    if (missingOf(had).length) return bad(hi ? "कुछ बातें बाकी हैं। ऊपर वाले सवाल का जवाब दें।" : "Something is still missing. Answer the question above.");
    // Both read before anything is written: "no answer" is not "no profile yet". A second profile would become the main one, and the
    // details of the website, which stand on the first, would be gone from every screen.
    const [md, before] = await Promise.all([metaOf(me.id), loadSavedFacts(me.id)]);
    if (!md || !before) return bad(hi ? "अभी आपका account नहीं पढ़ पाए। थोड़ी देर में फिर कोशिश करें।" : "Could not read your account just now. Please try again in a moment.", 502);
    if (ownName(had.category)) delete had.business;                                 // their own name is the name
    const business = businessOf(md.business ?? {}, had, had.category ?? "other");
    const phone = S(md.phone, 20), stamp = new Date().toISOString();
    const put = await fetch(`${SUPA_URL}/auth/v1/admin/users/${me.id}`, { method: "PUT", headers: { ...serviceHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ user_metadata: { ...md, business, setup_pos: "make", ...(!md.you_done_at && fullName(md) && phone ? { you_done_at: stamp } : {}), setup_by: "chat" } }) }).catch(() => null);
    if (!put?.ok) return bad(hi ? "Save नहीं हुआ। फिर कोशिश करें।" : "Could not save. Please try again.", 502);
    // The poster profile (the app needs one; card_facts live on it): made here when there is none, by the same code as the form's save.
    if (!before.profileId) {
      const who = profileOf(had, fullName(md));
      const made = await saveProfile(me, { persona: who.persona, name: who.name, phone: phone.replace(/\D/g, "").slice(-10), city: had.city, category: had.category ?? "other", tagline: had.trade ?? "", lang: hi ? "hi" : "en", is_default: true, mode: "greeting", layout: who.showName ? { showName: true } : {} })
        .catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "failed" }));
      if (!made.ok) console.log("[setup-chat] profile not made", me.id, made.error);
    }
    // Timings and the starting year go where the form keeps them; only what is still empty there.
    const kept = await changeFacts(me.id, (f) => {
      const more = { ...(had.hours && !f.hours ? { hours: had.hours } : {}), ...(had.since && !f.since ? { since: had.since } : {}) };
      return Object.keys(more).length ? { ...f, ...more } : f;
    });
    if (!kept.ok && kept.why !== "no-profile") return bad(hi ? "Save नहीं हुआ। फिर कोशिश करें।" : "Could not save. Please try again.", 502);
    if (!kept.ok) return bad(hi ? "आपकी जानकारी रख ली, पर profile नहीं बन पाई। ‘कुछ details भरें’ से आगे बढ़ें।" : "Your details are kept, but the profile could not be made. Go on with “Fill in a few details”.", 502);
    return NextResponse.json({ ok: true, next: "/poster/card/build?make=1" });
  }
  return bad("Unknown action.");
}
