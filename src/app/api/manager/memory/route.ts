// What the AI Manager remembers about the owner (src/lib/partner-talk.ts, table mgr_memory of migration 0136). Bearer, the signed-in
// OWNER's own notes only: a staff login never sees or deletes them.
//   GET               → { missing: true } before migration 0136 · else { notes: [{ id, text, created_at }] } (oldest first)
//   DELETE ?id=<id>   → forgets that one note
//   DELETE ?all=1     → forgets everything, the kept conversation too (src/lib/mgr-talk.ts)
//   Every DELETE answers with the notes that are left.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { forgetMemory, memoryOf } from "@/lib/partner-talk";
import { forgetTalk } from "@/lib/mgr-talk";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

async function state(ownerId: string) {
  const notes = await memoryOf(ownerId);
  return notes ? { missing: false as const, notes: notes.map((n) => ({ id: n.id, text: n.text, created_at: n.created_at ?? null })) } : { missing: true as const, notes: [] };
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me || me.staff) return bad("Please log in.", 401);
  return NextResponse.json(await state(me.id));
}

export async function DELETE(request: Request) {
  const me = await userFromRequest(request);
  if (!me || me.staff) return bad("Please log in.", 401);
  if (rateLimited(`mgr-memory:${me.id}`, 60, 10 * 60_000)) return bad("Too many at once. Try again in a few minutes.", 429);
  const q = new URL(request.url).searchParams, id = q.get("id");
  if (!id && q.get("all") !== "1") return bad("Say which one.");
  if (id && !isId(id)) return bad("Not found.", 404);
  if (!(await forgetMemory(me.id, id ?? undefined)) || (!id && !(await forgetTalk(me.id)))) return bad("Could not forget it just now. Try again.", 502);
  return NextResponse.json({ ok: true, ...(await state(me.id)) });
}
