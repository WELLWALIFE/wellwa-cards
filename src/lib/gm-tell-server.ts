// "Tell the manager, it does it" (owner, 24 Dec 2026), the server part: the owner's sentence → what they want (one AI call that only
// picks from the list in src/lib/gm-tell-calc.ts) → the real record found by the app itself → a card that says exactly what will
// change → the owner's yes → the work, done by the SAME path the screen uses (the app's own API, called as the owner, so every check,
// plan lock and side effect is the screen's own) → a line in gm_commands, with what is needed to take it back.
// Nothing is done without the owner's tap, except the small kinds the owner has switched on, inside their limits (gm-own-calc.ts; all off
// at the start): those are done at once and shown as done, with "take it back" where the work has one. The AI never sees an id and its words are never written to a record unchecked.
// Before migration 0129 runs, tellReady() is false and nothing here is reached. Server only.
import { createHash } from "node:crypto";
import { kindOf, sayTime } from "@/lib/partner-calc";
import { svc as rest } from "@/lib/service";
import { cleanNote, friendReply, rememberNotes, type Note } from "@/lib/partner-talk";
import { cleanLimits } from "@/lib/gm-calc";
import { mayDo } from "@/lib/gm-own-calc";
import { talkText, type Said } from "@/lib/mgr-talk";
import { applyEdits, type EditOp } from "@/lib/card-edits";
import type { EditLang } from "@/lib/card-edit-ai";
import { ITEM_COLS, billTotals, cleanLine, comboOff, itemTitle, lowToOrder, type ItemRow, type MsCombo } from "@/lib/mobile";
import type { Card } from "@/lib/types";
import { applySeo, cleanSeoWords, seoGaps, seoLeftLines, seoLines, type SeoFacts } from "@/lib/seo-fix";
import { catalogueOf } from "@/lib/catalogue";
import { cardProducts } from "@/lib/product-page";
import { evenOut } from "@/lib/card-products";
import { listFollows, siteFollows } from "@/lib/products-follow";
import { cleanRule, ruleRoom, ruleWhen } from "@/lib/gm-rules-calc";
import { addRule, pauseRule, removeRule, rulesOf, rulesReady } from "@/lib/gm-rules-server";
import { partnerSpeak } from "@/lib/partner-server";
import { calendarLink, type Draft, type WriteWant } from "@/lib/gm-help-calc";
import { outsideOf } from "@/lib/outside-help";
import { findTool, groupText, guideOf, guideText, startText, toolAt, lineToSkip, setupSaid } from "@/lib/gm-guide";
import { setupView, type SetupFacts, type SetupKey } from "@/lib/setup-all";
import { TOOL_COUNT, TOOL_GROUPS } from "@/lib/tool-catalog";
import type { WebAnswer } from "@/lib/web-ask";
import { TASKS_A_DAY, type Can, type StartOut } from "@/lib/live-browser";
import {
  BIZ_NAMES, BIZ_STORE, PLACE_NAMES, STAGES, atIso, billLine, billPhone, cleanPhone, cleanRouted, clip, istDay, modeName, norm, nowLine, paiseOf, pick, priceText, routerInput, routerSystem, rs, sayNone, sayWhich, screenLink,
  bizValue, daySay, daysBetween, showPhone, siteWarnings, stars, splitPay, stageName, taskName, whenSay, withRupee,
  type BillType, type BizField, type Link, type Picked, type Place, type ReplyPlan, type Plan, type Reply, type Result, type Shown, type Status, type TellCard, type Want,
} from "@/lib/gm-tell-calc";

/* ---------------- what it works with ---------------- */
export type ApiAnswer<T> = { ok: boolean; status: number; data: T | null; error: string };
/** The app's own API, called as the owner (the same request the screen makes). */
export type Api = <T = Record<string, unknown>>(path: string, init?: { method?: string; json?: unknown; ms?: number }) => Promise<ApiAnswer<T>>;
export type Shop = { open: boolean; items: ItemRow[]; multi: boolean; gstOn: boolean; stateCode: string; combos: MsCombo[] };
export type Hands = {
  api: Api;
  /** The AI that reads the owner's sentence: the parsed JSON it answered with, or null. `hard`: the light one could not place it, the
   *  strong one thinks about it. */
  route: (system: string, input: string, hard?: boolean) => Promise<unknown>;
  /** The owner's words about the website → checked operations (src/lib/card-edit-ai.ts). */
  siteOps: (card: Card, words: string, lang: EditLang) => Promise<{ ops: EditOp[]; summary: string } | null>;
  /** A question about the business, answered from the records (answerOwner, src/lib/ai-manager.ts). */
  answer: (question: string, mem?: Mem | null) => Promise<string>;
  /** Looked up on public web pages (src/lib/web-ask.ts): the answer and the pages it stands on. */
  web: (question: string, links: string[]) => Promise<WebAnswer>;
  /** A mail, a message or a letter written for the owner to send themself (src/lib/gm-write.ts). null = it could not be written. */
  write: (want: WriteWant, said: string, mem?: Mem | null) => Promise<Draft | null>;
  /** A question about the app itself, answered from the app's own knowledge in the manager's voice (src/lib/gm-know-server.ts): the
   *  words and the screen to open ("" = none). null, or left out = the tool's fixed card is said. */
  guide?: (question: string, about: string, mem?: Mem | null) => Promise<{ text: string; href: string } | null>;
  /** The business plan in the talk (lib/gm-plan-server.ts planTalk): its next question, or the plan once everything is asked.
   *  null, or left out = the owner is sent to the plan's own page. */
  bizPlan?: (said: string) => Promise<{ text: string; done: boolean } | null>;
  /** The Google Business Profile that is linked: its name, "" when none is. */
  googleName: () => Promise<string>;
  /** A Google Form's questions written and kept for the owner to look at (src/lib/gform-server.ts): its name, "" = it could not be done. */
  gform: (about: string) => Promise<string>;
  /** Talk, not work (a greeting, tiredness, worry, thanks) and what could not be placed: the manager answers as a friend. `fallback` is
   *  what to say when its AI gives no answer. Left out: friendReply (src/lib/partner-talk.ts) is used. */
  talk?: (said: string, fallback: string) => Promise<string>;
  /** The AI Manager's people (the ones who are active). */
  team: () => Promise<{ people: { id: string; name: string }[] }>;
  /** The bill book: open on this plan or not, its items, and what a bill's total needs. */
  shop: () => Promise<Shop>;
  /** The CRM's own stage names, the owner's rule for each stage (`text`: a message to the customer; `task`: a follow-up it sets), and
   *  whether a won lead is asked for a review. */
  crm: () => Promise<{ names: Record<string, string>; rules: Record<string, { text: string; task: string }>; reviewAsk: boolean }>;
  /** "free" = no plan that covers posters. */
  plan: () => Promise<string>;
  /** "free" = no paid plan: changing the website by telling it is locked on the screen too (src/app/poster/card/page.tsx). */
  sitePlan: () => Promise<string>;
  /** Writes business details on the account (patchBusinessMeta, src/lib/card-inputs.ts): merged key by key. */
  bizMeta: (patch: Record<string, string>) => Promise<boolean>;
  /** A blog article written for this business about a topic (the AI writes; nothing is saved). null when it could not be written. */
  blog: (topic: string, biz: { name: string; about: string }, hi: boolean) => Promise<{ title: string; body: string } | null>;
  /** What Setup knows of the business, for Google (src/lib/seo-fix.ts). null when it could not be read. */
  seoFacts: () => Promise<SeoFacts | null>;
  /** The title and the description Google shows, written from the facts only (the AI writes; nothing is saved). The raw answer, or null. */
  seoWords: (f: SeoFacts & { about: string; products: string[] }, lang: string) => Promise<unknown>;
  /** The live-window browser (src/lib/live-browser.ts): is it on for this shop, start a job on another website, and one line on the job
   *  that runs now. Left out = not there: the AI is not offered it. */
  browse?: { can: () => Promise<Can>; start: (job: string, site: string) => Promise<StartOut>; progress: () => Promise<string> };
  /** Where the account's set-up stands (src/lib/setup-state-server.ts, setupFull), for "where do I begin".
   *  Left out: the Set-up page is pointed to. */
  setup?: () => Promise<SetupFacts>;
  /** Puts set-up lines aside ("not now") or takes them up again; answers with all that are aside, null = not kept. */
  setupSkip?: (keys: SetupKey[], on: boolean) => Promise<SetupKey[] | null>;
  /** The manager's own name, for its words about itself. */
  name?: () => Promise<string>;
};
/** What it knows when a sentence comes: the talk before (src/lib/mgr-talk.ts) and its notes about the owner (partner-talk.ts; null = that
 *  table is not there yet). */
export type Mem = { talk: Said[]; notes: Note[] | null };
export type Ctx = { ownerId: string; hi: boolean; hands: Hands };
/** One request's context: what is read once is not read again. */
export function ctxOf(ownerId: string, hi: boolean, hands: Hands): Ctx {
  const once = <T,>(f: () => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
  return { ownerId, hi, hands: { ...hands, team: once(hands.team), shop: once(hands.shop), crm: once(hands.crm), plan: once(hands.plan), sitePlan: once(hands.sitePlan) } };
}
/** The app's own API on this machine, with the owner's own login (the way src/lib/site-preview-server.ts calls the build). */
export function ownApi(token: string): Api {
  const origin = `http://127.0.0.1:${process.env.PORT || 3001}`;
  return async <T,>(path: string, init: { method?: string; json?: unknown; ms?: number } = {}): Promise<ApiAnswer<T>> => {
    try {
      const r = await fetch(`${origin}${path}`, { method: init.method ?? (init.json === undefined ? "GET" : "POST"), cache: "no-store", signal: AbortSignal.timeout(init.ms ?? 45_000),
        headers: { Authorization: `Bearer ${token}`, ...(init.json === undefined ? {} : { "Content-Type": "application/json" }) }, body: init.json === undefined ? undefined : JSON.stringify(init.json) });
      const text = await r.text();
      let data: T | null = null;
      try { data = text ? (JSON.parse(text) as T) : null; } catch { data = null; }
      const said = data as { message?: unknown; error?: unknown } | null;
      return { ok: r.ok, status: r.status, data, error: r.ok ? "" : String(said?.message ?? said?.error ?? "").slice(0, 300) };
    } catch { return { ok: false, status: 0, data: null, error: "" }; }
  };
}

type Row = { id: string; owner_id: string; said: string; kind: string; plan: Plan; card: TellCard; undo?: Record<string, unknown> | null; can_undo: boolean; status: Status; result: Result; created_at: string; decided_at: string | null; claimed_at: string | null };

const enc = encodeURIComponent, MIN = 60_000, HOUR = 3600_000;
/** A card waits this long for its yes; what was done can be taken back for this long. */
const WAIT = 30 * MIN, UNDO = 24 * HOUR;
/** Work that has been "being done" for this long never came back (the server was restarted in the middle of it). */
const STUCK = 10 * MIN;
const COLS = "id,owner_id,said,kind,plan,card,can_undo,status,result,created_at,decided_at,claimed_at";
const list = <T,>(r: { data: T[] | null } | null | undefined): T[] => (r && Array.isArray(r.data) ? r.data : []);
const T = (hi: boolean, h: string, e: string) => (hi ? h : e);
const back = { Prefer: "return=representation" }, quiet = { Prefer: "return=minimal" };
const sha = (v: unknown) => createHash("sha1").update(JSON.stringify(v ?? null)).digest("hex");
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/* ---------------- its own table ---------------- */
let ready = false;
/** false until migration 0129 has run (remembered once it has). */
export async function tellReady(): Promise<boolean> {
  if (ready) return true;
  const r = await rest("gm_commands?select=id&limit=1").catch(() => null);
  ready = !!r?.ok;
  return ready;
}
function shown(r: Row, now = Date.now()): Shown {
  const old = now - Date.parse(r.created_at) > WAIT;
  // Not shown as "being done" for ever: the owner is told to look at the screen (the words are the screen's, in their language).
  const stuck = r.status === "doing" && now - Date.parse(r.claimed_at ?? r.decided_at ?? r.created_at) > STUCK;
  return { id: r.id, said: r.said, kind: r.kind, card: r.card, result: stuck ? { ...(r.result ?? {}), text: "", keep: undefined } : r.result ?? {}, at: r.created_at,
    status: r.status === "waiting" && old ? "expired" : stuck ? "failed" : r.status,
    can_undo: r.status === "done" && r.can_undo && !!r.decided_at && now - Date.parse(r.decided_at) < UNDO };
}
const rowOf = async (ownerId: string, id: string, withUndo = false) => list(await rest<Row[]>(`gm_commands?id=eq.${id}&owner_id=eq.${ownerId}&select=${COLS}${withUndo ? ",undo" : ""}&limit=1`).catch(() => null))[0] ?? null;
/** The row moved from one state to the next, only if it still stands in the first: a second tap finds nothing to move. */
async function claim(ownerId: string, id: string, from: Status, to: Status, more = ""): Promise<Row | null> {
  const r = await rest<Row[]>(`gm_commands?id=eq.${id}&owner_id=eq.${ownerId}&status=eq.${from}${more}&select=${COLS},undo`, { method: "PATCH", headers: back, body: JSON.stringify({ status: to, claimed_at: new Date().toISOString(), ...(from === "waiting" ? { decided_at: new Date().toISOString() } : {}) }) }).catch(() => null);
  return list(r)[0] ?? null;
}
async function finish(row: Row, patch: Partial<Pick<Row, "status" | "result" | "undo" | "can_undo">>): Promise<Shown> {
  const r = await rest<Row[]>(`gm_commands?id=eq.${row.id}&owner_id=eq.${row.owner_id}&select=${COLS}`, { method: "PATCH", headers: back, body: JSON.stringify(patch) }).catch(() => null);
  return shown(list(r)[0] ?? { ...row, ...patch } as Row);
}
/** The last things it was told, newest first. */
export async function tellList(ownerId: string): Promise<Shown[]> {
  return list(await rest<Row[]>(`gm_commands?owner_id=eq.${ownerId}&status=neq.refused&select=${COLS}&order=created_at.desc&limit=10`).catch(() => null)).map((r) => shown(r));
}

/* ---------------- the records it reads ---------------- */
type CardRow = { id: string; username: string; active: boolean | null; data: Card };
const liveOf = (r: CardRow): Card => ({ ...(r.data as Card), id: r.id, username: r.username, active: r.active ?? true });
const cardRow = async (ownerId: string, id?: string) => list(await rest<CardRow[]>(`cards?owner_id=eq.${ownerId}${id ? `&id=eq.${id}` : "&order=created_at.desc"}&limit=1&select=id,username,active,data`).catch(() => null))[0] ?? null;
/** The card row as the app's publishCard (src/lib/cloud.ts) and the WhatsApp bot's publish (src/lib/wa-onboard.ts) write it.
 *  Answers with the data as the database now holds it. */
async function saveCard(ownerId: string, id: string, card: Card): Promise<Card | null> {
  const safe = (c: string | undefined, d = "#6d28d9") => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? (c as string) : d);
  const data: Card = { ...card, themeColor: safe(card.themeColor), avatarColor: safe(card.avatarColor, safe(card.themeColor)) };
  const row = { name: data.name, job_title: data.jobTitle, company: data.company, tagline: data.tagline, about: data.about, theme_color: data.themeColor, avatar_url: data.avatarUrl ?? null, cover_url: data.coverUrl ?? null, active: data.active, data };
  const r = await rest<{ data: Card }[]>(`cards?id=eq.${id}&owner_id=eq.${ownerId}&select=data`, { method: "PATCH", headers: back, body: JSON.stringify(row) }).catch(() => null);
  return r?.ok ? list(r)[0]?.data ?? null : null;
}
/** A product changed in the list: the website follows here, so it does on WhatsApp too, where no screen is open to do it. (In the app the
 *  screen looks once more, `sync: "products"`, and then finds nothing left to do.) */
const siteToo = (ownerId: string) => siteFollows(ownerId, (card) => saveCard(ownerId, card.id, card));
type Product = { id: string; name: string; price: string | null; mrp: string | null; active: boolean | null };
const productsOf = async (ownerId: string) => list(await rest<Product[]>(`poster_products?user_id=eq.${ownerId}&order=sort,created_at&select=id,name,price,mrp,active&limit=300`).catch(() => null));
const itemById = async (ownerId: string, id: string) => list(await rest<ItemRow[]>(`ms_items?id=eq.${id}&owner_id=eq.${ownerId}&select=${ITEM_COLS}&limit=1`).catch(() => null))[0] ?? null;
/** The item's own fields, as the Items screen sends them all when one is changed (the save is a whole-row save). */
const itemBody = (i: ItemRow) => ({ id: i.id, kind: i.kind, category: i.category, name: i.name, brand: i.brand, model: i.model, variant: i.variant, price_paise: i.price_paise, mrp_paise: i.mrp_paise, cost_paise: i.cost_paise,
  barcode: i.barcode, low_qty: i.low_qty, fits: i.fits ?? [], warranty_months: i.warranty_months, gst_bp: i.gst_bp, hsn: i.hsn, serial: i.serial });
