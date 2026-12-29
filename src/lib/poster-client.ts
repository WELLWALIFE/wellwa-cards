"use client";
// Client helpers for the Shubhora app: auth headers, API calls, sharing,
// and the persona/copy tables (Hindi first, Hinglish where it reads better).
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { asksForLogin, newKey } from "@/lib/login-check";
import { OFFLINE_EVENT, isCallerAbort } from "@/lib/net-status";

export type Persona = "business" | "personal" | "home" | "community" | "student" | "professional";
export type Layout = { title?: string; sub?: string; custom?: string; accent?: string; nameSize?: "S" | "M" | "L"; photoSide?: "right"; hideLine?: boolean; hidePhone?: boolean; hideLogo?: boolean; hidePhoto?: boolean; showName?: boolean; showLine?: boolean; showPhone?: boolean; showPhoto?: boolean; voice?: { on?: boolean; gender?: string; by?: string }; artGroup?: string; varyStyle?: boolean; autoStatusVideo?: boolean; look?: "vibrant" | "classic" | "editorial" | "old"; lookSet?: boolean; usps?: string[]; tone?: string[]; audience?: string; palette?: string[] };
export type Party = { name: string; symbol_url: string; slogan: string; colors: string[]; leaders: { name: string; photo_url: string }[] };
export type Profile = {
  id: string; persona: Persona; name: string; tagline: string | null; phone: string | null; city: string | null;
  photo_url: string | null; logo_url: string | null; lang: string; is_default: boolean; kids_mode: boolean; mode?: "greeting" | "product";
  style?: string; layout?: Layout; category?: string; party?: Party | null;
};
export type Poster = { id: string; url: string; title: string; occasion_slug: string; shares: number; for_date?: string; style?: string; video_url?: string; music?: string; caption?: string | null; /** file mtime — cache key of the picture */ v?: number };
export type Quota = { plan: string; used: number; limit: number | null };

export const PERSONAS: { key: Persona; hi: string; sub: string; emoji: string; taglineHint: string; needsLogo: boolean }[] = [
  { key: "business",     hi: "व्यापारी / दुकानदार",   sub: "Dukan, showroom, distributor, agency",     emoji: "🏪", taglineHint: "दुकान / कंपनी का नाम", needsLogo: true },
  { key: "personal",     hi: "व्यक्तिगत",             sub: "Parivaar, dost, tyohaar ki shubhkamnayein", emoji: "🙏", taglineHint: "जैसे: सपरिवार", needsLogo: false },
  { key: "home",         hi: "घर से व्यवसाय",         sub: "Tiffin, boutique, beauty, tuition, kitty",  emoji: "🏠", taglineHint: "जैसे: रीना का किचन", needsLogo: true },
  { key: "community",    hi: "समाज / संगठन / राजनीति", sub: "Samiti, sangathan, party, NGO",           emoji: "🚩", taglineHint: "पद और संगठन का नाम", needsLogo: true },
  { key: "student",      hi: "छात्र / बच्चे",         sub: "School, college — sirf greetings, safe",   emoji: "🎒", taglineHint: "स्कूल / कक्षा", needsLogo: false },
  { key: "professional", hi: "प्रोफ़ेशनल / नौकरी",    sub: "Doctor, CA, engineer, manager, teacher",   emoji: "💼", taglineHint: "पद और कंपनी", needsLogo: false },
];

export const LANGS = [
  { key: "hi", label: "हिंदी" }, { key: "en", label: "English" }, { key: "hinglish", label: "Hinglish" },
  { key: "mr", label: "मराठी" }, { key: "gu", label: "ગુજરાતી" }, { key: "pa", label: "ਪੰਜਾਬੀ" }, { key: "bn", label: "বাংলা" },
  { key: "ta", label: "தமிழ்" }, { key: "te", label: "తెలుగు" }, { key: "kn", label: "ಕನ್ನಡ" }, { key: "ml", label: "മലയാളം" }, { key: "or", label: "ଓଡ଼ିଆ" },
];

export async function authHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = { "content-type": "application/json" };
  try {
    const sb = getBrowserSupabase();
    const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
    if (data.session?.access_token) h.authorization = `Bearer ${data.session.access_token}`;
  } catch { /* ignore */ }
  return h;
}
export async function isLoggedIn(): Promise<boolean> {
  try { const sb = getBrowserSupabase(); const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } }; return !!data.session; } catch { return false; }
}

