// Google Forms made from the app (owner, 27 Dec 2026: "गूगल फॉर्म कनेक्ट नहीं करना आता तो कर दे"): the AI writes the questions, the owner
// changes them, Google makes the form in the owner's own Drive, and every answer comes into the CRM by itself. Only rules here, no
// network (gform-server.ts calls Google). Test: gform-calc.test.mjs.

/** What a question is for: these three fill the lead; everything else goes into its message. */
export type Role = "" | "name" | "phone" | "city";
export type QKind = "short" | "long" | "one" | "many" | "date";
export type Question = { title: string; kind: QKind; options: string[]; required: boolean; role: Role };
export type FormDraft = { title: string; about: string; questions: Question[] };
/** A form that was made: `q` = Google's id of each question, `last` + `ids` = how far the answers have been taken in. */
export type MadeForm = { id: string; title: string; link: string; edit: string; at: string; q: { id: string; title: string; role: Role }[]; last: string; ids: string[]; count: number; sheet: string; on: boolean };
export type Answer = { id: string; at: string; name: string; phone: string; city: string; message: string; cells: string[] };

export const MAX_QUESTIONS = 20, MAX_FORMS = 20;
const KINDS: QKind[] = ["short", "long", "one", "many", "date"], ROLES: Role[] = ["name", "phone", "city"];
/** Google refuses a line break in a title or an option. */
const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** What the AI or the screen sent, made safe. null = there is no form in it. */
export function cleanForm(v: unknown): FormDraft | null {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, title = line(o.title, 100);
  const taken = new Set<Role>(), questions: Question[] = [];
  for (const raw of Array.isArray(o.questions) ? o.questions : []) {
    const q = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, name = line(q.title, 200);
    if (!name) continue;
    let kind = KINDS.includes(q.kind as QKind) ? (q.kind as QKind) : "short";
    const options = [...new Set((Array.isArray(q.options) ? q.options : []).map((x) => line(x, 120)).filter(Boolean))].slice(0, 20);
    if ((kind === "one" || kind === "many") && options.length < 2) kind = "short";
    let role: Role = ROLES.includes(q.role as Role) ? (q.role as Role) : "";
    if (role && taken.has(role)) role = "";
    // A name or a number is typed, never picked.
    if (role && role !== "city") kind = "short";
    if (role) taken.add(role);
    questions.push({ title: name, kind, options: kind === "one" || kind === "many" ? options : [], required: q.required === true || role === "phone", role });
    if (questions.length === MAX_QUESTIONS) break;
  }
  if (!title || !questions.length) return null;
  return { title, about: typeof o.about === "string" ? o.about.replace(/\r/g, "").trim().slice(0, 600) : "", questions };
}
/** Without a mobile number an answer cannot become a customer in the CRM. */
export const asksPhone = (d: Pick<FormDraft, "questions">): boolean => d.questions.some((q) => q.role === "phone");

/** forms.batchUpdate: forms.create takes only the title, everything else comes in this second call. */
export function formRequests(d: FormDraft): Record<string, unknown>[] {
  const ask = (q: Question): Record<string, unknown> => q.kind === "one" || q.kind === "many"
    ? { choiceQuestion: { type: q.kind === "one" ? "RADIO" : "CHECKBOX", options: q.options.map((value) => ({ value })) } }
    : q.kind === "date" ? { dateQuestion: { includeYear: true } } : { textQuestion: { paragraph: q.kind === "long" } };
  return [
    ...(d.about ? [{ updateFormInfo: { info: { description: d.about }, updateMask: "description" } }] : []),
    ...d.questions.map((q, index) => ({ createItem: { item: { title: q.title, questionItem: { question: { required: q.required, ...ask(q) } } }, location: { index } } })),
  ];
}
/** Google's id of each question, out of the answer to that call (one reply per request, in the same order). */
export function questionIds(d: FormDraft, replies: unknown): MadeForm["q"] {
  const list = (Array.isArray(replies) ? replies : []).map((r) => (r as { createItem?: { questionId?: string[] } })?.createItem?.questionId?.[0] ?? "").slice(d.about ? 1 : 0);
  return d.questions.map((q, i) => ({ id: list[i] ?? "", title: q.title, role: q.role })).filter((q) => q.id);
}

