import "server-only";
// CRM automatic follow-up sequence (Part 4, 18 Dec 2026) — the server part. Rules and maths: src/lib/crm-followup.ts.
//   runFollowupCron()      /api/cron/crm-followup, every 15 min. Phase 1 for EVERY owner (no waiting): pick up eligible leads
//                          (last 3 days), stop what must stop (STOP, a reply, won / lost, "not interested", a personal number, the
//                          bridge AI took over). Phase 2: send what is due, owners in order of their oldest waiting message.
//   onFollowupInbound()    a WhatsApp message came in (Cloud API webhook): STOP / reply / start. Bridge messages are logged by the
//                          bridge straight into the database (and the bridge never sets opted_out), so the cron reads those too.
//   maybeStartFollowup()   a connected call was logged (/api/crm/calls).
//   followupState() / restartFollowup() / stopFollowup()   the line on the lead page (/api/crm/followup).
// Everything is scoped by owner_id and degrades silently before migration 0116 (crm_followups missing → nothing happens).
// The rule of this file since 28 Dec 2026: what could not be read is NOT KNOWN. It is never "none", "off" or "yes": nothing is started,
// sent or ended on it, the row stays as it is and the next run (15 minutes) looks again. Before, one read without an answer ended running
// follow-ups for good: the customers ("lead_gone"), and just as much the plan, the official number or the WhatsApp service ("bridge_ai").
import { restAsService } from "@/lib/poster-server";
import { planEndOf } from "@/lib/crm-server";
import { cardOf, hindiCard, siteOf, type OwnerCard } from "@/lib/customer-send";
import { sendCloud, logCloud, friendlyGraphError, type CloudAccount } from "@/lib/wa-cloud";
import { lastLine } from "@/lib/wa-way";
import { runningUntil } from "@/lib/single-services-server";
import { serviceColumn } from "@/lib/single-services";
import { readCrm } from "@/lib/shop-settings";
import { stopAllIn } from "../../bridge/answer-mode.mjs";
import { notify } from "@/lib/notify";
import { checkLinkFor } from "@/lib/check-link";
import { SG_PLANS } from "@/lib/sales-guide";
import { isShubhoraSellerCard } from "@/lib/shubhora-page";
import { publicCardUrl } from "@/lib/own-domain";
import {
  FU_LIMITS, CONNECTED_OUTCOMES, cleanFollowup, stepsOf, fillFollowup, inSendWindow, istDayStart, dueAt, firstDue, intoWindow,
  cloudWindowOpen, blockReason, startReason, inboundVerdict, isStopText, afterStep, afterFailure, sendBudget,
  type FollowupPrefs, type FollowupKind, type FollowupStep, type FollowupLang, type StartedBy, type Inbound,
} from "@/lib/crm-followup";
import { isLangCode } from "@/lib/langs";
import { translateOne } from "@/lib/text-translate-server";

export type FollowupRow = {
  lead_id: string; owner_id: string; step: number; next_at: string | null; started_at: string; started_by: StartedBy; stopped_at: string | null;
  stop_reason: string; last_error: string; sends: number; fails: number; last_sent_at: string | null;
};
type Lead = { id: string; owner_id: string; name: string; phone: string; status: string; tags: string[] | null; opted_out: boolean | null; assigned_to: string | null; lang: string | null };
const LEAD_SEL = "id,owner_id,name,phone,status,tags,opted_out,assigned_to,lang";
const ROW_SEL = "lead_id,owner_id,step,next_at,started_at,started_by,stopped_at,stop_reason,last_error,sends,fails,last_sent_at";
export const FU_REPLY_TASK = "Replied to follow-up — call back";
export const FU_SEND_TASK = "Auto follow-up: send this on WhatsApp";
/** lead_events lines of an automatic send start with this (the day's count is read from them). */
const SENT_MARK = "🔁 Auto follow-up";
const BRIDGE = "http://127.0.0.1:8787";
const DAY = 86400_000;

const list = <T,>(r: { data: T[] | null } | null | undefined): T[] => (r && Array.isArray(r.data) ? r.data : []);
const enc = encodeURIComponent;
const tail10 = (p: string) => String(p ?? "").replace(/\D/g, "").slice(-10);
const inList = (xs: string[]) => `(${xs.map((x) => `"${x.replace(/"/g, "")}"`).join(",")})`;
const chunk = <T,>(xs: T[], n: number) => { const out: T[][] = []; for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n)); return out; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (b: unknown) => ({ method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(b) });
const iso = (t: number) => new Date(t).toISOString();