/* One screen asks for the same things several times over (the shell, the plan bar, the page and a guard each ask for the
 * profiles, the WhatsApp status, the connected accounts…), and the server is far away, so every repeat cost a full second.
 * Identical GETs made at the same time now share one request, and a GET's answer is reused for a few seconds; any write
 * (POST / PATCH / PUT / DELETE) empties that memory, so a screen never shows a stale answer after it saved something. */
type ApiAnswer = { ok: boolean; status: number; data: unknown };
const apiFlying = new Map<string, Promise<ApiAnswer>>();
const apiRecent = new Map<string, { at: number; v: ApiAnswer }>();
const API_FRESH_MS = 4_000;
/** Forget every remembered GET answer (after a change made outside api(), e.g. an upload or a direct fetch). */
export function forgetApi() { apiRecent.clear(); }

export async function api<T>(path: string, init?: RequestInit & { json?: unknown; fresh?: boolean }): Promise<{ ok: boolean; status: number; data: T }> {
  const method = (init?.method ?? "GET").toUpperCase();
  const isGet = method === "GET" && init?.json === undefined && !init?.body;
  if (!isGet) apiRecent.clear();
  if (isGet && !init?.fresh) {
    const kept = apiRecent.get(path);
    if (kept && Date.now() - kept.at < API_FRESH_MS) return kept.v as { ok: boolean; status: number; data: T };
    const flying = apiFlying.get(path);
    if (flying) return flying as Promise<{ ok: boolean; status: number; data: T }>;
  }
  const run = (async (): Promise<ApiAnswer> => {
    const headers = await authHeaders();
    const send = (h: Record<string, string>) => fetch(path, {
      ...init,
      headers: { ...h, ...(init?.headers ?? {}) },
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
      cache: "no-store",
    }).catch((e: unknown) => {
      // The request never reached the server (no network): the shell's "No internet" bar is told (components/poster/offline-bar.tsx),
      // and the failure goes on to the caller exactly as before. A request the caller itself stopped is not a network failure.
      if (typeof window !== "undefined" && !isCallerAbort(e, init?.signal)) { try { window.dispatchEvent(new CustomEvent(OFFLINE_EVENT)); } catch { /* an old browser: no bar */ } }
      throw e;
    });
    const read = async (x: Response) => (await x.json().catch(() => ({}))) as T;
    let r = await send(headers), data = await read(r);
    if (r.status === 401 && headers.authorization && asksForLogin((data as { error?: unknown } | null)?.error)) {
      const key = await newKey(getBrowserSupabase()?.auth, headers.authorization.slice(7));
      if (key) { r = await send({ ...headers, authorization: `Bearer ${key}` }); data = await read(r); }
    }
    const v = { ok: r.ok, status: r.status, data };
    if (isGet && r.ok) apiRecent.set(path, { at: Date.now(), v });
    return v;
  })();
  if (isGet) { apiFlying.set(path, run); run.finally(() => { if (apiFlying.get(path) === run) apiFlying.delete(path); }).catch(() => {}); }
  return run as Promise<{ ok: boolean; status: number; data: T }>;
}

/** kind: "photo" = 600×600 face crop · "logo" = small PNG · "product" = PNG up to 1400 px ·
 *  "wide" = a shop or work photo, JPEG up to 1600 px, never cropped. Null on any failure (also offline). */
/** Where a "test on my WhatsApp" message landed, said plainly: the linked number (its last five digits) and the chat's name.
 *  A message from a number to itself gives no notification and does not jump to the top of the chat list. */
export function sentToMeNote(to: string | undefined, hi: boolean): string {
  const d = String(to ?? "").replace(/\D/g, "");
  const tail = d.length >= 10 ? `${d.slice(-10, -5)} ${d.slice(-5)}` : "";
  return hi
    ? `भेज दिया ✓ — ${tail ? `${tail} वाले WhatsApp में ` : "अपने जुड़े हुए WhatsApp में "}“Message yourself” (You / खुद को message) वाली chat खोलें। इसका notification नहीं आता — search में अपना नाम या “You” लिखें।`
    : `Sent ✓ — open the “Message yourself” (You) chat ${tail ? `in the WhatsApp of ${tail}` : "in your linked WhatsApp"}. It gives no notification — type your own name or “You” in search.`;
}

