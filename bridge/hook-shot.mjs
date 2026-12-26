// A filmed opening asked for with the job: its own first picture and what happens in it (26 Dec 2026).
// Only the owner's own accounts may send it (the app checks that, /api/media/ad), because every clip costs real money
// at Google: 3 seconds at 720p ≈ $0.21. Everybody else gets our own opening, as before.

/** Google's current video model; the 1.1 name is only routed to it. */
export const SHOT_MODEL = "gemini-omni-1.2-flash";
export const SHOT_SEC = 3;
export const SHOT_RES = "720p";

/** {frame, prompt} when the job asks for a filmed opening that can be made, else null.
 *  The picture is tall, so only the tall video gets it; the square and the wide one keep our own opening.
 *  Only the shape is looked at here: the app lets through nothing but our own storage, and the worker loads a picture
 *  from our own hosts only (fetchPhoto). */
export function hookShotOf(inp, fmt = "reel") {
  const s = inp?.hookShot;
  if (!s || typeof s !== "object" || Array.isArray(s) || fmt !== "reel") return null;
  const frame = typeof s.frame === "string" ? s.frame.trim() : "";
  const prompt = typeof s.prompt === "string" ? s.prompt.replace(/\s+/g, " ").trim().slice(0, 1500) : "";
  if (!/^https?:\/\/\S+$/.test(frame) || frame.length > 400 || prompt.length < 20) return null;
  return { frame, prompt };
}
