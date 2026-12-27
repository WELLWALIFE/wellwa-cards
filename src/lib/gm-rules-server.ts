// The AI Manager's standing rules, the server part (rules and words: gm-rules-calc.ts; table mgr_rules, migration 0138). rulesDue() is
// started every minute by /api/cron/reminders, beside the owner's reminders and never in their way: a rule asks the AI, which takes
// seconds, a reminder must ring at its minute. Each due row is claimed by its old next_at, so two runs never tell the same thing twice.
// A rule only TELLS THE OWNER (WhatsApp to their own number and the phone notification, exactly as their reminders come), and with
// "how much it speaks" on "off" it only stands on the screen. No customer is written to, nothing is changed, no credit is spent.
// Before migration 0138 has run rulesReady() is false: nothing runs and a new rule is refused in plain words. Server only.
import { rateLimited } from "@/lib/api-security";
import { svc as rest } from "@/lib/service";
import { managerName } from "@/lib/gm-calc";
import { keepTalk } from "@/lib/mgr-talk";
import { REAL, partnerOwners, type PartnerOut } from "@/lib/partner-server";
import { speakAllows } from "@/lib/partner-calc";
import { RULE_LATE_MIN, cleanRule, nextRun, ruleRoom, type Rule, type RuleInput } from "@/lib/gm-rules-calc";
import type { WebSource } from "@/lib/gemini";

type Row = Rule & { owner_id: string };
const COLS = "id,owner_id,title,ask,source,repeat,times,days,on_day,until_day,paused,lang,next_at,last_at,last_text,last_ok,created_at";
const MIN = 60_000, enc = encodeURIComponent;
const iso = (ms: number) => new Date(ms).toISOString();
const list = <T,>(r: { data: T[] | null } | null | undefined): T[] => (r && Array.isArray(r.data) ? r.data : []);
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const json = (method: string, body: unknown, prefer = "return=representation") => ({ method, headers: { Prefer: prefer }, body: JSON.stringify(body) });

let READY = false, askedAt = 0;
/** Has migration 0138 run? A yes is remembered for good, a no for one minute. */
export async function rulesReady(): Promise<boolean> {
  if (READY) return true;
  if (askedAt && Date.now() - askedAt < MIN) return false;
  askedAt = Date.now();
  READY = !!(await rest("mgr_rules?select=id&limit=1").catch(() => null))?.ok;
  return READY;
}
/** For tests: ask again. */
export const forgetRules = () => { READY = false; askedAt = 0; };