/* ---------------- what decides, read so that "no answer" is known ---------------- */
/** PostgREST's word for a table or column that is not there (an older database). That IS an answer: none. */
const notThere = (r: { text: string }) => /PGRST20[45]|42P01|42703/.test(r.text);
const ask = <T,>(q: string) => restAsService<T[]>(q, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
/** The rows of a read that decides. null = the database gave no answer (busy, a plan's limit, a gateway's page, no connection, ten
 *  seconds of silence). */
async function read<T>(q: string): Promise<T[] | null> {
  const r = await ask<T>(q);
  if (!r) return null;
  if (r.ok) return Array.isArray(r.data) ? r.data : [];
  return notThere(r) ? [] : null;
}
/** What the lead page is told when something could not be read or written. */
export const FU_TRY_AGAIN = "This did not get an answer just now. Please try again in a minute.";

/* ---------------- readiness, settings, the owner's context ---------------- */
let readyAt = 0;
/** crm_followups is there (migration 0116 run): true; it is not there: false; null = the database gave no answer. A yes is remembered
 *  for 5 minutes. */
async function ready(): Promise<boolean | null> {
  if (Date.now() - readyAt < 300_000) return true;
  const r = await ask<{ lead_id: string }>("crm_followups?select=lead_id&limit=1");
  if (r?.ok) { readyAt = Date.now(); return true; }
  return r && notThere(r) ? false : null;
}
/** crm_followups exists (migration 0116 run). Anything but a yes is asked again next time. */
export async function followupReady(): Promise<boolean> {
  return (await ready()) === true;
}

/** The shop's follow-up settings. null = they could not be read: that is not "switched off". */
export async function followupPrefsOf(ownerId: string): Promise<FollowupPrefs | null> {
  const crm = await readCrm(ownerId);
  return crm && cleanFollowup(crm.followup ?? {});
}

const sellerCard = (c: OwnerCard | null) => !!c && isShubhoraSellerCard({ company: c.company ?? undefined, name: c.name ?? undefined, ...((c.data ?? {}) as Record<string, string>) });
/** A Shubhora sales CRM (a seller card, or the CRM a sales team works in) gets the sales defaults; everyone else the shop ones.
 *  (For the settings screen. The sender asks strictly, in contextOf: default words of the wrong kind must not go out.) */
export async function followupKindOf(ownerId: string, card?: OwnerCard | null): Promise<FollowupKind> {
  const c = card === undefined ? await cardOf(ownerId).catch(() => null) : card;
  if (sellerCard(c)) return "sales";
  const t = await restAsService<{ id: string }[]>(`sales_teams?crm_owner_id=eq.${ownerId}&select=id&limit=1`).catch(() => null);
  return list(t).length ? "sales" : "shop";
}

type Paid = { /** sending through the linked number: a running plan, else the CRM bought alone */ crm: string | null; /** a linked number at all: that, else the WhatsApp AI bought alone */ line: string | null };
/** Until when this shop may send through its linked number: serviceExpiry's rule (a running plan, else the service bought alone, with
 *  its grace days), on ONE read. null = the database gave no answer. That is not "no plan": taken for it, every follow-up of people who
 *  had written in ended for good. */
async function paidOf(ownerId: string): Promise<Paid | null> {
  type Row = { plan: string; plan_expires_at: string | null; saas_expires_at: string | null } & Record<string, string | null>;
  const q = `profiles?id=eq.${ownerId}&select=plan,plan_expires_at,saas_expires_at`;
  let r = await ask<Row>(`${q},${serviceColumn("crm")},${serviceColumn("wa_ai")}`);
  if (r && !r.ok && notThere(r)) r = await ask<Row>(q);   // before migration 0101 nothing is sold alone
  if (!r?.ok || !Array.isArray(r.data)) return null;
  const p = r.data[0];
  const crm = p ? planEndOf(p) ?? runningUntil(p[serviceColumn("crm")]) : null;
  return { crm, line: crm ?? (p ? runningUntil(p[serviceColumn("wa_ai")]) : null) };
}

type Word = { stopAll: boolean; blocked: string[] };
/** The owner's own word at this moment: the big switch "Stop all automatic sending", and the personal numbers (their last 10 digits).
 *  null = it could not be read: a switch that could not be read is not "off", a list that could not be read is not "nobody". */
async function wordOf(ownerId: string): Promise<Word | null> {
  const crm = await readCrm(ownerId);
  return crm && { stopAll: stopAllIn(crm), blocked: (Array.isArray(crm.blocked) ? (crm.blocked as unknown[]) : []).map((x) => tail10(String(x))).filter((x) => x.length === 10) };
}

/** With an official number: is a number linked by QR connected as well (then that one sends, as before)? null = the WhatsApp service
 *  gave no answer (it starts again at every deploy, or it is busy): which way a message goes is not known then. */
async function qrOn(ownerId: string, until: string | null): Promise<boolean | null> {
  if (!until) return false;
  const r = await bridgeCall(ownerId, until, "status");
  return r.ok ? r.data.state === "connected" : null;
}

type Ctx = {
  ownerId: string; prefs: FollowupPrefs; kind: FollowupKind; cardHindi: boolean;
  /** For the count and the days (the default steps have the same days in every language). */
  steps: FollowupStep[];
  cloud: CloudAccount | null; expiry: string | null; blocked: string[];
  /** The linked number's own AI follows up whoever writes in. null = the WhatsApp service gave no answer: see bridgeFollows(). */
  bridgeFollows: boolean | null;
  /** The API number of an account that has a number linked by QR too: `cloud` is null then (everything goes by QR as before) and
   *  only a lead whose last message came over the API is answered there. */
  cloudToo: CloudAccount | null;
  /** business "" = a shop without a name: nothing is sent (only a Shubhora sales CRM may say "Shubhora"). */
  vars: { business: string; phone: string; site: string; card: string; price: string };
};
/** null = something that decides what goes out, and by which way, could not be read just now: the card (the language and the kind of
 *  the words), the official number, the plan, the owner's personal numbers, or, with two lines, the WhatsApp service. Nothing of this
 *  shop is started, sent or ended then. */
async function contextOf(ownerId: string, prefs: FollowupPrefs): Promise<Ctx | null> {
  const cards = await read<OwnerCard>(`cards?owner_id=eq.${ownerId}&order=created_at.asc&limit=1&select=id,username,company,name,data`);   // cardOf()'s card
  if (!cards) return null;
  const card = cards[0] ?? null;
  const [teams, accounts, word, paid, profs, newest, google] = await Promise.all([
    sellerCard(card) ? [] : read<{ id: string }>(`sales_teams?crm_owner_id=eq.${ownerId}&select=id&limit=1`),
    read<CloudAccount>(`wa_cloud_accounts?owner_id=eq.${ownerId}&select=*`), wordOf(ownerId), paidOf(ownerId),
    // The name, the phone and the card's link that stand in the words (businessContext() and cardLink(), read so that "no answer" is known:
    // a line without its name or link is left out, and a step of one such line ended the follow-up as "no text").
    read<{ name: string; tagline: string | null; phone: string | null }>(`poster_profiles?user_id=eq.${ownerId}&order=is_default.desc,created_at&limit=1&select=name,tagline,phone`),
    read<{ id: string; username: string; data: { company?: string } | null }>(`cards?owner_id=eq.${ownerId}&order=created_at.desc&limit=1&select=id,username,data`),
    read<{ phone: string | null }>(`google_accounts?user_id=eq.${ownerId}&status=eq.ok&select=phone`),
  ]);
  if (!teams || !accounts || !word || !paid || !profs || !newest || !google) return null;
  const biz = { name: profs[0]?.tagline || newest[0]?.data?.company || profs[0]?.name || "our business", phone: google[0]?.phone || profs[0]?.phone || "" };
  const cardUrl = newest[0]?.username ? await publicCardUrl(newest[0].username, newest[0].id).catch(() => null) : "";
  if (cardUrl === null) return null;   // the card's own domain could not be asked
  const kind: FollowupKind = sellerCard(card) || teams.length ? "sales" : "shop", blocked = word.blocked;
  const api = accounts[0]?.enabled ? accounts[0] : null;
  const qr = api ? await qrOn(ownerId, paid.line) : false;
  if (qr === null) return null;
  const cloud = api && !qr ? api : null;
  const expiry = cloud ? null : paid.crm;
  const botSite = String((card?.data as { botSite?: string } | null)?.botSite ?? "").trim();
  // businessContext says "our business" when it knows no name; businessOf() would say "Shubhora" — neither may reach a shop's customer.
  const named = [biz?.name && biz.name !== "our business" ? biz.name : "", card?.company ?? "", card?.name ?? ""].map((s) => String(s).trim()).find(Boolean) ?? "";
  const cardHindi = hindiCard(card);
  return {
    ownerId, prefs, kind, cardHindi, steps: stepsOf(prefs, kind, cardHindi), cloud, cloudToo: cloud ? null : api, expiry, blocked,
    bridgeFollows: await bridgeFollows(ownerId, !!cloud, expiry),
    vars: { business: named || (kind === "sales" ? "Shubhora" : ""), phone: biz?.phone || "", site: /^https?:\/\//.test(botSite) ? botSite : card ? siteOf(card) : "", card: cardUrl, price: kind === "sales" ? SG_PLANS.standard.price : "" },
  };
}
/** The step's words for this lead: the owner's own (in a Marathi / Tamil… customer's language, translated once and kept — text_translations,
 *  migration 0150; the owner's words as they are when the AI or the table is not there), else the defaults in the lead's language
 *  (leads.lang, any of src/lib/langs.ts), else the card's. */
async function textFor(ctx: Ctx, lead: Lead, step: number): Promise<string> {
  const lang: FollowupLang = isLangCode(lead.lang) ? lead.lang : ctx.cardHindi;
  const own = cleanFollowup(ctx.prefs).steps;
  const text = stepsOf(ctx.prefs, ctx.kind, lang)[step]?.text ?? "";
  if (!own.length || !text || typeof lang !== "string" || lang === "hi" || lang === "en") return text;
  return translateOne(ctx.ownerId, lang, `fu.${ctx.kind}.${step}`, text, { tag: "followup-translate" }).catch(() => text);
}

/**
 * Does the owner's WhatsApp bridge already follow up people who wrote in (bridge/index.mjs runFollowups, GET /followups → sending)?
 * null = the WhatsApp service gave no answer: it starts again at every deploy, it is busy, a worker has no room. Nobody knows then. For a
 * START that counts as yes (no double messages; a later run looks again), and nothing is sent meanwhile. It never ENDS anything: until
 * 28 Dec 2026 "no answer" was a yes there too, and one run during a restart ended every follow-up of people who had written in, for
 * good, as "the WhatsApp AI follows them".
 */
async function bridgeFollows(ownerId: string, cloudOn: boolean, expiry: string | null): Promise<boolean | null> {
  if (!expiry) return !cloudOn;
  const r = await bridgeCall(ownerId, expiry, "followups");
  // "sending" = the worker really follows people up now (its own switch, the bot switched on, a plan with AI replies). An older worker
  // answers only "enabled" (the switch alone), which said yes while nothing went out, so the CRM's own follow-up never started (A5).
  if (r.ok) return typeof r.data.sending === "boolean" ? r.data.sending : r.data.enabled !== false;
  // 409 = no number is linked. That is an answer, and it is read as before.
  return r.status === 409 ? !cloudOn : null;
}
/** The bridge manager, like crm-server's bridge(), but a timeout is told apart from "not reached" (a timed-out send may have gone).
 *  status 0 = not reached at all. */
async function bridgeCall(ownerId: string, expiry: string, path: string, body?: unknown): Promise<{ ok: boolean; status: number; timeout: boolean; data: Record<string, unknown> }> {
  try {
    const r = await fetch(`${BRIDGE}/${path}`, {
      method: body === undefined ? "GET" : "POST", cache: "no-store", signal: AbortSignal.timeout(25_000),
      headers: { "X-Shubhora-User": ownerId, "X-Shubhora-Plan-Expires": expiry, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { ok: r.ok, status: r.status, timeout: false, data: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  } catch (e) {
    const n = (e as Error)?.name;
    return { ok: false, status: 0, timeout: n === "TimeoutError" || n === "AbortError", data: { error: "bridge_offline" } };
  }
}

/* ---------------- incoming messages ---------------- */
/** Each phone's incoming messages (newest first) since `since`. null = they could not be read. That is never "nobody wrote": somebody may
 *  have answered or written STOP, so nothing is started and nothing goes out until they can be read again (15 minutes later). */
async function inboundOf(ownerId: string, phones: string[], since: number | null): Promise<Map<string, Inbound[]> | null> {
  const out = new Map<string, Inbound[]>();
  for (const part of chunk([...new Set(phones.filter(Boolean))], 60)) {
    const r = await restAsService<{ phone: string; sent_at: string; text: string | null }[]>(`wa_messages?owner_id=eq.${ownerId}&direction=eq.in&phone=in.${enc(inList(part))}${since ? `&sent_at=gte.${enc(iso(since))}` : ""}&select=phone,sent_at,text&order=sent_at.desc&limit=3000`).catch(() => null);
    if (!r?.ok) return null;
    for (const x of list(r)) { const a = out.get(x.phone) ?? []; a.push({ at: x.sent_at, text: x.text ?? "" }); out.set(x.phone, a); }
  }
  return out;
}
/** Writes the customer's STOP on the lead (every automatic sender reads it there). false = it could not be written: then the notes do
 *  not say "off" either, and whoever asked tries again. */
async function markOptedOut(ownerId: string, lead: Pick<Lead, "id" | "opted_out">): Promise<boolean> {
  if (lead.opted_out) return true;
  const r = await restAsService(`leads?id=eq.${lead.id}&owner_id=eq.${ownerId}`, json({ opted_out: true })).catch(() => null);
  if (!r?.ok) return false;
  await event(ownerId, lead.id, "note", "🛑 They asked to stop messages (STOP) — automatic messages are off");
  return true;
}

/* ---------------- start ---------------- */
type Evidence = { lastIn: Map<string, Inbound>; lastCall: Map<string, string> };
async function evidenceFor(ownerId: string, leads: Lead[]): Promise<Evidence | null> {
  const lastIn = new Map<string, Inbound>(), lastCall = new Map<string, string>();
  const inb = await inboundOf(ownerId, leads.map((l) => l.phone), null); if (!inb) return null;
  for (const [p, a] of inb) if (a[0]) lastIn.set(p, a[0]);
  for (const part of chunk(leads, 60)) {
    const c = await read<{ lead_id: string; started_at: string }>(`crm_calls?owner_id=eq.${ownerId}&lead_id=in.(${part.map((l) => l.id).join(",")})&outcome=in.(${CONNECTED_OUTCOMES.join(",")})&select=lead_id,started_at&order=started_at.desc&limit=3000`);
    if (!c) return null;   // the calls could not be read: that is not "no call connected"
    for (const x of c) if (!lastCall.has(x.lead_id)) lastCall.set(x.lead_id, x.started_at);
  }
  return { lastIn, lastCall };
}

type Start = { lead: Lead; by: StartedBy; at: number; lastInAt: number | null };
/** Which of these leads may start, from when and how; and who said STOP last (to be marked opted out). `since` = only a message /
 *  call after it counts (the cron's 3 days). Anyone who ever wrote in is left alone while the bridge AI follows people up. */
function plan(ctx: Ctx, leads: Lead[], ev: Evidence, since: number): { starts: Start[]; stops: Lead[] } {
  const starts: Start[] = [], stops: Lead[] = [];
  for (const l of leads) {
    const last = ev.lastIn.get(l.phone);
    const inAt = last ? Date.parse(last.at) : NaN;
    const callAt = ev.lastCall.has(l.id) ? Date.parse(ev.lastCall.get(l.id)!) : NaN;
    const hasInbound = Number.isFinite(inAt) && inAt >= since, connectedCall = Number.isFinite(callAt) && callAt >= since;
    const lastInStop = !!last && isStopText(last.text);
    if (lastInStop) { stops.push(l); continue; }
    // Not known whether the linked number's AI follows them: for a start that is a yes (see bridgeFollows).
    const by = startReason({ lead: l, blocked: ctx.blocked.includes(tail10(l.phone)), hasInbound, connectedCall, bridgeFollows: ctx.bridgeFollows !== false, anyInbound: !!last, lastInStop });
    if (!by) continue;
    const at = Math.max(hasInbound ? inAt : 0, connectedCall ? callAt : 0);
    starts.push({ lead: l, by: hasInbound && at === inAt ? "inbound" : "call", at, lastInAt: Number.isFinite(inAt) ? inAt : null });
  }
  return { starts, stops };
}

async function insertStarts(ctx: Ctx, p: { starts: Start[]; stops: Lead[] }): Promise<number> {
  for (const l of p.stops) await markOptedOut(ctx.ownerId, l);
  if (!p.starts.length || !ctx.steps.length) return 0;
  const now = iso(Date.now());
  const rows = p.starts.map((s) => ({ lead_id: s.lead.id, owner_id: ctx.ownerId, step: 0, next_at: iso(firstDue({ startedAt: s.at, day: ctx.steps[0].day, cloud: !!ctx.cloud, lastInAt: s.lastInAt })), started_at: iso(s.at), started_by: s.by, updated_at: now }));
  const r = await restAsService<{ lead_id: string }[]>("crm_followups?on_conflict=lead_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(rows) }).catch(() => null);
  const made = new Set(list(r).map((x) => x.lead_id));
  for (const s of p.starts) if (made.has(s.lead.id)) await event(ctx.ownerId, s.lead.id, "note", `🔁 Auto follow-up started (${s.by === "call" ? "after a connected call" : "they wrote to us first"}) · ${ctx.steps.length} messages`);
  return made.size;
}

/** The cron's pick-up: leads of this owner touched in the last 3 days with no follow-up row yet (a stopped row never restarts). */
async function pickUp(ctx: Ctx, now: number): Promise<number> {
  const since = now - FU_LIMITS.lookbackDays * DAY, s = enc(iso(since));
  const leads = list(await restAsService<Lead[]>(`leads?owner_id=eq.${ctx.ownerId}&status=not.in.(converted,won,lost)&opted_out=is.false&or=(created_at.gte.${s},updated_at.gte.${s},last_message_at.gte.${s},last_call_at.gte.${s})&select=${LEAD_SEL}&order=updated_at.desc&limit=300`).catch(() => null))
    .filter((l) => !blockReason(l, ctx.blocked.includes(tail10(l.phone))));
  if (!leads.length) return 0;
  const have = new Set<string>();
  for (const part of chunk(leads, 100)) for (const x of list(await restAsService<{ lead_id: string }[]>(`crm_followups?lead_id=in.(${part.map((l) => l.id).join(",")})&select=lead_id`).catch(() => null))) have.add(x.lead_id);
  const fresh = leads.filter((l) => !have.has(l.id));
  if (!fresh.length) return 0;
  const ev = await evidenceFor(ctx.ownerId, fresh); return ev ? insertStarts(ctx, plan(ctx, fresh, ev, since)) : 0;
}

/** A connected call was just logged (or a message came in): start this lead's sequence if the rules allow. Never throws. */
export async function maybeStartFollowup(ownerId: string, leadId: string): Promise<void> {
  try {
    const prefs = await followupPrefsOf(ownerId);
    if (!prefs?.on || !(await followupReady())) return;
    if (list(await restAsService<{ lead_id: string }[]>(`crm_followups?lead_id=eq.${leadId}&select=lead_id`)).length) return;
    const lead = list(await restAsService<Lead[]>(`leads?id=eq.${leadId}&owner_id=eq.${ownerId}&select=${LEAD_SEL}&limit=1`))[0];
    if (!lead) return;
    const ctx = await contextOf(ownerId, prefs);
    if (!ctx) return;   // not known just now: the cron picks this lead up (it looks at the last 3 days)
    if (blockReason(lead, ctx.blocked.includes(tail10(lead.phone)))) return;
    const ev = await evidenceFor(ownerId, [lead]); if (ev) await insertStarts(ctx, plan(ctx, [lead], ev, Date.now() - FU_LIMITS.lookbackDays * DAY));
  } catch (e) { console.error("[crm-followup] start", (e as Error).message); }
}

/** A WhatsApp message from this lead was logged (Cloud API): STOP → off; a reply after a send stops the sequence; else it may start. */
export async function onFollowupInbound(ownerId: string, leadId: string | null, text = ""): Promise<void> {
  if (!leadId) return;
  try {
    if (!(await followupReady())) return;
    const row = list(await restAsService<FollowupRow[]>(`crm_followups?lead_id=eq.${leadId}&owner_id=eq.${ownerId}&select=${ROW_SEL}`))[0];
    if (!row) { if (!isStopText(text)) await maybeStartFollowup(ownerId, leadId); return; }
    if (row.stopped_at) return;
    const lead = list(await restAsService<Lead[]>(`leads?id=eq.${leadId}&owner_id=eq.${ownerId}&select=${LEAD_SEL}&limit=1`))[0];
    if (!lead) return;
    const prefs = await followupPrefsOf(ownerId), ctx = prefs && (await contextOf(ownerId, prefs));
    if (!ctx) return;   // not known just now: the cron reads this message itself and does the same (15 minutes)
    await applyVerdict(ctx, row, lead, [{ at: iso(Date.now()), text }]);
  } catch (e) { console.error("[crm-followup] inbound", (e as Error).message); }
}

/** What the lead's messages mean for a running row, done. true = the row was stopped or moved (nothing to send now). */
async function applyVerdict(ctx: Ctx, row: FollowupRow, lead: Lead, inbound: Inbound[], out?: Record<string, number>): Promise<boolean> {
  const v = inboundVerdict({ inbound, startedAt: row.started_at, lastSentAt: row.last_sent_at, bridgeFollows: ctx.bridgeFollows === true });
  if (v === "opted_out") {
    // The STOP on the customer first, the end of the follow-up after it. A row that has ended is never looked at again, so a STOP that
    // could not be written was lost for good, while the notes said "automatic messages are off" and the festival wish still went.
    // Not written = this row waits (nothing goes to them) and the next run writes it.
    if (!(await markOptedOut(ctx.ownerId, lead))) return true;
    await stopRow(lead.id, "opted_out"); if (out) out.stopped += 1; return true;
  }
  // Not known whether the linked number's AI follows them (the WhatsApp service gave no answer): a message of theirs after the start
  // means "the AI has them" or "they answered us", and nobody can say which. Nothing ends and nothing goes out; the next run looks again.
  if (ctx.bridgeFollows === null) return true;
  if (v === "bridge_ai") { await stopRow(lead.id, "bridge_ai"); await event(ctx.ownerId, lead.id, "note", "⏹ Auto follow-up stopped — they wrote in and your WhatsApp AI follows them up"); if (out) out.stopped += 1; return true; }
  if (v === "stop") { await stopReplied(ctx.ownerId, row, lead); if (out) out.replied += 1; return true; }
  if (v === "rebase") {
    const latest = inbound.reduce((m, x) => (Date.parse(x.at) > Date.parse(m.at) ? x : m), inbound[0]);
    await rebase(ctx, row, Date.parse(latest.at));
    return true;
  }
  return false;
}

/** Before the first send, a new message from the lead moves the start to it (the days count from their latest word). */
async function rebase(ctx: Ctx, row: FollowupRow, at: number) {
  const s = ctx.steps[row.step] ?? ctx.steps[0];
  if (!s) return;
  const next = row.step === 0 ? firstDue({ startedAt: at, day: s.day, cloud: !!ctx.cloud, lastInAt: at }) : dueAt(at, s.day, row.last_sent_at ? Date.parse(row.last_sent_at) : null);
  await restAsService(`crm_followups?lead_id=eq.${row.lead_id}&stopped_at=is.null`, json({ started_at: iso(at), next_at: iso(next), updated_at: iso(Date.now()) }));
}

/* ---------------- stop ---------------- */
async function stopRow(leadId: string, reason: string, extra: Record<string, unknown> = {}) {
  const now = iso(Date.now());
  await restAsService(`crm_followups?lead_id=eq.${leadId}&stopped_at=is.null`, json({ stopped_at: now, stop_reason: reason.slice(0, 60), next_at: null, updated_at: now, ...extra }));
}

/** The lead answered a follow-up: stop, a call task for the person holding the lead (else the owner), and tell them. */
async function stopReplied(ownerId: string, row: FollowupRow, lead: Lead) {
  await stopRow(lead.id, "replied");
  const to = lead.assigned_to ?? ownerId;
  const open = list(await restAsService<{ id: string }[]>(`crm_tasks?lead_id=eq.${lead.id}&title=eq.${enc(FU_REPLY_TASK)}&done_at=is.null&select=id&limit=1`).catch(() => null));
  if (!open.length) {
    await restAsService("crm_tasks", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      owner_id: ownerId, lead_id: lead.id, assigned_to: to, created_by: ownerId, kind: "call", source: "auto", title: FU_REPLY_TASK,
      text: `${lead.name || "The customer"} replied after auto follow-up message ${row.sends || row.step}. The automatic messages have stopped — call them back now.`,
      due_at: iso(Date.now()) }) }).catch(() => null);
  }
  await event(ownerId, lead.id, "note", "↩️ Replied to the auto follow-up — automatic messages stopped, call-back task made");
  try {
    await notify(to, "followup_due", {
      title: `Replied to follow-up: ${lead.name || lead.phone}`, body: `${lead.phone} · call them back now`,
      path: `/poster/crm?${to === ownerId ? "" : `team=${ownerId}&`}lead=${lead.id}`, ref: `fu-reply:${lead.id}:${row.started_at}`, channels: ["push"],
    });
  } catch { /* a notification that fails never fails the stop */ }
}

/* ---------------- send ---------------- */
async function event(ownerId: string, leadId: string, kind: string, text: string) {
  await restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, lead_id: leadId, kind, text: text.slice(0, 500) }) }).catch(() => null);
}
async function sentToday(ownerId: string, now: number): Promise<number> {
  const r = await restAsService<{ id: string }[]>(`lead_events?owner_id=eq.${ownerId}&kind=eq.sent&text=like.${enc(`${SENT_MARK}*`)}&created_at=gte.${enc(iso(istDayStart(now)))}&select=id&limit=${FU_LIMITS.perDay + 5}`).catch(() => null);
  return r?.ok ? list(r).length : FU_LIMITS.perDay;   // unknown → nothing goes (safe side)
}

