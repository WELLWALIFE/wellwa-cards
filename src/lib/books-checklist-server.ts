import "server-only";
// The answers to the CA's questions for the shop (lib/books-checklist.ts): one row a question a year (ms_book_checks, migration 0155),
// written by the owner or the CA, each line saying who. Read and written through the service key after the route checked the workspace,
// like the rest of the books. Before the migration has run: null = "not ready", and the page says so instead of failing.
import { restAsService } from "@/lib/poster-server";
import { cleanChoice, cleanWords, type Answers, type CheckAnswer } from "@/lib/books-checklist";
import { leaveTrace, type By } from "@/lib/books-server";

type Row = { key: string; a: string; text: string; by_name: string; ca: boolean; updated_at: string };
const notReady = (text: string) => /relation|does not exist|schema cache/i.test(text);

/** The answers of a year; {} when none yet; null when the table is not there or the database did not answer. */
export async function checksOf(o: string, y: number): Promise<Answers | null | "off"> {
  const r = await restAsService<Row[]>(`ms_book_checks?owner_id=eq.${o}&fy=eq.${y}&select=key,a,text,by_name,ca,updated_at&limit=200`);
  if (!r.ok) return notReady(r.text) ? "off" : null;
  const out: Answers = {};
  for (const x of r.data ?? []) out[x.key] = { a: cleanChoice(x.a), text: x.text, by: x.by_name, ca: x.ca, at: x.updated_at } satisfies CheckAnswer;
  return out;
}

/** One answer, written over the one before (the history keeps who changed what). false = it could not be saved. */
export async function answerCheck(o: string, by: By, y: number, key: string, a: unknown, text: unknown): Promise<boolean> {
  const row = { owner_id: o, fy: y, key, a: cleanChoice(a), text: cleanWords(text), by_id: by.id, by_name: by.name, ca: by.ca, updated_at: new Date().toISOString() };
  const r = await restAsService("ms_book_checks?on_conflict=owner_id,fy,key", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) });
  if (!r.ok) return false;
  await leaveTrace(o, by, "checklist", { note: key, data: { y, a: row.a, words: !!row.text } });
  return true;
}
