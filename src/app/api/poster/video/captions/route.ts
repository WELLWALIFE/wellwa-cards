// Captions for a poster's status video (lib/media/captions.ts), from the voice line that was approved for it (posters.voice_text).
// GET (bearer) ?poster=<id>[&fmt=srt|vtt|json][&script=…] →
//   srt / vtt: the file, ready to put on the video in any editor or to upload beside the reel;
//   json (default): { cues, seconds, srt, vtt, hooks, music } — the cues, the three hooks to try, and what is safe as music.
// `script` lets the owner caption a line they changed in the box before it is saved. Nothing is written; nothing costs.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { cuesFromScript, hookVariants, musicNotes, toSrt, toVtt, videoSeconds } from "@/lib/media/captions";

type PosterRow = { id: string; profile_id: string; for_date: string; voice_text: string | null; title: string | null; poster_profiles: { user_id: string; name: string; tagline: string | null; lang: string | null; city: string | null } | null };

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const q = new URL(request.url).searchParams, id = q.get("poster") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Which poster?" }, { status: 400 });
  const r = await restAsService<PosterRow[]>(`posters?id=eq.${id}&select=id,profile_id,for_date,voice_text,title,poster_profiles(user_id,name,tagline,lang,city)`);
  const row = r.data?.[0];
  if (!row || row.poster_profiles?.user_id !== me.id) return NextResponse.json({ error: "not found" }, { status: 404 });
  const script = (q.get("script") ?? row.voice_text ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
  const seconds = videoSeconds(script), cues = cuesFromScript(script, seconds), fmt = q.get("fmt") ?? "json";
  const file = (body: string, ext: "srt" | "vtt", type: string) => new NextResponse(body, { headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="shubhora-${row.for_date}.${ext}"`, "Cache-Control": "private, no-store" } });
  if (fmt === "srt") return file(toSrt(cues), "srt", "application/x-subrip");
  if (fmt === "vtt") return file(toVtt(cues), "vtt", "text/vtt");
  const p = row.poster_profiles, hi = (p?.lang ?? "hi") !== "en";
  return NextResponse.json({
    script, seconds, cues, srt: toSrt(cues), vtt: toVtt(cues),
    hooks: hookVariants({ biz: p?.name ?? "", offer: row.title ?? "", city: p?.city ?? "", lang: hi ? "hi" : "en" }),
    music: musicNotes(hi),
    note: hi ? "Captions video पर जलाने का काम media worker का है; तब तक यह file किसी भी editor में video पर लगाई जा सकती है।" : "Burning the captions into the video is the media worker's job; until then this file goes on the video in any editor.",
  });
}