const profileOf = async (ownerId: string) => list(await rest<{ id: string; name: string }[]>(`poster_profiles?user_id=eq.${ownerId}&select=id,name&order=is_default.desc,created_at.asc&limit=1`).catch(() => null))[0] ?? null;
type Lead = { id: string; name: string; phone: string; status: string; city: string; assigned_to?: string | null };
/** The lead the owner means: by its number when they said digits, else by its name. */
async function findLead(ownerId: string, who: string, alt: string): Promise<Picked<Lead & { more?: string }>> {
  for (const q of [who, alt]) {
    const clean = q.replace(/[,.()"\\*:%]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!clean) continue;
    const d0 = clean.replace(/\D/g, ""), digits = d0.length > 10 ? d0.slice(-10) : d0;
    const or = digits.length >= 6 ? `phone.ilike.${enc(`*${digits}*`)},alt_phone.ilike.${enc(`*${digits}*`)}` : `name.ilike.${enc(`*${clean}*`)}`;
    const found = list(await rest<Lead[]>(`leads?owner_id=eq.${ownerId}&or=(${or})&select=id,name,phone,status,city,assigned_to&order=updated_at.desc&limit=6`).catch(() => null));
    if (found.length === 1) return { one: found[0] };
    if (found.length > 1) {
      const exact = found.filter((l) => norm(l.name ?? "") === norm(clean));
      if (exact.length === 1) return { one: exact[0] };
      return { many: found.slice(0, 5).map((l) => ({ ...l, name: l.name || showPhone(l.phone), more: [showPhone(l.phone), l.city].filter(Boolean).join(", ") })) };
    }
  }
  return { none: true };
}

/* ---------------- from the owner's sentence to a card ---------------- */
type Out = { plan: Plan; card: TellCard } | { ask: string } | { no: string; link?: Link };
type BizNow = { setup?: { address?: string; about?: string; map?: string; gstin?: string; aboutGuessed?: boolean }; facts?: { hours?: string; upi?: string; whatsapp?: string; since?: string; areas?: string; social?: Record<string, string | undefined> } };
/** One business detail as it stands now (the same read the Setup screen makes). null = it could not be read. */
export async function bizNow(api: Api, field: BizField): Promise<{ was: string; guessed: boolean } | null> {
  const r = await api<BizNow>("/api/card/facts");
  if (!r.ok || !r.data) return null;
  const s = r.data.setup ?? {}, f = r.data.facts ?? {};
  const was = field === "address" ? s.address : field === "about" ? s.about : field === "map" ? s.map : field === "gstin" ? s.gstin
    : field === "instagram" || field === "facebook" || field === "youtube" ? f.social?.[field] : f[field];
  return { was: String(was ?? "").trim(), guessed: field === "about" && !!s.aboutGuessed };
}
/** Writes one business detail where it is kept. "" clears it. */
export async function bizWrite(hands: Pick<Hands, "api" | "bizMeta">, field: BizField, value: string): Promise<ApiAnswer<unknown>> {
  if (BIZ_STORE[field] === "meta") { const ok = await hands.bizMeta(field === "about" ? { about: value, aboutMade: "" } : { [field]: value }).catch(() => false); return { ok, status: ok ? 200 : 502, data: null, error: "" }; }
  const facts = field === "instagram" || field === "facebook" || field === "youtube" ? { social: { [field]: value } } : { [field]: value };
  return hands.api("/api/card/facts", { method: "PATCH", json: { facts } });
}
export const BIZ_ASK: Record<BizField, [string, string]> = {
  address: ["पूरा पता बताएँ (दुकान / मकान नंबर, गली, इलाक़ा)।", "Tell me the full address (shop / house number, street, area)."],
  hours: ["खुलने और बंद होने का समय बताएँ, जैसे: सोम–शनि सुबह 10 से रात 8, रविवार बंद।", "Tell me the opening and closing time, like: Mon–Sat 10 am to 8 pm, Sunday closed."],
  about: ["अपने काम के बारे में दो–तीन वाक्य बताएँ: क्या करते हैं, किसके लिए, और आपकी ख़ास बात।", "Tell me two or three sentences about the business: what you do, for whom, and what is special."],
  map: ["Google Maps का लिंक भेजें (Maps में अपनी जगह खोलें → Share → लिंक कॉपी)।", "Send the Google Maps link (open your place in Maps → Share → copy link)."],
  gstin: ["यह GST नंबर सही नहीं लगता: 15 अक्षर का पूरा नंबर बताएँ, जैसे 06ABCDE1234F1Z5।", "That does not look like a GST number: tell me all 15 characters, like 06ABCDE1234F1Z5."],
  upi: ["यह UPI ID सही नहीं लगती: पूरी ID बताएँ, जैसे name@okhdfcbank।", "That does not look like a UPI ID: tell me the whole ID, like name@okhdfcbank."],
  whatsapp: ["WhatsApp का 10 अंकों का मोबाइल नंबर बताएँ।", "Tell me the 10-digit mobile number of the WhatsApp."],
  instagram: ["Instagram का लिंक या नाम (@के बाद वाला) बताएँ।", "Tell me the Instagram link or handle."],
  facebook: ["Facebook पेज का लिंक या नाम बताएँ।", "Tell me the Facebook page's link or name."],
  youtube: ["YouTube चैनल का लिंक या नाम बताएँ।", "Tell me the YouTube channel's link or handle."],
  since: ["किस साल से काम कर रहे हैं? साल बताएँ, जैसे 2012।", "Since which year? Tell me the year, like 2012."],
  areas: ["किन इलाक़ों या शहरों में काम करते हैं?", "Which areas or cities do you serve?"],
};

async function planFor(ctx: Ctx, w: Want): Promise<Out> {
  const { ownerId, hi, hands } = ctx;
  const noShop = (): Out => ({ no: T(hi, "बिल बुक (Bills & accounts) आपके अभी के प्लान में नहीं है।", "The bill book (Bills & accounts) is not in your plan yet."), link: screenLink("plan", hi) });
  switch (w.do) {
    case "site_edit": {
      if ((await hands.sitePlan()) === "free") return { no: T(hi, "वेबसाइट को बोलकर बदलना paid plan में मिलता है।", "Changing the website by telling it is part of the paid plan."), link: screenLink("plan", hi) };
      const row = await cardRow(ownerId);
      if (!row) return { no: T(hi, "आपकी वेबसाइट अभी बनी नहीं है। पहले उसे बना लें:", "Your website is not made yet. Make it first:"), link: { href: "/poster/card/build", label: T(hi, "वेबसाइट बनाएँ", "Make the website") } };
      const card = liveOf(row), site = card.site as { hero?: { slides?: unknown[] }; advanced?: unknown; advancedOn?: boolean } | undefined;
      const lang: EditLang = card.language === "en" ? "en" : card.language === "hinglish" ? "hinglish" : card.language ? "hi" : hi ? "hi" : "en";
      const r = await hands.siteOps(card, w.words, lang).catch(() => null);
      if (!r) return { no: T(hi, "AI ने जवाब नहीं दिया। एक बार फिर बोलें।", "The AI did not answer. Say it once more.") };
      // The business's name is also kept in Setup, and Setup writes it over the website's: it is changed there, for everywhere at once.
      const named = r.ops.some((o) => o.op === "set_identity" && o.company);
      const ops = r.ops.map((o): EditOp | null => { if (o.op !== "set_identity") return o; const { company: _c, ...rest0 } = o; void _c; return Object.keys(rest0).length > 1 ? rest0 : null; }).filter((o): o is EditOp => !!o);
      const done = applyEdits(card, ops, hi ? "hi" : "en");
      const nameNote = T(hi, "कारोबार का नाम ‘सेटअप’ में बदलें, ताकि हर जगह एक साथ बदले।", "Change the business name in Setup, so it changes everywhere at once.");
      if (!done.applied) return named ? { no: nameNote, link: screenLink("setup", hi) }
        : { no: T(hi, `यह बदलाव मैं यहाँ से नहीं कर पाया${r.summary ? ` (${r.summary})` : ""}। वेबसाइट एडिटर में हो जाएगा:`, `I could not make this change from here${r.summary ? ` (${r.summary})` : ""}. The website editor can:`), link: screenLink("website", hi) };
      const warn = [...siteWarnings(ops, { slides: Array.isArray(site?.hero?.slides) ? site.hero.slides.length : 0, premium: !!site?.advanced && site.advancedOn !== false }, hi), ...(named ? [nameNote] : [])];
      return { plan: { do: "site_edit", cardId: row.id, username: row.username, ops }, card: { title: T(hi, "वेबसाइट में यह बदलेगा", "This will change on your website"), lines: done.notes, ...(warn.length ? { warn } : {}), undo: true } };
    }
    case "price": {
      if (w.price === null) return { ask: T(hi, `${w.name} का नया दाम कितना रखना है?`, `What should the new price of ${w.name} be?`) };
      if (w.mrp !== null && w.mrp < w.price) return { ask: T(hi, "MRP दाम से कम है। सही दाम और MRP बताएँ।", "The MRP is lower than the price. Tell me the right price and MRP.") };
      const [products, shop] = await Promise.all([w.where === "bill" ? Promise.resolve([] as Product[]) : productsOf(ownerId), w.where === "site" ? Promise.resolve(null) : hands.shop()]);
      const onSite = pick(products.map((p) => ({ ...p, more: withRupee(p.price ?? "") })), w.name, w.alt);
      const inBook = pick((shop?.open ? shop.items : []).map((i) => ({ ...i, id: i.id, name: itemTitle(i), more: rs(i.price_paise) })), w.name, w.alt);
      if ("many" in onSite) return { ask: sayWhich(w.name, onSite.many, hi) };
      if ("many" in inBook) return { ask: sayWhich(w.name, inBook.many, hi) };
      if (w.where === "bill" && shop && !shop.open) return noShop();
      if ("none" in onSite && "none" in inBook) return { ask: sayNone(w.name, T(hi, "आपके प्रोडक्ट या बिल बुक के सामान", "your products or bill-book items"), hi) };
      const p = "one" in onSite ? onSite.one : null, i = "one" in inBook ? inBook.one : null, paise = paiseOf(w.price);
      const site = p ? { id: p.id, was: p.price ?? "", wasMrp: p.mrp ?? "", next: priceText(p.price ?? "", w.price), nextMrp: w.mrp !== null ? String(w.mrp) : null } : null;
      const bill = i ? { id: i.id, was: i.price_paise, wasMrp: i.mrp_paise } : null;
      const same = (!site || (site.next === site.was.replace(/^(?:₹|rs\.?|inr)\s*/i, "").trim() && site.nextMrp === null)) && (!bill || (bill.was === paise && (w.mrp === null || bill.wasMrp === paiseOf(w.mrp))));
      if (same) return { no: T(hi, `${p?.name ?? i?.name} का दाम पहले से ${rs(paise)} है।`, `The price of ${p?.name ?? i?.name} is already ${rs(paise)}.`) };
      const lines = [
        ...(site ? [`${T(hi, "प्रोडक्ट में", "In Products")}: ${withRupee(site.was) || "—"} → ${withRupee(site.next)}`, ...(site.nextMrp !== null ? [`${T(hi, "प्रोडक्ट में MRP", "MRP in Products")}: ${withRupee(site.wasMrp) || "—"} → ${withRupee(site.nextMrp)}`] : [])] : []),
        ...(bill ? [`${T(hi, "बिल बुक में", "In the bill book")}: ${rs(bill.was)} → ${rs(paise)}`, ...(w.mrp !== null ? [`${T(hi, "बिल बुक में MRP", "MRP in the bill book")}: ${rs(bill.wasMrp)} → ${rs(paiseOf(w.mrp))}`] : [])] : []),
      ];
      const warn = w.mrp === null && bill && bill.wasMrp > 0 && paise > bill.wasMrp ? [T(hi, `नया दाम MRP (${rs(bill.wasMrp)}) से ज़्यादा है।`, `The new price is above the MRP (${rs(bill.wasMrp)}).`)] : [];
      return { plan: { do: "price", name: p?.name ?? i?.name ?? w.name, price: w.price, mrp: w.mrp, site, bill }, card: { title: T(hi, `दाम बदलेगा: ${p?.name ?? i?.name}`, `New price: ${p?.name ?? i?.name}`), lines, ...(warn.length ? { warn } : {}), undo: true } };
    }
    case "product_add": {
      if (w.mrp !== null && w.price !== null && w.mrp < w.price) return { ask: T(hi, "MRP दाम से कम है। सही दाम और MRP बताएँ।", "The MRP is lower than the price. Tell me the right price and MRP.") };
      const had = (await productsOf(ownerId)).find((p) => norm(p.name) === norm(w.name));
      if (had) return { no: T(hi, `“${had.name}” पहले से आपके प्रोडक्ट में है। दाम बदलना हो तो बोलें: “${had.name} का दाम … कर दो”।`, `"${had.name}" is already in your products. To change its price say: "make the price of ${had.name} …".`) };
      const benefits = w.about ? [clip(w.about, 80)] : [];
      return { plan: { do: "product_add", name: w.name, price: w.price !== null ? String(w.price) : "", mrp: w.mrp !== null ? String(w.mrp) : "", benefits },
        card: { title: T(hi, "नया प्रोडक्ट जुड़ेगा", "A new product will be added"), undo: true,
          lines: [`${w.name}${w.price !== null ? ` — ${rs(paiseOf(w.price))}` : ""}${w.mrp !== null ? ` (MRP ${rs(paiseOf(w.mrp))})` : ""}`, ...benefits, T(hi, "फ़ोटो बाद में ‘प्रोडक्ट’ की स्क्रीन पर लगा दें।", "Add its photo later on the Products screen.")] } };
    }
    case "product_off": {
      const got = pick((await productsOf(ownerId)).filter((p) => p.active !== false).map((p) => ({ ...p, more: withRupee(p.price ?? "") })), w.name, w.alt);
      if ("many" in got) return { ask: sayWhich(w.name, got.many, hi) };
      if ("none" in got) return { ask: sayNone(w.name, T(hi, "आपके चालू प्रोडक्ट", "your products that are on"), hi) };
      return { plan: { do: "product_off", id: got.one.id, name: got.one.name }, card: { title: T(hi, `प्रोडक्ट बंद होगा: ${got.one.name}`, `This product will be switched off: ${got.one.name}`), undo: true,
        lines: [T(hi, "बंद प्रोडक्ट वेबसाइट पर नहीं दिखता।", "A product that is off does not show on the website."),
          T(hi, "यह मिटेगा नहीं: प्रोडक्ट की सूची में ‘बंद’ रहेगा और जब चाहें फिर चालू हो जाएगा।", "It is not deleted: it stays in your products, switched off, and can be switched on again.")] } };
    }
    case "item_add": {
      const shop = await hands.shop();
      if (!shop.open) return noShop();
      if (w.price === null) return { ask: T(hi, `${w.name} का बेचने का दाम कितना है?`, `What is the selling price of ${w.name}?`) };
      const had = shop.items.find((i) => norm(itemTitle(i)) === norm(w.name) || norm(i.name) === norm(w.name));
      if (had) return { no: T(hi, `“${itemTitle(had)}” पहले से बिल बुक में है। उसका दाम या स्टॉक बदलना हो तो वही बोलें।`, `"${itemTitle(had)}" is already in the bill book. Tell me if its price or stock should change.`) };
      return { plan: { do: "item_add", name: w.name, price: paiseOf(w.price), qty: w.qty ?? 0 }, card: { title: T(hi, "नया सामान बिल बुक में जुड़ेगा", "A new item will go into the bill book"), undo: true,
        lines: [`${w.name} — ${rs(paiseOf(w.price))}`, ...(w.qty ? [T(hi, `शुरुआती स्टॉक: ${w.qty}`, `Opening stock: ${w.qty}`)] : []), ...(shop.gstOn ? [T(hi, "GST 18% लगेगा (नए सामान की तय दर)। अलग हो तो ‘सामान’ की स्क्रीन पर बदल दें।", "GST will be 18% (the rate a new item starts with). Change it on the Items screen if it is different.")] : [])] } };
    }
    case "stock": {
      const shop = await hands.shop();
      if (!shop.open) return noShop();
      if (w.qty === null) return { ask: T(hi, `${w.name} की गिनती कितनी लिखनी है?`, `What count should I write for ${w.name}?`) };
      const got = pick(shop.items.filter((i) => i.kind !== "service").map((i) => ({ ...i, name: itemTitle(i), more: String(i.qty) })), w.name, w.alt);
      if ("many" in got) return { ask: sayWhich(w.name, got.many, hi) };
      if ("none" in got) return { ask: sayNone(w.name, T(hi, "बिल बुक के सामान", "the bill-book items"), hi) };
      const i = got.one;
      if (i.serial) return { no: T(hi, `${i.name} IMEI / सीरियल वाला सामान है: उसकी गिनती IMEI जोड़ने से बदलती है।`, `${i.name} is an IMEI / serial item: its count changes by adding its IMEIs.`), link: screenLink("items", hi) };
      if (shop.multi) return { no: T(hi, "आपकी एक से ज़्यादा branch हैं: गिनती branch के हिसाब से ‘सामान’ की स्क्रीन पर बदलें।", "You have more than one branch: change the count branch by branch on the Items screen."), link: screenLink("items", hi) };
      const next = w.mode === "set" ? w.qty : w.mode === "add" ? i.qty + w.qty : i.qty - w.qty;
      if (next < 0) return { ask: T(hi, `${i.name} स्टॉक में सिर्फ़ ${i.qty} हैं। कितने कम करने हैं?`, `Only ${i.qty} of ${i.name} are in stock. How many fewer?`) };
      if (next > 1e6) return { ask: T(hi, "यह गिनती बहुत बड़ी है। सही संख्या बताएँ।", "That count is too large. Tell me the right number.") };
      if (next === i.qty) return { no: T(hi, `${i.name} की गिनती पहले से ${i.qty} है।`, `The count of ${i.name} is already ${i.qty}.`) };
      return { plan: { do: "stock", id: i.id, name: i.name, mode: w.mode, qty: w.qty, was: i.qty, next }, card: { title: T(hi, `स्टॉक की गिनती बदलेगी: ${i.name}`, `The stock count will change: ${i.name}`), undo: true,
        lines: [`${i.qty} → ${next}`, ...(w.mode === "add" ? [T(hi, "यह सिर्फ़ गिनती बदलता है। माल ख़रीदा है तो ‘ख़रीद’ में उसका बिल चढ़ाएँ, तभी लागत और सप्लायर का हिसाब बनेगा।", "This only changes the count. If goods were bought, enter the purchase in Purchase, so the cost and the supplier's account are kept.")] : [])] } };
    }
    case "poster_make": {
      if ((await hands.plan()) === "free") return { no: T(hi, "अपने idea का पोस्टर paid plan में मिलता है।", "A poster from your own idea is part of the paid plan."), link: screenLink("plan", hi) };
      const prof = await profileOf(ownerId);
      if (!prof) return { no: T(hi, "पहले पोस्टर का सेटअप पूरा कर लें:", "Finish the poster setup first:"), link: screenLink("poster", hi) };
      const info = await hands.api<{ price?: number; credits?: number }>("/api/poster/idea");
      if (!info.ok) return { no: T(hi, "अभी क्रेडिट नहीं देख पाया। थोड़ी देर में फिर बोलें।", "I could not read your credits just now. Try again in a little while.") };
      const price = Number(info.data?.price ?? 2), credits = Number(info.data?.credits ?? 0);
      if (credits < price) return { no: T(hi, `इस पोस्टर में ${price} क्रेडिट लगते हैं, आपके पास ${credits} हैं।`, `This poster takes ${price} credits; you have ${credits}.`), link: screenLink("credits", hi) };
      return { plan: { do: "poster_make", profile: prof.id, idea: w.idea }, card: { title: T(hi, "नया पोस्टर बनेगा", "A new poster will be made"), undo: false, cost: T(hi, `ख़र्च: ${price} क्रेडिट (अभी आपके पास ${credits})`, `Cost: ${price} credits (you have ${credits})`),
        lines: [`${T(hi, "विषय", "About")}: “${w.idea}”`, `${T(hi, "किसके नाम से", "In the name of")}: ${prof.name}`, T(hi, "बनने में क़रीब एक मिनट लगता है।", "It takes about a minute.")] } };
    }
    case "poster_words": {
      if ((await hands.plan()) === "free") return { no: T(hi, "पोस्टर बदलना paid plan में मिलता है।", "Changing a poster is part of the paid plan."), link: screenLink("plan", hi) };
      const prof = await profileOf(ownerId), date = istDay();
      const poster = prof ? list(await rest<{ id: string; style: string }[]>(`posters?profile_id=eq.${prof.id}&for_date=eq.${date}&select=id,style&limit=1`).catch(() => null))[0] : null;
      if (!prof || !poster) return { no: T(hi, "आज का पोस्टर अभी बना नहीं है। पहले होम पर उसे बनने दें, फिर बोलें।", "Today's poster is not made yet. Let it be made on Home first, then tell me."), link: screenLink("poster", hi) };
      const ai = poster.style === "signature-ai";
      const overrides = { ...(w.title ? { title: clip(w.title, 40) } : {}), ...(w.sub ? { sub: clip(w.sub, 48) } : {}), ...(w.offer ? { custom: clip(w.offer, 60) } : {}) }, note = ai ? clip(w.note, 300) : "";
      if (!Object.keys(overrides).length && !note) return { no: T(hi, "आज का पोस्टर AI तस्वीर वाला नहीं है, इसलिए नोट से उसकी तस्वीर नहीं बदलेगी। हेडिंग, छोटी लाइन या ऑफ़र बदलना हो तो बताएँ।", "Today's poster is not an AI picture, so a note will not change its picture. Tell me if the heading, the small line or the offer should change."), link: screenLink("poster", hi) };
      const info = await hands.api<{ credits?: number; freeFix?: boolean; price?: number }>(`/api/poster/remake?profile=${prof.id}&date=${date}`);
      if (!info.ok) return { no: T(hi, "अभी क्रेडिट नहीं देख पाया। थोड़ी देर में फिर बोलें।", "I could not read your credits just now. Try again in a little while.") };
      const fix = ai && info.data?.freeFix === true, price = ai && !fix ? Number(info.data?.price ?? 1) : 0, credits = Number(info.data?.credits ?? 0);
      if (credits < price) return { no: T(hi, `नई AI तस्वीर में ${price} क्रेडिट लगता है, आपके पास ${credits} हैं।`, `A new AI picture takes ${price} credit; you have ${credits}.`), link: screenLink("credits", hi) };
      return { plan: { do: "poster_words", profile: prof.id, date, overrides, note, fix }, card: { title: T(hi, "आज का पोस्टर बदलेगा", "Today's poster will change"), undo: false,
        cost: price ? T(hi, `ख़र्च: ${price} क्रेडिट (अभी आपके पास ${credits})`, `Cost: ${price} credit (you have ${credits})`) : fix ? T(hi, "आज का एक मुफ़्त सुधार लगेगा, कोई क्रेडिट नहीं।", "Today's one free remake is used: no credit.") : T(hi, "कोई ख़र्च नहीं।", "No cost."),
        lines: [...(overrides.title ? [`${T(hi, "हेडिंग", "Heading")}: “${overrides.title}”`] : []), ...(overrides.sub ? [`${T(hi, "छोटी लाइन", "Small line")}: “${overrides.sub}”`] : []), ...(overrides.custom ? [`${T(hi, "ऑफ़र", "Offer")}: “${overrides.custom}”`] : []), ...(note ? [`${T(hi, "तस्वीर के लिए", "For the picture")}: “${note}”`] : []),
          T(hi, "पहले नया पोस्टर आपको दिखाऊँगा। ‘यही रखो’ दबाने पर ही आज का पोस्टर बदलेगा।", "I will show you the new poster first. Today's poster changes only when you tap Keep this.")] } };
    }
    case "lead_add": {
      const phone = cleanPhone(w.phone);
      if (!phone) return { ask: T(hi, `${w.name || "लीड"} का मोबाइल नंबर बताएँ (10 अंक)।`, `Tell me the mobile number of ${w.name || "the lead"} (10 digits).`) };
      const had = list(await rest<{ id: string; name: string }[]>(`leads?owner_id=eq.${ownerId}&phone=eq.${enc(phone)}&select=id,name&limit=1`).catch(() => null))[0];
      if (had) return { no: T(hi, `यह नंबर पहले से आपके लीड में है${had.name ? `: ${had.name}` : ""}।`, `This number is already in your leads${had.name ? `: ${had.name}` : ""}.`), link: { href: `/poster/crm?lead=${had.id}`, label: T(hi, "लीड खोलें", "Open the lead") } };
      return { plan: { do: "lead_add", name: w.name, phone, city: w.city, note: w.note }, card: { title: T(hi, "नया लीड जुड़ेगा", "A new lead will be added"), undo: false,
        lines: [[w.name || T(hi, "(नाम नहीं बताया)", "(no name given)"), showPhone(phone), w.city].filter(Boolean).join(" — "), ...(w.note ? [`${T(hi, "नोट", "Note")}: ${w.note}`] : [])] } };
    }
    case "lead_note": case "lead_stage": case "lead_task": {
      const got = await findLead(ownerId, w.who, w.alt);
      if ("many" in got) return { ask: sayWhich(w.who, got.many, hi) };
      if ("none" in got) return { ask: T(hi, `“${w.who}” नाम का लीड नहीं मिला। पूरा नाम या मोबाइल नंबर बताएँ।`, `I could not find a lead called "${w.who}". Tell me the full name or the mobile number.`) };
      const l = got.one, name = l.name || showPhone(l.phone);
      if (w.do === "lead_note") return { plan: { do: "lead_note", id: l.id, name, note: w.note }, card: { title: T(hi, `${name} पर नोट लिखा जाएगा`, `A note will be written on ${name}`), lines: [`“${w.note}”`], undo: false } };
      if (w.do === "lead_task") {
        if (!w.at) return { ask: T(hi, `${name} के लिए कब याद दिलाना है? दिन और समय बताएँ।`, `When should I remind you about ${name}? Tell me the day and time.`) };
        const due = atIso(w.at);
        if (Date.parse(due) < Date.now() - 5 * MIN) return { ask: T(hi, "यह समय निकल चुका है। आगे का दिन और समय बताएँ।", "That time has passed. Tell me a day and time ahead.") };
        const title = w.title || taskName(w.type, hi);
        return { plan: { do: "lead_task", id: l.id, name, type: w.type, title, due }, card: { title: T(hi, `याद लगेगी: ${name}`, `A follow-up will be set: ${name}`), lines: [`${taskName(w.type, hi)}${title !== taskName(w.type, hi) ? `: ${title}` : ""}`, `${T(hi, "कब", "When")}: ${whenSay(due, hi)}`], undo: false } };
      }
      const crm = await hands.crm(), names = crm.names;
      if (!w.stage) return { ask: T(hi, `${name} को किस स्टेज में डालना है? ${STAGES.map((k) => stageName(k, names, hi)).join(", ")}`, `Which stage should ${name} go to? ${STAGES.map((k) => stageName(k, names, hi)).join(", ")}`) };
      if (l.status === w.stage) return { no: T(hi, `${name} पहले से “${stageName(w.stage, names, hi)}” में है।`, `${name} is already in "${stageName(w.stage, names, hi)}".`) };
      const ruleOf = (k: string) => ({ text: (crm.rules[k]?.text ?? "").trim(), task: (crm.rules[k]?.task ?? "").trim() });
      const rule = l.phone ? ruleOf(w.stage).text : "", sets = ruleOf(w.stage).task;
      const warn = [
        ...(rule ? [T(hi, `इस स्टेज पर आपका अपना नियम चलेगा: ग्राहक को यह WhatsApp जाएगा — “${rule.slice(0, 160)}”`, `Your own rule for this stage will run: the customer gets this WhatsApp — "${rule.slice(0, 160)}"`)] : []),
        ...(w.stage === "converted" && l.phone && crm.reviewAsk ? [T(hi, "ग्राहक से review माँगने का संदेश भी जाएगा (आपकी सेटिंग चालू है)।", "The customer will also be asked for a review (your setting is on).")] : []),
      ];
      // Going back is offered only where going back sends nothing to the customer.
      // (and sets no follow-up a second time): the stage it came from has no rule of the owner's at all.
      const quietBack = !ruleOf(l.status).text && !ruleOf(l.status).task && !(l.status === "converted" && crm.reviewAsk);
      return { plan: { do: "lead_stage", id: l.id, name, from: l.status, to: w.stage, reason: w.stage === "lost" ? w.reason : "", back: quietBack }, card: { title: T(hi, `${name}: स्टेज बदलेगी`, `${name}: the stage will change`), undo: quietBack,
        lines: [`${stageName(l.status, names, hi)} → ${stageName(w.stage, names, hi)}`, ...(w.stage === "lost" && w.reason ? [`${T(hi, "वजह", "Reason")}: ${w.reason}`] : []),
          ...(sets ? [T(hi, `आपके नियम से इस स्टेज पर यह याद भी लगेगी: “${sets}”`, `Your rule for this stage also sets this follow-up: "${sets}"`)] : []),
          ...(w.stage === "visit_fixed" && l.assigned_to ? [T(hi, "जिसे यह लीड दिया गया है, उसे ऐप में ख़बर मिल जाएगी।", "The person this lead is given to gets a notice in the app.")] : [])], ...(warn.length ? { warn } : {}) } };
    }
    case "bill": {
      const shop = await hands.shop();
      if (!shop.open) return noShop();
      if (shop.multi) return { no: T(hi, "आपकी एक से ज़्यादा branch हैं: बिल किस branch से बनेगा यह ‘नया बिल’ की स्क्रीन पर चुना जाता है।", "You have more than one branch: which branch a bill comes from is chosen on the New bill screen."), link: screenLink("bill", hi) };
      const named = shop.items.map((i) => ({ ...i, name: itemTitle(i), more: rs(i.price_paise) }));
      const lines: { itemId: string; name: string; qty: number; price: number }[] = [], warn: string[] = [];
      const paper = PAPER_NAMES[w.type];
      for (const l of w.lines) {
        const got = pick(named, l.name, l.alt);
        if ("many" in got) return { ask: sayWhich(l.name, got.many, hi) };
        if ("none" in got) {
          if (l.price === null) return { ask: T(hi, `“${l.name}” बिल बुक के सामान में नहीं है। सही नाम बताएँ, या इसका दाम बताएँ तो इसी नाम से बिल में लिख दूँगा।`, `"${l.name}" is not among the bill-book items. Tell me the exact name, or its price and I will write it on the bill by this name.`) };
          lines.push({ itemId: "", name: l.name, qty: l.qty, price: paiseOf(l.price) });
          continue;
        }
        const i = got.one;
        if (i.serial && w.type === "challan") return { no: T(hi, `${i.name} IMEI / सीरियल वाला सामान है: इसका चालान ‘काग़ज़’ की स्क्रीन पर नंबर लिखकर बनता है।`, `${i.name} is an IMEI / serial item: its challan is made on the papers screen with the number written.`), link: screenLink("papers", hi) };
        if (i.serial && !paper) return { no: T(hi, `${i.name} IMEI / सीरियल वाला सामान है: इसका बिल ‘नया बिल’ की स्क्रीन पर IMEI स्कैन करके बनता है।`, `${i.name} is an IMEI / serial item: its bill is made on the New bill screen by scanning the IMEI.`), link: screenLink("bill", hi) };
        const price = l.price !== null ? paiseOf(l.price) : i.price_paise;
        if (!price) return { ask: T(hi, `${i.name} का दाम बिल बुक में नहीं लिखा है। किस दाम पर बिल बनाना है?`, `${i.name} has no price in the bill book. At what price should I bill it?`) };
        if ((w.type === "sale" || w.type === "challan") && i.kind !== "service" && i.qty < l.qty) warn.push(T(hi, `${i.name}: स्टॉक में सिर्फ़ ${i.qty} लिखे हैं, ${w.type === "challan" ? "चालान" : "बिल"} ${l.qty} का है।`, `${i.name}: only ${i.qty} are in stock; the ${w.type === "challan" ? "challan" : "bill"} is for ${l.qty}.`));
        lines.push({ itemId: i.id, name: i.name, qty: l.qty, price });
      }
      let phone = w.phone ? billPhone(w.phone) : "", fromCrm = false;
      if (w.phone && !phone) return { ask: T(hi, "ग्राहक का मोबाइल नंबर ठीक नहीं लगा। 10 अंक का नंबर बताएँ।", "The customer's mobile number does not look right. Tell me the 10-digit number.") };
      // The number is taken from the CRM only when the name there is exactly the one said: a bill never gets another person's number.
      if (!phone && w.customer) { const got = await findLead(ownerId, w.customer, ""); if ("one" in got && norm(got.one.name ?? "") === norm(w.customer) && billPhone(got.one.phone)) { phone = billPhone(got.one.phone); fromCrm = true; } }
      const paid = w.type === "sale" ? w.paid : "";
      if (w.type === "sale" && !paid && !phone) return { ask: T(hi, "पैसे मिल गए (नकद / UPI / कार्ड / बैंक) या उधार है? उधार हो तो ग्राहक का मोबाइल नंबर भी बताएँ।", "Did the money come (cash / UPI / card / bank) or is it on credit? For credit, tell me the customer's mobile number too.") };
      if (paper && !w.customer && !phone) return { ask: T(hi, `${paper.hi} किसके नाम का बनाना है?`, `Whose name goes on the ${paper.en}?`) };
      const discount = paiseOf(w.discount), sum = billSum(lines, discount, paper ? { ...shop, combos: [] } : shop);
      if (sum.total <= 0) return { ask: T(hi, "बिल की रक़म शून्य आ रही है। सामान, गिनती और दाम दोबारा बताएँ।", "The bill comes to zero. Tell me the items, the count and the price again.") };
      const est = w.type === "estimate";
      return { plan: { do: "bill", type: w.type, customer: w.customer, phone, lines, discount, paid, total: sum.total },
        card: { title: paper ? T(hi, `${paper.hi} बनेगा`, `The ${paper.en} will be made`) : est ? T(hi, "एस्टिमेट बनेगा", "An estimate will be made") : T(hi, "बिल बनेगा", "A bill will be made"), undo: true, ...(warn.length ? { warn } : {}), lines: [
          ...(w.customer || phone ? [`${T(hi, "ग्राहक", "Customer")}: ${[w.customer, phone ? `${showPhone(phone)}${fromCrm ? T(hi, " (नंबर CRM से)", " (number from the CRM)") : ""}` : ""].filter(Boolean).join(" — ")}`] : []),
          ...lines.map(billLine),
          ...(discount ? [`${T(hi, "छूट", "Discount")}: ${rs(Math.min(discount, sum.gross))}`] : []), ...(sum.combo ? [`${T(hi, "Combo की छूट", "Combo offer")}: ${rs(sum.combo)}`] : []),
          `${T(hi, "कुल", "Total")}: ${rs(sum.total)}`,
          ...(w.type === "challan" ? [T(hi, "चालान बनते ही स्टॉक घट जाएगा।", "The stock goes down as soon as the challan is made.")] : []),
          ...(est || paper ? [] : [paid ? T(hi, `भुगतान: ${modeName(paid, hi)}, पूरा`, `Paid in full: ${modeName(paid, hi)}`) : T(hi, `उधार: ${rs(sum.total)} बाकी रहेगा`, `On credit: ${rs(sum.total)} stays due`), T(hi, "बिल बनते ही स्टॉक घट जाएगा।", "The stock goes down as soon as the bill is made.")]),
          T(hi, "ग्राहक को कोई मैसेज नहीं जाएगा।", "No message goes to the customer."),
        ] } };
    }
    case "bill_pay": {
      const shop = await hands.shop();
      if (!shop.open) return noShop();
      if (w.amount === null) return { ask: T(hi, `${w.who} से कितने रुपये मिले?`, `How much did ${w.who} pay?`) };
      if (!w.mode) return { ask: T(hi, "पैसे कैसे मिले: नकद, UPI, कार्ड या बैंक में?", "How did the money come: cash, UPI, card or bank?") };
      type Due = { id: string; code: string; customer_name: string; customer_phone: string; balance_paise: number };
      let due: Due[] = [];
      for (const q of [w.who, w.alt]) {
        const clean = q.replace(/[^A-Za-z0-9 ऀ-ॿ/]/g, " ").replace(/\s+/g, " ").trim().slice(0, 30);
        if (!clean) continue;
        const digits = clean.replace(/\D/g, "");
        due = list(await rest<Due[]>(`ms_bills?owner_id=eq.${ownerId}&kind=eq.sale&status=eq.open&balance_paise=gt.0&or=(customer_name.ilike.${enc(`*${clean}*`)},customer_phone.ilike.${enc(`*${digits.length >= 6 ? digits.slice(-10) : clean}*`)},code.ilike.${enc(`*${clean}*`)})&select=id,code,customer_name,customer_phone,balance_paise&order=created_at.asc&limit=20`).catch(() => null));
        if (due.length) break;
      }
      if (!due.length) return { ask: T(hi, `“${w.who}” के नाम कोई उधार बिल नहीं मिला। बिल पर लिखा नाम, मोबाइल या बिल नंबर बताएँ।`, `I found no bill with money due for "${w.who}". Tell me the name on the bill, the mobile or the bill number.`) };
      const key = (b: Due) => b.customer_phone.replace(/\D/g, "").slice(-10) || norm(b.customer_name);
      const groups = [...new Set(due.map(key))];
      if (groups.length > 1) return { ask: sayWhich(w.who, groups.slice(0, 5).map((k) => { const of = due.filter((b) => key(b) === k); return { name: of[0].customer_name || showPhone(of[0].customer_phone), more: `${showPhone(of[0].customer_phone)} · ${rs(of.reduce((a, b) => a + b.balance_paise, 0))}` }; }), hi) };
      const owed = due.reduce((a, b) => a + b.balance_paise, 0), parts = splitPay(due.map((b) => ({ id: b.id, code: b.code, balance: b.balance_paise })), paiseOf(w.amount));
      const who = due[0].customer_name || showPhone(due[0].customer_phone);
      if (!parts) return { ask: T(hi, `${who} पर कुल ${rs(owed)} ही बाकी है। कितने रुपये जमा करने हैं?`, `${who} owes ${rs(owed)} in all. How much should I enter?`) };
      return { plan: { do: "bill_pay", who, mode: w.mode, parts: parts.map(({ id, code, paise }) => ({ id, code, paise })) }, card: { title: T(hi, `${who} से ${rs(paiseOf(w.amount))} मिले (${modeName(w.mode, hi)})`, `${rs(paiseOf(w.amount))} received from ${who} (${modeName(w.mode, hi)})`), undo: false,
        lines: [...parts.map((p) => `${T(hi, "बिल", "Bill")} ${p.code}: ${rs(p.paise)} ${T(hi, "जमा", "entered")} — ${p.left ? T(hi, `${rs(p.left)} बाकी रहेगा`, `${rs(p.left)} stays due`) : T(hi, "पूरा चुकता", "fully paid")}`),
          T(hi, "यह यहाँ से वापस नहीं होता: ग़लती हो तो ‘बिल’ की स्क्रीन पर ठीक करें।", "This cannot be taken back from here: correct a mistake on the Bills screen.")] } };
    }
    case "work": {
      const team = await hands.team();
      if (!team.people.length) return { no: T(hi, "AI Manager में अभी आपकी टीम का कोई व्यक्ति नहीं जुड़ा है। पहले उन्हें जोड़ें:", "No one of your team is in the AI Manager yet. Add them first:"), link: screenLink("manager", hi) };
      const got = pick(team.people, w.to, w.alt);
      if ("many" in got) return { ask: sayWhich(w.to, got.many, hi) };
      if ("none" in got) return { ask: sayNone(w.to, T(hi, "आपकी टीम", "your team"), hi) };
      const due = w.at ? atIso(w.at) : null;
      if (due && Date.parse(due) < Date.now() - 5 * MIN) return { ask: T(hi, "यह समय निकल चुका है। काम कब तक होना है?", "That time has passed. By when should the work be done?") };
      return { plan: { do: "work", personId: got.one.id, name: got.one.name, title: w.title, due }, card: { title: T(hi, `${got.one.name} को काम जाएगा`, `Work will go to ${got.one.name}`), undo: false,
        lines: [`“${w.title}”`, ...(due ? [`${T(hi, "कब तक", "By")}: ${whenSay(due, hi)}`] : []),
          T(hi, "काम उनकी सूची में जुड़ेगा, और AI Manager का WhatsApp जुड़ा है तो उन्हें संदेश भी जाएगा।", "The work goes on their list, and they get a message too if the AI Manager's WhatsApp is linked.")] } };
    }
    case "remind": {
      // A reminder that repeats (the caring partner): every clock time, the weekdays and the last day go on the card as they will be saved.
      if (w.repeat) {
        const times = w.times ?? [], days = w.repeat === "daily" ? w.days ?? [] : [], until = w.until && w.until >= istDay() ? w.until : "";
        if (!times.length) return { ask: T(hi, `“${w.title}” के लिए कितने बजे याद दिलाऊँ?`, `At what time shall I remind you about “${w.title}”?`) };
        const dn = hi ? ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const often = w.repeat === "daily" ? (days.length ? days.map((d) => dn[d]).join(", ") : T(hi, "रोज़", "Every day")) : w.repeat === "weekly" ? T(hi, "हर हफ़्ते", "Every week") : T(hi, "हर महीने", "Every month");
        return { plan: { do: "remind", title: w.title, due: null, repeat: w.repeat, times, days, until, kind: w.kind ?? "" }, card: { title: T(hi, "आपकी याद लिखी जाएगी", "Your reminder will be written"), undo: false,
          lines: [`${kindOf(w.kind).emoji} “${w.title}”`, `${T(hi, "कब", "When")}: ${often} · ${times.map((t) => sayTime(t, !hi)).join(", ")}`, ...(until ? [`${T(hi, "कब तक", "Until")}: ${daySay(until, hi)}`] : [])] } };
      }
      const due = w.at ? atIso(w.at) : null;
      if (due && Date.parse(due) < Date.now() - 5 * MIN) return { ask: T(hi, "यह समय निकल चुका है। कब याद दिलाना है?", "That time has passed. When should I remind you?") };
      return { plan: { do: "remind", title: w.title, due, ...(w.kind ? { kind: w.kind } : {}) }, card: { title: T(hi, "आपका अपना काम लिखा जाएगा", "Your own to-do will be written"), undo: false,
        lines: [`“${w.title}”`, due ? `${T(hi, "कब", "When")}: ${whenSay(due, hi)}` : T(hi, "समय नहीं बताया: AI Manager → ‘मेरा काम’ की सूची में रहेगा।", "No time given: it stays on the AI Manager → My work list.")] } };
    }
    case "post_today": {
      const prof = await profileOf(ownerId);
      if (!prof) return { no: T(hi, "पहले पोस्टर का सेटअप पूरा कर लें:", "Finish the poster setup first:"), link: screenLink("poster", hi) };
      type Acc = { id: string; provider: string; name?: string | null; username?: string | null; status?: string; is_active?: boolean | null };
      const [accs, goog] = await Promise.all([hands.api<{ accounts?: Acc[] }>("/api/social/accounts"), hands.api<{ connected?: boolean; status?: string }>("/api/google/status")]);
      if (!accs.ok && !goog.ok) return { no: T(hi, "आपके सोशल अकाउंट अभी खुल नहीं पाए। थोड़ी देर में फिर बोलें।", "I could not read your social accounts just now. Tell me again in a little while.") };
      const wanted = (pl: Place) => !w.where.length || w.where.includes(pl);
      let accounts = (accs.data?.accounts ?? []).filter((a) => (a.provider === "facebook" || a.provider === "instagram") && isId(a.id) && a.is_active !== false && a.status === "ok" && wanted(a.provider))
        .slice(0, 6).map((a) => ({ id: a.id, provider: a.provider as Place, name: String(a.name || a.username || "").slice(0, 60) }));
      let google = goog.ok && !!goog.data?.connected && goog.data.status === "ok" && wanted("google");
      if (!accounts.length && !google) return { no: T(hi, "यह अभी चालू नहीं है: कोई सोशल अकाउंट जुड़ा नहीं, या उसका लॉगिन ख़त्म हो गया है। यहाँ जोड़ लीजिए, फिर मुझे दोबारा बोलिए, मैं कर दूँगा:", "No social account is connected for this, or its login has run out. Connect it first:"), link: screenLink("social", hi) };
      const t = await hands.api<{ poster?: { id?: string; title?: string; caption?: string | null }; error?: string }>(`/api/poster/today?profile=${prof.id}`, { ms: 240_000 });
      const poster = t.data?.poster?.id;
      if (!t.ok || !isId(poster)) return t.status === 402 ? { no: T(hi, "रोज़ का पोस्टर paid plan में मिलता है।", "The daily poster is part of the paid plan."), link: screenLink("plan", hi) }
        : t.status === 409 ? { no: T(hi, "आज का दिन ‘पोस्टर नहीं’ पर रखा हुआ है।", "Today is set to “no poster”."), link: screenLink("calendar", hi) }
        : { no: T(hi, "आज का पोस्टर अभी नहीं मिल पाया। थोड़ी देर में फिर बोलें।", "I could not get today's poster just now. Tell me again in a little while."), link: screenLink("poster", hi) };
      // Where it has already gone today is not sent again.
      const st = await hands.api<{ posted?: Record<string, string> }>(`/api/social/post-status?poster_id=${poster}`);
      const gone = st.ok ? (Object.keys(st.data?.posted ?? {}) as Place[]) : [];
      const again = [...new Set([...accounts.filter((a) => gone.includes(a.provider)).map((a) => a.provider), ...(google && gone.includes("google") ? ["google" as Place] : [])])];
      accounts = accounts.filter((a) => !gone.includes(a.provider)); if (gone.includes("google")) google = false;
      if (!accounts.length && !google) return { no: T(hi, `आज का पोस्टर ${again.map((x) => PLACE_NAMES[x]).join(", ")} पर पहले ही जा चुका है।`, `Today's poster has already gone to ${again.map((x) => PLACE_NAMES[x]).join(", ")}.`) };
      let caption = String(t.data?.poster?.caption ?? "").trim().slice(0, 2000), save = false;
      if (!caption) { const c = await hands.api<{ caption?: string }>("/api/poster/caption", { json: { poster_id: poster, ai: true } }); caption = String(c.data?.caption ?? "").trim().slice(0, 2000); save = !!caption; }
      const where = [...accounts.map((a) => `${PLACE_NAMES[a.provider]}${a.name ? ` (${a.name})` : ""}`), ...(google ? ["Google"] : [])];
      return { plan: { do: "post_today", poster, title: String(t.data?.poster?.title ?? "").slice(0, 120), caption, save, accounts, google }, card: { title: T(hi, "आज का पोस्टर पोस्ट होगा", "Today's poster will be posted"), undo: false,
        lines: [`${T(hi, "कहाँ", "Where")}: ${where.join(", ")}`, ...(t.data?.poster?.title ? [`${T(hi, "पोस्टर", "Poster")}: ${clip(String(t.data.poster.title), 80)}`] : []), caption ? `${T(hi, "साथ में लिखा जाएगा", "Written with it")}: “${clip(caption, 220)}”` : T(hi, "साथ में लिखने को कुछ नहीं बना: पोस्टर अकेला जाएगा।", "No words could be written for it: the poster goes alone.")],
        warn: [T(hi, "यह सबको दिखेगा और यहाँ से वापस नहीं होता।", "Everybody will see it, and it cannot be taken back from here."), ...(again.length ? [T(hi, `${again.map((x) => PLACE_NAMES[x]).join(", ")} पर आज जा चुका है: वहाँ दोबारा नहीं भेजूँगा।`, `It has already gone to ${again.map((x) => PLACE_NAMES[x]).join(", ")} today: I will not send it there again.`)] : [])] } };
    }
    case "review_reply": {
      type Item = { provider: string; kind: string; id: string; author?: string; text?: string; rating?: number | null; replied?: string | null };
      const r = await hands.api<{ items?: Item[] }>("/api/social/reviews", { ms: 90_000 });
      if (!r.ok) return { no: T(hi, "Review और कमेंट अभी खुल नहीं पाए। थोड़ी देर में फिर बोलें।", "I could not read the reviews and comments just now. Tell me again in a little while."), link: screenLink("reviews", hi) };
      // A Facebook Page review can only be answered on Facebook itself; one without words gets no written answer.
      let open = (r.data?.items ?? []).filter((i) => i.replied === null && (i.text ?? "").trim() && (i.provider === "google" || i.provider === "facebook" || i.provider === "instagram") && (i.kind === "review" || i.kind === "comment") && !(i.provider === "facebook" && i.kind === "review") && (!w.only || i.kind === w.only));
      if (w.who) {
        const got = pick(open.map((i) => ({ id: i.id, name: String(i.author ?? "") })), w.who, w.alt);
        if ("none" in got) return { no: T(hi, `“${w.who}” का कोई review या कमेंट बिना जवाब के नहीं मिला।`, `I found no unanswered review or comment from "${w.who}".`), link: screenLink("reviews", hi) };
        open = "one" in got ? open.filter((i) => i.id === got.one.id) : open.filter((i) => got.many.some((m) => m.id === i.id));
      }
      if (!open.length) return { no: T(hi, "कोई review या कमेंट जवाब के इंतज़ार में नहीं है।", "No review or comment is waiting for a reply.") };
      if (w.text && open.length > 1) return { ask: T(hi, `${open.length} लोग जवाब के इंतज़ार में हैं। यह जवाब किसके लिए है? नाम बताएँ।`, `${open.length} people are waiting for a reply. Whose is this answer for? Tell me the name.`) };
      const replies: ReplyPlan[] = [];
      for (const i of open.slice(0, 3)) {
        const rating = typeof i.rating === "number" ? i.rating : null, base = { provider: i.provider as Place, item_id: String(i.id).slice(0, 200), kind: i.kind as "review" | "comment", author: String(i.author ?? "").slice(0, 80), rating, text: String(i.text ?? "").slice(0, 600) };
        const reply = w.text || String((await hands.api<{ reply?: string }>("/api/social/reviews/draft", { json: { provider: base.provider, kind: base.kind, author: base.author, text: base.text, rating } })).data?.reply ?? "").trim().slice(0, 600);
        if (reply) replies.push({ ...base, reply });
      }
      if (!replies.length) return { no: T(hi, "जवाब अभी लिख नहीं पाया। थोड़ी देर में फिर बोलें।", "I could not write the replies just now. Tell me again in a little while."), link: screenLink("reviews", hi) };
      const left = open.length - replies.length;
      return { plan: { do: "review_reply", replies }, card: { title: replies.length === 1 ? T(hi, "यह जवाब भेजा जाएगा", "This reply will be sent") : T(hi, `ये ${replies.length} जवाब भेजे जाएँगे`, `These ${replies.length} replies will be sent`), undo: false,
        lines: [...replies.flatMap((x) => [`${PLACE_NAMES[x.provider]} · ${x.author || T(hi, "ग्राहक", "A customer")}${x.rating ? ` ${stars(x.rating)}` : ""}: “${clip(x.text, 140)}”`, `→ “${x.reply}”`]), ...(left > 0 ? [T(hi, `${left} और इंतज़ार में हैं: इनके बाद फिर बोलें।`, `${left} more are waiting: tell me again after these.`)] : [])],
        warn: [T(hi, "ये जवाब सबको दिखेंगे। शब्द बदलने हों तो ‘ना’ दबाकर Review की स्क्रीन पर लिखें।", "Everybody will see these replies. To change the words, say no and write them on the Reviews screen.")] } };
    }
    case "google_post": {
      const g = await hands.api<{ connected?: boolean; status?: string; title?: string }>("/api/google/status");
      if (!g.ok) return { no: T(hi, "Google प्रोफ़ाइल अभी खुल नहीं पाई। थोड़ी देर में फिर बोलें।", "I could not read the Google profile just now. Tell me again in a little while.") };
      if (!g.data?.connected || g.data.status !== "ok") return { no: T(hi, "यह अभी चालू नहीं है: Google प्रोफ़ाइल जुड़ी नहीं, या उसका लॉगिन ख़त्म हो गया है। यहाँ जोड़ लीजिए, फिर मुझे दोबारा बोलिए, मैं कर दूँगा:", "The Google profile is not connected, or its login has run out. Connect it first:"), link: { href: "/poster/social?tab=google", label: "Google" } };
      return { plan: { do: "google_post", text: w.text }, card: { title: T(hi, "Google प्रोफ़ाइल पर यह पोस्ट जाएगी", "This update will go on the Google profile"), undo: false, lines: [`“${w.text}”`, ...(g.data.title ? [`${T(hi, "प्रोफ़ाइल", "Profile")}: ${clip(String(g.data.title), 80)}`] : [])],
        warn: [T(hi, "यह Google पर सबको दिखेगी और यहाँ से वापस नहीं होती।", "Everybody will see it on Google, and it cannot be taken back from here.")] } };
    }
    case "blog_write": {
      if (!(await hands.shop()).open) return { no: T(hi, "ब्लॉग आपके अभी के प्लान में नहीं है।", "The blog is not in your plan yet."), link: screenLink("plan", hi) };
      const c = await cardRow(ownerId);
      const made = await hands.blog(w.topic, { name: String(c?.data?.company || c?.data?.name || "").slice(0, 80), about: String(c?.data?.about || c?.data?.tagline || "").slice(0, 600) }, hi).catch(() => null);
      const title = (made?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 200), body = (made?.body ?? "").trim().slice(0, 12000);
      if (!title || body.length < 300) return { no: T(hi, "लेख अभी लिख नहीं पाया। थोड़ी देर में फिर बोलें।", "I could not write the article just now. Tell me again in a little while.") };
      return { plan: { do: "blog_write", title, body }, card: { title: T(hi, "ब्लॉग का लेख ड्राफ़्ट में रखा जाएगा", "A blog article will be kept as a draft"), undo: false,
        lines: [`${T(hi, "शीर्षक", "Title")}: ${title}`, `“${clip(body.replace(/^## /gm, "").replace(/\s+/g, " "), 260)}…”`, T(hi, `क़रीब ${body.split(/\s+/).length} शब्द। यह अभी किसी को नहीं दिखेगा: आप पढ़कर ‘ब्लॉग’ की स्क्रीन से publish करेंगे।`, `About ${body.split(/\s+/).length} words. Nobody sees it yet: you read it and publish it from the Blog screen.`)] } };
    }
    case "ad_set": {
      type Ad = { id: string; campaign_id?: string; name?: string; daily_paise?: number; status?: string; ended_at?: string | null; end_time?: string | null; spend_paise?: number };
      const r = await hands.api<{ campaigns?: Ad[]; live?: Record<string, { status?: string; spend?: number; dailyPaise?: number }> }>("/api/ads/campaigns", { ms: 60_000 });
      if (!r.ok) return { no: T(hi, "आपके विज्ञापन अभी खुल नहीं पाए। थोड़ी देर में फिर बोलें।", "I could not read your ads just now. Tell me again in a little while."), link: screenLink("ads", hi) };
      const live = r.data?.live ?? {};
      const ads = (r.data?.campaigns ?? []).filter((a) => isId(a.id) && !a.ended_at && !(a.end_time && Date.parse(a.end_time) < Date.now())).map((a) => { const l = a.campaign_id ? live[a.campaign_id] : undefined; return { id: a.id, name: String(a.name || T(hi, "बिना नाम का विज्ञापन", "An ad without a name")).slice(0, 80), on: String(l?.status ?? a.status ?? "").toUpperCase() === "ACTIVE", daily: Math.round(Number(l?.dailyPaise ?? a.daily_paise ?? 0) / 100), spent: l?.spend != null ? Math.round(Number(l.spend)) : Math.round(Number(a.spend_paise ?? 0) / 100) }; });
      const fit = ads.filter((a) => (w.act === "pause" ? a.on : w.act === "resume" ? !a.on : true));
      if (!fit.length) return { no: w.act === "pause" ? T(hi, "अभी कोई विज्ञापन चल नहीं रहा।", "No ad is running right now.") : w.act === "resume" ? T(hi, "कोई रुका हुआ विज्ञापन नहीं है।", "There is no paused ad.") : T(hi, "कोई विज्ञापन नहीं है जिसका बजट बदला जा सके। नया विज्ञापन यहाँ से बनाएँ:", "There is no ad whose budget can be changed. Make a new one here:"), link: screenLink("ads", hi) };
      let ad = fit[0];
      if (w.which) { const got = pick(fit.map((a) => ({ ...a, more: `₹${a.daily} ${T(hi, "रोज़", "a day")}` })), w.which, w.alt); if ("many" in got) return { ask: sayWhich(w.which, got.many, hi) }; if ("none" in got) return { ask: sayNone(w.which, T(hi, "आपके विज्ञापनों", "your ads"), hi) }; ad = got.one; }
      else if (fit.length > 1) return { ask: sayWhich(T(hi, "विज्ञापन", "ad"), fit.slice(0, 5).map((a) => ({ name: a.name, more: `₹${a.daily} ${T(hi, "रोज़", "a day")}` })), hi) };
      if (w.act === "budget") {
        if (w.rupees === null) return { ask: T(hi, `“${ad.name}” का नया बजट रोज़ के कितने रुपये रखूँ? (अभी ₹${ad.daily})`, `What should the new daily budget of "${ad.name}" be, in rupees? (now ₹${ad.daily})`) };
        if (w.rupees < 100 || w.rupees > 10000) return { ask: T(hi, "रोज़ का बजट ₹100 से ₹10,000 के बीच हो सकता है। कितना रखूँ?", "The daily budget can be from ₹100 to ₹10,000. How much should it be?") };
        if (w.rupees === ad.daily) return { no: T(hi, `“${ad.name}” का बजट पहले से ₹${ad.daily} रोज़ है।`, `The budget of "${ad.name}" is already ₹${ad.daily} a day.`) };
      }
      const rupees = w.act === "budget" ? Number(w.rupees) : ad.daily, up = w.act === "budget" && rupees > ad.daily;
      return { plan: { do: "ad_set", id: ad.id, name: ad.name, act: w.act, rupees, was: ad.daily }, card: { undo: false,
        title: w.act === "pause" ? T(hi, "विज्ञापन रोका जाएगा", "The ad will be paused") : w.act === "resume" ? T(hi, "विज्ञापन फिर चालू होगा", "The ad will start again") : T(hi, "विज्ञापन का बजट बदलेगा", "The ad's budget will change"),
        lines: [`${T(hi, "विज्ञापन", "Ad")}: ${ad.name}`, w.act === "budget" ? `${T(hi, "रोज़ का बजट", "Daily budget")}: ₹${ad.daily} → ₹${rupees}` : `${T(hi, "रोज़ का बजट", "Daily budget")}: ₹${ad.daily}`, `${T(hi, "अब तक ख़र्च", "Spent so far")}: ₹${ad.spent.toLocaleString("en-IN")}`],
        ...(w.act === "resume" || up ? { warn: [w.act === "resume" ? T(hi, `चालू होते ही Facebook आपके विज्ञापन खाते से क़रीब ₹${ad.daily} रोज़ लेगा।`, `Once it starts, Facebook takes about ₹${ad.daily} a day from your ad account.`) : T(hi, `Facebook आपके विज्ञापन खाते से रोज़ ₹${rupees - ad.daily} ज़्यादा लेगा।`, `Facebook will take ₹${rupees - ad.daily} more a day from your ad account.`)] } : {}) } };
    }
    case "offer": {
      const today = istDay(), from = w.from && w.from >= today ? w.from : today;
      if (!w.till) return { ask: T(hi, `“${w.text}” ऑफ़र किस तारीख़ तक चलेगा?`, `Till which date does the offer "${w.text}" run?`) };
      if (w.till < from) return { ask: T(hi, "ऑफ़र की आख़िरी तारीख़ निकल चुकी है। किस तारीख़ तक चलेगा?", "The offer's last date has passed. Till which date does it run?") };
      if (daysBetween(from, w.till) > 92) return { ask: T(hi, "ऑफ़र ज़्यादा से ज़्यादा तीन महीने का हो सकता है। किस तारीख़ तक रखूँ?", "An offer can run for three months at most. Till which date should it run?") };
      return { plan: { do: "offer", text: w.text, from, till: w.till }, card: { title: T(hi, "पोस्टरों में यह ऑफ़र चलेगा", "This offer will run in the posters"), undo: false,
        lines: [`“${w.text}”`, `${daySay(from, hi)} → ${daySay(w.till, hi)} (${daysBetween(from, w.till) + 1} ${T(hi, "दिन", "days")})`, T(hi, "इन दिनों के रोज़ के पोस्टर इसे अपने शब्दों में लेंगे। हटाना हो तो ‘कैलेंडर’ की स्क्रीन से।", "The daily posters of these days take it into their words. To remove it, use the Calendar screen.")],
        warn: [T(hi, "यह सिर्फ़ पोस्टर के शब्दों में आता है: बिल पर छूट अपने आप नहीं लगती, और वेबसाइट की पट्टी अलग से बोलनी होगी।", "It only goes into the poster's words: no discount is put on a bill by itself, and the website strip has to be asked for separately.")] } };
    }
    case "dues_remind": {
      const shop = await hands.shop();
      if (!shop.open) return noShop();
      type Due = { id: string; code: string; customer_name: string; customer_phone: string; balance_paise: number; created_at: string; reminded_at: string | null };
      const read = await rest<Due[]>(`ms_bills?owner_id=eq.${ownerId}&kind=eq.sale&status=eq.open&balance_paise=gt.0&select=id,code,customer_name,customer_phone,balance_paise,created_at,reminded_at&order=created_at.asc&limit=1000`).catch(() => null);
      const rows = read?.ok && Array.isArray(read.data) ? read.data : null;
      if (!rows) return { no: T(hi, "उधार के बिल अभी खुल नहीं पाए। थोड़ी देर में फिर बोलें।", "I could not read the bills with money due just now. Tell me again in a little while.") };
      const tel = (b: Due) => (b.customer_phone || "").replace(/\D/g, "").slice(-10);
      const groups = new Map<string, Due[]>();
      for (const b of rows) { const k = tel(b); if (k.length === 10) groups.set(k, [...(groups.get(k) ?? []), b]); }
      const people = [...groups.entries()].map(([phone, bills]) => ({ id: bills[0].id, name: bills.find((b) => b.customer_name)?.customer_name || showPhone(bills[0].customer_phone), phone, bills, paise: bills.reduce((a, b) => a + b.balance_paise, 0), last: bills.map((b) => b.reminded_at ?? "").sort().pop() || "" }));
      const noPhone = rows.filter((b) => tel(b).length !== 10).length;
      if (!people.length) return { no: rows.length ? T(hi, `${rows.length} उधार बिल हैं, पर किसी पर ग्राहक का मोबाइल नहीं लिखा।`, `There are ${rows.length} bills with money due, but none has the customer's mobile.`) : T(hi, "किसी ग्राहक पर कोई पैसा बाकी नहीं है।", "No customer owes any money."), link: { href: "/poster/mobile/bills?view=due", label: T(hi, "उधार के बिल", "Bills with money due") } };
      const sender = T(hi, "यह message दुकान के WhatsApp से ग्राहक को जाएगा। WhatsApp जुड़ा न हो तो भेजने का बटन मिलेगा।", "The message goes to the customer from the shop's WhatsApp. If it is not linked, you get a button to send it yourself.");
      if (!w.who) {
        const total = people.reduce((a, x) => a + x.paise, 0), top = [...people].sort((a, b) => b.paise - a.paise);
        return { plan: { do: "dues_remind", all: true, bill: "", who: "", count: people.length, paise: total }, card: { title: T(hi, `${people.length} ग्राहकों को उधार की याद जाएगी`, `A payment reminder will go to ${people.length} customer${people.length === 1 ? "" : "s"}`), undo: false,
          lines: [`${T(hi, "कुल बाकी", "Owed in all")}: ${rs(total)}`, ...top.slice(0, 5).map((x) => `${x.name}: ${rs(x.paise)}`), ...(top.length > 5 ? [T(hi, `और ${top.length - 5} ग्राहक`, `and ${top.length - 5} more`)] : []), ...(noPhone ? [T(hi, `${noPhone} बिल पर मोबाइल नहीं है: उन्हें नहीं जाएगा।`, `${noPhone} bill${noPhone === 1 ? " has" : "s have"} no mobile: nothing goes to those.`)] : [])],
          warn: [sender, T(hi, "जिसे पिछले 3 दिन में याद जा चुकी है, या जिसका बिल 3 दिन से नया है, उसे नहीं जाएगी।", "Anyone reminded in the last 3 days, or whose bill is under 3 days old, is left out.")] } };
      }
      const digits = w.who.replace(/\D/g, "");
      const byPhone = digits.length >= 6 ? people.filter((x) => x.phone.includes(digits.slice(-10))) : [];
      const got = byPhone.length === 1 ? { one: byPhone[0] } : pick(people.map((x) => ({ ...x, more: `${showPhone(x.phone)} · ${rs(x.paise)}` })), w.who, w.alt);
      if ("many" in got) return { ask: sayWhich(w.who, got.many, hi) };
      if ("none" in got) return { ask: T(hi, `“${w.who}” के नाम कोई उधार बिल नहीं मिला (या उस पर मोबाइल नहीं है)। बिल पर लिखा नाम या मोबाइल बताएँ।`, `I found no bill with money due for "${w.who}" (or it has no mobile). Tell me the name or mobile on the bill.`) };
      const x = got.one, days = x.last ? Math.floor((Date.now() - Date.parse(x.last)) / 86_400_000) : -1;
      return { plan: { do: "dues_remind", all: false, bill: x.id, who: x.name, count: 1, paise: x.paise }, card: { title: T(hi, `${x.name} को उधार की याद जाएगी`, `A payment reminder will go to ${x.name}`), undo: false,
        lines: [`${T(hi, "बाकी", "Owes")}: ${rs(x.paise)} (${x.bills.length} ${T(hi, "बिल", x.bills.length === 1 ? "bill" : "bills")})`, `${T(hi, "मोबाइल", "Mobile")}: ${showPhone(x.phone)}`, `${T(hi, "सबसे पुराना बिल", "Oldest bill")}: ${daySay(istDay(Date.parse(x.bills[0].created_at)), hi)}`],
        warn: [sender, ...(days >= 0 && days < 3 ? [days === 0 ? T(hi, "इन्हें आज ही याद भेजी जा चुकी है।", "A reminder already went to them today.") : T(hi, `इन्हें ${days} दिन पहले याद भेजी गई थी।`, `A reminder went to them ${days} day${days === 1 ? "" : "s"} ago.`)] : [])] } };
    }
    case "ticket": {
      if (!(await hands.shop()).open) return { no: T(hi, "शिकायत रजिस्टर आपके अभी के प्लान में नहीं है।", "The complaints register is not in your plan yet."), link: screenLink("plan", hi) };
      if (!w.who) return { ask: T(hi, "यह शिकायत किस ग्राहक की है? नाम बताएँ।", "Whose complaint is this? Tell me the customer's name.") };
      let phone = w.phone, name = w.who;
      if (!phone) { const got = await findLead(ownerId, w.who, ""); if ("many" in got) return { ask: sayWhich(w.who, got.many, hi) }; if ("one" in got) { phone = cleanPhone(got.one.phone); name = got.one.name || name; } }
      if (!phone) return { ask: T(hi, `${w.who} का मोबाइल नंबर क्या है? (ग्राहकों में यह नाम नहीं मिला।)`, `What is ${w.who}'s mobile number? (I did not find this name in your customers.)`) };
      return { plan: { do: "ticket", who: name, phone, problem: w.problem, urgent: w.urgent }, card: { title: T(hi, "शिकायत रजिस्टर में लिखी जाएगी", "The complaint will be written in the register"), undo: true,
        lines: [`${T(hi, "ग्राहक", "Customer")}: ${name} · ${showPhone(phone)}`, `${T(hi, "समस्या", "Problem")}: “${w.problem}”`, ...(w.urgent ? [T(hi, "ज़रूरी के रूप में", "Marked urgent")] : []), T(hi, "ग्राहक को कोई message नहीं जाता। किसे देनी है, यह ‘शिकायतें’ की स्क्रीन पर चुनें।", "No message goes to the customer. Choose who handles it on the Complaints screen.")] } };
    }
    case "po": {
      const shop = await hands.shop();
      if (!shop.open) return noShop();
      type It = { id: string; active: boolean; kind: string; low_qty: number; stock: number; cost_paise?: number; name: string; brand: string; model: string; variant: string };
      const it = await hands.api<{ items?: It[] }>("/api/mobile/items");
      if (!it.ok || !Array.isArray(it.data?.items)) return { no: T(hi, "आपका सामान अभी खुल नहीं पाया। थोड़ी देर में फिर बोलें।", "I could not read your items just now. Tell me again in a little while.") };
      const items = it.data.items.filter((i) => i.active && i.kind !== "service").map((i) => ({ ...i, stock: Number(i.stock) || 0, low_qty: Number(i.low_qty) || 0, title: itemTitle(i as unknown as ItemRow) }));
      let lines: { itemId: string; name: string; qty: number; cost: number }[] = [], more = 0;
      if (w.low) {
        const low = lowToOrder(items.filter((i) => i.low_qty > 0));
        if (!low.length) return { no: T(hi, "कोई सामान अपने ‘कम होने के निशान’ से नीचे नहीं है। (निशान ‘सामान’ की स्क्रीन पर लगता है।)", "No item is at or under its low-stock mark. (The mark is set on the Items screen.)"), link: screenLink("items", hi) };
        more = Math.max(0, low.length - 30);
        lines = low.slice(0, 30).map(({ item, qty }) => ({ itemId: item.id, name: item.title, qty, cost: Math.max(0, Math.round(Number(item.cost_paise) || 0)) }));
      } else {
        for (const l of w.lines) {
          const got = pick(items.map((i) => ({ ...i, name: i.title, more: String(i.stock) })), l.name, l.alt);
          if ("many" in got) return { ask: sayWhich(l.name, got.many, hi) };
          if ("none" in got) return { ask: sayNone(l.name, T(hi, "बिल बुक के सामान", "the bill-book items"), hi) };
          if (l.qty === null || l.qty < 1) return { ask: T(hi, `${got.one.title} कितने मँगाने हैं?`, `How many of ${got.one.title} should be ordered?`) };
          if (!lines.some((x) => x.itemId === got.one.id)) lines.push({ itemId: got.one.id, name: got.one.title, qty: l.qty, cost: Math.max(0, Math.round(Number(got.one.cost_paise) || 0)) });
        }
      }
      if (!w.supplier) return { ask: T(hi, "यह order किस सप्लायर के नाम लिखूँ?", "Which supplier should this order be written to?") };
      const old = await hands.api<{ purchases?: { supplier_name?: string; supplier_phone?: string }[] }>("/api/mobile/purchases");
      const seen = new Map<string, { id: string; name: string; phone: string }>();
      for (const x of old.data?.purchases ?? []) { const name = String(x.supplier_name ?? "").trim(); if (name && !seen.has(norm(name))) seen.set(norm(name), { id: norm(name), name, phone: String(x.supplier_phone ?? "") }); }
      const got = pick([...seen.values()].map((x) => ({ ...x, more: showPhone(x.phone) })), w.supplier, w.alt);
      if ("many" in got) return { ask: sayWhich(w.supplier, got.many, hi) };
      const sup = "one" in got ? got.one : { name: w.supplier, phone: "" };
      const total = lines.reduce((a, l) => a + l.qty * l.cost, 0), noCost = lines.filter((l) => !l.cost).length;
      return { plan: { do: "po", supplier: sup.name, phone: sup.phone, lines }, card: { title: T(hi, `${sup.name} के नाम order लिखा जाएगा`, `An order to ${sup.name} will be written`), undo: true,
        lines: [...lines.slice(0, 12).map((l) => `${l.name} × ${l.qty}${l.cost ? ` — ${rs(l.qty * l.cost)}` : ""}`), ...(lines.length > 12 ? [T(hi, `और ${lines.length - 12} सामान`, `and ${lines.length - 12} more items`)] : []), ...(total ? [`${T(hi, "पिछली ख़रीद के भाव से क़रीब", "At the last buying price, about")}: ${rs(total)}${noCost ? T(hi, ` (${noCost} का भाव नहीं पता)`, ` (${noCost} without a known price)`) : ""}`] : []), ...(more ? [T(hi, `${more} और सामान कम हैं: वे अगले order में।`, `${more} more items are low: those go in the next order.`)] : [])],
        warn: ["one" in got ? T(hi, "यह सिर्फ़ ‘ख़रीद’ में order की तरह लिखा जाएगा: सप्लायर को कुछ नहीं जाता और कोई पैसा नहीं जाता। भेजना ‘ख़रीद’ की स्क्रीन से।", "It is only written as an order in Purchases: nothing goes to the supplier and no money moves. Send it from the Purchases screen.")
          : T(hi, `“${sup.name}” नाम का सप्लायर पहले की ख़रीद में नहीं है: नया नाम लिखा जाएगा। सप्लायर को कुछ नहीं जाता और कोई पैसा नहीं जाता।`, `There is no supplier named "${sup.name}" in your past purchases: it is written as a new name. Nothing goes to the supplier and no money moves.`),
          ...(total > 1000000 ? [T(hi, "यह ₹10,000 से ऊपर की ख़रीद है।", "This is a purchase above ₹10,000.")] : [])] } };
    }
    case "rule": {
      if (!(await rulesReady())) return { no: T(hi, "अपने नियम कुछ देर में चालू होंगे। थोड़ी देर बाद फिर बोलें।", "Your own rules will be ready in a little while. Tell me again later.") };
      if (!w.repeat && !w.days.length) return { ask: T(hi, "यह कब-कब बताऊँ: रोज़, हर हफ़्ते या हर महीने?", "How often shall I tell you: every day, every week or every month?") };
      const r = cleanRule({ ...w, repeat: w.repeat || "daily" });
      if (!r) return { ask: T(hi, "हर बार क्या बताना है?", "What should I tell you each time?") };
      const full = ruleRoom(await rulesOf(ownerId), r.source, hi);
      if (full) return { no: full, link: { href: "/poster/manager/desk?rules=1", label: T(hi, "मेरे नियम", "My rules") } };
      return { plan: { do: "rule", ...r }, card: { title: T(hi, "यह नियम बनेगा", "This rule will be made"), undo: true,
        lines: [`🔁 ${ruleWhen(r, hi)}`, `“${clip(r.ask, 200)}”`, r.source === "web" ? T(hi, "जवाब internet की खुली websites देखकर दूँगा।", "I will answer from public websites.") : T(hi, "जवाब आपके अपने हिसाब से दूँगा।", "I will answer from your own records."),
          T(hi, "सिर्फ़ आपको बताऊँगा, ग्राहक को कुछ नहीं जाता।", "Only you are told, nothing goes to a customer.")],
        ...((await partnerSpeak(ownerId).catch(() => "")) === "off" ? { warn: [T(hi, "मेरा बोलना अभी बंद है: जवाब सिर्फ़ ‘मेरे नियम’ में लिखा रहेगा।", "My speaking is off: the answer will only stand under “My rules”.")] } : {}) } };
    }
    case "rule_off": {
      const mine = (await rulesOf(ownerId)).filter((x) => !x.paused);
      if (!mine.length) return { no: T(hi, "कोई नियम चालू नहीं है।", "No rule is running.") };
      const got = !w.which && mine.length === 1 ? { one: { ...mine[0], name: mine[0].title } } : pick(mine.map((x) => ({ ...x, name: x.title, more: ruleWhen(x, hi) })), w.which, w.alt);
      if ("many" in got) return { ask: sayWhich(w.which, got.many, hi) };
      if ("none" in got) return mine.length === 1 ? { plan: { do: "rule_off", id: mine[0].id, name: mine[0].title }, card: { title: T(hi, "यह नियम बंद होगा", "This rule will stop"), undo: true, lines: [`“${mine[0].title}”`, `🔁 ${ruleWhen(mine[0], hi)}`] } } : { ask: T(hi, `कौन सा नियम बंद करूँ? ${mine.slice(0, 5).map((x, i) => `${i + 1}) ${x.title}`).join("  ")}`, `Which rule shall I stop? ${mine.slice(0, 5).map((x, i) => `${i + 1}) ${x.title}`).join("  ")}`) };
      return { plan: { do: "rule_off", id: got.one.id, name: got.one.title }, card: { title: T(hi, "यह नियम बंद होगा", "This rule will stop"), undo: true, lines: [`“${got.one.title}”`, `🔁 ${ruleWhen(got.one, hi)}`] } };
    }
    case "seo_fix": {
      const row = await cardRow(ownerId);
      if (!row) return { no: T(hi, "आपकी वेबसाइट अभी बनी नहीं है। पहले उसे बना लें:", "Your website is not made yet. Make it first:"), link: { href: "/poster/card/build", label: T(hi, "वेबसाइट बनाएँ", "Make the website") } };
      if ((await hands.sitePlan()) === "free") return { no: T(hi, "वेबसाइट को बोलकर बदलना paid plan में मिलता है।", "Changing the website by telling it is part of the paid plan."), link: screenLink("plan", hi) };
      const f = await hands.seoFacts().catch(() => null);
      if (!f) return { no: T(hi, "आपकी जानकारी अभी खुल नहीं पाई। थोड़ी देर में फिर बोलें।", "I could not read your details just now. Tell me again in a little while."), link: screenLink("setup", hi) };
      const card = liveOf(row), products = cardProducts(card).filter((x) => !(x.item as { sample?: boolean }).sample && x.item.name?.trim());
      const gaps = seoGaps(card, f, products.length), set = { ...gaps.set };
      // Words only where the owner wrote none, and only from what is known: one AI call for both lines.
      if (gaps.needTitle || gaps.needDesc) {
        const words = cleanSeoWords(await hands.seoWords({ ...f, city: f.city || card.seo?.city || "", trade: f.trade || card.seo?.category || card.jobTitle || "", business: f.business || card.company || card.name, about: String(card.about || card.tagline || "").slice(0, 600), products: products.slice(0, 8).map((x) => x.item.name) }, card.language === "hi" ? "hi" : "en").catch(() => null), f.business || card.company || card.name);
        if (gaps.needTitle && words.title) set.seoTitle = words.title;
        if (gaps.needDesc && words.description) set.seoDescription = words.description;
      }
      const lines = seoLines(set, hi), left = seoLeftLines(gaps.left, hi);
      if (!lines.length) return { no: [T(hi, "Google के लिए जो मैं भर सकता हूँ, वह सब आपकी वेबसाइट पर पहले से भरा है।", "Everything I can fill in for Google is already filled in on your website."), ...left].join(" "), link: gaps.left.includes("items") ? screenLink("products", hi) : { href: "/poster/site/seo", label: T(hi, "Google की सूची देखें", "See the Google checklist") } };
      return { plan: { do: "seo_fix", cardId: row.id, username: row.username, set }, card: { title: T(hi, "Google के लिए वेबसाइट में यह भरा जाएगा", "This will be filled in on your website, for Google"), undo: true, lines: [...lines, T(hi, "जो पहले से भरा है, उसे मैं नहीं बदलूँगा।", "What is already filled in, I leave as it is.")], ...(left.length ? { warn: left } : {}) } };
    }
    case "catalogue": {
      const row = await cardRow(ownerId);
      if (!row) return { no: T(hi, "Catalogue आपकी वेबसाइट के products से बनता है, और वेबसाइट अभी बनी नहीं है। पहले उसे बना लें:", "The catalogue is made from your website's products, and the website is not made yet. Make it first:"), link: { href: "/poster/card/build", label: T(hi, "वेबसाइट बनाएँ", "Make the website") } };
      const cat = catalogueOf(liveOf(row));
      if (!cat.count) return { no: T(hi, "वेबसाइट पर अभी कोई product नहीं है, इसलिए catalogue ख़ाली है। पहले products जोड़ें:", "There is no product on the website yet, so the catalogue is empty. Add products first:"), link: screenLink("products", hi) };
      if (row.data.pages?.some((x) => x.slug === "catalogue")) return { no: T(hi, "आपकी वेबसाइट पर ‘catalogue’ नाम का अपना पेज है, वही खुलेगा:", "Your website has its own page named “catalogue”; that is the one that opens:"), link: { href: `/c/${row.username}/catalogue`, label: T(hi, "पेज खोलें", "Open the page") } };
      return { no: T(hi, `आपका catalogue तैयार है: ${cat.count} products, फ़ोटो और दाम के साथ, हर एक पर ‘WhatsApp पर पूछें’। लिंक ग्राहकों को भेजें; उसी पेज पर ‘प्रिंट / PDF सेव करें’ का बटन है। वेबसाइट पर product बदलते ही यह अपने आप बदल जाता है।`, `Your catalogue is ready: ${cat.count} products with photos and prices, each with “Ask on WhatsApp”. Send the link to customers; the same page has a “Print / Save PDF” button. It changes by itself when a product changes on the website.`), link: { href: `/c/${row.username}/catalogue`, label: T(hi, "Catalogue खोलें", "Open the catalogue") } };
    }
    case "biz_set": {
      const value = bizValue(w.field, w.value), name = T(hi, BIZ_NAMES[w.field].hi, BIZ_NAMES[w.field].en);
      if (!value) return { ask: T(hi, BIZ_ASK[w.field][0], BIZ_ASK[w.field][1]) };
      const now = await bizNow(hands.api, w.field);
      if (!now) return { no: T(hi, "आपकी जानकारी अभी खुल नहीं पाई। थोड़ी देर में फिर बोलें।", "I could not read your details just now. Tell me again in a little while."), link: screenLink("setup", hi) };
      if (now.was === value) return { no: T(hi, `${name} पहले से यही है।`, `${name} is already this.`) };
      const warn: string[] = [];
      if (w.field === "about" && now.was && !now.guessed) warn.push(T(hi, "अभी जो परिचय लिखा है वह हट जाएगा और यह उसकी जगह आएगा।", "The About that is written now goes, and this takes its place."));
      if (w.field === "gstin" || w.field === "upi") { const shop = await hands.shop(); if (shop.open) warn.push(T(hi, `बिल बुक अपना ${name} अलग रखती है (बिल → सेटिंग): वह यहाँ से नहीं बदलेगा।`, `The bill book keeps its own ${name} (Bills → Settings): that one does not change from here.`)); }
      const show = (v: string) => (v ? `“${clip(v, 160)}”` : T(hi, "(ख़ाली)", "(empty)"));
      return { plan: { do: "biz_set", field: w.field, value, was: now.was }, card: { title: T(hi, "बिज़नेस की जानकारी बदलेगी", "A business detail will change"), undo: true, ...(warn.length ? { warn } : {}),
        lines: [`${name}: ${show(now.was)} → ${show(value)}`, T(hi, "वेबसाइट जहाँ यह दिखाती है, वहाँ भी बदल जाएगा।", "Where the website shows it, it changes there too.")] } };
    }
  }
}
/** The bill's total, worked out the way the bill book itself does (src/lib/mobile.ts): combo offers and the rounding included. */
/** The kinds of "bill" that are papers (lib/papers.ts), with their names. */
const PAPER_NAMES: Partial<Record<BillType, { en: string; hi: string }>> = { proforma: { en: "proforma", hi: "Proforma" }, order: { en: "order", hi: "Order" }, challan: { en: "challan", hi: "चालान" } };
function billSum(lines: { itemId: string; qty: number; price: number }[], discount: number, shop: Shop): { total: number; gross: number; combo: number } {
  const bl = lines.map((l) => cleanLine({ itemId: l.itemId, name: "x", qty: l.qty, price: l.price }));
  const combo = comboOff(bl, shop.combos);
  const t = billTotals({ lines: bl, payments: [], discountPaise: discount + combo.off, customerState: "" }, { gstOn: shop.gstOn, stateCode: shop.stateCode });
  return { total: t.total, gross: t.gross, combo: combo.off };
}

