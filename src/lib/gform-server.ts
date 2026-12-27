import "server-only";
// Google Forms and Sheets made for the owner, in the owner's own Drive (rules: gform-calc.ts). The permission asked for is drive.file:
// the app sees only the files it made itself, never the rest of the Drive. The login and the forms are kept in google_work, kind
// 'files' (0139): data = { draft, forms }. Answers become customers in the CRM the way every lead from outside does
// (crm_inbound_lead) and the owner is told; the person who filled the form gets nothing from here.
import { geminiComplete } from "@/lib/gemini";
import { pickModel } from "@/lib/ai-usage";
import { restAsService } from "@/lib/poster-server";
import { alertNewLead, leadPhone } from "@/lib/lead-in";
import { gcall, patchWork, workRow, workToken, type WorkRow } from "@/lib/google-work";
import { cleanForm, formRequests, MAX_FORMS, movedOn, questionIds, readAnswers, sheetHead, sheetRow, type Answer, type FormDraft, type MadeForm } from "@/lib/gform-calc";

export const FILES_SCOPE = "https://www.googleapis.com/auth/drive.file";
const FORMS = "https://forms.googleapis.com/v1/forms", SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
/** `wait` = rows the Sheet did not take yet: written with the next answers. */
type Kept = MadeForm & { wait?: string[][]; note?: string };
type Data = { draft?: FormDraft | null; forms?: Kept[] };
const dataOf = (r: WorkRow | null): Data => (r?.data ?? {}) as Data;

/** One change at a time per account: the screen and the 15-minute run write the same row. */
const lines = new Map<string, Promise<unknown>>();
function inLine<T>(ownerId: string, job: () => Promise<T>): Promise<T> {
  const run = (lines.get(ownerId) ?? Promise.resolve()).then(job, job), kept = run.then(() => undefined, () => undefined);
  lines.set(ownerId, kept);
  void kept.then(() => { if (lines.get(ownerId) === kept) lines.delete(ownerId); });
  return run;
}
async function change(ownerId: string, f: (d: Data) => Data): Promise<boolean> {
  const row = await workRow(ownerId, "files");
  if (row === "none") return false;
  const data = f(dataOf(row));
  const r = row ? await patchWork(ownerId, "files", { data }) : await restAsService("google_work", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, kind: "files", data }) });
  return r.ok;
}
const putForm = (ownerId: string, form: Kept) => change(ownerId, (d) => ({ ...d, forms: [form, ...(d.forms ?? []).filter((x) => x.id !== form.id)].sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_FORMS) }));

export type FormsState = { ready: boolean; login: "none" | "ok" | "reconnect"; draft: FormDraft | null; forms: (Omit<MadeForm, "q" | "ids" | "last"> & { phone: boolean; note: string })[] };
export async function formsState(ownerId: string): Promise<FormsState> {
  const row = await workRow(ownerId, "files");
  if (row === "none") return { ready: false, login: "none", draft: null, forms: [] };
  const d = dataOf(row);
  return { ready: true, login: !row?.refresh_token ? "none" : row.status, draft: cleanForm(d.draft), forms: (d.forms ?? []).map((f) => ({ id: f.id, title: f.title, link: f.link, edit: f.edit, at: f.at, count: f.count, sheet: f.sheet, on: f.on, phone: f.q.some((q) => q.role === "phone"), note: f.note ?? "" })) };
}
export const keepDraft = (ownerId: string, draft: FormDraft | null) => inLine(ownerId, () => change(ownerId, (d) => ({ ...d, draft })));

/* ---------------- the questions, written by the AI ---------------- */
export const draftSystem = `You write the questions of a Google Form for a small business in India, from what the owner asks for.
Return ONE JSON object: {"title":"...","about":"...","questions":[{"title":"...","kind":"short|long|one|many|date","options":["..."],"required":true,"role":"name|phone|city|"}]}.
- "title": under 60 characters. "about": one or two short lines for the person who fills it in.
- 4 to 8 questions, only what is needed. The first two are the person's name (role "name") and mobile number (role "phone", required), unless the owner wants an unnamed form.
- "one" = pick one, "many" = tick several: 2 to 8 options taken from what the owner said or from the business's own items; never a made-up price.
- Never ask for Aadhaar, PAN, bank or card details, a password or an OTP.
- Language: the one the owner speaks, unless they name another. Hindi in Devanagari, common English words as people write them.`;
export async function draftForm(ownerId: string, words: string, biz: { name: string; trade: string; city: string; prices: string }): Promise<FormDraft | null> {
  const text = [`BUSINESS: ${[biz.name, biz.trade, biz.city].filter(Boolean).join(", ") || "-"}`, ...(biz.prices ? [`ITS ITEMS: ${biz.prices.slice(0, 1200)}`] : []), `THE OWNER ASKS: "${words.slice(0, 600)}"`].join("\n");
  const mind = await pickModel(ownerId, "deep");
  const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", system: draftSystem, contents: [{ role: "user", parts: [{ text }] }], json: true, temperature: 0.3, tag: "gform", model: mind.model, think: "low", owner: ownerId }).catch(() => null);
  if (!r || r.blocked || !r.text) return null;
  const t = r.text.replace(/^```(?:json)?|```$/g, "").trim();
  try { return cleanForm(JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1))); } catch { return null; }
}

