// A paper kept in the Documents register as a file: the photo or PDF goes into a PRIVATE store (bucket biz-docs, migration 0130), never
// the public one, and is opened only through a link made for the signed-in owner that works for five minutes.
//   POST multipart { file, id? } → { record, read }   no id: the AI reads the paper (what it is, its number, valid until, whose it is)
//                                                      and a document is written with what it read, for the owner to check;
//                                                      id: the file is attached to that document (an older file of it is removed)
//   GET ?id=                     → { url }             the five-minute link
//   DELETE ?id=                  → { record }          the file is removed; the document stays
// The record keeps the file's path and name only (data.file, data.fileName). Needs a running plan, as the register does.
import { NextResponse } from "next/server";
import sharp from "sharp";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { shopOpen } from "@/lib/mobile-server";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { type BizRecord } from "@/lib/biz";
import { PAPER_MAX, PAPER_PROMPT, PAPER_TYPES, paperRead } from "@/lib/paper-read";

export const maxDuration = 120;
const COLS = "id,owner_id,kind,parent_id,title,person,phone,amount_paise,day,status,data,created_at,updated_at";
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const bad = (error: string, status = 400, code?: string) => NextResponse.json({ error, ...(code ? { code } : {}) }, { status });
const store = (path: string) => `${SUPA_URL}/storage/v1/object/biz-docs/${path}`;
const mine = (path: unknown, ownerId: string): path is string => typeof path === "string" && path.startsWith(`${ownerId}/`) && !path.includes("..");
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

async function gate(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return { res: bad("Please log in.", 401) };
  if (!(await shopOpen(me.id))) return { res: bad("These tools work with a running plan (Standard or Premium). See More → Plan.", 403, "plan_needed") };
  return { me };
}
const docOf = async (ownerId: string, id: string) => (await restAsService<BizRecord[]>(`biz_records?id=eq.${id}&owner_id=eq.${ownerId}&kind=eq.doc&select=${COLS}&limit=1`)).data?.[0] ?? null;
const dropFile = (path: string) => fetch(store(path), { method: "DELETE", headers: serviceHeaders() }).catch(() => null);

/** What the AI reads off the paper. null when it could not (the owner then fills the record in by hand). */
async function readPaper(buf: Buffer, mime: string): Promise<unknown> {
  try {
    const part = mime === "application/pdf" ? { mimeType: mime, data: buf.toString("base64") }
      : { mimeType: "image/jpeg", data: (await sharp(buf, { failOn: "none" }).rotate().resize({ width: 1800, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()).toString("base64") };
    const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", tag: "paper-read", maxOutputTokens: 400, temperature: 0, json: true, system: PAPER_PROMPT, contents: [{ role: "user", parts: [{ inlineData: part }, { text: "Read this paper. Answer ONLY the JSON object." }] }] });
    if (r.blocked || !r.text) return null;
    const text = r.text.replace(/^```(?:json)?|```$/g, "").trim();
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch { return null; }
}

export async function POST(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const o = g.me.id;
  if (rateLimited(`paper:${o}`, 40, 60 * 60_000)) return bad("Too many papers in an hour. Try again in a little while.", 429);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file"), id = String(form?.get("id") ?? "");
  if (!(file instanceof File) || !file.size) return bad("Choose a photo or a PDF.");
  if (file.size > PAPER_MAX) return bad("That file is too big: send one under 8 MB.", 413);
  const ext = PAPER_TYPES[file.type];
  if (!ext) return bad("Send a photo (JPG, PNG) or a PDF.", 415);
  const old = id ? (isId(id) ? await docOf(o, id) : null) : null;
  if (id && !old) return bad("Not found.", 404);
  const buf = Buffer.from(await file.arrayBuffer()), path = `${o}/${crypto.randomUUID()}.${ext}`, fileName = file.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 80) || `paper.${ext}`;
  const up = await fetch(store(path), { method: "POST", headers: { ...serviceHeaders(), "content-type": file.type }, body: new Uint8Array(buf) }).catch(() => null);
  if (!up?.ok) return bad((await up?.text().catch(() => "") ?? "").includes("Bucket not found") ? "This part is not set up yet (database step 0130 pending)." : "The file could not be kept. Try again.", 502);
  const stamp = new Date().toISOString();
  if (old) {
    const r = await restAsService<BizRecord[]>(`biz_records?id=eq.${old.id}&owner_id=eq.${o}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ data: { ...old.data, file: path, fileName }, updated_at: stamp }) });
    if (!r.ok || !r.data?.[0]) { await dropFile(path); return bad("Could not save. Please try again.", 500); }
    if (mine(old.data?.file, o)) await dropFile(old.data.file);
    return NextResponse.json({ record: r.data[0], read: false });
  }
  const got = paperRead(await readPaper(buf, file.type), fileName, today());
  const row = { owner_id: o, kind: "doc", parent_id: null, title: got.rec.title, person: "", phone: "", amount_paise: 0, day: got.rec.day || null, status: got.status,
    data: { ...(got.rec.tag ? { tag: got.rec.tag } : {}), ...(got.rec.number ? { number: got.rec.number } : {}), ...(got.rec.owner ? { owner: got.rec.owner } : {}), file: path, fileName } };
  const r = await restAsService<BizRecord[]>(`biz_records?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
  if (!r.ok || !r.data?.[0]) { await dropFile(path); return bad("Could not save. Please try again.", 500); }
  return NextResponse.json({ record: r.data[0], read: got.read });
}

export async function GET(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const id = new URL(request.url).searchParams.get("id");
  const rec = isId(id) ? await docOf(g.me.id, id) : null;
  if (!rec || !mine(rec.data?.file, g.me.id)) return bad("No file is kept with this document.", 404);
  const r = await fetch(`${SUPA_URL}/storage/v1/object/sign/biz-docs/${rec.data.file}`, { method: "POST", headers: { ...serviceHeaders(), "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 300 }) }).catch(() => null);
  const j = (await r?.json().catch(() => ({}))) as { signedURL?: string } | undefined;
  if (!r?.ok || !j?.signedURL) return bad("Could not open the file.", 502);
  return NextResponse.json({ url: `${SUPA_URL}/storage/v1${j.signedURL}` }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const id = new URL(request.url).searchParams.get("id");
  const rec = isId(id) ? await docOf(g.me.id, id) : null;
  if (!rec) return bad("Not found.", 404);
  const { file, fileName: _n, ...rest } = rec.data as Record<string, string | number>; void _n;
  const r = await restAsService<BizRecord[]>(`biz_records?id=eq.${rec.id}&owner_id=eq.${g.me.id}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ data: rest, updated_at: new Date().toISOString() }) });
  if (!r.ok || !r.data?.[0]) return bad("Could not save. Please try again.", 500);
  if (mine(file, g.me.id)) await dropFile(file);
  return NextResponse.json({ record: r.data[0] });
}