/** One sentence of the owner's: an answer, a question back, where to do it, or the cards that wait for a yes. While the live browser
 *  works on another website, every answer begins with one line on how that job stands (browserProgress). */
export async function tellSay(ctx: Ctx, said: string, prev?: { said: string; asked: string } | null, mem?: Mem | null): Promise<Reply> {
  const { hands } = ctx;
  const progress = hands.browse ? await hands.browse.progress().catch(() => "") : "";
  const reply = await tellOne(ctx, said, prev, mem);
  if (!progress) return reply;
  if (reply.kind === "cards") return { ...reply, notes: [{ text: progress }, ...reply.notes] };
  // The job itself was just started: its own answer says so.
  if (reply.kind === "text" && reply.browser) return reply;
  return { ...reply, text: `${progress}\n\n${reply.text}` };
}
/** The set-up, one step at a time (the list, its order and its state: lib/setup-all.ts). `skip`: a line's name, "" = the one that is on
 *  now, put aside before the next is told; null = nothing. Putting aside changes nothing else and is taken up again on the Set-up page. */
async function walk(ctx: Ctx, skip: string | null): Promise<Reply> {
  const { hi, hands } = ctx;
  const [name, facts] = await Promise.all([(hands.name ? hands.name() : Promise.resolve("AI Manager")).then((n) => n || "AI Manager", () => "AI Manager"), hands.setup ? hands.setup().catch(() => null) : Promise.resolve(null)]);
  if (!facts) return { kind: "text", text: T(hi, "Set-up page पर आपके सारे काम क्रम से हैं। पहले वाले से शुरू कीजिए; पता, समय, UPI मुझे बोल दीजिए तो मैं भर दूँगा।", "The Set-up page has every step in order. Start with the first; tell me your address, hours or UPI and I fill them in."), link: { href: "/poster/setup/all", label: "Set-up" } };
  let view = setupView(facts), head = "";
  const aside = skip === null ? null : lineToSkip(view, skip);
  if (aside) {
    const kept = hands.setupSkip ? await hands.setupSkip([aside.key], true).catch(() => null) : null;
    if (kept) { view = setupView({ ...facts, skip: kept }); head = T(hi, `${aside.hi}: अभी नहीं। जब चाहें, Set-up page से कर लीजिए।`, `${aside.en}: not now. Do it from the Set-up page whenever you like.`); }
    else return { kind: "text", text: T(hi, "यह अभी save नहीं हुआ। थोड़ी देर में फिर बोलें।", "This was not kept just now. Tell me again in a little while."), link: { href: "/poster/setup/all", label: "Set-up" } };
  }
  const s = startText(view, hi, name);
  return { kind: "text", text: head ? `${head}\n\n${s.text}` : s.text, link: { href: s.href, label: s.label }, ...(s.next.length ? { next: s.next } : {}) };
}
async function tellOne(ctx: Ctx, said: string, prev?: { said: string; asked: string } | null, mem?: Mem | null): Promise<Reply> {
  const { ownerId, hi, hands } = ctx;
  // The Set-up page's own sentences and the buttons under a step are known: no AI is asked.
  const own = prev ? null : setupSaid(said);
  if (own) return walk(ctx, own.skip || null);
  const [card, products, shop, team, crm, canBrowse] = await Promise.all([cardRow(ownerId), productsOf(ownerId), hands.shop(), hands.team(), hands.crm(), hands.browse ? hands.browse.can().catch((): Can => "not-ready") : Promise.resolve<Can>("no-key")]);
  const items = shop.open ? shop.items.map(itemTitle) : [];
  const input = routerInput({ now: nowLine(), business: String(card?.data?.company || card?.data?.name || "").slice(0, 80), products: products.filter((p) => p.active !== false).map((p) => p.name),
    items, itemsLeft: Math.max(0, items.length - 150), team: team.people.map((p) => p.name), stages: crm.names }, said, prev, mem ? { talk: talkText(mem.talk), notes: (mem.notes ?? []).map((n) => n.text) } : null);
  // The browser is offered to the AI only while the key and the shop's switch are both on (src/lib/live-browser.ts).
  const system = routerSystem(canBrowse === "on");
  // No answer from the AI at all (it is down, or its account has no balance) is not "I did not follow": the owner would say it again and again.
  let heard = await hands.route(system, input).catch(() => null);
  if (heard === null || heard === undefined) return { kind: "text", text: T(hi, "मेरा AI अभी जवाब नहीं दे रहा, इसलिए मैं यह बात समझ नहीं पाया। थोड़ी देर में फिर बोलें। बार-बार ऐसा हो तो Shubhora की टीम को बताएँ।", "My AI is not answering right now, so I could not read this. Tell me again in a little while. If it keeps happening, tell the Shubhora team.") };
  let routed = cleanRouted(heard);
  // Not placed: the stronger AI thinks about it once before the owner is told that it was not understood.
  if (routed.kind === "none") { const again = await hands.route(system, input, true).catch(() => null); if (again) { heard = again; routed = cleanRouted(again); } }
  // A lasting fact said along with work or a question is kept (talk goes to the friend, who keeps its own).
  if (mem?.notes && (routed.kind === "do" || routed.kind === "answer")) {
    const said2 = (heard as { remember?: unknown }).remember, notes = (Array.isArray(said2) ? said2 : []).map(cleanNote).filter(Boolean).slice(0, 2);
    if (notes.length) await rememberNotes(ownerId, mem.notes, notes).catch(() => []);
  }
  // Talk and what it could not place go to the friend; its own old line is what is said if that AI gives no answer.
  const talk = async (fallback: string): Promise<Reply> => ({ kind: "text", text: (await (hands.talk ? hands.talk(said, fallback) : friendReply(ownerId, said, { lang: hi ? "hi" : "en", fallback, ...(mem ? { history: mem.talk } : {}) }).then((r) => r.reply)).catch(() => "")).trim() || fallback });
  switch (routed.kind) {
    case "none": return talk(T(hi, "मैं ठीक से समझ नहीं पाया। एक बार दूसरे शब्दों में बताएँ कि क्या करना है।", "I did not follow. Tell me once more, in other words, what to do."));
    case "hello": return talk(T(hi, "जी, बताइए — क्या करना है, या क्या जानना है?", "Yes, tell me: what should I do, or what do you want to know?"));
    case "answer": { const a = (await hands.answer(said, mem).catch(() => "")).trim(); return { kind: "text", text: a || T(hi, "जवाब नहीं आया, फिर से पूछें।", "No answer came. Ask again.") }; }
    case "ask": return { kind: "ask", text: routed.question, ...(routed.fields.length > 1 ? { fields: routed.fields } : {}) };
    // The app itself: a tool told from the app's own list (gm-guide.ts), never from the AI's memory of it.
    case "guide": {
      const about = routed.about.trim();
      if (/^(you|tum|aap|आप|तुम)\b|what (can|all) you|kya kya kar|क्या क्या कर/i.test(said) && !findTool(about)) {
        const text = [T(hi, "मैं इस app का हर काम बोलने पर करता हूँ: बिल, poster, website का बदलाव, ग्राहक और follow-up, याद, staff का काम, Google/Facebook पर post, reviews के जवाब; internet पर देखना, mail/message लिखना, Google Form बनाना; और दूसरी websites पर काम (Live browser)।",
          "I do every job of this app on your word: bills, posters, website changes, customers and follow-ups, reminders, staff work, posts on Google / Facebook, review replies; looking things up on the internet, writing a mail or message, making a Google Form; and work on other websites (Live browser)."),
          "", T(hi, `${TOOL_COUNT} tools, ${TOOL_GROUPS.length} हिस्सों में:`, `${TOOL_COUNT} tools in ${TOOL_GROUPS.length} groups:`), ...TOOL_GROUPS.map((g) => `• ${g.emoji} ${hi ? g.hi : g.en} (${g.tools.length})`), "", T(hi, "किसी भी एक के बारे में पूछिए: “बिल कैसे बनाऊँ”, “GST कहाँ भरूँ”।", "Ask about any one: “how do I make a bill”, “where do I fill GST”.")].join("\n");
        return { kind: "text", text, link: { href: "/poster/tools", label: T(hi, "सभी tools", "All tools") } };
      }
      const grp = groupText(about, hi);
      if (grp && !findTool(about)) return { kind: "text", text: grp.text, link: { href: grp.href, label: T(hi, "खोलें", "Open") } };
      const hit = findTool(about) ?? findTool(said) ?? (about.startsWith("/poster") ? toolAt(about) : null);
      // Answered as a manager who knows the whole app; the fixed card below when no answer that can be trusted came.
      const told = hands.guide ? await hands.guide(said, about, mem).catch(() => null) : null;
      if (told) {
        const at = (told.href ? toolAt(told.href) : null) ?? hit;
        return { kind: "text", text: told.text, link: at ? { href: at.tool.href, label: hi ? at.tool.hi : at.tool.en } : { href: "/poster/tools", label: T(hi, "सभी tools", "All tools") } };
      }
      if (!hit) return { kind: "text", text: T(hi, "इस नाम का tool मुझे नहीं मिला। सभी tools की list में देख लीजिए, या दूसरे शब्दों में पूछिए।", "I did not find a tool by that name. Look in the list of all tools, or ask in other words."), link: { href: "/poster/tools", label: T(hi, "सभी tools", "All tools") } };
      const g = guideOf(hit, hi);
      return { kind: "text", text: guideText(g, hi), link: { href: g.href, label: g.name } };   // the owner reads first, the button opens it
    }
    case "start": return walk(ctx, routed.skip ? "" : null);
    // The plan: one question at a time here in the talk; the whole of it on its own page.
    case "plan": {
      const p = hands.bizPlan ? await hands.bizPlan(said).catch(() => null) : null;
      if (!p) return { kind: "text", text: T(hi, "योजना अपने पन्ने पर बनती है: कुछ सवाल, फिर साल, तिमाही, महीने और रोज़ का काम।", "The plan is made on its own page: a few questions, then the year, the quarter, the month and each day's work."), link: screenLink("bizplan", hi), open: true };
      return { kind: "text", text: p.text, ...(p.done ? { link: screenLink("bizplan", hi) } : {}) };
    }
    // The screen where the owner does it: it opens under the AI Manager by itself (components/poster/manager-dock.tsx says that it did).
    case "cannot": return { kind: "text", text: T(hi, "यह काम मैं अभी ख़ुद नहीं कर सकता।", "I cannot do this myself yet."), link: screenLink(routed.screen, hi), open: true };
    case "open": return { kind: "text", text: T(hi, "ठीक है।", "All right."), link: screenLink(routed.screen, hi), open: true };
    case "web": {
      const a = await hands.web(routed.question, routed.links).catch(() => null);
      if (!a) return { kind: "text", text: T(hi, "अभी internet पर देख नहीं पाया। थोड़ी देर में फिर पूछें।", "I could not look on the internet just now. Ask again in a little while.") };
      const more = a.searched[0] ? [{ href: `https://www.google.com/search?q=${encodeURIComponent(a.searched[0])}`, label: T(hi, "Google पर और देखें", "See more on Google") }] : [];
      return { kind: "text", text: a.text, ...(a.sources.length || more.length ? { sources: [...a.sources.slice(0, 5).map((x) => ({ href: x.url, label: x.title })), ...more] } : {}) };
    }
    case "write": {
      const d = await hands.write(routed.want, said, mem).catch(() => null);
      if (!d) return { kind: "text", text: T(hi, "अभी लिख नहीं पाया। एक बार फिर बोलें।", "I could not write it just now. Say it once more.") };
      const gap = /\[[^\]\n]{2,60}\]/.test(d.body) ? T(hi, " [ ] वाली जगह भर दें।", " Fill in the places in [ ].") : "";
      return { kind: "text", draft: d, text: (d.what === "message" ? T(hi, "Message लिख दिया है। देखकर भेज दीजिए।", "The message is written. Read it and send it.") : d.what === "letter" ? T(hi, "चिट्ठी लिख दी है। देख लीजिए।", "The letter is written. Have a look.") : T(hi, "Mail लिख दी है। देखकर भेज दीजिए।", "The mail is written. Read it and send it.")) + gap };
    }
    case "event": {
      const e = routed.event;
      if (!e.at) return { kind: "ask", text: T(hi, `“${e.title}” किस दिन और कितने बजे है?`, `On which day and at what time is “${e.title}”?`) };
      return { kind: "text", text: T(hi, `Calendar में सब भर दिया है: “${e.title}”, ${whenSay(atIso(e.at), hi)}। खोलकर Save दबाइए।`, `It is filled in for your calendar: “${e.title}”, ${whenSay(atIso(e.at), hi)}. Open it and press Save.`), link: { href: calendarLink(e), label: "Google Calendar" } };
    }
    case "profile": {
      const name = await hands.googleName().catch(() => "");
      return name ? { kind: "text", text: T(hi, `आपकी Google profile “${name}” पहले से जुड़ी है। उसमें कुछ बदलना हो तो यहाँ:`, `Your Google profile “${name}” is already linked. To change something in it:`), link: { href: "/poster/social?tab=google", label: "Google" } }
        : { kind: "text", text: T(hi, "Google profile मैं बना देता हूँ। आपकी जानकारी भरकर form खोल दिया है: एक बार देख लीजिए और ‘बनाओ’ दबाइए। आख़िर में Google की जाँच (code या video) आपको ख़ुद करनी होगी।", "I will make your Google profile. The form is open with your details in it: look at it once and press Make. Google's own check at the end (a code or a video) is yours to do."), link: { href: "/poster/google/new", label: T(hi, "Google profile बनाएँ", "Make the Google profile") }, open: true };
    }
    case "gform": {
      if (routed.about.length < 3) return { kind: "ask", text: T(hi, "Google Form किसलिए चाहिए? जैसे: पूछताछ, booking, feedback।", "What is the Google Form for? For example: enquiries, bookings, feedback.") };
      const name = await hands.gform(routed.about).catch(() => ""), link = { href: "/poster/google/forms", label: "Google Form" };
      return name ? { kind: "text", text: T(hi, `“${name}” के सवाल लिख दिए हैं और खोल दिए हैं। देखकर ‘Google Form बनाएँ’ दबाइए। जवाब अपने आप CRM में आएँगे।`, `The questions for “${name}” are written and open. Look at them and press Make. The answers come into your CRM by themselves.`), link, open: true }
        : { kind: "text", text: T(hi, "सवाल अभी नहीं लिख पाया। यहाँ बता दीजिए, फिर से लिखता हूँ:", "I could not write the questions just now. Tell me here and I will try again:"), link, open: true };
    }
    case "outside": {
      const x = outsideOf(routed.key);
      return x ? { kind: "text", text: T(hi, `${x.hi}: ${x.fee[1]}। आपकी जानकारी copy करने के लिए तैयार है, कागज़ और steps भी लिखे हैं। Site पर आख़िरी Submit आपको दबाना होगा।`, `${x.en}: ${x.fee[0]}. Your details are ready to copy, with the papers and the steps. The last Submit on their site is yours.`), link: { href: `/poster/outside?key=${x.key}`, label: hi ? x.hi : x.en }, open: true }
        : { kind: "text", text: T(hi, "Registration और listing की सारी sites यहाँ हैं, आपकी जानकारी copy करने के लिए तैयार:", "All the sites for registrations and listings are here, with your details ready to copy:"), link: screenLink("outside", hi), open: true };
    }
    // The live-window browser: the job is started at once (nothing of the owner's records changes; the owner watches and can stop it),
    // its window comes under the answer. Not on, or refused by a rule: said plainly, nothing is started.
    case "browse": {
      const setup = { href: "/poster/manager/setup#browser", label: T(hi, "Live browser", "Live browser") };
      if (canBrowse !== "on" || !hands.browse) return { kind: "text", text: canBrowse === "no-key" ? T(hi, "दूसरी websites पर काम करने वाला live browser अभी चालू नहीं है: यह Shubhora के browser account के बाद चालू होगा (क़रीब ₹500 महीना)।", "The live browser that works on other websites is not switched on yet: it comes after Shubhora's browser account (about ₹500 a month).")
        : canBrowse === "not-ready" ? T(hi, "Live browser अभी चालू किया जा रहा है (database का एक step बाकी है)।", "The live browser is being switched on (one database step is pending).")
        : T(hi, "यह मेरे पास अभी चालू नहीं है। दूसरी websites पर काम करने के लिए नीचे के बटन से ‘Live browser’ चालू कर दीजिए, फिर यही बात मुझे दोबारा बोलिए: मैं वहाँ काम करूँगा और आप देखते रहेंगे।", "To work on other websites, first switch ‘Live browser’ on in Setup. Then I do it there while you watch."), link: setup, ...(canBrowse === "off" ? { open: true as const } : {}) };
      const out = await hands.browse.start(routed.job, routed.site).catch((): StartOut => ({ ok: false, why: "provider" }));
      if (out.ok) {
        const t = out.task;
        return { kind: "text", text: T(hi, `🌐 Browser खोल दिया है${t.site ? ` — ${t.site}` : ""}। नीचे की window में देखते रहें। Password, OTP और payment: उसी window में आप ख़ुद लिखेंगे, मुझे कभी नहीं मिलते। रोकना हो तो लाल Stop दबाएँ।`, `🌐 The browser is open${t.site ? ` — ${t.site}` : ""}. Watch it in the window below. Password, OTP and payment: you type them yourself in that window; I never see them. The red Stop ends it.`),
          browser: { id: t.id, job: t.job, site: t.site, live_url: t.live_url, status: t.status, result: t.result, steps: t.steps, started_at: t.started_at, ended_at: t.ended_at, cost_estimate: t.cost_estimate } };
      }
      const WHY: Record<Exclude<StartOut, { ok: true }>["why"], [string, string]> = {
        "no-key": ["Live browser अभी चालू नहीं है: यह Shubhora के browser account के बाद चालू होगा।", "The live browser is not switched on yet: it comes after Shubhora's browser account."],
        "not-ready": ["Live browser अभी चालू किया जा रहा है (database का एक step बाकी है)।", "The live browser is being switched on (one database step is pending)."],
        off: ["पहले Setup में ‘Live browser’ चालू करें।", "First switch ‘Live browser’ on in Setup."],
        secret: ["इस काम में password, OTP, PIN या card / खाते का नंबर है। मैं ये कभी नहीं लेता: काम बिना उनके बताएँ, वो आप window में ख़ुद लिखेंगे।", "This job has a password, an OTP, a PIN or a card / account number in it. I never take those: tell me the job without them, you type them in the window yourself."],
        bank: ["Bank की site पर मैं काम नहीं करता। वह आप ख़ुद ही करें।", "I do not work on a bank's site. Please do that yourself."],
        limit: [`आज के ${TASKS_A_DAY} browser काम हो चुके। कल फिर।`, `Today's ${TASKS_A_DAY} browser jobs are used up. Tomorrow again.`],
        busy: ["एक काम browser पर चल रहा है। पहले वह पूरा होने दें या Stop दबाएँ।", "One job is running in the browser. Let it finish first, or press Stop."],
        provider: ["Browser अभी खुल नहीं पाया। थोड़ी देर में फिर बोलें।", "The browser could not be opened just now. Tell me again in a little while."],
        empty: ["क्या करना है, थोड़ा खुलकर बताएँ।", "Tell me a little more of what to do there."],
      };
      return { kind: "text", text: T(hi, ...WHY[out.why]), ...(out.why === "off" ? { link: setup, open: true as const } : {}) };
    }
    case "do": {
      const made: { plan: Plan; card: TellCard }[] = [], notes: { text: string; link?: Link }[] = [];
      for (const w of routed.wants) {
        const p = await planFor(ctx, w);
        if ("ask" in p) return { kind: "ask", text: p.ask };       // nothing is kept until the whole of it is clear
        if ("no" in p) notes.push({ text: p.no, ...(p.link ? { link: p.link } : {}) });
        else made.push(p);
      }
      const rows: Shown[] = [], own = made.length ? await ownOf(ownerId) : null;
      let today = own?.today ?? null;
      for (const m of made) {
        const r = await rest<Row[]>(`gm_commands?select=${COLS}`, { method: "POST", headers: back, body: JSON.stringify({ owner_id: ownerId, said: (prev ? `${prev.said} | ${said}` : said).slice(0, 600), kind: m.plan.do, plan: m.plan, card: m.card }) }).catch(() => null);
        const row = list(r)[0];
        if (!row) continue;
        // Small work inside the owner's limits: done now, by the same path as the owner's yes.
        const done = own && mayDo(m.plan, m.card, own.limits.own, own.limits.auto_team, today) ? await doIt(ctx, row.id, true) : null;
        if (done) today = (today ?? 0) + 1;
        rows.push(done ?? shown(row));
      }
      if (!rows.length && !notes.length) return { kind: "text", text: T(hi, "अभी यह दर्ज नहीं हो पाया। थोड़ी देर में फिर बोलें।", "I could not keep this just now. Try again in a little while.") };
      return { kind: "cards", rows, notes };
    }
  }
}