type SendResult = { ok: true; task?: boolean } | { ok: false; timeout?: boolean; error: string };
/** One send. "task" = handed to a person (Cloud API, outside the 24-hour window); "timeout" = it may or may not have gone. */
async function sendOne(ctx: Ctx, lead: Lead, text: string, lastIn: string | null, now: number): Promise<SendResult> {
  const cloud = ctx.cloud ?? (ctx.cloudToo && (await lastLine(ctx.ownerId, lead.phone)) === "cloud" ? ctx.cloudToo : null);
  if (cloud) {
    if (!cloudWindowOpen(lastIn, now)) return { ok: true, task: true };
    try {
      const id = await sendCloud(cloud, lead.phone, { text });
      if (id) await logCloud({ ownerId: ctx.ownerId, cardId: null, phone: lead.phone, waId: id, direction: "out", sender: "bot", text });
      return { ok: true };
    } catch (e) {
      const n = (e as Error)?.name;
      if (n === "TimeoutError" || n === "AbortError") return { ok: false, timeout: true, error: "timeout" };
      return { ok: false, error: friendlyGraphError(e) };
    }
  }
  if (!ctx.expiry) return { ok: false, error: "Sending on WhatsApp opens with the Growth Plan, or with the CRM alone." };
  const r = await bridgeCall(ctx.ownerId, ctx.expiry, "send", { to: lead.phone.replace(/\D/g, ""), text });
  if (r.ok) return { ok: true };
  if (r.timeout) return { ok: false, timeout: true, error: "timeout" };
  return { ok: false, error: r.data.error === "not connected" ? "WhatsApp is not connected." : r.data.error === "bridge_offline" ? "WhatsApp service was offline." : String(r.data.error ?? "Send failed.").slice(0, 120) };
}

