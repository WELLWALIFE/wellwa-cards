import { createClient } from "@supabase/supabase-js";
import { wakeMedia } from "../../../bridge/media-wake.mjs";

/** The same fetch; when a video job has just been written, the video worker on this server is woken (it looks by itself only once a minute). */
const waking: typeof fetch = async (input, init) => {
  const r = await fetch(input, init);
  if (r.ok && (init?.method ?? "GET") !== "GET" && /\/rest\/v1\/media_jobs\b/.test(input instanceof Request ? input.url : String(input))) wakeMedia();
  return r;
};

export function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: waking } });
}