/* ---------------- the yes: doing it ---------------- */
type Done = { ok: boolean; result: Result; undo?: Record<string, unknown> | null };
const fail = (text: string, link?: Link): Done => ({ ok: false, result: { text, ...(link ? { link } : {}) } });
/** What the app's API said when it refused, in front of our own words. */
/** No answer at all is not a no: the work may have gone through, so the owner is told to look before saying it again. */
const why = (hi: boolean, r: ApiAnswer<unknown>, h: string, e: string) => (r.status === 0 ? T(hi, `${h}, या जवाब नहीं आया। पहले स्क्रीन पर देख लें कि काम हुआ या नहीं, फिर दोबारा बोलें।`, `${e}, or no answer came. Look at the screen first to see whether it was done, then tell me again.`)
  : r.error ? `${T(hi, h, e)}: ${r.error}` : `${T(hi, h, e)}${hi ? "।" : "."}`);

async function run(ctx: Ctx, row: Row): Promise<Done> {
  const { ownerId, hi, hands } = ctx, p = row.plan, api = hands.api;
  switch (p.do) {
    case "site_edit": {
      const cur = await cardRow(ownerId, p.cardId);
      if (!cur) return fail(T(hi, "वेबसाइट नहीं मिली।", "The website was not found."));
      const done = applyEdits(liveOf(cur), p.ops, hi ? "hi" : "en");
      if (!done.applied) return fail(T(hi, "वेबसाइट इस बीच बदल गई है, इसलिए यह बदलाव नहीं लगा। एक बार फिर बोलें।", "The website changed meanwhile, so this change was not made. Say it once more."));
      // A price changed on a product is changed wherever the website repeats it, and in the owner's list of products.
      const next = evenOut(liveOf(cur), done.card), saved = await saveCard(ownerId, cur.id, next);
      if (!saved) return fail(T(hi, "वेबसाइट save नहीं हुई। फिर से कोशिश करें।", "The website could not be saved. Try again."));
      await listFollows(ownerId, liveOf(cur), next);
      // One website is kept to go back to: the one before the latest change.
      await rest(`gm_commands?owner_id=eq.${ownerId}&kind=eq.site_edit&can_undo=is.true&id=neq.${row.id}`, { method: "PATCH", headers: quiet, body: JSON.stringify({ undo: null, can_undo: false }) }).catch(() => null);
      return { ok: true, undo: { before: cur.data, hash: sha(saved) }, result: { text: T(hi, "वेबसाइट बदल गई।", "The website is changed."), link: { href: `/c/${p.username}`, label: T(hi, "वेबसाइट देखें", "See the website") } } };
    }
    case "price": {
      const said: string[] = [], undo: Record<string, unknown> = {};
      if (p.site) {
        const r = await api("/api/poster/products", { json: { id: p.site.id, price: p.site.next, ...(p.site.nextMrp !== null ? { mrp: p.site.nextMrp } : {}) } });
        if (r.ok) { undo.site = p.site; said.push(T(hi, `प्रोडक्ट में दाम ${withRupee(p.site.next)} हो गया।`, `The price in Products is now ${withRupee(p.site.next)}.`)); }
        else said.push(why(hi, r, "प्रोडक्ट में दाम नहीं बदला", "The price in Products did not change"));
      }
      if (p.bill) {
        const i = await itemById(ownerId, p.bill.id);
        const r = i ? await api("/api/mobile/items", { json: { ...itemBody(i), price_paise: paiseOf(p.price), ...(p.mrp !== null ? { mrp_paise: paiseOf(p.mrp) } : {}) } }) : null;
        if (r?.ok) { undo.bill = p.bill; said.push(T(hi, `बिल बुक में दाम ${rs(paiseOf(p.price))} हो गया।`, `The price in the bill book is now ${rs(paiseOf(p.price))}.`)); }
        else said.push(r ? why(hi, r, "बिल बुक में दाम नहीं बदला", "The price in the bill book did not change") : T(hi, "बिल बुक में वह सामान नहीं मिला।", "That item was not found in the bill book."));
      }
      const any = Object.keys(undo).length > 0;
      if (undo.site) await siteToo(ownerId);
      return { ok: any, undo: any ? { ...undo, price: p.price, mrp: p.mrp } : null, result: { text: said.join(" "), ...(undo.site ? { sync: "products" as const } : {}) } };
    }
    case "product_add": {
      const r = await api<{ product?: { id?: string } }>("/api/poster/products", { json: { name: p.name, ...(p.price ? { price: p.price } : {}), ...(p.mrp ? { mrp: p.mrp } : {}), benefits: p.benefits } });
      const id = r.data?.product?.id;
      if (!r.ok || !isId(id)) return fail(why(hi, r, "प्रोडक्ट नहीं जुड़ा", "The product was not added"));
      await siteToo(ownerId);
      return { ok: true, undo: { id }, result: { text: T(hi, `“${p.name}” प्रोडक्ट में जुड़ गया।`, `"${p.name}" is added to your products.`), sync: "products", link: { href: "/poster/products", label: T(hi, "फ़ोटो लगाएँ", "Add its photo") } } };
    }
    case "product_off": {
      const r = await api("/api/poster/products", { json: { id: p.id, active: false } });
      if (!r.ok) return fail(why(hi, r, "प्रोडक्ट बंद नहीं हुआ", "The product was not switched off"));
      await siteToo(ownerId);
      return { ok: true, undo: { id: p.id }, result: { text: T(hi, `“${p.name}” बंद कर दिया।`, `"${p.name}" is switched off.`), sync: "products" } };
    }
    case "item_add": {
      const r = await api<{ item?: { id?: string } }>("/api/mobile/items", { json: { kind: "accessory", category: "other", name: p.name, price_paise: p.price, gst_bp: 1800, qty: p.qty } });
      const id = r.data?.item?.id;
      if (!r.ok || !isId(id)) return fail(why(hi, r, "सामान नहीं जुड़ा", "The item was not added"));
      return { ok: true, undo: { id }, result: { text: T(hi, `“${p.name}” बिल बुक में जुड़ गया${p.qty ? ` (स्टॉक ${p.qty})` : ""}।`, `"${p.name}" is in the bill book${p.qty ? ` (stock ${p.qty})` : ""}.`), link: screenLink("items", hi) } };
    }
    case "stock": {
      const i = await itemById(ownerId, p.id);
      if (!i || i.serial) return fail(T(hi, "वह सामान नहीं मिला।", "That item was not found."));
      // "10 more came" is added to what stands NOW, not to what stood when the card was made.
      const next = p.mode === "set" ? p.qty : p.mode === "add" ? i.qty + p.qty : Math.max(0, i.qty - p.qty);
      const r = await api("/api/mobile/items", { json: { action: "adjust", id: i.id, qty: next } });
      if (!r.ok) return fail(why(hi, r, "गिनती नहीं बदली", "The count did not change"));
      return { ok: true, undo: { id: i.id, was: i.qty, next }, result: { text: T(hi, `${p.name}: गिनती ${i.qty} से ${next} हो गई।`, `${p.name}: the count went from ${i.qty} to ${next}.`) } };
    }
    case "poster_make": {
      const r = await api<{ url?: string; caption?: string; hashtags?: string[]; error?: string }>("/api/poster/idea", { json: { profile: p.profile, idea: p.idea }, ms: 240_000 });
      if (!r.ok || !r.data?.url) return posterFail(hi, r, "पोस्टर नहीं बन पाया", "The poster could not be made");
      const caption = [r.data.caption ?? "", (r.data.hashtags ?? []).join(" ")].filter(Boolean).join("\n\n");
      return { ok: true, result: { text: T(hi, "पोस्टर बन गया। इसे शेयर या सेव कर लें।", "The poster is made. Share it or save it."), image: r.data.url, ...(caption ? { caption } : {}) } };
    }
    case "poster_words": {
      const r = await api<{ candidate?: string; charged?: number; error?: string }>("/api/poster/remake", { json: { action: "make", profile: p.profile, date: p.date, overrides: p.overrides, design: "", note: p.note, fix: p.fix }, ms: 240_000 });
      if (!r.ok || !r.data?.candidate) return posterFail(hi, r, "नया पोस्टर नहीं बन पाया", "The new poster could not be made");
      return { ok: true, result: { text: T(hi, `नया पोस्टर तैयार है${r.data.charged ? ` (${r.data.charged} क्रेडिट लगा)` : ""}। यही रखना है?`, `The new poster is ready${r.data.charged ? ` (${r.data.charged} credit used)` : ""}. Keep this one?`), image: r.data.candidate, keep: "wait" } };
    }
    case "lead_add": {
      const r = await api<{ lead?: { id?: string }; id?: string }>("/api/crm/lead", { json: { phone: p.phone, name: p.name, city: p.city, note: p.note } });
      const id = r.data?.lead?.id ?? r.data?.id;
      const link = isId(id) ? { href: `/poster/crm?lead=${id}`, label: T(hi, "लीड खोलें", "Open the lead") } : undefined;
      if (!r.ok) return fail(r.status === 409 ? T(hi, "यह नंबर पहले से आपके लीड में है।", "This number is already in your leads.") : why(hi, r, "लीड नहीं जुड़ा", "The lead was not added"), link);
      return { ok: true, result: { text: T(hi, `लीड जुड़ गया: ${p.name || showPhone(p.phone)}।`, `The lead is added: ${p.name || showPhone(p.phone)}.`), ...(link ? { link } : {}) } };
    }
    case "lead_note": {
      const r = await api("/api/crm/lead", { method: "PATCH", json: { id: p.id, note: p.note } });
      if (!r.ok) return fail(why(hi, r, "नोट नहीं लिखा गया", "The note was not written"));
      return { ok: true, result: { text: T(hi, `${p.name} पर नोट लिख दिया।`, `The note is written on ${p.name}.`), link: { href: `/poster/crm?lead=${p.id}`, label: T(hi, "लीड खोलें", "Open the lead") } } };
    }
    case "lead_stage": {
      const r = await api<{ lead?: { status?: string } }>("/api/crm/lead", { method: "PATCH", json: { id: p.id, status: p.to, ...(p.reason ? { lost_reason: p.reason } : {}) } });
      if (!r.ok || r.data?.lead?.status !== p.to) return fail(why(hi, r, "स्टेज नहीं बदली", "The stage did not change"));
      const names = (await hands.crm()).names;
      return { ok: true, undo: p.back ? { id: p.id, from: p.from, to: p.to } : null, result: { text: T(hi, `${p.name} अब “${stageName(p.to, names, hi)}” में है।`, `${p.name} is now in "${stageName(p.to, names, hi)}".`), link: { href: `/poster/crm?lead=${p.id}`, label: T(hi, "लीड खोलें", "Open the lead") } } };
    }
    case "lead_task": {
      const r = await api("/api/crm/tasks", { json: { lead_id: p.id, kind: p.type, title: p.title, text: "", due_at: p.due, source: "ai" } });
      if (!r.ok) return fail(why(hi, r, "याद नहीं लगी", "The follow-up was not set"));
      return { ok: true, result: { text: T(hi, `${p.name} के लिए याद लग गई: ${whenSay(p.due, hi)}।`, `The follow-up for ${p.name} is set: ${whenSay(p.due, hi)}.`), link: { href: `/poster/crm?lead=${p.id}`, label: T(hi, "लीड खोलें", "Open the lead") } } };
    }
    case "bill": {
      const paper = PAPER_NAMES[p.type], shop = await hands.shop(), sum = billSum(p.lines, p.discount, paper ? { ...shop, combos: [] } : shop);
      // Never a bill for a different total than the card showed.
      if (!shop.open || sum.total !== p.total) return fail(T(hi, `इस बीच हिसाब बदल गया है (कुल अब ${rs(sum.total)} आ रहा है), इसलिए बिल नहीं बनाया। एक बार फिर बोलें।`, `The sums changed meanwhile (the total now comes to ${rs(sum.total)}), so no bill was made. Say it once more.`));
      if (paper) {
        const r = await api<{ paper?: { id?: string; code?: string; total_paise?: number } }>("/api/mobile/papers", { json: { kind: p.type, client_id: `gm-${row.id}`, lines: p.lines.map((l) => ({ itemId: l.itemId, name: l.name, qty: l.qty, price: l.price, discount: 0 })), party_name: p.customer, party_phone: p.phone, discount_paise: p.discount, meta: p.type === "challan" ? { purpose: "sale" } : {} } });
        const x = r.data?.paper;
        if (!r.ok || !isId(x?.id)) return fail(why(hi, r, `${paper.hi} नहीं बना`, `The ${paper.en} was not made`));
        return { ok: true, undo: { paperId: x.id }, result: { link: { href: `/poster/mobile/papers/${x.id}`, label: T(hi, `${paper.hi} देखें / PDF`, `See the ${paper.en} / PDF`) }, text: T(hi, `${paper.hi} बन गया: ${x.code ?? ""} — ${rs(x.total_paise ?? p.total)}।`, `The ${paper.en} is made: ${x.code ?? ""} — ${rs(x.total_paise ?? p.total)}.`) } };
      }
      const r = await api<{ bill?: { id?: string; code?: string; total_paise?: number; balance_paise?: number } }>("/api/mobile/bills", { json: { kind: p.type, client_id: `gm-${row.id}`, lines: p.lines.map((l) => ({ itemId: l.itemId, name: l.name, qty: l.qty, price: l.price, discount: 0 })),
        payments: p.type === "sale" && p.paid ? [{ mode: p.paid, paise: p.total, ref: "" }] : [], customer_name: p.customer, customer_phone: p.phone, discount_paise: p.discount, send: false } });
      const b = r.data?.bill;
      if (!r.ok || !isId(b?.id)) return fail(why(hi, r, p.type === "estimate" ? "एस्टिमेट नहीं बना" : "बिल नहीं बना", p.type === "estimate" ? "The estimate was not made" : "The bill was not made"));
      const est = p.type === "estimate";
      return { ok: true, undo: { billId: b.id }, result: { link: { href: `/poster/mobile/bills${est ? "?view=estimates" : ""}`, label: est ? T(hi, "एस्टिमेट देखें", "See the estimates") : T(hi, "बिल देखें", "See the bills") },
        text: est ? T(hi, `एस्टिमेट बन गया: ${b.code ?? ""} — ${rs(b.total_paise ?? p.total)}।`, `The estimate is made: ${b.code ?? ""} — ${rs(b.total_paise ?? p.total)}.`)
          : T(hi, `बिल बन गया: ${b.code ?? ""} — ${rs(b.total_paise ?? p.total)}${b.balance_paise ? `, ${rs(b.balance_paise)} उधार` : ", पूरा चुकता"}।`, `The bill is made: ${b.code ?? ""} — ${rs(b.total_paise ?? p.total)}${b.balance_paise ? `, ${rs(b.balance_paise)} due` : ", paid in full"}.`) } };
    }
    case "bill_pay": {
      const ok: string[] = [];
      for (const part of p.parts) {
        const r = await api(`/api/mobile/bills/${part.id}`, { method: "PATCH", json: { action: "pay", payment: { mode: p.mode, paise: part.paise, ref: "" } } });
        if (!r.ok) return { ok: ok.length > 0, result: { text: `${ok.length ? `${T(hi, "जमा हुआ", "Entered")}: ${ok.join(", ")}. ` : ""}${why(hi, r, `बिल ${part.code} पर पैसे जमा नहीं हुए`, `The money was not entered on bill ${part.code}`)}`, link: screenLink("bills", hi) } };
        ok.push(`${part.code} ${rs(part.paise)}`);
      }
      return { ok: true, result: { text: T(hi, `${p.who} के पैसे जमा हो गए: ${ok.join(", ")} (${modeName(p.mode, hi)})।`, `The money from ${p.who} is entered: ${ok.join(", ")} (${modeName(p.mode, hi)}).`), link: { href: "/poster/mobile/bills?view=due", label: T(hi, "उधार के बिल", "Bills with money due") } } };
    }
    case "work": {
      const r = await api<{ sent?: boolean; made?: number }>("/api/manager", { json: { action: "task_add", title: p.title, person_ids: [p.personId], ...(p.due ? { due_at: p.due } : {}) } });
      if (!r.ok || !r.data?.made) return fail(why(hi, r, "काम नहीं दिया जा सका", "The work could not be given"));
      return { ok: true, result: { text: r.data.sent ? T(hi, `${p.name} को काम WhatsApp पर भेज दिया।`, `The work is sent to ${p.name} on WhatsApp.`) : T(hi, `${p.name} का काम सूची में जुड़ गया (WhatsApp नहीं गया)।`, `The work for ${p.name} is on the list (no WhatsApp went).`), link: screenLink("manager", hi) } };
    }
    case "rule": {
      const r = await addRule(ownerId, p, hi);
      if ("no" in r) return fail(r.no);
      return { ok: true, undo: { id: r.rule.id }, result: { text: T(hi, `नियम बन गया। पहली बार ${r.rule.next_at ? whenSay(r.rule.next_at, hi) : ""} को बताऊँगा।`, `The rule is made. The first time: ${r.rule.next_at ? whenSay(r.rule.next_at, hi) : ""}.`), link: { href: "/poster/manager/desk?rules=1", label: T(hi, "मेरे नियम", "My rules") } } };
    }
    case "rule_off": {
      const r = await pauseRule(ownerId, p.id, true);
      return r ? { ok: true, undo: { id: p.id }, result: { text: T(hi, `“${p.name}” अब बंद है।`, `"${p.name}" is stopped.`) } } : fail(T(hi, "वह नियम नहीं मिला।", "That rule was not found."));
    }
    case "remind": {
      const r = await api("/api/manager", { json: { action: "self_add", title: p.title, ...(p.due ? { due_at: p.due } : {}), ...(p.kind ? { kind: p.kind } : {}), ...(p.repeat ? { repeat: p.repeat, times: p.times ?? [], days: p.days ?? [], until: p.until ?? "" } : {}) } });
      if (r.ok && p.repeat) return { ok: true, result: { text: T(hi, "आपकी याद लिख ली। समय पर याद दिलाऊँगा।", "Your reminder is written. I will remind you on time."), link: screenLink("manager", hi) } };
      if (!r.ok) return fail(why(hi, r, "काम नहीं लिखा गया", "The to-do was not written"));
      return { ok: true, result: { text: T(hi, "आपका काम लिख लिया।", "Your to-do is written."), link: screenLink("manager", hi) } };
    }
    case "post_today": {
      // The words that go with it are kept on the poster first, so every place gets the same ones.
      if (p.save && p.caption) await api("/api/poster/caption", { json: { poster_id: p.poster, caption: p.caption } });
      const went: string[] = [], not: string[] = [];
      let silent = false;
      if (p.accounts.length) {
        const r = await api<{ results?: { id?: string; ok?: boolean; error?: string }[] }>("/api/social/post", { json: { poster_id: p.poster, account_ids: p.accounts.map((a) => a.id), caption: p.caption }, ms: 180_000 });
        if (r.status === 0) silent = true;
        for (const a of p.accounts) { const x = (r.ok ? r.data?.results ?? [] : []).find((y) => y.id === a.id), label = `${PLACE_NAMES[a.provider]}${a.name ? ` (${a.name})` : ""}`; if (x?.ok) went.push(label); else not.push(`${label}${x?.error ? `: ${clip(String(x.error), 80)}` : ""}`); }
      }
      if (p.google) { const g = await api("/api/google/post", { json: { poster_id: p.poster }, ms: 120_000 }); if (g.ok) went.push("Google"); else { if (g.status === 0) silent = true; not.push(`Google${g.error ? `: ${clip(g.error, 80)}` : ""}`); } }
      const missed = not.length ? ` ${T(hi, "यहाँ नहीं गया", "It did not go to")}: ${not.join("; ")}.` : "", look = silent ? ` ${T(hi, "एक जगह से जवाब नहीं आया: दोबारा भेजने से पहले वहाँ देख लें।", "One place did not answer: look there before sending it again.")}` : "";
      if (!went.length) return fail(`${T(hi, "पोस्टर कहीं नहीं गया।", "The poster did not go anywhere.")}${missed}${look}`, screenLink("social", hi));
      return { ok: true, result: { text: `${T(hi, "पोस्टर यहाँ चला गया", "The poster has gone to")}: ${went.join(", ")}.${missed}${look}`, ...(not.length ? { link: screenLink("social", hi) } : {}) } };
    }
    case "review_reply": {
      let sent = 0; const not: string[] = [];
      for (const x of p.replies) {
        const r = await api("/api/social/reviews", { json: { provider: x.provider, item_id: x.item_id, kind: x.kind, text: x.reply, author: x.author, item_text: x.text, rating: x.rating }, ms: 60_000 });
        if (r.ok) sent += 1; else not.push(`${x.author || PLACE_NAMES[x.provider]}${r.status === 0 ? ` (${T(hi, "जवाब नहीं आया", "no answer came")})` : r.error ? `: ${clip(r.error, 80)}` : ""}`);
      }
      const missed = not.length ? ` ${T(hi, "ये नहीं गए", "These did not go")}: ${not.join("; ")}.` : "";
      if (!sent) return fail(`${T(hi, "कोई जवाब नहीं गया।", "No reply was sent.")}${missed}`, screenLink("reviews", hi));
      return { ok: true, result: { text: `${sent === 1 ? T(hi, "जवाब भेज दिया।", "The reply is sent.") : T(hi, `${sent} जवाब भेज दिए।`, `${sent} replies are sent.`)}${missed}`, link: screenLink("reviews", hi) } };
    }
    case "google_post": {
      const r = await api("/api/google/post", { json: { text: p.text }, ms: 120_000 });
      if (!r.ok) return fail(why(hi, r, "Google पर पोस्ट नहीं गई", "The update did not go on Google"), { href: "/poster/social?tab=google", label: "Google" });
      return { ok: true, result: { text: T(hi, "Google प्रोफ़ाइल पर पोस्ट चली गई।", "The update is on the Google profile.") } };
    }
    case "blog_write": {
      const r = await api("/api/biz", { json: { kind: "blog", record: { title: p.title, body: p.body, status: "draft" } } });
      if (!r.ok) return fail(why(hi, r, "लेख नहीं रखा गया", "The article was not kept"), screenLink(r.status === 403 ? "plan" : "blog", hi));
      return { ok: true, result: { text: T(hi, "लेख ड्राफ़्ट में रख दिया। पढ़कर ‘ब्लॉग’ की स्क्रीन से publish करें।", "The article is kept as a draft. Read it and publish it from the Blog screen."), link: screenLink("blog", hi) } };
    }
    case "ad_set": {
      const r = p.act === "budget" ? await api("/api/ads/update", { json: { id: p.id, daily_rupees: p.rupees }, ms: 60_000 }) : await api("/api/ads/status", { json: { id: p.id, status: p.act === "pause" ? "PAUSED" : "ACTIVE" }, ms: 60_000 });
      if (!r.ok) return fail(why(hi, r, "विज्ञापन नहीं बदला", "The ad was not changed"), screenLink("ads", hi));
      return { ok: true, result: { text: p.act === "pause" ? T(hi, `“${p.name}” रोक दिया।`, `"${p.name}" is paused.`) : p.act === "resume" ? T(hi, `“${p.name}” फिर चालू कर दिया।`, `"${p.name}" is running again.`) : T(hi, `“${p.name}” का बजट ₹${p.was} से ₹${p.rupees} रोज़ हो गया।`, `The budget of "${p.name}" went from ₹${p.was} to ₹${p.rupees} a day.`), link: screenLink("ads", hi) } };
    }
    case "offer": {
      const r = await api("/api/poster/calendar", { json: { action: "offer", offer: { text: p.text, starts: p.from, ends: p.till, scope: "all", active: true } } });
      if (!r.ok) return fail(why(hi, r, "ऑफ़र नहीं रखा गया", "The offer was not kept"), screenLink("calendar", hi));
      return { ok: true, result: { text: T(hi, `ऑफ़र रख दिया: ${daySay(p.from, hi)} से ${daySay(p.till, hi)} तक के पोस्टरों में आएगा।`, `The offer is kept: it comes in the posters from ${daySay(p.from, hi)} to ${daySay(p.till, hi)}.`), link: screenLink("calendar", hi) } };
    }
    case "dues_remind": {
      const dueLink = { href: "/poster/mobile/bills?view=due", label: T(hi, "उधार के बिल", "Bills with money due") };
      if (p.all) {
        const r = await api<{ sent?: number; skipped?: number; manual?: unknown[] }>("/api/mobile/bills/remind", { json: {}, ms: 240_000 });
        if (!r.ok) return fail(why(hi, r, "याद नहीं भेजी जा सकी", "The reminders could not be sent"), dueLink);
        const sent = Number(r.data?.sent ?? 0), skipped = Number(r.data?.skipped ?? 0), manual = Array.isArray(r.data?.manual) ? r.data.manual.length : 0;
        const text = [sent ? T(hi, `${sent} ग्राहकों को याद चली गई।`, `The reminder went to ${sent} customer${sent === 1 ? "" : "s"}.`) : T(hi, "किसी को याद नहीं गई।", "No reminder went out."), skipped ? T(hi, `${skipped} को छोड़ा (हाल में याद जा चुकी या बिल नया)।`, `${skipped} left out (reminded lately, or the bill is new).`) : "", manual ? T(hi, `${manual} को आपको ख़ुद भेजनी होगी: दुकान का WhatsApp जुड़ा नहीं है।`, `${manual} you have to send yourself: the shop's WhatsApp is not linked.`) : ""].filter(Boolean).join(" ");
        return { ok: sent > 0 || manual > 0 || skipped > 0, result: { text, link: dueLink } };
      }
      const r = await api<{ sent?: boolean; link?: string; error?: string }>(`/api/mobile/bills/${p.bill}`, { method: "PATCH", json: { action: "remind" }, ms: 60_000 });
      if (!r.ok) return fail(why(hi, r, "याद नहीं भेजी जा सकी", "The reminder could not be sent"), dueLink);
      if (r.data?.sent) return { ok: true, result: { text: T(hi, `${p.who} को ${rs(p.paise)} की याद WhatsApp पर चली गई।`, `The reminder for ${rs(p.paise)} went to ${p.who} on WhatsApp.`), link: dueLink } };
      const wa = typeof r.data?.link === "string" && /^https:\/\/wa\.me\//.test(r.data.link) ? r.data.link : "";
      return { ok: !!wa, result: { text: T(hi, "दुकान का WhatsApp जुड़ा नहीं है, इसलिए message अपने आप नहीं गया। इस बटन से अपने WhatsApp से भेजें।", "The shop's WhatsApp is not linked, so the message did not go by itself. Send it from your own WhatsApp with this button."), link: wa ? { href: wa, label: T(hi, `${p.who} को भेजें`, `Send to ${p.who}`) } : dueLink } };
    }
    case "ticket": {
      const r = await api<{ record?: { id?: string } }>("/api/biz", { json: { kind: "ticket", record: { person: p.who, phone: p.phone, title: p.problem, type: "complaint", priority: p.urgent ? "urgent" : "normal", status: "open" } } });
      if (!r.ok || !isId(r.data?.record?.id)) return fail(why(hi, r, "शिकायत नहीं लिखी गई", "The complaint was not written"), screenLink(r.status === 403 ? "plan" : "complaints", hi));
      return { ok: true, undo: { id: r.data.record.id }, result: { text: T(hi, `${p.who} की शिकायत लिख ली। किसे देनी है, यहाँ चुनें।`, `${p.who}'s complaint is written. Choose who handles it here.`), link: screenLink("complaints", hi) } };
    }
    case "po": {
      const r = await api<{ id?: string; total_paise?: number }>("/api/mobile/purchases", { json: { order: true, supplier_name: p.supplier, supplier_phone: p.phone, notes: T(hi, "AI Manager से लिखा गया", "Written by the AI Manager"), lines: p.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, cost: l.cost })) } });
      if (!r.ok || !isId(r.data?.id)) return fail(why(hi, r, "order नहीं लिखा गया", "The order was not written"), screenLink("purchase", hi));
      return { ok: true, undo: { id: r.data.id }, result: { text: T(hi, `${p.supplier} के नाम order लिख दिया (${p.lines.length} सामान${r.data.total_paise ? `, ${rs(r.data.total_paise)}` : ""})। सप्लायर को भेजना ‘ख़रीद’ की स्क्रीन से।`, `The order to ${p.supplier} is written (${p.lines.length} item${p.lines.length === 1 ? "" : "s"}${r.data.total_paise ? `, ${rs(r.data.total_paise)}` : ""}). Send it to the supplier from the Purchases screen.`), link: screenLink("purchase", hi) } };
    }
    case "seo_fix": {
      const cur = await cardRow(ownerId, p.cardId);
      if (!cur) return fail(T(hi, "वेबसाइट नहीं मिली।", "The website was not found."));
      const done = applySeo(liveOf(cur), p.set);
      if (!done.changed) return fail(T(hi, "ये खाने इस बीच भर दिए गए हैं, इसलिए मैंने कुछ नहीं बदला।", "These were filled in meanwhile, so I changed nothing."));
      const saved = await saveCard(ownerId, cur.id, done.card);
      if (!saved) return fail(T(hi, "वेबसाइट save नहीं हुई। फिर से कोशिश करें।", "The website could not be saved. Try again."));
      return { ok: true, undo: { before: cur.data, hash: sha(saved) }, result: { text: T(hi, "भर दिया। Google इसे अगली बार वेबसाइट पढ़ने पर लेगा; इसमें कुछ दिन लगते हैं, और इससे ऊपर आने का कोई वादा नहीं है।", "Filled in. Google takes it the next time it reads the website; that takes some days, and it is no promise of a higher place."), link: { href: `/c/${p.username}`, label: T(hi, "वेबसाइट देखें", "See the website") } } };
    }
    case "biz_set": {
      const now = await bizNow(api, p.field);
      if (!now) return fail(T(hi, "आपकी जानकारी अभी खुल नहीं पाई, इसलिए कुछ नहीं बदला।", "I could not read your details just now, so nothing was changed."));
      if (now.was !== p.was && now.was !== p.value) return fail(T(hi, "यह जानकारी कार्ड बनने के बाद बदल चुकी है, इसलिए मैंने नहीं छेड़ी। दोबारा बताएँ।", "This detail changed after the card was made, so I left it. Tell me again."));
      const r = now.was === p.value ? { ok: true, status: 200, data: null, error: "" } : await bizWrite(ctx.hands, p.field, p.value);
      const name = T(hi, BIZ_NAMES[p.field].hi, BIZ_NAMES[p.field].en);
      if (!r.ok) return fail(r.status === 409 ? T(hi, "पहले सेटअप में ‘आपके बारे में’ पूरा करें, फिर बताएँ।", "Finish “About you” in Setup first, then tell me again.") : why(hi, r, `${name} नहीं बदला`, `${name} was not changed`), screenLink("setup", hi));
      return { ok: true, result: { text: T(hi, `${name} बदल दिया।`, `${name}: changed.`), sync: "setup", set: { field: p.field, value: p.value, was: p.was } }, undo: { was: p.was } };
    }
  }
}

