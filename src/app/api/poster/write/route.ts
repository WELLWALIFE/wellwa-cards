// "AI writer" (Create, 27 Dec 2026): a caption, a WhatsApp message, a product text, a reply to a review, a notice or a job post.
// POST { kind, about, lang, profile?, before? } → { text }. Free, like the caption helper: 15 an hour, 40 a day. Nothing is saved or sent.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { langName } from "@/lib/content-plan";
import { userFromRequest, ownProfile } from "@/lib/poster-server";
import { cleanText, writeLang, writePrompt } from "@/lib/write-text";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const about = typeof b.about === "string" ? b.about.trim().slice(0, 1200) : "";
  if (about.length < 3) return NextResponse.json({ error: "Write in a few words what it is about." }, { status: 400 });
  if (rateLimited(`write:${me.id}`, 15, 3600_000) || rateLimited(`write-day:${me.id}`, 40, 86400_000)) return NextResponse.json({ error: "many" }, { status: 429 });
  const p = (b.profile ? await ownProfile(me.token, String(b.profile)).catch(() => null) : null) as { name?: string; category?: string | null; city?: string | null; phone?: string | null } | null;
  try {
    const r = await geminiComplete({
      apiKey: process.env.GEMINI_API_KEY ?? "", temperature: 0.6, tag: "write",
      contents: [{ role: "user", parts: [{ text: writePrompt({
        kind: b.kind, about, langName: langName(writeLang(b.lang)), name: p?.name, trade: p?.category, city: p?.city, phone: p?.phone,
        before: typeof b.before === "string" ? b.before : "",
      }) }] }],
    });
    const text = cleanText(r.text, b.kind);
    if (r.blocked || !text) throw new Error(r.blocked ? "blocked" : "empty");
    return NextResponse.json({ text });
  } catch (e) {
    console.error("[write] failed", me.id, (e as Error).message);
    return NextResponse.json({ error: "ai" }, { status: 502 });
  }
}
