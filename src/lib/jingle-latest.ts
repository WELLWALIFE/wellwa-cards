// The shop's newest jingle (the mp3 the reel plays as "My jingle"), found in the media bucket by its prefix. Server only.
import { JINGLE_PREFIX } from "@/lib/jingle";
import { listMedia, mediaUrl } from "@/lib/shop-brand-server";

export async function latestJingleUrl(ownerId: string): Promise<string> {
  const files = await listMedia(`poster/${ownerId}`, 200);
  const j = files.find((f) => f.name.startsWith(JINGLE_PREFIX) && f.name.endsWith(".mp3"));
  return j ? mediaUrl(`poster/${ownerId}/${j.name}`) : "";
}