type Prep = { ctx: Ctx; leads: Map<string, Lead>; live: FollowupRow[]; oldestDue: number };
/** Phase 1 for one owner (no waiting): pick-ups, then every running row checked — what must stop stops. */
async function prepare(ownerId: string, prefs: FollowupPrefs, now: number, out: Record<string, number>): Promise<Prep | null> {
  const ctx = await contextOf(ownerId, prefs);
  // Not known just now (the database or the WhatsApp service gave no answer): this shop waits for the next run, as it is.
  if (!ctx || ctx.bridgeFollows === null) out.held += 1;
  if (!ctx || !ctx.steps.length) return null;
  out.started += await pickUp(ctx, now);
  const rows = list(await restAsService<FollowupRow[]>(`crm_followups?owner_id=eq.${ownerId}&stopped_at=is.null&select=${ROW_SEL}&order=next_at.asc.nullslast&limit=1000`));
  if (!rows.length) return null;
  const leads = new Map<string, Lead>();
  for (const part of chunk(rows, 100)) {
    const r = await restAsService<Lead[]>(`leads?owner_id=eq.${ownerId}&id=in.(${part.map((x) => x.lead_id).join(",")})&select=${LEAD_SEL}`).catch(() => null);
    if (!r?.ok) return null;   // the customers could not be read: that is not "deleted" (until 28 Dec 2026 every running follow-up of the shop ended here for good)
    for (const l of list(r)) leads.set(l.id, l);
  }
  const oldest = rows.reduce((m, r) => (r.started_at < m ? r.started_at : m), rows[0].started_at);
  // From a day before the oldest start: the last message before a start is read too (a STOP there still counts).
  const inbound = await inboundOf(ownerId, [...leads.values()].map((l) => l.phone), Date.parse(oldest) - 7 * DAY); if (!inbound) return null;
  const live: FollowupRow[] = [];
  for (const row of rows) {
    const lead = leads.get(row.lead_id);
    if (!lead) { await stopRow(row.lead_id, "lead_gone"); out.stopped += 1; continue; }
    const why = blockReason(lead, ctx.blocked.includes(tail10(lead.phone)));
    if (why) { await stopRow(row.lead_id, why); await event(ownerId, lead.id, "note", `⏹ Auto follow-up stopped (${why.replace("_", " ")})`); out.stopped += 1; continue; }
    if (row.started_by === "inbound" && ctx.bridgeFollows) { await stopRow(row.lead_id, "bridge_ai"); out.stopped += 1; continue; }
    if (await applyVerdict(ctx, row, lead, inbound.get(lead.phone) ?? [], out)) continue;
    if (row.step >= ctx.steps.length) { await stopRow(row.lead_id, "done"); continue; }
    live.push(row);
  }
  const due = live.filter((r) => r.next_at && Date.parse(r.next_at) <= now);
  if (!due.length) return null;
  return { ctx, leads, live: due, oldestDue: Math.min(...due.map((r) => Date.parse(r.next_at!))) };
}

