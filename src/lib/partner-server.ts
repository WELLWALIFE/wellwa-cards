// AI Manager, the caring partner: the server part (rules in src/lib/partner-calc.ts). The owner's own reminders ring at their exact
// minute, are followed through, and leave a record. ringDue() is run every minute by /api/cron/reminders; it never needs the team
// part to be switched on, and an account with no WhatsApp still gets the ring as a phone notification.
// Nothing here loads the whole AI Manager (loadAll): one owner costs two small reads. Before migration 0132 has run partnerReady()
// is false and every caller keeps the old way (reminders by the hour, from the 15-minute run in src/lib/ai-manager.ts). Server only.
import { svc as rest } from "@/lib/service";
import { LIMITS, cleanLimits, isQuiet, managerName, type Limits } from "@/lib/gm-calc";
import type { SelfItem } from "@/lib/ai-manager-calc";
import { LATE_MIN, MIDDAY_HOUR, MISSED_MIN, NUDGE_MIN, SNOOZE_MIN, adoptRing, answerLine, eveningHour, eveningWord, firstOf, istDayOf, istHourOf, istTimeOf, middayWord, morningWord, nextRing, nudgeParts, nudgeText, readRingReply,
  ringParts, ringText, selfFields, slotOf, slotParts, speakAllows, timesOf, todaySlots, weekRecord, type LogRow, type RingAnswer, type SelfInput } from "@/lib/partner-calc";
import { addDays } from "@/lib/ai-manager-calc";

const enc = encodeURIComponent, MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
const list = <T,>(r: { data: T[] | null } | null | undefined): T[] => (r && Array.isArray(r.data) ? r.data : []);
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const json = (method: string, body: unknown, prefer = "return=minimal") => ({ method, headers: { Prefer: prefer }, body: JSON.stringify(body) });
/** A few at a time: the database sits far away, and a run must end inside its minute. */
async function each<T>(rows: T[], n: number, fn: (x: T) => Promise<void>) {
  for (let i = 0; i < rows.length; i += n) await Promise.all(rows.slice(i, i + n).map((x) => fn(x).catch((e) => console.error("[partner]", (e as Error)?.message))));
}

export type PartnerRow = SelfItem & { owner_id: string; created_at?: string };
export type PartnerOwner = { id: string; owner_phone: string; line_phone: string; lang: string; morning_hour: number; care_am: string | null; care_mid: string | null; care_pm: string | null; limits: Limits; /** a mgr_settings row is there */ row: boolean };

/* ---------------- is the database ready ---------------- */
let READY = false, askedAt = 0;
/** Have the partner's columns come (migration 0132)? A yes is remembered for good, a no for one minute. */
export async function partnerReady(): Promise<boolean> {
  if (READY) return true;
  if (askedAt && Date.now() - askedAt < MIN) return false;
  askedAt = Date.now();
  const [a, b] = await Promise.all([rest("mgr_self?select=id,next_at,sched,replied_at,kind,times&limit=1"), rest("mgr_self_log?select=id&limit=1")]).catch(() => [null, null]);
  READY = !!a?.ok && !!b?.ok;
  return READY;
}
/** For tests: ask again. */
export const forgetPartner = () => { READY = false; askedAt = 0; };

/* ---------------- one owner, lightly ---------------- */
type SettingsRow = { owner_id: string; owner_phone?: string | null; line_phone?: string | null; lang?: string | null; morning_hour?: number | null; care_am?: string | null; care_mid?: string | null; care_pm?: string | null };
/** Each owner's numbers, hours and "how much shall I speak": two reads for up to 80 owners. An owner with no row gets the defaults. */
export async function partnerOwners(ids: string[]): Promise<Map<string, PartnerOwner>> {
  const out = new Map<string, PartnerOwner>(), want = [...new Set(ids.filter(isId))];
  for (let i = 0; i < want.length; i += 80) {
    const part = want.slice(i, i + 80), q = `owner_id=in.(${part.join(",")})`;
    const [s, g] = await Promise.all([rest<SettingsRow[]>(`mgr_settings?${q}&limit=80`).catch(() => null), rest<{ owner_id: string; limits: unknown }[]>(`gm_settings?${q}&select=owner_id,limits&limit=80`).catch(() => null)]);
    for (const id of part) {
      const row = list(s).find((x) => x.owner_id === id), h = Number(row?.morning_hour);
      out.set(id, { id, owner_phone: row?.owner_phone ?? "", line_phone: row?.line_phone ?? "", lang: row?.lang ?? "hi", morning_hour: row && Number.isInteger(h) && h >= 4 && h <= 12 ? h : 8,
        care_am: row?.care_am ?? null, care_mid: row?.care_mid ?? null, care_pm: row?.care_pm ?? null, limits: cleanLimits(list(g).find((x) => x.owner_id === id)?.limits ?? LIMITS), row: !!row });
    }
  }
  return out;
}
export const partnerOwner = async (ownerId: string): Promise<PartnerOwner> => (await partnerOwners([ownerId])).get(ownerId) ?? { id: ownerId, owner_phone: "", line_phone: "", lang: "hi", morning_hour: 8, care_am: null, care_mid: null, care_pm: null, limits: cleanLimits(LIMITS), row: false };
/** "off" | "less" | "normal" | "more" of this owner (for the old morning list in ai-manager.ts). */
export const partnerSpeak = async (ownerId: string) => (await partnerOwner(ownerId)).limits.speak;

