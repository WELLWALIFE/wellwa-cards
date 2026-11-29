import "server-only";
// What a photo on a website IS (round 3 of docs/website-framework.md, owner 29 Nov 2026 — Vipin's banner was a printed flyer: big
// letters, a face, offers, cut off at the top). A clean photograph can open a page; a poster / flyer / ad graphic should not.
// One small vision call per photo; the answer is kept on the card (site.photoKinds) so a photo is looked at once.
import sharp from "sharp";
import { geminiComplete } from "@/lib/gemini";

export type PhotoKind = "photo" | "poster" | "cutout";

export async function photoKind(url: string): Promise<PhotoKind | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !/^https:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 12 * 1024 * 1024) return null;
    const small = await sharp(buf, { failOn: "none" }).resize({ width: 640, withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
    const { text } = await geminiComplete({
      apiKey: key, tag: "photo-kind", maxOutputTokens: 60, temperature: 0, json: true,
      contents: [{ role: "user", parts: [
        { inlineData: { mimeType: "image/jpeg", data: small.toString("base64") } },
        { text: `Classify this picture for a business website's top banner. Answer ONLY JSON {"kind":"photo"|"poster"|"cutout"}.
"poster": a printed ad, flyer, poster, banner design, social-media graphic, collage or screenshot — large written words, prices, offers, phone numbers or logos laid over it, or several pictures arranged as a design.
"cutout": one product alone on a plain white / single-colour background (a catalogue photo).
"photo": a real photograph of a place, people, work or products in a real setting, with little or no written text.` },
      ] }],
    });
    const k = String((JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { kind?: unknown }).kind ?? "");
    return k === "photo" || k === "poster" || k === "cutout" ? k : null;
  } catch { return null; }
}
