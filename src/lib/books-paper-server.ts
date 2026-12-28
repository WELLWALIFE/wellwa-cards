import "server-only";
// The photo or PDF of a paper on an entry of the books: the supplier's bill on a purchase, the receipt on an expense (docs/ca-books.md).
// The file lies in the private store biz-docs under <owner>/books/ and is opened only by a link that works for five minutes; which entry
// it belongs to is kept in ms_book_files (migration 0144). A photo is made smaller first, so that a year of them stays easy to send.
import sharp from "sharp";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { fyEnd, fyStart } from "@/lib/books-assets";
import { allRows, enc, isOff, list, type By } from "@/lib/books-server";
import { isUuid } from "@/lib/jewellery-server";
import { PAPER_TYPES } from "@/lib/paper-read";
import { restAsService } from "@/lib/poster-server";

export type BookFile = { id: string; entry: string; day: string | null; title: string; name: string; path: string; mime: string; size: number; by_name: string; ca: boolean; created_at: string };
export const B_COLS = "id,entry,day,title,name,path,mime,size,by_name,ca,created_at";
export const MOST_FILES = 12;
const store = (path: string) => `${SUPA_URL}/storage/v1/object/biz-docs/${path}`;
/** Only a path of this owner is ever opened, whatever a row says. */
export const mine = (path: unknown, o: string): path is string => typeof path === "string" && path.startsWith(`${o}/`) && !path.includes("..");

/** Files of one entry, or of all entries of a kind ("purchase", "expense"), the newest first. "off" = migration 0144 is not run yet. */
export async function filesOf(o: string, of: { entry: string } | { kind: string }): Promise<BookFile[] | "off" | null> {
  const r = await restAsService<BookFile[]>(`ms_book_files?owner_id=eq.${o}&${"entry" in of ? `entry=eq.${enc(of.entry)}` : `entry=like.${enc(`${of.kind}:*`)}`}&select=${B_COLS}&order=created_at.desc&limit=1000`);
  return r.ok ? list(r) : isOff(r) ? "off" : null;
}
export const fileById = async (o: string, id: unknown): Promise<BookFile | null> => (isUuid(id) ? list(await restAsService<BookFile[]>(`ms_book_files?id=eq.${id}&owner_id=eq.${o}&select=${B_COLS}&limit=1`))[0] ?? null : null);

/** A photo as a JPEG of at most 2000 points on its long side; a PDF as it is. null = it is neither. */
async function smaller(buf: Buffer, mime: string): Promise<{ data: Buffer; mime: string } | null> {
  if (mime === "application/pdf") return buf.subarray(0, 5).toString("latin1") === "%PDF-" ? { data: buf, mime } : null;
  try { const data = await sharp(buf, { failOn: "none", limitInputPixels: 80_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer(); return { data, mime: "image/jpeg" }; } catch { return null; }
}
export async function keepFile(o: string, by: By, x: { entry: string; day: string | null; title: string }, file: { name: string; mime: string; data: Buffer }): Promise<BookFile | "unread" | null> {
  const small = await smaller(file.data, file.mime); if (!small) return "unread";
  const ext = PAPER_TYPES[small.mime], path = `${o}/books/${crypto.randomUUID()}.${ext}`, name = `${file.name.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[^\p{L}\p{M}\p{N}.\- ()]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 70) || "paper"}.${ext}`;
  const up = await fetch(store(path), { method: "POST", headers: { ...serviceHeaders(), "Content-Type": small.mime }, body: new Uint8Array(small.data) }).catch(() => null); if (!up?.ok) { console.error("[books] file", up?.status, (await up?.text().catch(() => ""))?.slice(0, 200)); return null; }
  const r = await restAsService<BookFile[]>(`ms_book_files?select=${B_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: o, entry: x.entry, day: x.day, title: x.title.slice(0, 200), name, path, mime: small.mime, size: small.data.length, by_id: by.id, by_name: by.name, ca: by.ca }) }), row = list(r)[0];
  if (!row) await dropPath(path); return row ?? null;
}
const dropPath = (path: string) => fetch(store(path), { method: "DELETE", headers: serviceHeaders() }).catch(() => null);
export async function dropFileOf(o: string, f: BookFile): Promise<boolean> {
  if (!(await restAsService(`ms_book_files?id=eq.${f.id}&owner_id=eq.${o}`, { method: "DELETE", headers: { Prefer: "return=minimal" } })).ok) return false; if (mine(f.path, o)) await dropPath(f.path); return true;
}
/** A link to look at it that works for five minutes. */
export async function linkTo(o: string, path: string): Promise<string | null> {
  if (!mine(path, o)) return null; const r = await fetch(`${SUPA_URL}/storage/v1/object/sign/biz-docs/${path}`, { method: "POST", headers: serviceHeaders(), body: JSON.stringify({ expiresIn: 300 }) }).catch(() => null), j = (await r?.json().catch(() => null)) as { signedURL?: string } | null;
  return r?.ok && j?.signedURL ? `${SUPA_URL}/storage/v1${j.signedURL}` : null;
}
/** The file itself, for the year's pack. */
export async function readFile(o: string, path: string): Promise<Buffer | null> {
  if (!mine(path, o)) return null; const r = await fetch(store(path), { headers: serviceHeaders() }).catch(() => null); return r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
}

/* ---------------- what a year has ---------------- */

export type DocRow = { id: string; title: string; day: string | null; data: Record<string, unknown> };
/** Papers on the entries of a year. */
export const yearFiles = (o: string, y: number) => allRows<BookFile>(`ms_book_files?owner_id=eq.${o}&day=gte.${fyStart(y)}&day=lte.${fyEnd(y)}&select=${B_COLS}&order=day,created_at,id`, 20);
/** Papers of the Documents register that have a file: licences and certificates belong to no single year. */
export const registerFiles = async (o: string) => { const r = await allRows<DocRow>(`biz_records?owner_id=eq.${o}&kind=eq.doc&data->>file=not.is.null&select=id,title,day,data&order=title,id`, 5); return r && r.filter((d) => mine(d.data?.file, o)); };
export async function packCounts(o: string, y: number): Promise<{ photos: number; size: number; docs: number } | null> {
  const [f, d] = await Promise.all([yearFiles(o, y), registerFiles(o)]); return f && d ? { photos: f.length, size: f.reduce((a, x) => a + x.size, 0), docs: d.length } : null;
}