/** A poster that was not made: when it is the credits or the plan, the screen where that is put right. */
function posterFail(hi: boolean, r: ApiAnswer<{ error?: string }>, h: string, e: string): Done {
  const code = r.data?.error;
  if (code === "credits") return fail(T(hi, `${h}: क्रेडिट कम पड़ गए।`, `${e}: not enough credits.`), screenLink("credits", hi));
  return fail(why(hi, r, h, e), code === "plan" ? screenLink("plan", hi) : undefined);
}

/** The owner's limits, and how many cards were done by themselves today (null = it cannot be counted: then everything asks). Nothing is
 *  counted while every switch is off. */
async function ownOf(ownerId: string): Promise<{ limits: ReturnType<typeof cleanLimits>; today: number | null }> {
  const limits = cleanLimits(list(await rest<{ limits?: unknown }[]>(`gm_settings?owner_id=eq.${ownerId}&select=limits&limit=1`).catch(() => null))[0]?.limits);
  if (!limits.own.notes && !limits.own.stock && !limits.own.price && !limits.auto_team) return { limits, today: null };
  const r = await rest<{ result: Result | null }[]>(`gm_commands?owner_id=eq.${ownerId}&status=neq.waiting&decided_at=gte.${enc(new Date(`${istDay()}T00:00:00+05:30`).toISOString())}&select=result&limit=500`).catch(() => null);
  return { limits, today: r?.ok && Array.isArray(r.data) ? r.data.filter((x) => x.result?.auto).length : null };
}
/** The owner's yes on a card: done once, however many times it is tapped. */
export const tellYes = (ctx: Ctx, id: string): Promise<Shown | null> => doIt(ctx, id);
async function doIt(ctx: Ctx, id: string, auto = false): Promise<Shown | null> {
  const { ownerId, hi } = ctx;
  const row = await claim(ownerId, id, "waiting", "doing", `&created_at=gte.${enc(new Date(Date.now() - WAIT).toISOString())}`);
  if (!row) { const now = await rowOf(ownerId, id); return now ? shown(now) : null; }      // already answered, or too old: shown as it stands
  let done: Done;
  try { done = await run(ctx, row); } catch (e) { console.error("[gm-tell] run", row.kind, e instanceof Error ? e.message : e); done = fail(T(hi, "यह काम पूरा नहीं हो पाया। स्क्रीन पर देख लें कि क्या हुआ, फिर दोबारा बोलें।", "This could not be finished. Look at the screen to see what happened, then tell me again.")); }
  return finish(row, { status: done.ok ? "done" : "failed", result: { ...done.result, ...(auto ? { auto: true as const } : {}) }, undo: done.undo ?? null, can_undo: done.ok && !!done.undo });
}
export async function tellNo(ctx: Ctx, id: string): Promise<Shown | null> {
  const row = await claim(ctx.ownerId, id, "waiting", "refused");
  if (row) return shown(row);
  const now = await rowOf(ctx.ownerId, id);
  return now ? shown(now) : null;
}

