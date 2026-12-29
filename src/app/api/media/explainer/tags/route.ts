// Long video → "Auto-tag": the AI puts voice directions ([thoughtful], [short pause] …) INTO the owner's text, where
// they can see them, move them or take them out (owner, 29 Dec 2026: "वहाँ पे भी दिखना चाहिए… रखना है कि नहीं, ऑप्शनल").
// The AI may only add tags: bridge/auto-tags.mjs refuses any answer that changes a word. Free — no credits.
import { NextResponse } from "next/server";
import { requireUser, sameOrigin } from "@/lib/api-security";
import { autoTag } from "../../../../../../bridge/auto-tags.mjs";
import { hasTags, stripTags } from "../../../../../../bridge/eleven.mjs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const session = await requireUser();
  if (!session) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const key = process.env.GEMINI_API_KEY ?? "";
  if (!key) return NextResponse.json({ error: "The AI is not available right now. Please try again." }, { status: 503 });

  const b = await request.json().catch(() => ({}));
  const script = String(b.script ?? "").replace(/\r/g, "").slice(0, 9000);
  const lang = ["en", "hi", "hinglish"].includes(b.lang) ? String(b.lang) : "hinglish";
  const paras = script.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).slice(0, 60);
  if (paras.join(" ").split(/\s+/).length < 8) return NextResponse.json({ error: "Write a few lines first." }, { status: 400 });

  // Old tags out first, so pressing the button twice never stacks them.
  const plain = paras.map((p) => stripTags(p));
  const out = await Promise.all(plain.map((p, i) => autoTag(p, { geminiKey: key, lang, position: `paragraph ${i + 1} of ${plain.length}` })));
  const tagged = out.filter((p) => hasTags(p)).length;
  if (!tagged) return NextResponse.json({ error: "The AI could not place the directions this time. Please try again." }, { status: 502 });
  return NextResponse.json({ script: out.join("\n\n"), tagged, paragraphs: plain.length });
}