/* ---------------- at Google ---------------- */
async function login(ownerId: string): Promise<{ row: WorkRow; token: string }> {
  const row = await workRow(ownerId, "files");
  if (!row || row === "none" || !row.refresh_token) throw new Error("reconnect");
  return { row, token: await workToken(row) };
}
/** The form in the owner's Drive, open for answers. It is kept here as soon as Google has made it: a step after that which fails
 *  must not leave a form nobody knows of. */
export const makeForm = (ownerId: string, d: FormDraft): Promise<MadeForm> => inLine(ownerId, async () => {
  const { row, token } = await login(ownerId);
  if ((dataOf(row).forms ?? []).length >= MAX_FORMS) throw new Error("quota: too many forms kept");
  const made = await gcall<{ formId: string; responderUri?: string }>(FORMS, token, "POST", { info: { title: d.title, documentTitle: d.title } });
  const form: Kept = { id: made.formId, title: d.title, link: made.responderUri ?? `https://docs.google.com/forms/d/${made.formId}/viewform`, edit: `https://docs.google.com/forms/d/${made.formId}/edit`, at: new Date().toISOString(), q: [], last: "", ids: [], count: 0, sheet: "", on: true };
  await putForm(ownerId, form);
  const r = await gcall<{ replies?: unknown[] }>(`${FORMS}/${form.id}:batchUpdate`, token, "POST", { requests: formRequests(d) });
  form.q = questionIds(d, r.replies);
  await putForm(ownerId, form);
  // A form made by an app starts unpublished; without this its link says "not accepting answers".
  await gcall(`${FORMS}/${form.id}:setPublishSettings`, token, "POST", { publishSettings: { publishState: { isPublished: true, isAcceptingResponses: true } }, updateMask: "publishState" });
  await change(ownerId, (x) => ({ ...x, draft: null }));
  return form;
});
/** A Sheet of its own for a form: the heading now, every answer as it comes (and those that came before). */
export const makeSheet = (ownerId: string, id: string, hi: boolean): Promise<string> => inLine(ownerId, async () => {
  const { row, token } = await login(ownerId), f = (dataOf(row).forms ?? []).find((x) => x.id === id);
  if (!f) throw new Error("NOT_FOUND");
  if (f.sheet) return f.sheet;
  const s = await gcall<{ spreadsheetId: string; spreadsheetUrl: string }>(SHEETS, token, "POST", { properties: { title: f.title } });
  const before = readAnswers({ ...f, ids: [] }, await answersOf(f.id, "", token));
  const next: Kept = { ...f, sheet: s.spreadsheetUrl, wait: [sheetHead(f, hi), ...before.map(sheetRow)] };
  await putForm(ownerId, next);
  await putForm(ownerId, await flushSheet(next, token));
  return s.spreadsheetUrl;
});
const sheetId = (url: string) => /\/d\/([\w-]+)/.exec(url)?.[1] ?? "";
async function flushSheet(f: Kept, token: string): Promise<Kept> {
  const id = sheetId(f.sheet);
  if (!id || !f.wait?.length) return f;
  try {
    // RAW: what a stranger typed into the form is text, never a formula.
    await gcall(`${SHEETS}/${id}/values/A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, token, "POST", { values: f.wait });
    return { ...f, wait: [] };
  } catch (e) { console.error("[gform] sheet", (e as Error)?.message); return { ...f, wait: f.wait.slice(-500) }; }
}
async function answersOf(id: string, since: string, token: string): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let page = "", i = 0; i < 5; i++) {
    const q = new URLSearchParams({ pageSize: "500", ...(since ? { filter: `timestamp >= ${since}` } : {}), ...(page ? { pageToken: page } : {}) });
    const r = await gcall<{ responses?: unknown[]; nextPageToken?: string }>(`${FORMS}/${id}/responses?${q}`, token);
    out.push(...(r.responses ?? [])); page = r.nextPageToken ?? "";
    if (!page) break;
  }
  return out;
}

/* ---------------- the answers ---------------- */
async function inboundToken(ownerId: string): Promise<string> {
  const q = "&select=inbound_token&limit=1", r = await restAsService<{ inbound_token: string }[]>(`crm_integrations?owner_id=eq.${ownerId}${q}`);
  if (Array.isArray(r.data) && r.data[0]) return r.data[0].inbound_token;
  const c = await restAsService<{ inbound_token: string }[]>("crm_integrations?select=inbound_token", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: ownerId }) });
  return Array.isArray(c.data) ? c.data[0]?.inbound_token ?? "" : "";
}
async function toCrm(ownerId: string, token: string, f: Kept, a: Answer, tell: boolean): Promise<boolean> {
  const phone = leadPhone(a.phone);
  if (!phone) return true;                                   // no number: it stays in the form and the Sheet, there is no one to call
  const message = [f.title, a.message].filter(Boolean).join("\n").slice(0, 500);
  const r = await restAsService<string>("rpc/crm_inbound_lead", { method: "POST", body: JSON.stringify({ p_token: token, p_name: a.name || phone, p_phone: phone, p_message: message, p_source: "google form", p_city: a.city, p_tags: ["google form"] }) }).catch(() => null);
  if (!r?.ok) return false;
  if (tell) await alertNewLead(ownerId, { name: a.name, phone, message: a.message || f.title, source: "Google Form" }).catch(() => undefined);
  return true;
}
/** The new answers of an account's forms. An answer counts as taken in only after it is in the CRM; at the first one that could not
 *  be saved the form stops there, and the next run begins with that one. */
export const pullForms = (ownerId: string): Promise<{ added: number; failed: number }> => inLine(ownerId, async () => {
  const out = { added: 0, failed: 0 }, { row, token } = await login(ownerId);
  for (const f of (dataOf(row).forms ?? []).filter((x) => x.on && x.q.length)) {
    try {
      const fresh = readAnswers(f, await answersOf(f.id, f.last, token)), done: Answer[] = [];
      if (!fresh.length && !f.wait?.length) { if (f.note) await putForm(ownerId, { ...f, note: "" }); continue; }
      const crm = fresh.some((a) => leadPhone(a.phone)) ? await inboundToken(ownerId) : "-";
      for (const a of fresh) { if (!crm || !(await toCrm(ownerId, crm, f, a, done.length < 5))) { out.failed += 1; break; } done.push(a); }
      const next = { ...movedOn(f, done), note: "", wait: f.sheet ? [...(f.wait ?? []), ...done.map(sheetRow)] : [] } as Kept;
      await putForm(ownerId, next);                          // before the Sheet: a Sheet that hangs must not bring the same lead twice
      if (next.wait?.length) await putForm(ownerId, await flushSheet(next, token));
      out.added += done.length;
    } catch (e) { out.failed += 1; const note = (e as Error)?.message ?? ""; console.error("[gform]", note); await putForm(ownerId, { ...f, note: note.slice(0, 200) }).catch(() => false); }
  }
  return out;
});
export const setForm = (ownerId: string, id: string, on: boolean) => inLine(ownerId, () => change(ownerId, (d) => ({ ...d, forms: (d.forms ?? []).map((f) => (f.id === id ? { ...f, on } : f)) })));
/** Out of this list only: the form and its answers stay in the owner's Drive. */
export const forgetForm = (ownerId: string, id: string) => inLine(ownerId, () => change(ownerId, (d) => ({ ...d, forms: (d.forms ?? []).filter((f) => f.id !== id) })));

/** Every account with a form, from the 15-minute lead run. */
export async function pullAllForms(): Promise<{ owners: number; added: number; failed: number }> {
  const out = { owners: 0, added: 0, failed: 0 };
  const r = await restAsService<{ owner_id: string }[]>("google_work?kind=eq.files&status=eq.ok&refresh_token=neq.&select=owner_id&limit=2000").catch(() => null);
  for (const x of Array.isArray(r?.data) ? r.data : []) {
    const got = await pullForms(x.owner_id).catch(() => ({ added: 0, failed: 1 }));
    out.owners += 1; out.added += got.added; out.failed += got.failed;
  }
  return out;
}