/* ---------------- taking it back ---------------- */
async function unrun(ctx: Ctx, row: Row): Promise<{ ok: boolean; text: string; sync?: "products" | "setup"; set?: Result["set"]; link?: Link }> {
  const { ownerId, hi, hands } = ctx, p = row.plan, u = row.undo ?? {}, api = hands.api;
  const changed = (what: string, whatEn: string) => ({ ok: false, text: T(hi, `${what} इसके बाद फिर बदला गया है, इसलिए मैंने उसे नहीं छेड़ा।`, `${whatEn} was changed again after this, so I left it alone.`) });
  switch (p.do) {
    case "site_edit": case "seo_fix": {
      const cur = await cardRow(ownerId, p.cardId);
      if (!cur || !u.before) return { ok: false, text: T(hi, "वेबसाइट नहीं मिली।", "The website was not found.") };
      if (sha(cur.data) !== u.hash) return { ...changed("वेबसाइट को", "The website"), link: screenLink("website", hi) };
      const before = liveOf({ ...cur, data: u.before as Card }), saved = await saveCard(ownerId, cur.id, before);
      if (saved) await listFollows(ownerId, liveOf(cur), before);
      return saved ? { ok: true, text: T(hi, "वेबसाइट पहले जैसी कर दी।", "The website is back as it was.") } : { ok: false, text: T(hi, "वेबसाइट वापस नहीं हो पाई। फिर से कोशिश करें।", "The website could not be put back. Try again.") };
    }
    case "price": {
      const said: string[] = [];
      let any = false, sync = false;
      const site = u.site as NonNullable<Extract<Plan, { do: "price" }>["site"]> | undefined, bill = u.bill as NonNullable<Extract<Plan, { do: "price" }>["bill"]> | undefined;
      if (site) {
        const cur = (await productsOf(ownerId)).find((x) => x.id === site.id);
        if (!cur || (cur.price ?? "") !== site.next) said.push(changed("प्रोडक्ट का दाम", "The price in Products").text);
        else { const r = await api("/api/poster/products", { json: { id: site.id, price: site.was, ...(site.nextMrp !== null ? { mrp: site.wasMrp } : {}) } }); if (r.ok) { any = true; sync = true; said.push(T(hi, `प्रोडक्ट में दाम वापस ${withRupee(site.was) || "ख़ाली"} कर दिया।`, `The price in Products is back to ${withRupee(site.was) || "empty"}.`)); } else said.push(why(hi, r, "प्रोडक्ट का दाम वापस नहीं हुआ", "The price in Products was not put back")); }
      }
      if (bill) {
        const i = await itemById(ownerId, bill.id);
        if (!i || i.price_paise !== paiseOf(p.price)) said.push(changed("बिल बुक का दाम", "The bill-book price").text);
        else { const r = await api("/api/mobile/items", { json: { ...itemBody(i), price_paise: bill.was, ...(p.mrp !== null ? { mrp_paise: bill.wasMrp } : {}) } }); if (r.ok) { any = true; said.push(T(hi, `बिल बुक में दाम वापस ${rs(bill.was)} कर दिया।`, `The bill-book price is back to ${rs(bill.was)}.`)); } else said.push(why(hi, r, "बिल बुक का दाम वापस नहीं हुआ", "The bill-book price was not put back")); }
      }
      if (sync) await siteToo(ownerId);
      return { ok: any, text: said.join(" "), ...(sync ? { sync: "products" as const } : {}) };
    }
    case "product_add": case "product_off": {
      // A product the manager added is switched off, not deleted; one it switched off is switched on again.
      const id = isId(u.id) ? u.id : "", on = p.do === "product_off";
      const r = id ? await api("/api/poster/products", { json: { id, active: on } }) : null;
      if (!r?.ok) return { ok: false, text: r ? why(hi, r, "वापस नहीं हो पाया", "It could not be taken back") : T(hi, "वह प्रोडक्ट नहीं मिला।", "That product was not found.") };
      await siteToo(ownerId);
      return { ok: true, sync: "products", text: on ? T(hi, `“${p.name}” फिर चालू कर दिया।`, `"${p.name}" is switched on again.`) : T(hi, `“${p.name}” बंद कर दिया (मिटाया नहीं: ‘प्रोडक्ट’ की स्क्रीन से मिटा सकते हैं)।`, `"${p.name}" is switched off (not deleted: you can delete it on the Products screen).`) };
    }
    case "item_add": {
      const i = isId(u.id) ? await itemById(ownerId, u.id) : null;
      const r = i ? await api("/api/mobile/items", { json: { ...itemBody(i), active: false } }) : null;
      if (!r?.ok) return { ok: false, text: r ? why(hi, r, "वापस नहीं हो पाया", "It could not be taken back") : T(hi, "वह सामान नहीं मिला।", "That item was not found.") };
      return { ok: true, text: T(hi, `“${p.name}” बंद कर दिया (मिटाया नहीं, ताकि हिसाब न बिगड़े)।`, `"${p.name}" is switched off (not deleted, so the books stay right).`) };
    }
    case "stock": {
      const i = isId(u.id) ? await itemById(ownerId, u.id) : null, was = Number(u.was), next = Number(u.next);
      if (!i || !Number.isFinite(was) || !Number.isFinite(next)) return { ok: false, text: T(hi, "वह सामान नहीं मिला।", "That item was not found.") };
      // A count that was SET goes back only if nobody touched it since; pieces that were added or taken are taken or added back.
      if (p.mode === "set" && i.qty !== next) return changed("गिनती को", "The count");
      const to = p.mode === "set" ? was : Math.max(0, i.qty - (next - was));
      const r = await api("/api/mobile/items", { json: { action: "adjust", id: i.id, qty: to } });
      return r.ok ? { ok: true, text: T(hi, `${p.name}: गिनती वापस ${to} कर दी।`, `${p.name}: the count is back to ${to}.`) } : { ok: false, text: why(hi, r, "गिनती वापस नहीं हुई", "The count was not put back") };
    }
    case "rule": return isId(u.id) && (await removeRule(ownerId, u.id)) ? { ok: true, text: T(hi, "नियम हटा दिया।", "The rule is removed.") } : { ok: false, text: T(hi, "वह नियम नहीं मिला।", "That rule was not found.") };
    case "rule_off": return isId(u.id) && (await pauseRule(ownerId, u.id, false)) ? { ok: true, text: T(hi, `“${p.name}” फिर चालू है।`, `"${p.name}" runs again.`) } : { ok: false, text: T(hi, "वह नियम नहीं मिला।", "That rule was not found.") };
    case "ticket": {
      if (!isId(u.id)) return { ok: false, text: T(hi, "वह शिकायत नहीं मिली।", "That complaint was not found.") };
      const r = await api(`/api/biz?id=${u.id}`, { method: "DELETE" });
      return r.ok ? { ok: true, text: T(hi, "शिकायत रजिस्टर से हटा दी।", "The complaint is taken off the register.") } : { ok: false, text: why(hi, r, "शिकायत नहीं हटी", "The complaint was not removed"), link: screenLink("complaints", hi) };
    }
    case "po": {
      if (!isId(u.id)) return { ok: false, text: T(hi, "वह order नहीं मिला।", "That order was not found.") };
      const r = await api("/api/mobile/purchases", { method: "PATCH", json: { action: "cancel", id: u.id } });
      return r.ok ? { ok: true, text: T(hi, `${p.supplier} का order रद्द कर दिया।`, `The order to ${p.supplier} is cancelled.`) } : { ok: false, text: why(hi, r, "order रद्द नहीं हुआ", "The order was not cancelled"), link: screenLink("purchase", hi) };
    }
    case "lead_stage": {
      const r = await api<{ lead?: { status?: string } }>("/api/crm/lead", { method: "PATCH", json: { id: p.id, status: p.from } });
      return r.ok ? { ok: true, text: T(hi, `${p.name} को पहले वाली स्टेज में वापस कर दिया।`, `${p.name} is back in the stage it was in.`) } : { ok: false, text: why(hi, r, "स्टेज वापस नहीं हुई", "The stage was not put back") };
    }
    case "bill": {
      const paper = PAPER_NAMES[p.type];
      if (paper) {
        const r = isId(u.paperId) ? await api(`/api/mobile/papers/${u.paperId}`, { method: "PATCH", json: { action: "cancel", reason: T(hi, "AI Manager से बना था, मालिक ने वापस लिया", "Made through the AI Manager, taken back by the owner") } }) : null;
        return r?.ok ? { ok: true, text: T(hi, `${paper.hi} रद्द कर दिया।`, `The ${paper.en} is cancelled.`) } : { ok: false, text: r ? why(hi, r, `${paper.hi} रद्द नहीं हुआ`, `The ${paper.en} was not cancelled`) : T(hi, "वह काग़ज़ नहीं मिला।", "That paper was not found."), link: screenLink("papers", hi) };
      }
      const id = isId(u.billId) ? u.billId : "";
      const r = id ? await api(`/api/mobile/bills/${id}`, { method: "PATCH", json: { action: "cancel", reason: T(hi, "AI Manager से बना था, मालिक ने वापस लिया", "Made through the AI Manager, taken back by the owner") } }) : null;
      if (!r?.ok) return { ok: false, text: r ? why(hi, r, "बिल रद्द नहीं हुआ", "The bill was not cancelled") : T(hi, "वह बिल नहीं मिला।", "That bill was not found."), link: screenLink("bills", hi) };
      return { ok: true, text: p.type === "estimate" ? T(hi, "एस्टिमेट रद्द कर दिया।", "The estimate is cancelled.") : T(hi, "बिल रद्द कर दिया।", "The bill is cancelled.") };
    }
    case "biz_set": {
      const was = typeof u.was === "string" ? u.was : p.was, name = T(hi, BIZ_NAMES[p.field].hi, BIZ_NAMES[p.field].en), nameEn = BIZ_NAMES[p.field].en;
      const now = await bizNow(api, p.field);
      if (!now) return { ok: false, text: T(hi, "आपकी जानकारी अभी खुल नहीं पाई।", "I could not read your details just now.") };
      if (now.was !== p.value) return changed(name, nameEn);
      const r = await bizWrite(ctx.hands, p.field, was);
      return r.ok ? { ok: true, text: T(hi, `${name} पहले जैसा कर दिया।`, `${nameEn}: back as it was before.`), sync: "setup", set: { field: p.field, value: was, was: p.value } } : { ok: false, text: why(hi, r, `${name} वापस नहीं हुआ`, `${nameEn} was not put back`), link: screenLink("setup", hi) };
    }
    default: return { ok: false, text: T(hi, "यह काम वापस नहीं होता।", "This cannot be taken back.") };
  }
}
/** "Take it back": within a day, once, and only where nothing has moved since. */
export async function tellUndo(ctx: Ctx, id: string): Promise<Shown | null> {
  const { ownerId, hi } = ctx;
  const row = await claim(ownerId, id, "done", "doing", `&can_undo=is.true&decided_at=gte.${enc(new Date(Date.now() - UNDO).toISOString())}`);
  if (!row) { const now = await rowOf(ownerId, id); return now ? shown(now) : null; }
  let out: Awaited<ReturnType<typeof unrun>>;
  try { out = await unrun(ctx, row); } catch (e) { console.error("[gm-tell] undo", row.kind, e instanceof Error ? e.message : e); out = { ok: false, text: T(hi, "वापस नहीं हो पाया। स्क्रीन पर देख लें।", "It could not be taken back. Look at the screen.") }; }
  // Taken back: the row says so and keeps nothing to undo. Not taken back: it stays done, with why, and is not offered again.
  return finish(row, out.ok ? { status: "undone", undo: null, can_undo: false, result: { text: out.text, ...(row.result?.auto ? { auto: true as const } : {}), ...(out.sync ? { sync: out.sync } : {}), ...(out.set ? { set: out.set } : {}) } }
    : { status: "done", can_undo: false, undo: null, result: { ...row.result, text: [row.result?.text, out.text].filter(Boolean).join(" "), ...(out.link ? { link: out.link } : {}) } });
}

