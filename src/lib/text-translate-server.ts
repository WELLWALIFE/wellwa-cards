// A shop's fixed texts in a customer's language, translated once (29 Dec 2026; table text_translations, migration 0150).
// For the owner's own words a customer meets outside the website: the terms on a bill, the owner's own follow-up steps, a tagline in a
// confirmation. (The website's words go through card_translations, src/app/api/translate/[username]/route.ts.)
//
//   translateFixed(ownerId, "ta", { "bill.terms": "No return after 7 days" }) → { "bill.terms": "7 நாட்களுக்குப் பிறகு…" }
//
// Three looks: process memory, then the table (hash of the source must match: a changed text is translated again, an unchanged one
// never), then ONE AI call for whatever is left, which is then written to the table. Anything that fails leaves the source text in
// place: a bill or a message always goes out, in the owner's words at worst. Without the table (migration not run) it translates
// without a cache and says so once in the log. Tests: src/lib/text-translate-server.test.mjs (the database and the AI are stand-ins).
import { createHash } from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { geminiComplete } from "@/lib/gemini";
import { detectLang, isLangCode, langInfo, langInstruction, type LangCode } from "@/lib/langs";

/** The source text's fingerprint as the table keeps it. */
export const hashOf = (s: string) => createHash("sha1").update(String(s)).digest("hex").slice(0, 16);

const memo = new Map<string, string>();
const MEMO_MAX = 5000;
let tableMissingUntil = 0;
const KEY_RE = /^[a-z][a-z0-9._-]{0,60}$/i;

/** Tests only. */
export function _resetTranslateCache() { memo.clear(); tableMissingUntil = 0; }

type Row = { key: string; text: string; hash: string };

/**
 * The texts in `lang`, by the same keys. A text already in that language, an empty one, or one with a bad key comes back as it is.
 * `lang` that is not one of ours = everything as it is.
 */
export async function translateFixed(ownerId: string, lang: string, texts: Record<string, string>, opts: { tag?: string } = {}): Promise<Record<string, string>> {
  const out: Record<string, string> = { ...texts };
  if (!isLangCode(lang) || !/^[0-9a-f-]{36}$/i.test(ownerId)) return out;
  const target: LangCode = lang;
  const todo = new Map<string, { text: string; hash: string }>();
  for (const [key, raw] of Object.entries(texts)) {
    const text = String(raw ?? "").trim();
    if (!text || !KEY_RE.test(key) || detectLang(text) === target) continue;
    const hash = hashOf(text);
    const hit = memo.get(`${ownerId}|${key}|${target}|${hash}`);
    if (hit) out[key] = hit; else todo.set(key, { text, hash });
  }
  if (!todo.size) return out;

  const remember = (key: string, hash: string, text: string) => { if (memo.size >= MEMO_MAX) memo.clear(); memo.set(`${ownerId}|${key}|${target}|${hash}`, text); out[key] = text; };
  const tableOk = Date.now() >= tableMissingUntil;

  // 2. The table.
  if (tableOk) {
    const keys = [...todo.keys()].map((k) => `"${k}"`).join(",");
    const r = await restAsService<Row[]>(`text_translations?owner_id=eq.${ownerId}&lang=eq.${target}&key=in.(${encodeURIComponent(keys)})&select=key,text,hash`).catch(() => null);
    if (!r || !r.ok) {
      if (r && (r.status === 404 || /PGRST205|does not exist|text_translations/.test(r.text))) {
        if (!tableMissingUntil) console.warn("[translate] text_translations is not there (migration 0150): translating without a cache");
        tableMissingUntil = Date.now() + 10 * 60_000;
      }
    } else {
      for (const row of Array.isArray(r.data) ? r.data : []) {
        const want = todo.get(row.key);
        if (want && row.hash === want.hash && typeof row.text === "string" && row.text.trim()) { remember(row.key, want.hash, row.text); todo.delete(row.key); }
      }
    }
  }
  if (!todo.size) return out;

  // 3. One AI call for the rest.
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return out;
  try {
    const input = Object.fromEntries([...todo].map(([k, v]) => [k, v.text]));
    const { text, blocked } = await geminiComplete({
      apiKey, json: true, temperature: 0.2, maxOutputTokens: 4000, tag: opts.tag ?? "text-translate",
      contents: [{ role: "user", parts: [{ text: `Translate each value of this JSON object into ${langInfo(target).ai}. ${langInstruction(target)}
Return ONLY a JSON object with the SAME keys; each value is that text's translation. Keep placeholders like {name}, {business}, {site}, {shop} exactly as they are. Keep line breaks. A value already in the target language comes back unchanged.

${JSON.stringify(input)}` }] }],
    });
    if (blocked || !text) return out;
    const start = text.indexOf("{"), end = text.lastIndexOf("}");
    const got = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const rows: (Row & { owner_id: string; lang: string; updated_at: string })[] = [];
    for (const [key, want] of todo) {
      const v = got[key];
      if (typeof v !== "string" || !v.trim()) continue;
      remember(key, want.hash, v.trim());
      rows.push({ owner_id: ownerId, key, lang: target, text: v.trim(), hash: want.hash, updated_at: new Date().toISOString() });
    }
    if (rows.length && Date.now() >= tableMissingUntil) {
      await restAsService("text_translations?on_conflict=owner_id,key,lang", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) }).catch(() => null);
    }
  } catch (e) {
    console.warn("[translate]", e instanceof Error ? e.message : e);
  }
  return out;
}

/** One text. */
export async function translateOne(ownerId: string, lang: string, key: string, text: string, opts: { tag?: string } = {}): Promise<string> {
  return (await translateFixed(ownerId, lang, { [key]: text }, opts))[key] ?? text;
}