/** Phase 2 for one owner: the due rows, a few per run, at a human's pace. */
async function sendFor(p: Prep, deadline: number, out: Record<string, number>) {
  const { ctx } = p, ownerId = ctx.ownerId;
  // "Stop all automatic sending" (the owner's switch): no follow-up goes. The rows stay as they are; phase 1 still stops what must stop.
  // A switch that cannot be read just now is not "off": nothing goes then either.
  let word = await wordOf(ownerId);
  if (!word || word.stopAll) return;
  let budget = sendBudget(await sentToday(ownerId, Date.now()));
  let first = true;
  for (const row of p.live.slice(0, 20)) {
    if (budget <= 0 || Date.now() > deadline) break;
    const label = `${row.step + 1}/${ctx.steps.length}`;
    // Shop without a name: hold (the line on the lead page shows why); nothing that says "Shubhora" or "our business" goes out.
    if (!ctx.vars.business) {
      await restAsService(`crm_followups?lead_id=eq.${row.lead_id}&stopped_at=is.null`, json({ last_error: "no business name", next_at: iso(intoWindow(Date.now() + DAY)), updated_at: iso(Date.now()) }));
      out.failed += 1; continue;
    }
    // Claim the row (a slow run and the next one never send the same step twice).
    const claim = await restAsService<FollowupRow[]>(`crm_followups?lead_id=eq.${row.lead_id}&step=eq.${row.step}&stopped_at=is.null&next_at=lte.${enc(iso(Date.now()))}&select=lead_id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ next_at: iso(Date.now() + 20 * 60_000), updated_at: iso(Date.now()) }) }).catch(() => null);
    if (!list(claim).length) continue;
    if (!first) {
      await sleep(20_000 + Math.floor(Math.random() * 20_000));   // a human's pace between two sends from one number
      word = await wordOf(ownerId);
      if (!word || word.stopAll) break;                             // switched on during the pause, or not readable: this step waits (its claim holds it for 20 minutes)
    }
    // Re-read right before sending: anything may have changed since phase 1 (or during the pause).
    const again = await restAsService<Lead[]>(`leads?id=eq.${row.lead_id}&owner_id=eq.${ownerId}&select=${LEAD_SEL}&limit=1`).catch(() => null);
    if (!again?.ok) continue;   // not readable: this step waits (its claim holds it for 20 minutes)
    const lead = list(again)[0];
    if (!lead) { await stopRow(row.lead_id, "lead_gone"); continue; }
    const why = blockReason(lead, word.blocked.includes(tail10(lead.phone)));
    if (why) { await stopRow(lead.id, why); out.stopped += 1; continue; }
    const wrote = await inboundOf(ownerId, [lead.phone], Date.parse(row.started_at) - 7 * DAY); if (!wrote) continue;
    const fresh = wrote.get(lead.phone) ?? [];
    if (await applyVerdict(ctx, row, lead, fresh, out)) continue;
    const words = await textFor(ctx, lead, row.step);
    const text = fillFollowup(words, { name: lead.name, ...ctx.vars, checklink: /\{checklink\}/i.test(words) ? checkLinkFor(lead.id) : "" });
    if (!text) { await stopRow(lead.id, "no_text"); continue; }
    const t = Date.now(), at = iso(t);
    const res = await sendOne(ctx, lead, text, fresh[0]?.at ?? null, t);
    first = first && res.ok && !!res.task;
    if (res.ok || res.timeout) {
      // A timeout is never retried: the message may have gone — better one missed than two.
      const nx = afterStep({ step: row.step, steps: ctx.steps, startedAt: Date.parse(row.started_at), now: t });
      const task = res.ok && res.task;
      await restAsService(`crm_followups?lead_id=eq.${row.lead_id}&stopped_at=is.null`, json({ step: nx.step, next_at: nx.next_at, sends: row.sends + (task ? 0 : 1), fails: 0, last_error: res.ok ? "" : "timeout", last_sent_at: at, updated_at: at, ...(nx.done ? { stopped_at: at, stop_reason: "done" } : {}) }));
      if (task) {
        await restAsService("crm_tasks", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, lead_id: lead.id, assigned_to: lead.assigned_to ?? ownerId, created_by: ownerId, kind: "whatsapp", source: "auto", title: FU_SEND_TASK, text: text.slice(0, 1000), due_at: at }) }).catch(() => null);
        await event(ownerId, lead.id, "task", `💬 Auto follow-up ${label}: outside WhatsApp's 24-hour window — given as a task to send by hand`);
        out.tasks += 1;
      } else {
        budget -= 1; out[res.ok ? "sent" : "timeouts"] += 1;
        await event(ownerId, lead.id, "sent", `${SENT_MARK} ${label}${res.ok ? "" : " (no answer from WhatsApp — may not have arrived)"}: ${text}`);
        await restAsService(`leads?id=eq.${lead.id}&owner_id=eq.${ownerId}`, json({ last_message_at: at, ...(lead.status === "new" ? { status: "contacted" } : {}) })).catch(() => null);
      }
    } else {
      const nx = afterFailure({ fails: row.fails, step: row.step, steps: ctx.steps, startedAt: Date.parse(row.started_at), now: t, lastSentAt: row.last_sent_at ? Date.parse(row.last_sent_at) : null });
      await restAsService(`crm_followups?lead_id=eq.${row.lead_id}&stopped_at=is.null`, json({ step: nx.step, fails: nx.fails, next_at: nx.next_at, last_error: `${nx.retry ? "" : `step ${row.step + 1} skipped: `}${res.error}`.slice(0, 300), updated_at: at, ...(nx.done ? { stopped_at: at, stop_reason: "failed" } : {}) }));
      if (!nx.retry) await event(ownerId, lead.id, "note", `⚠️ Auto follow-up ${label} skipped: ${res.error}`);
      out.failed += 1;
    }
  }
}