export async function uploadImage(file: File, kind: "photo" | "logo" | "product" | "wide" | "banner"): Promise<string | null> {
  try {
    const headers = await authHeaders();
    delete headers["content-type"];
    const fd = new FormData(); fd.append("file", file); fd.append("kind", kind);
    const r = await fetch("/api/poster/upload", { method: "POST", headers, body: fd });
    const j = await r.json().catch(() => ({}));
    return r.ok && typeof j.url === "string" ? j.url : null;
  } catch {
    return null;
  }
}

/** A PDF the bot may send (brochure, price list), stored as it is. Null on any failure. */
export async function uploadPdf(file: File): Promise<string | null> {
  try {
    const headers = await authHeaders();
    delete headers["content-type"];
    const fd = new FormData(); fd.append("file", file); fd.append("kind", "doc"); fd.append("name", file.name);
    const r = await fetch("/api/poster/upload", { method: "POST", headers, body: fd });
    const j = await r.json().catch(() => ({}));
    return r.ok && typeof j.url === "string" ? j.url : null;
  } catch { return null; }
}

/** A voice-over the owner made themselves (or somewhere else) — uploaded as-is, never re-encoded here. */
export async function uploadAudio(file: File): Promise<{ url?: string; error?: string }> {
  try {
    const headers = await authHeaders();
    delete headers["content-type"];
    const fd = new FormData(); fd.append("file", file);
    const r = await fetch("/api/poster/upload-audio", { method: "POST", headers, body: fd });
    const j = await r.json().catch(() => ({}));
    return r.ok && typeof j.url === "string" ? { url: j.url } : { error: String(j.error ?? "Upload failed.") };
  } catch {
    return { error: "No internet — please try again." };
  }
}

type CapWin = Window & { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, unknown> } };
function nativePlugins(): Record<string, unknown> | null {
  const c = (window as CapWin).Capacitor; return c?.isNativePlatform?.() ? (c.Plugins ?? {}) : null;
}
async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(blob); });
}
/** In the Android app: write to cache and hand the file to the system share sheet (WhatsApp first).
 *  Errors are logged (not swallowed) so a device connected via chrome://inspect shows the real reason. */
async function nativeShare(blob: Blob, text: string, name: string): Promise<boolean> {
  const P = nativePlugins(); if (!P) return false;
  const FS = P.Filesystem as { writeFile?: (o: { path: string; data: string; directory: string }) => Promise<{ uri: string }> } | undefined;
  const SH = P.Share as { share?: (o: { text?: string; files?: string[]; url?: string; dialogTitle?: string }) => Promise<unknown> } | undefined;
  if (!FS?.writeFile || !SH?.share) { console.warn("[share] Filesystem/Share plugin not available on this build"); return false; }
  try {
    const { uri } = await FS.writeFile({ path: name, data: await blobToBase64(blob), directory: "CACHE" });
    await SH.share({ files: [uri], text, dialogTitle: "Share" });
    return true;
  } catch (e) {
    console.error("[share] native share failed", e);
    return false;
  }
}
/** Share any file (poster image, ad video…) — Android app's native share sheet first
 *  (WhatsApp shows up there directly), Web Share API next, plain download last. */
/** Supabase storage serves a public object as a download when asked: `?download=<name>` sets Content-Disposition.
 *  That is how a 50 MB video reaches the Downloads folder without first being pulled into the page's memory. */
