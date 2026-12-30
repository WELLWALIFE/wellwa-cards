// AI Manager: "tell the manager, it does it" (src/lib/gm-tell-server.ts). Bearer, the signed-in owner's own account only: a staff
// login cannot reach this route (src/lib/staff.ts opens nothing under /api/manager).
//   GET                                          → { ready: false } before migration 0129 · else { ready: true, rows }
//   POST { action: "say", text, lang, prev? }    → { reply }: a line of text, a question back, or the cards that wait for a yes
//   POST { action: "yes" | "no" | "undo" | "keep" | "drop", id, lang } → { row }: the card as it now stands
//   On "say" a card is only shown; the work happens on "yes", through the app's own API, as the owner. Only small work the owner has
//   switched on (src/lib/gm-own-calc.ts) is done at once: its card comes back as done.
//   The talk is kept (src/lib/mgr-talk.ts), so the next sentence is read together with what was said before.
import { guideAnswer } from "@/lib/gm-know-server";
import { NextResponse } from "next/server";
import { loadCardInputs } from "@/lib/card-inputs";
import { patchBusinessMeta } from "@/lib/card-inputs";
import { userFromRequest, posterQuota, restAsService } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { editOpsFor } from "@/lib/card-edit-ai";
import { answerOwner, loadAll } from "@/lib/ai-manager";
import { itemsOf, msSetup, shopOpen } from "@/lib/mobile-server";
import { prefsOf } from "@/lib/crm-pro";
import { cleanStageNames, cleanStageRules } from "@/lib/crm-forecast";
import { pickModel } from "@/lib/ai-usage";
import { memoryOf } from "@/lib/partner-talk";
import { cardLine, keepTalk, replyLine, talkOf, talkText } from "@/lib/mgr-talk";
import { askWeb } from "@/lib/web-ask";
import { webBiz, writeBiz } from "@/lib/web-biz";
import { writeDraft } from "@/lib/gm-write";
import { googleRow } from "@/lib/google-server";
import { draftForm, keepDraft } from "@/lib/gform-server";
import { voiced } from "@/lib/gm-tell-calc";
import { partnerOwner } from "@/lib/partner-server";
import { ctxOf, ownApi, tellKeep, tellList, tellNo, tellReady, tellSay, tellUndo, tellYes, type Hands } from "@/lib/gm-tell-server";
import { browserProgress, canBrowse, startBrowserJob } from "@/lib/live-browser";
import { setupFull } from "@/lib/setup-state-server";
import { setSkip } from "@/lib/setup-fill-server";
import { managerName } from "@/lib/gm-calc";

// A poster takes a minute or two to be drawn.
export const maxDuration = 300;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const S = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

