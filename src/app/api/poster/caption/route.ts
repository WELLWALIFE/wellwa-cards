// The day's poster caption + hashtags, editable (owner, 20 Dec 2026: "Scalio se aage" — the editor's open gap).
// GET ?poster_id → { caption }   (null = not written yet: the AI writes it when the poster is first posted)
// POST { poster_id, caption }      → saved on posters.caption — Post now, the auto-post, Google and WhatsApp all use it
// POST { poster_id, ai: true }     → a fresh caption from the AI, in the business's language (free, 10 an hour), NOT saved
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { langName } from "@/lib/content-plan";
import { userFromRequest, restAsService } from "@/lib/poster-server";

type Row = { id: string; caption: string | null; title: string; profile_id: string; for_date: string; poster_profiles: { user_id: string; name: string; tagline: string | null; category: string | null; lang: string | null } | null };
const UUID = /^[0-9a-f-]{36}$/i;

async function own(userId: string, posterId: string): Promise<Row | null> {
  if (!UUID.test(posterId)) return null;
  const r = await restAsService<Row[]>(`posters?id=eq.${posterId}&select=id,caption,title,profile_id,for_date,poster_profiles(user_id,name,tagline,category,lang)`);
  const row = r.data?.[0];
  return row?.poster_profiles?.user_id === userId ? row : null;
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const row = await own(me.id, new URL(request.url).searchParams.get("poster_id") ?? "");
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ caption: row.caption });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const row = await own(me.id, String(b.poster_id ?? ""));
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (b.ai) {
    if (rateLimited(`caption-ai:${me.id}`, 10, 3600_000)) return NextResponse.json({ error: "Too many tries — please wait a little." }, { status: 429 });
    const p = row.poster_profiles;
    const old = String(row.caption ?? "").slice(0, 1500);
    // what the poster really says (20 Dec 2026: with only the day's theme, an RO-plant poster got an ionizer caption)
    type Cal = { note?: string | null; overrides?: { title?: string; sub?: string; custom?: string } | null; brief?: { title?: string; caption?: string } | null };
    const cal = (await restAsService<Cal[]>(`poster_calendar?profile_id=eq.${row.profile_id}&for_date=eq.${row.for_date}&select=note,overrides,brief`).catch(() => null))?.data?.[0];
    const said = [cal?.overrides?.title || cal?.brief?.title, cal?.overrides?.sub, cal?.overrides?.custom, cal?.note].map((x) => String(x ?? "").trim()).filter(Boolean).join(" · ").slice(0, 300);
    try {
      const { text } = await geminiComplete({
        apiKey: process.env.GEMINI_API_KEY ?? "", temperature: 0.8, tag: "caption-edit",
        contents: [{ role: "user", parts: [{ text: [
          `A small business in India: "${p?.name ?? ""}"${p?.category ? `, ${p.category}` : ""}${p?.tagline ? ` — ${p.tagline}` : ""}. Today's poster: "${row.title}".${said ? ` The poster says: "${said}" — the caption is about exactly this.` : ""}`,
          old ? `Its current caption:\n${old}\n\nWrite a NEW, different caption for the same poster.` : "Write the caption for this poster.",
          `Write in ${langName(p?.lang || "hi")}. 3–4 short warm lines for Instagram / Facebook / WhatsApp, at most 3 emoji, then one line of 5–7 hashtags.`,
          "Keep every phone number, price and web link of the current caption exactly as it is; never invent a number, offer or link. Answer with the caption text only.",
        ].join("\n") }] }],
      });
      const caption = text.replace(/^```\w*|```$/g, "").trim().slice(0, 2000);
      if (!caption) throw new Error("empty");
      return NextResponse.json({ caption });
    } catch {
      return NextResponse.json({ error: "The AI could not write it right now. Please try again." }, { status: 502 });
    }
  }
  const caption = String(b.caption ?? "").replace(/\r/g, "").trim().slice(0, 2000);
  if (!caption) return NextResponse.json({ error: "Write the caption first." }, { status: 400 });
  const w = await restAsService(`posters?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ caption }) });
  if (!w.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true, caption });
}