/* ---------------- sending ---------------- */
export type PartnerOut = {
  /** On WhatsApp when the account can: the owner's own number, else the business number's "message yourself" chat. false = did not go. */
  whatsapp(o: PartnerOwner, text: string): Promise<boolean>;
  /** The phone notification: always. */
  push(o: PartnerOwner, type: "customer_alert" | "daily_summary", n: { title: string; body: string; path: string; ref: string }): Promise<unknown>;
};
/** The real sending (also used by the standing rules, src/lib/gm-rules-server.ts). */
export const REAL: PartnerOut = {
  async whatsapp(o, text) {
    const M = await import("@/lib/ai-manager");
    M.primeSend(o.id, o.line_phone, o.lang);
    let wa = false;
    if (o.owner_phone) wa = await M.sendOne(o.id, o.owner_phone, text);
    if (!wa && !o.line_phone) {      // exactly as tellOwner does: never into the business number's own chat once the AI Manager has its number
      const [{ serviceExpiry }, { bridge }] = await Promise.all([import("@/lib/single-services-server"), import("@/lib/crm-server")]);
      const exp = await serviceExpiry(o.id, "crm").catch(() => null);
      if (exp) wa = (await bridge(o.id, exp, "self-note", { text })).ok;
    }
    return wa;
  },
  async push(o, type, n) { const { notify } = await import("@/lib/notify"); return notify(o.id, type, { ...n, channels: ["push"] }); },
};
async function tell(out: PartnerOut, o: PartnerOwner, type: "customer_alert" | "daily_summary", text: string, n: { title: string; body: string }, ref: string, ringId = "") {
  const wa = await out.whatsapp(o, text).catch(() => false);
  await out.push(o, type, { title: n.title.slice(0, 80), body: n.body.slice(0, 160), path: ringId ? `/poster/manager/desk?ring=${ringId}` : "/poster/manager/desk", ref: ref.slice(0, 120) }).catch(() => undefined);
  return wa;
}
/** Can a ring reach this owner on WhatsApp right now? (For the screen: with no WhatsApp and no notification the owner is told.) */
export async function waCarries(o: PartnerOwner): Promise<boolean> {
  try {
    if (!o.owner_phone && o.line_phone) return false;
    const [{ serviceExpiry }, { bridge }] = await Promise.all([import("@/lib/single-services-server"), import("@/lib/crm-server")]);
    const exp = await serviceExpiry(o.id, "crm").catch(() => null);
    if (!exp) return false;
    const at = await Promise.race([bridge(o.id, exp, "status", undefined, o.line_phone ? "manager" : undefined), new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
    return !!at && at.ok && at.data.linked !== false;
  } catch { return false; }
}

/* ---------------- the schedule of one row ---------------- */
/** Writes the row's next ring (null when none is to come) and marks it as taken by the every-minute pass. Called after every add
 *  and edit, by the screen, by the Tell box and by what the owner says on WhatsApp. One-time work a few minutes old still rings. */
export async function scheduleSelf(row: SelfItem & { owner_id?: string }, now = Date.now()): Promise<boolean> {
  if (!isId(row.id) || !(await partnerReady())) return false;
  const next = nextRing(row, row.repeat ? now : now - 5 * MIN);
  const r = await rest(`mgr_self?id=eq.${row.id}${isId(row.owner_id) ? `&owner_id=eq.${row.owner_id}` : ""}`, json("PATCH", { next_at: next == null ? null : iso(next), sched: 1 }));
  return r.ok;
}
const logRow = (x: PartnerRow, slot: string, status: LogRow["status"], now: number, keep: boolean) => {
  const p = slotParts(slot) ?? { day: istDayOf(now), hm: "" };
  // An answer is written over whatever stood there; "missed" never over an answer.
  return rest("mgr_self_log?on_conflict=self_id,day,slot", json("POST", { owner_id: x.owner_id, self_id: x.id, day: p.day, slot: p.hm, status, at: iso(now) }, `resolution=${keep ? "ignore" : "merge"}-duplicates,return=minimal`));
};

/* ---------------- the owner's answer ---------------- */
/** done / in 10 minutes / not today, for a ring that waits (slot = its rung_slot, the default) or for any of today's rows from the
 *  screen (slot "YYYY-MM-DD HH:MM", or "" for work with no clock time). An open ring is claimed first, so one answer counts once.
 *  The row given is changed to what was saved. false = it was already answered, or could not be saved. */
export async function answerRing(ownerId: string, x: PartnerRow, what: RingAnswer, now = Date.now(), opts: { slot?: string; replied_at?: string } = {}): Promise<boolean> {
  const today = istDayOf(now), slot = opts.slot ?? x.rung_slot ?? "", parts = slotParts(slot);
  const open = !!x.rung_slot && slot === x.rung_slot;
  const patch: Record<string, unknown> = opts.replied_at ? { replied_at: opts.replied_at } : {};
  if (what === "later") Object.assign(patch, { next_at: iso(now + SNOOZE_MIN * MIN), sched: 2, rung_at: x.rung_at ?? iso(now), rung_slot: x.rung_slot ?? (parts ? slot : slotOf(now)), nudged_at: iso(now) });
  else {
    if (open) { const next = x.sched === 2 ? nextRing(x, now) : undefined; Object.assign(patch, { rung_at: null, rung_slot: null, nudged_at: null }, next === undefined ? {} : { next_at: next == null ? null : iso(next), sched: 1 }); }
    if (what === "done" && !x.repeat) Object.assign(patch, { done_at: iso(now), next_at: null, sched: 1, rung_at: null, rung_slot: null, nudged_at: null });
    // The old list ("done today") knows one mark a day: kept for work that comes once a day.
    else if (what === "done" && (parts?.day ?? today) === today && timesOf(x).length <= 1) patch.done_day = today;
  }
  if (Object.keys(patch).length) {
    const r = await rest<PartnerRow[]>(`mgr_self?id=eq.${x.id}&owner_id=eq.${ownerId}${open ? `&rung_slot=eq.${enc(x.rung_slot!)}` : ""}`, json("PATCH", patch, "return=representation"));
    if (!r.ok || !list(r).length) return false;
  }
  if (what !== "later" && !(await logRow({ ...x, owner_id: ownerId }, slot, what, now, false)).ok) return false;
  Object.assign(x, patch);
  return true;
}

type InMsg = { text: string; sent_at: string; kind: string };
/** The owner's short WhatsApp answers to a ring that waits ("1", "हो गया", "10 मिनट बाद", "आज नहीं"): each is applied to the newest ring
 *  that was open when it was written, answered in one warm line, and named in the result (by sent_at) so the caller keeps it away
 *  from the AI. A message already taken by an earlier run is named too, silently. Longer sentences are never touched. */
export async function ringReplies(ownerId: string, msgs: InMsg[], say: (text: string) => Promise<unknown>, now = Date.now(), en = false): Promise<Set<string>> {
  const taken = new Set<string>();
  const short = msgs.filter((m) => (m.kind === "text" || m.text.startsWith("🎤")) && readRingReply(m.text));
  if (!short.length || !(await partnerReady())) return taken;
  const rows = list(await rest<PartnerRow[]>(`mgr_self?owner_id=eq.${ownerId}&order=created_at.asc&limit=300`));
  for (const m of [...short].sort((a, b) => Date.parse(a.sent_at) - Date.parse(b.sent_at))) {
    const t = Date.parse(m.sent_at), what = readRingReply(m.text)!;
    if (rows.some((r) => r.replied_at && Date.parse(r.replied_at) >= t)) { taken.add(m.sent_at); continue; }
    const x = rows.filter((r) => r.rung_at && r.rung_slot && Date.parse(r.rung_at) <= t + MIN && t - Date.parse(r.rung_at) <= MISSED_MIN * MIN).sort((a, b) => Date.parse(b.rung_at!) - Date.parse(a.rung_at!))[0];
    if (!x) continue;
    const before = { title: x.title, kind: x.kind, repeat: x.repeat };
    const ok = await answerRing(ownerId, x, what, now, { replied_at: m.sent_at });
    taken.add(m.sent_at);
    if (ok) await Promise.resolve(say(answerLine(what, before, en))).catch(() => undefined);
    else x.replied_at = m.sent_at;      // answered elsewhere in the same moment (the screen): nothing more to say
  }
  return taken;
}
async function inbound(o: PartnerOwner, since: string): Promise<InMsg[]> {
  const q = `owner_id=eq.${o.id}&phone=eq.${enc(o.owner_phone)}&direction=eq.in&sent_at=gt.${enc(since)}&order=sent_at.asc&limit=20&select=text,sent_at,kind`;
  const [a, b] = await Promise.all([rest<InMsg[]>(`wa_messages?${q}`).catch(() => null), o.line_phone ? rest<InMsg[]>(`mgr_messages?${q}`).catch(() => null) : null]);
  return [...list(a), ...list(b)].sort((x, y) => Date.parse(x.sent_at) - Date.parse(y.sent_at));
}

/* ---------------- the every-minute pass ---------------- */
export type RingStats = { ready: boolean; due: number; rung: number; nudged: number; missed: number; words: number };
export async function ringDue(now = Date.now(), out: PartnerOut = REAL): Promise<RingStats> {
  const stats: RingStats = { ready: false, due: 0, rung: 0, nudged: 0, missed: 0, words: 0 };
  if (!(await partnerReady())) return stats;
  stats.ready = true;
  // In most minutes nothing is new, due or waiting for an answer: one small question for all of it, and only the words of the day are left.
  const any = await rest<{ id: string }[]>(`mgr_self?or=(sched.eq.0,and(next_at.lte.${enc(iso(now))},paused.is.false),rung_at.not.is.null)&select=id&limit=1`).catch(() => null);
  if (!any?.ok || list(any).length) await ringPass(now, out, stats);

  // One morning word, one evening word (and with "more" one at mid-day): in the first minutes of their hour, once a day.
  stats.words = await words(now, out).catch((e) => { console.error("[partner] words:", (e as Error)?.message); return 0; });
  return stats;
}
/** New rows get their next ring, what is due rings, and rings that wait are answered, nudged or written down as missed. */
async function ringPass(now: number, out: PartnerOut, stats: RingStats): Promise<void> {
  const known = new Map<string, PartnerOwner>();
  const owners = async (ids: string[]) => { const need = [...new Set(ids)].filter((id) => !known.has(id)); if (need.length) for (const [k, v] of await partnerOwners(need)) known.set(k, v); };

  // a. Rows it has not met yet (written before the migration, or by an old path): their next ring from the old fields.
  const fresh = list(await rest<PartnerRow[]>("mgr_self?sched=eq.0&order=created_at.asc&limit=300"));
  await each(fresh, 10, async (x) => { const at = adoptRing(x, now); await rest(`mgr_self?id=eq.${x.id}&sched=eq.0`, json("PATCH", { next_at: at == null ? null : iso(at), sched: 1 })); });

  // b. What is due. Each row is claimed with its old next_at, so two runs that overlap never ring twice.
  const due = list(await rest<PartnerRow[]>(`mgr_self?next_at=lte.${enc(iso(now))}&paused=is.false&order=next_at.asc&limit=300`));
  stats.due = due.length;
  if (due.length) {
    await owners(due.map((x) => x.owner_id));
    // Answered ahead of time on the screen ("done" before the clock): that ring stays silent.
    const said = new Set(list(await rest<LogRow[]>(`mgr_self_log?self_id=in.(${due.map((x) => x.id).join(",")})&day=gte.${addDays(istDayOf(now), -1)}&select=self_id,day,slot,status&limit=2000`)).map((l) => `${l.self_id} ${l.day} ${l.slot}`));
    await each(due, 5, async (x) => {
      const was = x.next_at!, at = Date.parse(was), snooze = x.sched === 2 && !!x.rung_slot, slot = snooze ? x.rung_slot! : slotOf(at), p = slotParts(slot)!;
      const next = nextRing(x, Math.max(now, at)), late = now - at > LATE_MIN * MIN, answered = !snooze && said.has(`${x.id} ${p.day} ${p.hm}`), ring = !late && !answered;
      const patch = { next_at: next == null ? null : iso(next), sched: 1, ...(ring ? { rung_at: iso(now), rung_slot: slot, nudged_at: null, ...(x.repeat ? { reminded_day: p.day } : { reminded_at: iso(now) }) } : snooze ? { rung_at: null, rung_slot: null, nudged_at: null } : {}) };
      const got = await rest<PartnerRow[]>(`mgr_self?id=eq.${x.id}&next_at=eq.${enc(was)}`, json("PATCH", patch, "return=representation"));
      if (!got.ok || !list(got).length) return;                       // another run took it
      // An older ring of the same row that nobody answered is closed as missed before the new one opens.
      if (ring && x.rung_slot && x.rung_slot !== slot) { await logRow(x, x.rung_slot, "missed", now, true); stats.missed += 1; }
      if (late) { await logRow(x, slot, "missed", now, true); stats.missed += 1; return; }      // the server was away: no ring half an hour late
      if (!ring) return;
      const o = known.get(x.owner_id);
      stats.rung += 1;
      if (!o || !speakAllows(o.limits.speak, "ring")) return;       // "off": nothing goes; the ring still stands on the screen
      await tell(out, o, "customer_alert", ringText(x, managerName(o.limits), p.hm), ringParts(x, p.hm, o.lang === "en"), `ring:${x.id}:${slot}${snooze ? `:${istTimeOf(now)}` : ""}`, x.id);
    });
  }

  // c. Rings that wait. First the owner's answers on WhatsApp (read here every minute, so "1" is never met by a nudge)…
  const waiting = list(await rest<{ owner_id: string; rung_at: string }[]>(`mgr_self?rung_at=gte.${enc(iso(now - MISSED_MIN * MIN))}&select=owner_id,rung_at&order=rung_at.asc&limit=1000`));
  if (waiting.length) {
    await owners(waiting.map((x) => x.owner_id));
    const since = new Map<string, string>();
    for (const w of waiting) if (!since.has(w.owner_id)) since.set(w.owner_id, w.rung_at);
    await each([...since], 5, async ([id, from]) => {
      const o = known.get(id);
      if (!o?.owner_phone) return;
      const msgs = await inbound(o, iso(Date.parse(from) - MIN));
      if (msgs.length) await ringReplies(id, msgs, (t) => out.whatsapp(o, t), now, false);
    });
  }
  // … then one nudge after 15 minutes (only when the owner chose "normal" or "more", never in the quiet hours) …
  const quiet = list(await rest<PartnerRow[]>(`mgr_self?rung_at=lte.${enc(iso(now - NUDGE_MIN * MIN))}&nudged_at=is.null&order=rung_at.asc&limit=300`));
  if (quiet.length) {
    await owners(quiet.map((x) => x.owner_id));
    await each(quiet.filter((x) => x.rung_slot && x.sched !== 2 && now - Date.parse(x.rung_at!) < MISSED_MIN * MIN), 5, async (x) => {
      const got = await rest<PartnerRow[]>(`mgr_self?id=eq.${x.id}&nudged_at=is.null&rung_slot=eq.${enc(x.rung_slot!)}`, json("PATCH", { nudged_at: iso(now) }, "return=representation"));
      const o = known.get(x.owner_id);
      if (!got.ok || !list(got).length || !o || !speakAllows(o.limits.speak, "nudge") || isQuiet(o.limits, istHourOf(now))) return;
      stats.nudged += 1;
      await tell(out, o, "customer_alert", nudgeText(x, managerName(o.limits)), nudgeParts(x, o.lang === "en"), `nudge:${x.id}:${x.rung_slot}`, x.id);
    });
  }
  // … and after 90 minutes with no answer the ring is written down as missed and closed.
  const old = list(await rest<PartnerRow[]>(`mgr_self?rung_at=lte.${enc(iso(now - MISSED_MIN * MIN))}&order=rung_at.asc&limit=300`));
  await each(old.filter((x) => x.rung_slot && !(x.sched === 2 && x.next_at && Date.parse(x.next_at) > now - LATE_MIN * MIN)), 10, async (x) => {
    const got = await rest<PartnerRow[]>(`mgr_self?id=eq.${x.id}&rung_slot=eq.${enc(x.rung_slot!)}`, json("PATCH", { rung_at: null, rung_slot: null, nudged_at: null }, "return=representation"));
    if (!got.ok || !list(got).length) return;
    await logRow(x, x.rung_slot!, "missed", now, true);
    stats.missed += 1;
  });
}

type Word = "am" | "mid" | "pm";
const CARE: Record<Word, "care_am" | "care_mid" | "care_pm"> = { am: "care_am", mid: "care_mid", pm: "care_pm" };
/** Which word is this owner's now, if any: only with "normal" or "more", never in the quiet hours, once a day. */
export function wordDue(o: PartnerOwner, day: string, hour: number): Word | "" {
  if (!speakAllows(o.limits.speak, "word") || isQuiet(o.limits, hour)) return "";
  if (hour === o.morning_hour) return o.care_am === day ? "" : "am";
  if (hour === eveningHour(o.limits.quiet_from)) return o.care_pm === day ? "" : "pm";
  return hour === MIDDAY_HOUR && speakAllows(o.limits.speak, "midday") && o.care_mid !== day ? "mid" : "";
}
async function words(now: number, out: PartnerOut): Promise<number> {
  const day = istDayOf(now), hour = istHourOf(now), minute = Number(istTimeOf(now).slice(3));
  if (minute >= 10 || hour < 4 || hour > 21 || (hour > 12 && hour !== MIDDAY_HOUR && hour < 17)) return 0;
  // Everyone who has a reminder or own work at all (a thousand rows a page).
  const ids = new Set<string>();
  for (let page = 0; page < 30; page += 1) {
    const rows = list(await rest<{ owner_id: string }[]>(`mgr_self?paused=is.false&select=owner_id&order=owner_id.asc&limit=1000&offset=${page * 1000}`));
    for (const r of rows) ids.add(r.owner_id);
    if (rows.length < 1000) break;
  }
  if (!ids.size) return 0;
  let sent = 0;
  const todo = [...(await partnerOwners([...ids])).values()].map((o) => ({ o, w: wordDue(o, day, hour) })).filter((x): x is { o: PartnerOwner; w: Word } => x.w !== "");
  await each(todo, 5, async ({ o, w }) => {
    const [items, logs] = await Promise.all([rest<PartnerRow[]>(`mgr_self?owner_id=eq.${o.id}&order=created_at.asc&limit=300`), rest<LogRow[]>(`mgr_self_log?owner_id=eq.${o.id}&day=eq.${day}&select=self_id,day,slot,status&limit=1000`)]);
    const slots = todaySlots(list(items), list(logs), day), name = managerName(o.limits);
    if (!slots.length) return;                       // nothing of theirs today: no word
    const text = w === "am" ? morningWord(name, slots) : w === "mid" ? middayWord(name, slots) : eveningWord(name, slots, firstOf(list(items), addDays(day, 1)));
    if (!text) return;
    // The day's mark is taken first, against its old value: two runs never send the same word.
    const col = CARE[w], old = o[col];
    const got = o.row ? await rest<unknown[]>(`mgr_settings?owner_id=eq.${o.id}&${col}=${old ? `eq.${old}` : "is.null"}`, json("PATCH", { [col]: day }, "return=representation"))
      : await rest<unknown[]>("mgr_settings", json("POST", { owner_id: o.id, [col]: day }, "return=representation"));
    if (!got.ok || !list(got).length) return;
    sent += 1;
    const lines = text.replace(/[*_]/g, "").split("\n").filter(Boolean);
    await tell(out, o, "daily_summary", text, { title: lines[0], body: lines.slice(1, -1).join(" · ") }, `care:${w}:${day}`);
  });
  return sent;
}

/* ---------------- for the screen ---------------- */
export type PartnerState = Awaited<ReturnType<typeof partnerState>>;
/** Everything the card shows: the reminders with their next ring, today in time order, the ring that waits, the week, how much it
 *  speaks and its name. Before migration 0132 (ready false) the rows are the old ones and the week is empty. */
export async function partnerState(ownerId: string, now = Date.now()) {
  const ready = await partnerReady(), day = istDayOf(now);
  const [o, rows, logs] = await Promise.all([partnerOwner(ownerId),
    rest<PartnerRow[]>(`mgr_self?owner_id=eq.${ownerId}&or=(done_at.is.null,done_at.gte.${enc(iso(now - 36 * 60 * MIN))})&order=created_at.asc&limit=300`),
    ready ? rest<LogRow[]>(`mgr_self_log?owner_id=eq.${ownerId}&day=gte.${addDays(day, -6)}&select=self_id,day,slot,status&limit=3000`) : null]);
  const items = list(rows), all = list(logs);
  const ringing = items.filter((x) => x.rung_slot && slotParts(x.rung_slot)).sort((a, b) => Date.parse(b.rung_at ?? "") - Date.parse(a.rung_at ?? "")).map((x) => { const p = slotParts(x.rung_slot)!; return { id: x.id, name: x.title, kind: x.kind ?? "", slot: x.rung_slot!, hm: p.hm, head_hi: ringParts(x, p.hm).title, head_en: ringParts(x, p.hm, true).title, body_hi: ringParts(x, p.hm).body, body_en: ringParts(x, p.hm, true).body }; });
  return { ok: rows.ok, ready, day, name: managerName(o.limits), named: o.limits.mgr_name, speak: o.limits.speak, voice: o.limits.voice, quiet_from: o.limits.quiet_from, quiet_to: o.limits.quiet_to, morning_hour: o.morning_hour, evening_hour: eveningHour(o.limits.quiet_from),
    has_phone: !!o.owner_phone, items: items.map((x) => ({ id: x.id, title: x.title, kind: x.kind ?? "", repeat: x.repeat, on_day: x.on_day, at_hour: x.at_hour, due_at: x.due_at, done_at: x.done_at, done_day: x.done_day, times: ready ? timesOf(x) : [], days: x.days ?? [], until_day: x.until_day ?? null, paused: x.paused === true,
      next_at: ready ? (x.sched ? x.next_at ?? null : (() => { const n = adoptRing(x, now); return n == null ? null : iso(n); })()) : null })),
    today: todaySlots(items, all, day), ringing, week: ready ? weekRecord(all, items, day) : [] };
}
/** One row of this owner, whole. */
export const partnerRow = async (ownerId: string, id: string): Promise<PartnerRow | null> => (isId(id) ? list(await rest<PartnerRow[]>(`mgr_self?id=eq.${id}&owner_id=eq.${ownerId}&limit=1`))[0] ?? null : null);
/** A new reminder or own work, from the screen, the Tell box or the old self_add: saved, then scheduled. null = could not save. */
export async function addSelf(ownerId: string, input: SelfInput, now = Date.now()): Promise<PartnerRow | null> {
  const f = selfFields(input, now, await partnerReady());
  if (f.row.title.length < 2) return null;
  const r = await rest<PartnerRow[]>("mgr_self", json("POST", { owner_id: ownerId, ...f.row }, "return=representation"));
  const row = list(r)[0];
  if (!r.ok || !row) return null;
  if (f.partner) await scheduleSelf({ ...row, owner_id: ownerId }, now);
  return row;
}
/** The same row with new words, times or days: saved, a ring that waits is closed, and it is scheduled afresh. */
export async function editSelf(ownerId: string, id: string, input: SelfInput, now = Date.now()): Promise<PartnerRow | null> {
  const ready = await partnerReady(), f = selfFields(input, now, ready);
  if (!isId(id) || f.row.title.length < 2) return null;
  const r = await rest<PartnerRow[]>(`mgr_self?id=eq.${id}&owner_id=eq.${ownerId}`, json("PATCH", { ...f.row, done_at: null, ...(ready ? { rung_at: null, rung_slot: null, nudged_at: null, reminded_at: null } : {}) }, "return=representation"));
  const row = list(r)[0];
  if (!r.ok || !row) return null;
  if (ready) await scheduleSelf({ ...row, owner_id: ownerId }, now);
  return row;
}
/** Pause (no ring until resumed) or resume (the next ring from now). */
export async function pauseSelf(ownerId: string, id: string, paused: boolean, now = Date.now()): Promise<boolean> {
  if (!isId(id) || !(await partnerReady())) return false;
  const r = await rest<PartnerRow[]>(`mgr_self?id=eq.${id}&owner_id=eq.${ownerId}`, json("PATCH", { paused, ...(paused ? { next_at: null, rung_at: null, rung_slot: null, nudged_at: null } : {}) }, "return=representation"));
  const row = list(r)[0];
  if (!r.ok || !row) return false;
  return paused ? true : scheduleSelf({ ...row, owner_id: ownerId }, now);
}