function handsFor(me: { id: string; token: string }, hi: boolean): Hands {
  return {
    api: ownApi(me.token),
    // It thinks a little before it reads the sentence; what it could not place goes once to the strong model (inside the account's day limit).
    route: async (system, input, hard) => {
      const mind = hard ? { ...(await pickModel(me.id, "deep")), owner: me.id } : { think: "low" as const };
      const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", system, contents: [{ role: "user", parts: [{ text: input }] }], json: true, temperature: 0, tag: "gm-tell", ...mind }).catch(() => null);
      if (!r || r.blocked || !r.text) return null;
      const text = r.text.replace(/^```(?:json)?|```$/g, "").trim();
      try { return JSON.parse(text); } catch { const a = text.indexOf("{"), z = text.lastIndexOf("}"); if (a >= 0 && z > a) { try { return JSON.parse(text.slice(a, z + 1)); } catch { return null; } } return null; }
    },
    siteOps: (card, words, lang) => editOpsFor(card, words, lang, `gm-tell-site:${me.id.slice(0, 8)}`),
    answer: async (question, mem) => (await answerOwner(await loadAll(me.id), question, mem ? { talk: talkText(mem.talk), notes: (mem.notes ?? []).map((n) => n.text) } : null)).replace(/^🤖 \*AI Manager\*\n/, ""),
    // Public pages only, and only what customers can see of the business goes along (src/lib/web-ask.ts); a day has a limit.
    web: async (question, links) => {
      if (rateLimited(`gm-web:${me.id}`, 30, 24 * 60 * 60_000)) return { text: hi ? "आज internet पर देखने की सीमा पूरी हो गई। कल फिर पूछें।" : "Today's limit for looking on the internet is used up. Ask again tomorrow.", sources: [], searched: [], ok: false };
      return askWeb(me.id, question, { links, biz: await webBiz(me.id, question), lang: hi ? "hi" : "en" });
    },
    bizPlan: async (words) => (rateLimited(`gm-plan-talk:${me.id}`, 40, 60 * 60_000) ? null : (await import("@/lib/gm-plan-server")).planTalk(me.id, words, hi)),
    guide: async (question, about, mem) => (rateLimited(`gm-know:${me.id}`, 60, 24 * 60 * 60_000) ? null : guideAnswer(me.id, { question, about, lang: hi ? "Hindi" : "English", talk: mem ? mem.talk.slice(-6).map((l) => `${l.from === "owner" ? "Owner" : "You"}: ${l.text}`) : [] })),
    write: async (want, said, mem) => writeDraft(me.id, want, said, await writeBiz(me.id, want.points), mem ? mem.talk.slice(-6).map((l) => `${l.from === "owner" ? "Owner" : "You"}: ${l.text}`) : []),
    googleName: async () => { const g = await googleRow(me.id).catch(() => null); return g?.refresh_token && g.location_name ? g.location_title || "Google" : ""; },
    gform: async (about) => {
      if (rateLimited(`gform-ai:${me.id}`, 20, 24 * 60 * 60_000)) return "";
      const d = await draftForm(me.id, about, await webBiz(me.id, about));
      return d && (await keepDraft(me.id, d)) ? d.title : "";
    },
    team: async () => {
      const r = await restAsService<{ id: string; name: string }[]>(`mgr_people?owner_id=eq.${me.id}&active=is.true&select=id,name&order=created_at.asc&limit=200`).catch(() => null);
      return { people: Array.isArray(r?.data) ? r.data.filter((p) => p.name) : [] };
    },
    shop: async () => {
      if (!(await shopOpen(me.id))) return { open: false, items: [], multi: false, gstOn: false, stateCode: "", combos: [] };
      const [items, setup] = await Promise.all([itemsOf(me.id), msSetup(me.id)]);
      return { open: true, items, multi: setup.stores.length > 0, gstOn: setup.gstOn, stateCode: setup.stateCode, combos: setup.combos };
    },
    crm: async () => {
      const [p, own] = await Promise.all([prefsOf(me.id), restAsService<{ review_ask: boolean | null }[]>(`owner_prefs?owner_id=eq.${me.id}&select=review_ask`).catch(() => null)]);
      return { names: cleanStageNames(p.stage_names), rules: Object.fromEntries(Object.entries(cleanStageRules(p.stage_rules)).map(([k, v]) => [k, { text: v.text, task: v.task }])), reviewAsk: own?.data?.[0]?.review_ask ?? true };
    },
    plan: async () => (await posterQuota(me.token, me.id, { posters: true })).plan,
    sitePlan: async () => (await posterQuota(me.token, me.id)).plan,
    bizMeta: (patch) => patchBusinessMeta(me.id, patch),
    seoFacts: async () => {
      const inp = await loadCardInputs(me).catch(() => null);
      if (!inp) return null;
      const st = inp.setup;
      return { business: st.business || st.person || "", trade: st.categoryLabel || "", city: st.city || "", areas: String(inp.facts.areas ?? "").split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean), reach: st.reach };
    },
    seoWords: async (f, lang) => {
      const system = `You write the two lines Google shows for the home page of a small business's website in India. Language: ${lang === "hi" ? "simple Hindi in Devanagari (keep the business name and common English words as people write them)" : "simple Indian English"}.
Return ONE JSON object: {"title":"...","description":"..."}.
"title": 30 to 60 characters. It starts with the business's name exactly as given, then what it is, then the city if one is given. Example shape: "Sharma Sweets – Sweet Shop in Jaipur".
"description": 110 to 155 characters, one or two plain sentences: what the business offers and where, ending with how to reach it ("Call or WhatsApp today").
Use ONLY the facts given. Do NOT state prices, offers, discounts, years in business, awards, guarantees, "best", "No. 1", "trusted by" or any number that is not in the facts. No phone number, no emoji, no quotation marks, no ALL CAPS.`;
      const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", system, contents: [{ role: "user", parts: [{ text: `BUSINESS NAME: ${f.business || "-"}\nWHAT IT IS: ${f.trade || "-"}\nCITY: ${f.city || "-"}\nAREAS SERVED: ${f.areas.join(", ") || "-"}\nABOUT (the owner's words): ${f.about || "-"}\nPRODUCTS / SERVICES: ${f.products.join(", ") || "-"}` }] }], json: true, temperature: 0.3, maxOutputTokens: 400, tag: "gm-tell-seo" }).catch(() => null);
      if (!r || r.blocked || !r.text) return null;
      const text = r.text.replace(/^```(?:json)?|```$/g, "").trim();
      try { return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { return null; }
    },
    blog: async (topic, biz, hi) => {
      const system = `You write one blog article for the website of a small business in India. Language: ${hi ? "simple Hindi in Devanagari (keep brand names and common English words as people say them)" : "simple Indian English"}.
Return ONE JSON object: {"title":"...","body":"..."}. "title": under 70 characters, what a customer would search for. "body": 350 to 500 words; paragraphs separated by a blank line; three or four headings, each on its own line starting with "## "; no other markup, no lists with symbols, no links.
Write what helps a customer of this kind of business (how to choose, how to care, what to ask, common mistakes). Do NOT state prices, offers, discounts, guarantees, awards, years in business, addresses or phone numbers, and no medical, legal or money promises: you do not know them. Mention the business by name at most twice, the last time in one closing line inviting the reader to get in touch.`;
      const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", system, contents: [{ role: "user", parts: [{ text: `BUSINESS: ${biz.name || "-"}\nABOUT IT: ${biz.about || "-"}\nTOPIC (the owner's words): ${topic}` }] }], json: true, temperature: 0.6, maxOutputTokens: 4000, tag: "gm-tell-blog" }).catch(() => null);
      if (!r || r.blocked || !r.text) return null;
      const text = r.text.replace(/^```(?:json)?|```$/g, "").trim();
      try { const o = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { title?: unknown; body?: unknown }; return typeof o.title === "string" && typeof o.body === "string" ? { title: o.title, body: o.body } : null; } catch { return null; }
    },
    // The live-window browser (src/lib/live-browser.ts): offered to the AI only while the key and this shop's switch are on.
    browse: { can: () => canBrowse(me.id), start: (job, site) => startBrowserJob(me.id, job, site), progress: () => browserProgress(me.id, hi) },
    // The set-up, step by step: the Set-up page's own facts, and its "Not now".
    setup: () => setupFull(me),
    setupSkip: (keys, on) => setSkip(me.id, keys, on),
    name: async () => managerName((await partnerOwner(me.id)).limits),
  };
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (!(await tellReady())) return NextResponse.json({ ready: false });
  const voice = (await partnerOwner(me.id).catch(() => null))?.limits.voice ?? "she";
  return NextResponse.json({ ready: true, rows: voiced(await tellList(me.id), voice) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (!(await tellReady())) return bad("This part is not set up yet (database step pending).", 503);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const hi = b.lang !== "en";
  const ctx = ctxOf(me.id, hi, handsFor(me, hi));
  // It speaks of itself as the owner set its voice (gm-calc.ts): "कर दूँगी" with a woman's voice.
  const voice = hi ? (await partnerOwner(me.id).catch(() => null))?.limits.voice ?? "she" : undefined;
  if (b.action === "say") {
    const text = S(b.text, 600);
    if (text.length < 2) return bad(hi ? "लिखें या बोलें कि क्या करना है।" : "Write or say what you want done.");
    // Each sentence is an AI call: enough for a working day, not for a page that loops.
    if (rateLimited(`gm-tell:${me.id}`, 40, 60 * 60_000) || rateLimited(`gm-tell-day:${me.id}`, 200, 24 * 60 * 60_000)) return bad(hi ? "बहुत सारे काम एक साथ आ गए। थोड़ी देर बाद बोलें।" : "Too many at once. Tell me again in a little while.", 429);
    const p = b.prev && typeof b.prev === "object" ? (b.prev as Record<string, unknown>) : null;
    const prev = p && S(p.said, 600) && S(p.asked, 300) ? { said: S(p.said, 600), asked: S(p.asked, 300) } : null;
    const at = Date.now(), [talk, notes] = await Promise.all([talkOf(me.id), memoryOf(me.id)]);
    const reply = await tellSay(ctx, text, prev, { talk, notes }).catch((e) => { console.error("[gm-tell] say", e instanceof Error ? e.message : e); return null; });
    if (!reply) return bad(hi ? "अभी आपकी जानकारी पढ़ी नहीं जा सकी। थोड़ी देर में यही बात दोबारा भेजें।" : "Your details could not be read just now. Please send the same again in a moment.", 503);
    await keepTalk(me.id, [{ from: "owner", text }, { from: "you", text: replyLine(reply) }], at);
    return NextResponse.json({ reply: voiced(reply, voice) });
  }
  if (!isId(b.id)) return bad("Not found.", 404);
  if (rateLimited(`gm-tell-do:${me.id}`, 120, 60 * 60_000)) return bad(hi ? "थोड़ी देर बाद कोशिश करें।" : "Try again in a little while.", 429);
  const row = b.action === "yes" ? await tellYes(ctx, b.id) : b.action === "no" ? await tellNo(ctx, b.id) : b.action === "undo" ? await tellUndo(ctx, b.id)
    : b.action === "keep" ? await tellKeep(ctx, b.id, true) : b.action === "drop" ? await tellKeep(ctx, b.id, false) : undefined;
  if (row === undefined) return bad("Unknown action.");
  // What became of the card is part of the talk: "वापस कर दो", "now make it 900".
  if (row) await keepTalk(me.id, [{ from: "you", text: cardLine(row) }]);
  return row ? NextResponse.json({ row: voiced(row, voice) }) : bad("Not found.", 404);
}