export function downloadUrl(url: string, name: string): string {
  if (!/\/storage\/v1\/object\/public\//.test(url)) return url;
  const u = new URL(url); u.searchParams.set("download", name); return u.toString();
}
const isBigMedia = (mime: string) => /^video\//.test(mime);
/** A file name the owner can recognise in Downloads: the video's own title, never the storage name (owner, 30 Dec 2026:
 *  a download called "explainer-dc489dbe-2a32-…-wide"). Letters of any script and digits are kept, the rest becomes "-". */
export function fileNameFrom(title: string | null | undefined, fallback: string, ext = "mp4"): string {
  const s = String(title ?? "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return `${s || fallback}.${ext}`;
}

export async function shareFile(url: string, text: string, filename: string, mime: string, ready?: Blob | null): Promise<"shared" | "downloaded" | "failed"> {
  // A video is tens of megabytes. Fetching it first, as the images below do, takes longer than the browser
  // allows between the tap and navigator.share() — the share was then refused and the video just opened in a
  // tab. So the card fetches the video in the background as soon as it exists and hands it in here as `ready`:
  // the file itself goes to WhatsApp (status / chat) with its voice and music. Only when it is not downloaded
  // yet is the video shared as its link, at once, while the tap still counts (owner, 29 Sep 2026: a link is not
  // what a status needs).
  if (ready && ready.size > 0) {
    try {
      if (await nativeShare(ready, text, filename).catch(() => false)) return "shared";
      const file = new File([ready], filename, { type: mime });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) { await nav.share({ files: [file], text }); return "shared"; }
    } catch (e) { if ((e as Error)?.name === "AbortError") return "failed"; }
    // no file sharing on this browser (desktop) → save the file instead of sending a link
    try { const a = document.createElement("a"); a.href = URL.createObjectURL(ready); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return "downloaded"; } catch { /* fall through */ }
  }
  if (isBigMedia(mime) && !nativePlugins()) {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    try {
      if (nav.share) { await nav.share({ title: text, text, url }); return "shared"; }
    } catch (e) { if ((e as Error)?.name === "AbortError") return "failed"; }
    try { window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener"); return "shared"; } catch { return "failed"; }
  }
  try {
    const blob = await fetch(url, { cache: "no-store" }).then((r) => r.blob());
    if (await nativeShare(blob, text, filename).catch(() => false)) return "shared";
    const file = new File([blob], filename, { type: mime });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) { await nav.share({ files: [file], text }); return "shared"; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return "downloaded";
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return "failed";
    try { window.open(url, "_blank"); return "downloaded"; } catch { return "failed"; }
  }
}
/** Share the poster image itself (WhatsApp status / chats). Falls back to a download. */
export async function sharePoster(url: string, text: string): Promise<"shared" | "downloaded" | "failed"> {
  return shareFile(url, text, "shubhora.jpg", "image/jpeg");
}
/** Save the poster: Android app → Documents folder (Filesystem plugin); web → download. */
export async function downloadPoster(url: string, name: string): Promise<boolean> {
  // On the web a storage file downloads straight from the bucket (see downloadUrl): the browser shows its own
  // download bar at once, nothing is buffered in the page, and a 50 MB video no longer "does nothing" for a minute.
  if (!nativePlugins() && downloadUrl(url, name) !== url) {
    try {
      const a = document.createElement("a"); a.href = downloadUrl(url, name); a.download = name; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
      return true;
    } catch (e) { console.error("[download] direct link failed, fetching instead", e); }
  }
  try {
    const blob = await fetch(url, { cache: "no-store" }).then((r) => r.blob());
    const P = nativePlugins();
    const FS = P?.Filesystem as { writeFile?: (o: { path: string; data: string; directory: string; recursive?: boolean }) => Promise<{ uri: string }> } | undefined;
    if (FS?.writeFile) { await FS.writeFile({ path: `Shubhora/${name}`, data: await blobToBase64(blob), directory: "DOCUMENTS", recursive: true }); return true; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  } catch (e) { console.error("[download] failed, opening in browser instead", e); try { window.open(url, "_blank"); return true; } catch { return false; } }
}

/** Referral code from ?ref=… — remembered until the first profile is created. */
export function captureRef() {
  try { const r = new URLSearchParams(window.location.search).get("ref"); if (r && /^[A-Z0-9]{4,10}$/i.test(r)) localStorage.setItem("akp-ref", r.toUpperCase()); } catch { /* ignore */ }
}
export function takeRef(): string | null { try { const r = localStorage.getItem("akp-ref"); return r; } catch { return null; } }
export function clearRef() { try { localStorage.removeItem("akp-ref"); } catch { /* ignore */ } }

const DRAFT_KEY = "akp-draft";
export function saveDraft(d: Record<string, unknown>) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* ignore */ } }
export function loadDraft(): Record<string, unknown> | null { try { const r = localStorage.getItem(DRAFT_KEY); return r ? JSON.parse(r) : null; } catch { return null; } }
export function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } }
export function currentProfileId(): string | null { try { return localStorage.getItem("akp-profile"); } catch { return null; } }
export function setCurrentProfileId(id: string) { try { localStorage.setItem("akp-profile", id); } catch { /* ignore */ } }