const strip = (r: Row): Rule => { const { owner_id: _o, ...x } = r; void _o; return x; };
/** This owner's rules, oldest first. */
export async function rulesOf(ownerId: string): Promise<Rule[]> {
  if (!(await rulesReady())) return [];
  return list(await rest<Row[]>(`mgr_rules?owner_id=eq.${ownerId}&select=${COLS}&order=created_at.asc&limit=30`).catch(() => null)).map(strip);
}
/** A new rule. `no` = why it was not kept, in the owner's language. */
export async function addRule(ownerId: string, raw: Record<string, unknown> | RuleInput, hi: boolean, now = Date.now()): Promise<{ rule: Rule } | { no: string }> {
  const sorry = hi ? "नियम save नहीं हुआ। थोड़ी देर में फिर बोलें।" : "The rule could not be saved. Tell me again in a little while.";
  const r = cleanRule(raw as Record<string, unknown>);
  if (!r) return { no: hi ? "बताइए कि हर बार क्या बताना है।" : "Tell me what I should tell you each time." };
  if (!(await rulesReady())) return { no: hi ? "अपने नियम कुछ देर में चालू होंगे। थोड़ी देर बाद फिर बोलें।" : "Your own rules will be ready in a little while. Tell me again later." };
  const full = ruleRoom(await rulesOf(ownerId), r.source, hi);
  if (full) return { no: full };
  const at = nextRun(r, now);
  if (at === null) return { no: hi ? "इस नियम का कोई दिन आगे नहीं आता। आख़िरी तारीख़ देख लें।" : "This rule has no day to come. Check its last date." };
  const got = list(await rest<Row[]>(`mgr_rules?select=${COLS}`, json("POST", { owner_id: ownerId, ...r, lang: hi ? "hi" : "en", next_at: iso(at) })).catch(() => null))[0];
  return got ? { rule: strip(got) } : { no: sorry };
}
/** New times, days or words. */
export async function editRule(ownerId: string, id: string, raw: Record<string, unknown>, now = Date.now()): Promise<Rule | null> {
  const r = cleanRule(raw);
  if (!isId(id) || !r) return null;
  const at = nextRun(r, now);
  const got = list(await rest<Row[]>(`mgr_rules?id=eq.${id}&owner_id=eq.${ownerId}&select=${COLS}`, json("PATCH", { ...r, paused: false, next_at: at === null ? null : iso(at) })).catch(() => null))[0];
  return got ? strip(got) : null;
}
export async function pauseRule(ownerId: string, id: string, paused: boolean, now = Date.now()): Promise<Rule | null> {
  if (!isId(id)) return null;
  const x = list(await rest<Row[]>(`mgr_rules?id=eq.${id}&owner_id=eq.${ownerId}&select=${COLS}&limit=1`).catch(() => null))[0];
  if (!x) return null;
  const at = paused ? null : nextRun({ ...x, paused: false }, now);
  const got = list(await rest<Row[]>(`mgr_rules?id=eq.${id}&owner_id=eq.${ownerId}&select=${COLS}`, json("PATCH", { paused, next_at: at === null ? null : iso(at) })).catch(() => null))[0];
  return got ? strip(got) : null;
}
export async function removeRule(ownerId: string, id: string): Promise<boolean> {
  if (!isId(id)) return false;
  const r = await rest<Row[]>(`mgr_rules?id=eq.${id}&owner_id=eq.${ownerId}`, json("DELETE", undefined)).catch(() => null);
  return !!r?.ok && list(r).length > 0;
}

/* ---------------- the answer ---------------- */
export type RuleAnswer = { text: string; ok: boolean; sources?: WebSource[] };
export type Answerer = (ownerId: string, rule: Rule) => Promise<RuleAnswer>;
const REAL_ANSWER: Answerer = async (ownerId, rule) => {
  const { memoryOf } = await import("@/lib/partner-talk");
  if (rule.source === "web") {
    // The same thirty a day as questions asked by hand (ai-manager.ts, manager/tell), also when "run now" is pressed.
    if (rateLimited(`gm-web:${ownerId}`, 30, 24 * 60 * 60_000)) return { ok: false, text: rule.lang === "hi" ? "आज internet पर देखने की सीमा पूरी हो गई।" : "Today's limit for looking on the internet is used up." };
    const [{ askWeb, webWhatsApp }, { webBiz }] = await Promise.all([import("@/lib/web-ask"), import("@/lib/web-biz")]);
    const a = await askWeb(ownerId, rule.ask, { biz: await webBiz(ownerId, rule.ask), lang: rule.lang });
    return { text: webWhatsApp(a, rule.lang === "hi"), ok: a.ok, sources: a.sources };
  }
  const { answerOwner, loadAll } = await import("@/lib/ai-manager");
  const notes = (await memoryOf(ownerId).catch(() => null)) ?? [];
  const text = (await answerOwner(await loadAll(ownerId), rule.ask, { talk: [], notes: notes.map((n) => n.text) })).replace(/^🤖 \*[^*\n]+\*\n/, "").trim();
  return { text, ok: !!text };
};
/** What goes to the owner's WhatsApp. */
export const ruleText = (x: Pick<Rule, "title" | "lang">, answer: string, name: string): string => `📌 *${x.title.replace(/[*_]/g, "")}*\n${answer.slice(0, 3000)}\n\n— ${name}`;

