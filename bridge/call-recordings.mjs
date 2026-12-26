// Click-to-call recordings (docs/crm-pro.md 3.7): Exotel keeps a recording behind the account's basic auth and not for
// ever, so every hour the new ones are copied into our own storage (media/calls/<owner>/<call>.mp3) and the row points
// there; the customer screen plays it from the timeline. Kept 90 days (cleanup is scripts/cleanup-30d.mjs's job later).
//   pm2 cron: cron("neuraledge-recordings", "call-recordings.mjs", "20 * * * *")
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { urlAllowed } from "./url-guard.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, "..");
function loadEnv() {
  const env = { ...process.env };
  try {
    for (const line of fs.readFileSync(path.join(APP, ".env.local"), "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^"|"$/g, "");
    }
  } catch { /* no env file */ }
  return env;
}
const env = loadEnv();
const SUPA = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };

/* crm_calls.recording_url can be written by the business itself (its own rows, through the database API), so the address is NOT
 * trusted (26 Dec 2026). Until now any address there got our Exotel login in the Authorization header, and whatever came back was
 * published in the public bucket. Now:
 *   - the Exotel login goes ONLY to Exotel's own recording host over https (recordings.exotel.com and its regional names; more hosts,
 *     comma separated, in EXOTEL_RECORDING_HOSTS). Never to api.*: that host answers with the whole account's call list;
 *   - Exotel's older recordings on Amazon S3 (…amazonaws.com/exotelrecordings/…) are read WITHOUT the login;
 *   - every other address is refused before any request is made;
 *   - redirects are followed by hand: each hop passes the same test, the login is sent again only to a login host, and every host
 *     must be a truly public one (url-guard);
 *   - only a sound file is stored (address ends in .mp3 / .wav, an audio content type, and the file starts like an MP3 or WAV). */
const MAX_BYTES = 60 * 1024 * 1024;
const EXTRA_HOSTS = String(env.EXOTEL_RECORDING_HOSTS || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
/** "auth" = Exotel's recording host (gets the login), "open" = Exotel's S3 bucket (no login), "" = refused. */
export function recordingKind(abs) {
  let u;
  try { u = new URL(String(abs)); } catch { return ""; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return "";
  if (!/\.(mp3|wav)$/i.test(u.pathname)) return "";
  const h = u.hostname.toLowerCase();
  if (EXTRA_HOSTS.includes(h)) return "auth";
  if (/^recordings(-[a-z0-9]+)?(\.[a-z0-9-]+)?\.exotel\.(com|in)$/.test(h)) return "auth";
  if (/^(s3[.-][a-z0-9-]+|s3)\.amazonaws\.com$/.test(h) && /^\/exotelrecordings\//i.test(u.pathname)) return "open";
  if (/^exotelrecordings\.s3[.-][a-z0-9.-]*amazonaws\.com$/.test(h)) return "open";
  return "";
}
export const looksLikeAudio = (buf) => buf.length >= 12 && (
  buf.subarray(0, 3).toString("latin1") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) ||
  (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WAVE"));
/** The recording as { buf, type }, or { error } with the reason. Never throws for a refused address. */
export async function fetchRecording(abs, auth, fetcher = fetch, allowed = urlAllowed) {
  let url = String(abs ?? "");
  const signal = AbortSignal.timeout(60000);
  for (let hop = 0; hop <= 3; hop += 1) {
    const kind = recordingKind(url);
    if (!kind) return { error: `address refused (${(() => { try { return new URL(url).host; } catch { return "not an address"; } })()})` };
    if (!(await allowed(url, { allowPublic: true }))) return { error: "address refused (not a public host)" };
    const r = await fetcher(url, { headers: kind === "auth" ? { Authorization: auth } : {}, redirect: "manual", signal });
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get("location");
      try { await r.body?.cancel(); } catch { /* ignore */ }
      if (!loc) return { error: "redirect without an address" };
      url = new URL(loc, url).toString();
      continue;
    }
    if (!r.ok) { try { await r.body?.cancel(); } catch { /* ignore */ } return { error: `exotel ${r.status}` };}
    const type = String(r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (type && !/^audio\//.test(type) && type !== "application/octet-stream" && type !== "binary/octet-stream") { try { await r.body?.cancel(); } catch { /* ignore */ } return { error: `not a sound file (${type.slice(0, 40)})` }; }
    if (Number(r.headers.get("content-length") || 0) > MAX_BYTES) { try { await r.body?.cancel(); } catch { /* ignore */ } return { error: "too big" }; }
    const chunks = []; let total = 0;
    if (r.body) for await (const c of r.body) { total += c.length; if (total > MAX_BYTES) return { error: "too big" }; chunks.push(Buffer.from(c)); }
    const buf = Buffer.concat(chunks);
    if (buf.length < 1000) return { error: "empty" };
    if (!looksLikeAudio(buf)) return { error: "not a sound file" };
    return { buf, type: /^audio\//.test(type) ? type : /\.wav$/i.test(new URL(url).pathname) ? "audio/wav" : "audio/mpeg" };
  }
  return { error: "too many redirects" };
}

async function main() {
  if (!SUPA || !KEY) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing");
  if (!env.EXOTEL_API_KEY || !env.EXOTEL_API_TOKEN) { console.log("[rec] exotel not configured"); return; }
  const ours = `${SUPA}/storage/v1/object/public/media/`;
  const r = await fetch(`${SUPA}/rest/v1/crm_calls?channel=eq.exotel&status=eq.done&recording_url=not.is.null&recording_url=not.like.${encodeURIComponent(ours + "%")}&select=id,owner_id,recording_url&order=started_at.desc&limit=50`, { headers: H });
  const rows = (await r.json().catch(() => [])) || [];
  if (!Array.isArray(rows) || !rows.length) { console.log("[rec] nothing new"); return; }
  const auth = `Basic ${Buffer.from(`${env.EXOTEL_API_KEY}:${env.EXOTEL_API_TOKEN}`).toString("base64")}`;
  let n = 0;
  for (const row of rows) {
    try {
      const src = await fetchRecording(row.recording_url, auth);
      if (src.error) { console.log(`[rec] ${row.id.slice(0, 8)}: ${src.error}`); continue; }
      const buf = src.buf;
      // The bucket is public: the name carries 128 random bits, so a recording cannot be found by guessing the call's id.
      const key = `calls/${row.owner_id}/${row.id}-${crypto.randomBytes(16).toString("hex")}.${src.type === "audio/wav" ? "wav" : "mp3"}`;
      const up = await fetch(`${SUPA}/storage/v1/object/media/${key}`, { method: "POST", headers: { ...H, "content-type": src.type, "x-upsert": "true" }, body: buf });
      if (!up.ok) { console.log(`[rec] ${row.id.slice(0, 8)}: upload ${up.status}`); continue; }
      await fetch(`${SUPA}/rest/v1/crm_calls?id=eq.${row.id}`, { method: "PATCH", headers: { ...H, "content-type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ recording_url: ours + key }) });
      n += 1;
    } catch (e) { console.log(`[rec] ${row.id.slice(0, 8)}: ${e?.message}`); }
  }
  console.log(`[rec] copied ${n}/${rows.length}`);
}
// The test imports this file with CALL_RECORDINGS_NO_RUN=1 and calls the checks itself; every other start runs the copy.
if (!process.env.CALL_RECORDINGS_NO_RUN) main().catch((e) => { console.error("[rec] fatal", e); process.exit(1); });