/** A changed poster the owner looked at: "keep this" makes it the day's poster, "keep the old one" leaves everything as it was. */
export async function tellKeep(ctx: Ctx, id: string, keep: boolean): Promise<Shown | null> {
  const { ownerId, hi, hands } = ctx;
  const row = await claim(ownerId, id, "done", "doing", "&kind=eq.poster_words");
  if (!row) { const now = await rowOf(ownerId, id); return now ? shown(now) : null; }
  const p = row.plan;
  if (p.do !== "poster_words" || row.result?.keep !== "wait" || !row.result.image) return finish(row, { status: "done" });
  if (!keep) return finish(row, { status: "done", result: { ...row.result, keep: "dropped", text: T(hi, "ठीक है, आज का पोस्टर पहले वाला ही रहेगा।", "All right, today's poster stays as it was.") } });
  // The same two saves the poster editor makes on "Keep this": the day's words, then the picture.
  const day = await hands.api("/api/poster/calendar", { json: { action: "day", profile: p.profile, for_date: p.date, overrides: p.overrides } });
  const kept = day.ok ? await hands.api("/api/poster/remake", { json: { action: "keep", profile: p.profile, date: p.date, url: row.result.image, design: "" } }) : day;
  if (!kept.ok) return finish(row, { status: "done", result: { ...row.result, text: why(hi, kept, "पोस्टर save नहीं हुआ", "The poster could not be saved") } });
  return finish(row, { status: "done", result: { ...row.result, keep: "kept", text: T(hi, "आज का पोस्टर बदल गया।", "Today's poster is changed."), link: screenLink("poster", hi) } });
}
