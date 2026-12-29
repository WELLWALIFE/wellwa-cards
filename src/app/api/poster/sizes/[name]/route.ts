// GET /api/poster/sizes/<poster file>.jpg?size=story|status|cover|a4|cardback → the same poster on that canvas (lib/poster-sizes.ts).
// The canvas around it is the poster itself, enlarged, blurred and a little darker, so the colours always match; the poster sits on it
// with soft corners. Nothing is generated and nothing is saved: the picture is drawn when asked for (about 100 ms) and the phone keeps it.
// The file name carries the profile's uuid, as /api/poster/img does: that is what keeps a poster private, and this route checks it the
// same way.
import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { fitPlan, isSizeKey, sizeFileName } from "@/lib/poster-sizes";

const DIR = path.join(process.cwd(), "public", "poster", "out");
const NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-(\d{4}-\d{2}-\d{2})(-[a-z0-9]{1,16}){0,10}\.jpg$/i;

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const m = NAME.exec(name);
  if (!m || name.includes("..")) return new NextResponse("Not found", { status: 404 });
  const size = new URL(req.url).searchParams.get("size") ?? "";
  if (!isSizeKey(size)) return NextResponse.json({ error: "Unknown size." }, { status: 400 });
  let src: Buffer;
  try { src = await fs.readFile(path.join(DIR, name)); } catch { return new NextResponse("Not found", { status: 404 }); }
  try {
    const meta = await sharp(src).metadata();
    const plan = fitPlan(size, meta.width ?? 1080, meta.height ?? 1080), { canvas, poster, radius } = plan;
    const back = await sharp(src).resize(canvas.w, canvas.h, { fit: "cover" }).blur(Math.max(12, Math.round(Math.min(canvas.w, canvas.h) / 24))).modulate({ brightness: 0.82, saturation: 1.05 }).toBuffer();
    let front = sharp(src).resize(poster.w, poster.h, { fit: "fill" });
    if (radius > 0) {
      const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${poster.w}" height="${poster.h}"><rect width="${poster.w}" height="${poster.h}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`);
      front = front.composite([{ input: mask, blend: "dest-in" }]).png();
    }
    const out = await sharp(back).composite([{ input: await front.toBuffer(), left: poster.x, top: poster.y }]).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    return new NextResponse(new Uint8Array(out), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=600",
        "Content-Disposition": `attachment; filename="${sizeFileName(m[1], size)}"`,
      },
    });
  } catch (e) {
    console.error("[poster sizes]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Could not draw this size." }, { status: 500 });
  }
}