/** One rule worked out and told: by its clock, or by "run it now" on the screen (then `tell` is false: the owner is looking at it). */
export async function runRule(x: Row, now = Date.now(), out: PartnerOut = REAL, answer: Answerer = REAL_ANSWER, tell = true): Promise<Rule> {
  const a = await answer(x.owner_id, strip(x)).catch((e): RuleAnswer => { console.error("[rules]", (e as Error)?.message); return { text: "", ok: false }; });
  const hi = x.lang !== "en", text = a.text || (hi ? "इस बार जवाब तैयार नहीं हो पाया। अगली बार फिर कोशिश करूँगा।" : "I could not prepare the answer this time. I will try again next time.");
  const patch = { last_at: iso(now), last_text: text.slice(0, 3900), last_ok: a.ok };
  await rest(`mgr_rules?id=eq.${x.id}`, json("PATCH", patch, "return=minimal")).catch(() => null);
  await keepTalk(x.owner_id, [{ from: "you", text: `[${x.title}] ${text}` }], now);
  if (tell) {
    const o = (await partnerOwners([x.owner_id])).get(x.owner_id);
    if (o && speakAllows(o.limits.speak, "ring")) {
      await out.whatsapp(o, ruleText(x, text, managerName(o.limits))).catch(() => false);
      const plain = text.replace(/[*_]/g, "").split("\n").filter(Boolean);
      await out.push(o, "daily_summary", { title: `📌 ${x.title}`.slice(0, 80), body: plain.join(" · ").slice(0, 160), path: "/poster/manager/desk?rules=1", ref: `rule:${x.id}:${iso(now).slice(0, 16)}` }).catch(() => undefined);
    }
  }
  return { ...strip(x), ...patch };
}
/** "Run it now": the owner sees the answer on the screen; its clock is not touched. */
export async function runRuleNow(ownerId: string, id: string, answer: Answerer = REAL_ANSWER): Promise<Rule | null> {
  if (!isId(id)) return null;
  const x = list(await rest<Row[]>(`mgr_rules?id=eq.${id}&owner_id=eq.${ownerId}&select=${COLS}&limit=1`).catch(() => null))[0];
  return x ? runRule(x, Date.now(), REAL, answer, false) : null;
}

/* ---------------- the every-minute pass ---------------- */
let running = false;
/** Everything due, three at a time, at most 40 a minute (the rest in the next minute). A pass that is still at work is not overtaken. */
export async function rulesDue(now = Date.now(), out: PartnerOut = REAL, answer: Answerer = REAL_ANSWER): Promise<{ due: number; ran: number; late: number }> {
  const stats = { due: 0, ran: 0, late: 0 };
  if (running || !(await rulesReady())) return stats;
  running = true;
  try {
    const due = list(await rest<Row[]>(`mgr_rules?next_at=lte.${enc(iso(now))}&paused=is.false&select=${COLS}&order=next_at.asc&limit=40`).catch(() => null));
    stats.due = due.length;
    for (let i = 0; i < due.length; i += 3) await Promise.all(due.slice(i, i + 3).map(async (x) => {
      const was = x.next_at!, next = nextRun(x, Math.max(now, Date.parse(was)));
      const got = await rest<Row[]>(`mgr_rules?id=eq.${x.id}&next_at=eq.${enc(was)}`, json("PATCH", { next_at: next === null ? null : iso(next) })).catch(() => null);
      if (!got?.ok || !list(got).length) return;                       // another run took it, or the owner changed it
      if (now - Date.parse(was) > RULE_LATE_MIN * MIN) { stats.late += 1; return; }
      stats.ran += 1;
      await runRule(x, now, out, answer);
    }));
  } catch (e) { console.error("[rules]", (e as Error)?.message); } finally { running = false; }
  return stats;
}
