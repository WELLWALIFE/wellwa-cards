// A screen crashed in someone's browser (app/error.tsx, app/global-error.tsx, app/poster/error.tsx): the fault is written to the
// server log, so we can see it. No login (a crash can happen before one), a few per visitor, the body cut to 2000 characters, and
// nothing of it is ever sent back.
//   POST { message, digest, path } → { ok: true }
import { clientIp, rateLimited, sameOrigin } from "@/lib/api-security";
import { oneLine, readFault } from "@/lib/client-error";

const MAX_CHARS = 2000;
const MAX_BYTES = 8000;   // 2000 Hindi letters are up to 6000 bytes

/** The start of the body, never more than MAX_BYTES held in memory however much is sent. */
async function readCapped(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = []; let n = 0;
  try {
    while (n < MAX_BYTES) { const { done, value } = await reader.read(); if (done || !value) break; parts.push(value); n += value.byteLength; }
    if (n >= MAX_BYTES) await reader.cancel().catch(() => undefined);
  } catch { /* a broken upload: keep what came */ }
  const all = new Uint8Array(Math.min(n, MAX_BYTES)); let at = 0;
  for (const p of parts) { if (at >= all.length) break; const piece = p.subarray(0, all.length - at); all.set(piece, at); at += piece.byteLength; }
  return new TextDecoder().decode(all).slice(0, MAX_CHARS);
}

export async function POST(request: Request) {
  const done = () => Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  if (!sameOrigin(request)) return Response.json({ ok: false }, { status: 403 });
  if (rateLimited(`client-error:${clientIp(request).slice(0, 60)}`, 10, 10 * 60_000)) return Response.json({ ok: false }, { status: 429 });
  const fault = readFault(await readCapped(request));
  if (!fault) return done();
  console.error("[client-error]", fault.path || "-", "|", fault.message || "-", fault.digest ? `| digest ${fault.digest}` : "", "| ua", oneLine(request.headers.get("user-agent"), 120) || "-");
  return done();
}