/** Run `fn` over `items`, `n` at a time, starting no new item after `deadline`. Returns the items never started. */
async function pool<T>(items: T[], n: number, deadline: number, fn: (x: T) => Promise<void>): Promise<T[]> {
  let i = 0;
  const worker = async () => { while (i < items.length && Date.now() < deadline) { const x = items[i++]; await fn(x); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return items.slice(i);
}

/** The cron (every 15 min). Phase 1 (checks, pick-ups) for every owner; phase 2 (sends) oldest-waiting owner first. */
export async function runFollowupCron(): Promise<Record<string, number | string | boolean>> {
  const is = await ready();
  if (!is) return { ok: true, skipped: is === null ? "the database gave no answer" : "migration 0116 not run" };
  const start = Date.now();
  const owners = list(await restAsService<{ owner_id: string; crm: { followup?: unknown } | null }[]>(`owner_prefs?select=owner_id,crm&crm->followup->>on=eq.true&limit=5000`))
    .map((o) => ({ id: o.owner_id, p: cleanFollowup(o.crm?.followup ?? {}) })).filter((o) => o.p.on);
  const out: Record<string, number> = { owners: owners.length, started: 0, stopped: 0, replied: 0, sent: 0, timeouts: 0, tasks: 0, failed: 0, notChecked: 0, notServed: 0, held: 0 };   // held: shops that wait because something that decides gave no answer
  const preps: Prep[] = [];
  const missed1 = await pool(owners, 10, start + 150_000, async (o) => {
    try { const p = await prepare(o.id, o.p, Date.now(), out); if (p) preps.push(p); } catch (e) { console.error("[crm-followup] check", o.id.slice(0, 8), (e as Error).message); }
  });
  out.notChecked = missed1.length;
  if (missed1.length) console.warn("[crm-followup] owners not checked this run:", missed1.map((o) => o.id.slice(0, 8)).join(","));
  if (inSendWindow(Date.now())) {
    preps.sort((a, b) => a.oldestDue - b.oldestDue);   // the owner waiting longest goes first, so nobody starves
    const deadline = start + 240_000;
    const missed2 = await pool(preps, 10, deadline, async (p) => {
      try { await sendFor(p, deadline, out); } catch (e) { console.error("[crm-followup] send", p.ctx.ownerId.slice(0, 8), (e as Error).message); }
    });
    out.notServed = missed2.length;
    if (missed2.length) console.warn("[crm-followup] owners not served this run:", missed2.map((p) => p.ctx.ownerId.slice(0, 8)).join(","));
  }
  return { ok: true, window: inSendWindow(start), ...out };
}

/* ---------------- the lead page ---------------- */
export type FollowupView = { ready: boolean; on: boolean; total: number; row: Pick<FollowupRow, "step" | "next_at" | "started_at" | "started_by" | "stopped_at" | "stop_reason" | "last_error" | "sends"> | null };
/** null = it could not be read just now. The page keeps what it shows then: a follow-up that could not be read is not "not started"
 *  (the page offered "Start" over one that was running, and a tap sent its first messages again). */
export async function followupState(ownerId: string, leadId: string): Promise<FollowupView | null> {
  const is = await ready();
  if (is === null) return null;
  if (!is) return { ready: false, on: false, total: 0, row: null };
  const [prefs, found] = await Promise.all([followupPrefsOf(ownerId), read<FollowupRow>(`crm_followups?lead_id=eq.${leadId}&owner_id=eq.${ownerId}&select=${ROW_SEL}`)]);
  if (!prefs || !found) return null;
  const row = found[0] ?? null;
  const total = stepsOf(prefs, "shop", true).length;   // the owner's steps, else the defaults (same count in every kind / language)
  return { ready: true, on: prefs.on, total, row: row && { step: row.step, next_at: row.next_at, started_at: row.started_at, started_by: row.started_by, stopped_at: row.stopped_at, stop_reason: row.stop_reason, last_error: row.last_error, sends: row.sends } };
}

/** false = it is not stopped (the database gave no answer, or 0116 is not run): the page must not look as if it were. */
export async function stopFollowup(ownerId: string, leadId: string): Promise<boolean> {
  if (!(await followupReady())) return false;
  const r = await restAsService<{ lead_id: string }[]>(`crm_followups?lead_id=eq.${leadId}&owner_id=eq.${ownerId}&stopped_at=is.null&select=lead_id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ stopped_at: iso(Date.now()), stop_reason: "manual", next_at: null, updated_at: iso(Date.now()) }) }).catch(() => null);
  if (!r?.ok) return false;
  if (list(r).length) await event(ownerId, leadId, "note", "⏹ Auto follow-up stopped by hand");
  return true;
}

/** From the first step again — only under the same start rules (they wrote first, or a call connected; any time, not just 3 days). */
export async function restartFollowup(ownerId: string, leadId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  // What could not be read is said so: not "switched off", not "lead not found", not "the AI follows them".
  const is = await ready();
  if (is === null) return { ok: false, error: FU_TRY_AGAIN };
  if (!is) return { ok: false, error: "Run migration 0116 first." };
  const prefs = await followupPrefsOf(ownerId);
  if (!prefs) return { ok: false, error: FU_TRY_AGAIN };
  if (!prefs.on) return { ok: false, error: "Auto follow-up is off — switch it on in CRM → Settings." };
  const found = await read<Lead>(`leads?id=eq.${leadId}&owner_id=eq.${ownerId}&select=${LEAD_SEL}&limit=1`);
  if (!found) return { ok: false, error: FU_TRY_AGAIN };
  const lead = found[0];
  if (!lead) return { ok: false, error: "Lead not found." };
  const ctx = await contextOf(ownerId, prefs);
  if (!ctx) return { ok: false, error: FU_TRY_AGAIN };
  const why = blockReason(lead, ctx.blocked.includes(tail10(lead.phone)));
  if (why) return { ok: false, error: `Not allowed for this customer (${why.replace("_", " ")}).` };
  const ev = await evidenceFor(ownerId, [lead]);
  if (!ev) return { ok: false, error: "Their messages and calls could not be read just now. Please try again." };
  const pl = plan(ctx, [lead], ev, 0);
  if (pl.stops.length) { await markOptedOut(ownerId, lead); return { ok: false, error: "They asked to stop messages (STOP)." }; }
  const p = pl.starts[0];
  if (!p) return { ok: false, error: !ev.lastIn.has(lead.phone) ? "Only after they wrote to you first or a call with them connected."
    : ctx.bridgeFollows === null ? "WhatsApp gave no answer just now, so nobody can say whether its AI already follows them up. Please try again in a few minutes."
    : ctx.bridgeFollows ? "They wrote in, and your WhatsApp AI already follows such people up — so this is not started (no double messages)." : "Only after they wrote to you first or a call with them connected." };
  const now = Date.now(), at = iso(now);
  const r = await restAsService("crm_followups?on_conflict=lead_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({
    lead_id: lead.id, owner_id: ownerId, step: 0, next_at: iso(firstDue({ startedAt: now, day: ctx.steps[0].day, cloud: !!ctx.cloud, lastInAt: p.lastInAt })), started_at: at, started_by: "manual",
    stopped_at: null, stop_reason: "", last_error: "", sends: 0, fails: 0, last_sent_at: null, updated_at: at }) });
  if (!r.ok) return { ok: false, error: "Could not start. Please try again." };
  await event(ownerId, lead.id, "note", `🔁 Auto follow-up restarted by hand · ${ctx.steps.length} messages`);
  return { ok: true };
}