type RawAnswer = { responseId?: string; lastSubmittedTime?: string; answers?: Record<string, { textAnswers?: { answers?: { value?: string }[] } }> };
/** Google's answers as rows, oldest first, without the ones that were taken in before. */
export function readAnswers(f: Pick<MadeForm, "q" | "last" | "ids">, raw: unknown): Answer[] {
  const out: Answer[] = [];
  for (const r of (Array.isArray(raw) ? raw : []) as RawAnswer[]) {
    const id = r?.responseId ?? "", at = r?.lastSubmittedTime ?? "";
    if (!id || !Number.isFinite(Date.parse(at)) || f.ids.includes(id)) continue;
    const said = (qid: string) => (r.answers?.[qid]?.textAnswers?.answers ?? []).map((a) => String(a?.value ?? "").trim()).filter(Boolean).join(", ").slice(0, 1000);
    const cells = f.q.map((q) => said(q.id)), by = (role: Role) => { const i = f.q.findIndex((q) => q.role === role); return i < 0 ? "" : cells[i]; };
    out.push({ id, at, name: by("name").slice(0, 80), phone: by("phone"), city: by("city").slice(0, 60),
      message: f.q.map((q, i) => (q.role || !cells[i] ? "" : `${q.title}: ${cells[i]}`)).filter(Boolean).join("\n").slice(0, 500), cells });
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
/** After these answers were kept: the clock moves to the newest, and the ids stay known (Google's filter is "at or after"). */
export function movedOn(f: MadeForm, done: Answer[]): MadeForm {
  if (!done.length) return f;
  const last = done.reduce((m, a) => (Date.parse(a.at) > Date.parse(m || "1970-01-01") ? a.at : m), f.last);
  return { ...f, last, ids: [...f.ids, ...done.map((a) => a.id)].slice(-200), count: f.count + done.length };
}
/** The rows for the Google Sheet. Written as RAW values, so what a stranger types is never run as a formula. */
export const sheetHead = (f: Pick<MadeForm, "q">, hi: boolean): string[] => [hi ? "समय" : "Time", ...f.q.map((q) => q.title)];
export const sheetRow = (a: Answer): string[] => [new Date(Date.parse(a.at) + 5.5 * 3600_000).toISOString().slice(0, 16).replace("T", " "), ...a.cells];

/** What Google refused, in words the owner can act on. */
export function gformError(raw: string, hi: boolean): string {
  const T = (h: string, e: string) => (hi ? h : e);
  if (/SERVICE_DISABLED|has not been used|is disabled|accessNotConfigured/i.test(raw)) return T("Google Forms की सुविधा Shubhora की तरफ़ से अभी चालू नहीं हुई है। थोड़े समय में फिर देखें।", "Google Forms is not switched on at Shubhora's side yet. Please look again in some time.");
  if (/insufficient|PERMISSION_DENIED|403/i.test(raw)) return T("Google ने इजाज़त नहीं दी। दोबारा login करें और फ़ाइल वाली इजाज़त पर ✓ लगाएँ।", "Google did not allow it. Log in again and tick the permission for files.");
  if (/invalid_grant|reconnect|expired|revoked|401/i.test(raw)) return T("Google login पुराना हो गया। दोबारा login करें।", "The Google login has run out. Log in again.");
  if (/quota|rate|429/i.test(raw)) return T("Google अभी व्यस्त है। थोड़ी देर में फिर करें।", "Google is busy just now. Try again in a little while.");
  if (/NOT_FOUND|404/i.test(raw)) return T("यह form Google में नहीं मिला। शायद Drive से हटा दिया गया है।", "This form was not found at Google. It may have been removed from Drive.");
  return T("Google से काम पूरा नहीं हुआ। थोड़ी देर में फिर करें।", "Google could not finish this. Try again in a little while.");
}
