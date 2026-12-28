import "server-only";
// The free website preview, server side (Part 5, 18 Dec 2026 — the rules are lib/site-preview.ts, the table site_previews is migration 0117).
//   startPreview()       "See my free website preview": checks the limits, keeps the one row and makes the preview at once from the
//                        complete template of the owner's work, by code, no AI (lib/template-preview-server.ts; owner, 27 Dec 2026).
//   anotherDesign()      the same answers in the trade's next design.
//   (Previews made before 28 Dec 2026 came from an AI build: takePreviewBuild / finishPreview still end one that was running.)
//   finishPreview()      the build ended: the made website is kept in site_previews.data (never in cards), the 7 days start.
//   makePreviewLive()    the package is paid (settleRequest, or the order page for a package set by hand): the preview becomes the
//                        account's website and is held 24 hours (owner, 27 Dec 2026: "payment ke baad 24 se 48 ghante wala board"). In
//                        that time the AI writes better words into the same design (site.tplWords, started from the order page).
//   previewReminders()   the hourly clock (/api/cron/site-preview): at most 3 reminders, 10:00–19:00 IST, never after the payment.
import { randomBytes, randomUUID } from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { myCard } from "@/lib/site-server";
import { claim, type CardJob } from "@/lib/card-jobs";
import { composeSite, hasRunningPackage, pickLink, saveSiteCard, type Built } from "@/lib/site-order-server";
import { isDemoAccount, readyIn } from "@/lib/site-ready-server";
import { templatePreview } from "@/lib/template-preview-server";
import { isShubhoraSellerCard } from "@/lib/shubhora-page";
import { notify } from "@/lib/notify";
import { hasPaidPlan } from "@/lib/site-access";
import { SITE_URL } from "@/lib/site-url";
import { rupees } from "@/lib/billing";
import { PREVIEW_PKG, SITE_PKG, isSitePkg, type SitePkg } from "@/lib/site-order";
import { PREVIEW_COLS, previewBuiltOf, previewRowOf, type PreviewRow } from "@/lib/site-preview-db";
import { loadCardInputs } from "@/lib/card-inputs";
import { PREVIEW_LIMITS, endDayIst, isHindiLang, istDayStart, previewStatus, mobileOfLogin, normMobile, previewEligible, previewUntil, refusalText, reminderDue, reminderText, type PreviewRefusal } from "@/lib/site-preview";
import type { Card } from "@/lib/types";

const list = <T,>(r: { ok: boolean; data: T[] | null } | null) => (r?.ok && Array.isArray(r.data) ? r.data : []);
export const previewUrl = (token: string) => `${SITE_URL}/preview/${token}`;
/** Opens the payment of the preview's plan without a login (the sales executive's phone, the WhatsApp reminder). */
export const previewPayUrl = (token: string) => `${SITE_URL}/preview/${token}/pay`;

async function countOf(q: string): Promise<number> {
  return list(await restAsService<{ user_id: string }[]>(`site_previews?${q}&select=user_id&limit=1000`).catch(() => null)).length;
}

/** The account as the auth server knows it: the identity mobile (ONLY a mobile login, p91…@phone — sign-up has no OTP, so a typed
 *  or metadata phone is never the identity), the metadata phone (an extra "already used" blocker only), and when it was made. */
async function accountOf(uid: string, email?: string): Promise<{ mobile: string; metaPhone: string; createdAt: number }> {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${uid}`, { headers: serviceHeaders(), cache: "no-store" }).catch(() => null);
  const u = r?.ok ? (await r.json().catch(() => null)) as { email?: string; created_at?: string; user_metadata?: { phone?: unknown } } | null : null;
  return { mobile: mobileOfLogin(email) || mobileOfLogin(u?.email), metaPhone: normMobile(u?.user_metadata?.phone), createdAt: Date.parse(u?.created_at ?? "") };
}
/** Previews of OTHER accounts that carry this number as their mobile or business phone. */
const usedBy = (n: string, uid: string) => n ? countOf(`or=(mobile.eq.${n},biz_phone.eq.${n})&user_id=neq.${uid}`).then((c) => c > 0) : Promise.resolve(false);

/** `retryInMs` (only with reason "too-new"): how long until the account is old enough, by the server's own clock. The screen waits
 *  that long by itself and asks again (lib/site-preview.ts tooNewWait), so nobody is told "wait a minute and tap again". */
export type StartAnswer = { ok: true; started: boolean } | { ok: false; error: string; reason?: PreviewRefusal | "not-ready" | "failed"; retryInMs?: number };

/** "See my website free (preview)". `ip`: lib/api-security clientIp (the last X-Forwarded-For hop, the one not forged); `device`: the
 *  httpOnly device cookie the route sets (one preview per browser). Real protection needs an OTP at sign-up (not built): these limits
 *  only make a second free preview slow and visible. */
export async function startPreview(me: { id: string; token: string; email?: string }, ip: string, device: string, hi: boolean): Promise<StartAnswer> {
  const T = (en: string, h: string) => (hi ? h : en);
  const pv = await previewRowOf(me.id);
  if (!pv.ready) return { ok: false, reason: "not-ready", error: T("The free preview is not available yet.", "Free preview अभी उपलब्ध नहीं है।") };
  const [pkg, plan] = await Promise.all([hasRunningPackage(me.id), hasPaidPlan(me.token, me.id).catch(() => false)]);
  if (pkg || plan) return { ok: false, reason: "paid", error: T("Your website is paid — it is made for real.", "आपकी website का payment हो चुका है — असली website बनेगी।") };
  let row = pv.row;
  if (row) {
    if (row.paid_at || row.built_at) return { ok: true, started: false };
    // Its build failed (or a restart cut it off): made again, three tries in all (counted by card/build, takePreviewBuild), within 3 days.
    if (previewStatus(row) === "failed") return { ok: false, reason: "failed", error: T("Your preview could not be made. Please pay and our team makes your website.", "आपका preview नहीं बन पाया। Payment करें, हमारी team आपकी website बनाएगी।") };
  } else {
    // The limits (lib/site-preview.ts previewEligible): a filled form and an account a few minutes old; once per account, per mobile
    // login (the metadata and business phones only block, never identify), per browser; 25 a day per IP, 40 per franchise, 200 in all.
    const [acct, prof, inputs] = await Promise.all([
      accountOf(me.id, me.email),
      restAsService<{ franchise_id: string | null }[]>(`profiles?id=eq.${me.id}&select=franchise_id&limit=1`).catch(() => null),
      loadCardInputs(me),
    ]);
    // Not read is not "the form is not filled".
    if (!inputs) return { ok: false, reason: "failed", error: T("Could not start now. Please try again.", "अभी शुरू नहीं हुआ। दोबारा try करें।") };
    const franchise = list(prof)[0]?.franchise_id ?? null;
    const bizPhone = normMobile(inputs.setup.phone);
    const since = new Date(istDayStart()).toISOString();
    const extra = [...new Set([acct.metaPhone, bizPhone].filter((n) => n && n !== acct.mobile))];
    const [mobileUsed, bizUsed, deviceUsed, dayCount, franchiseDayCount, ipDayCount] = await Promise.all([
      usedBy(acct.mobile, me.id),
      Promise.all(extra.map((n) => usedBy(n, me.id))).then((x) => x.some(Boolean)),
      device ? countOf(`device=eq.${encodeURIComponent(device)}&user_id=neq.${me.id}`).then((n) => n > 0) : Promise.resolve(false),
      countOf(`created_at=gte.${since}`),
      franchise ? countOf(`created_at=gte.${since}&franchise_id=eq.${franchise}`) : Promise.resolve(0),
      ip && ip !== "unknown" ? countOf(`created_at=gte.${since}&ip=eq.${encodeURIComponent(ip)}`) : Promise.resolve(0),
    ]);
    const accountAgeMs = Date.now() - acct.createdAt;
    const ok = previewEligible({
      paid: false, hasRow: false, mobile: acct.mobile, mobileUsed, bizUsed, deviceUsed, dayCount, franchiseDayCount, ipDayCount,
      accountAgeMs, formFilled: !!inputs.setup.person && !!(inputs.setup.business || inputs.setup.role === "personal" || inputs.setup.role === "professional"),
    });
    if (!ok.ok) {
      console.log("[site-preview] refused", me.id, ok.reason);
      // Too new: the rule stays, and the answer says how long is left, so the screen waits and asks again by itself.
      const retryInMs = ok.reason === "too-new" && Number.isFinite(accountAgeMs) ? Math.max(0, PREVIEW_LIMITS.minAccountAgeMs - accountAgeMs) : undefined;
      return { ok: false, reason: ok.reason, error: refusalText(ok.reason, hi), ...(retryInMs !== undefined ? { retryInMs } : {}) };
    }
    const ins = await restAsService<PreviewRow[]>("site_previews", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      user_id: me.id, token: randomBytes(18).toString("base64url"), mobile: acct.mobile, biz_phone: bizPhone, franchise_id: franchise, ip: ip.slice(0, 64), device: device.slice(0, 64), plan: PREVIEW_PKG, tries: 0,
    }) });
    // Two taps at once: the second finds the first one's row (the primary key) and joins its build. A 409 on the mobile (the unique
    // index, two accounts of one number at the same moment) is "this mobile already had one".
    row = list(ins)[0] ?? (await previewRowOf(me.id)).row;
    if (!row && ins.status === 409) return { ok: false, reason: "mobile-used", error: refusalText("mobile-used", hi) };
    if (!row) return { ok: false, reason: "failed", error: T("Could not start now. Please try again.", "अभी शुरू नहीं हुआ। दोबारा try करें।") };
    console.log("[site-preview] started", me.id, "franchise", franchise ?? "-");
  }
  const made = await savePreview(me, 0);
  if (!made) return { ok: false, reason: "failed", error: T("Could not start now. Please try again.", "अभी शुरू नहीं हुआ। दोबारा try करें।") };
  return { ok: true, started: true };
}

/** The preview in the trade's n-th design, kept on the account's row. The first one starts the 7 days; another design does not. */
async function savePreview(me: { id: string; token: string; email?: string }, n: number, had?: PreviewRow): Promise<boolean> {
  const p = await templatePreview(me, n).catch((e) => { console.log("[site-preview] template failed", me.id, e instanceof Error ? e.stack ?? e.message : e); return null; });
  const at = Date.now();
  const w = await restAsService<PreviewRow[]>(`site_previews?user_id=eq.${me.id}&paid_at=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(p
    ? { data: { card: p.card, looks: [], template: p.template }, last_error: "", ...(had?.built_at ? {} : { built_at: new Date(at).toISOString(), until: previewUntil(at) }) }
    : { last_error: "template: not made" }) }).catch(() => null);
  if (p) console.log("[site-preview] made from a template", me.id, p.template.key, p.template.n + 1, "of", p.template.of);
  return !!p && list(w).length > 0;
}
/** "See another design", and "my details changed": the same answers in the next design (`step` 1) or the same one again (`step` 0). */
export async function anotherDesign(me: { id: string; token: string; email?: string }, step: 0 | 1): Promise<boolean> {
  const { row } = await previewRowOf(me.id);
  if (!row || !row.built_at || row.paid_at) return false;
  const b = await previewBuiltOf(me.id);
  return savePreview(me, (b?.template?.n ?? -1) + step, row);
}

/** card/build may run an unpaid build ONLY for the account's own preview row — not made, not paid, started in the last 3 days — and
 *  takes one of its 3 tries here (claimed on the row's own count, so two calls at once cannot both take the same try). Any other unpaid
 *  build still answers 402. */
export async function takePreviewBuild(uid: string): Promise<boolean> {
  const { row } = await previewRowOf(uid).catch(() => ({ row: null }));
  if (!row || row.paid_at || row.built_at || row.tries >= PREVIEW_LIMITS.buildTries || !(Date.now() - Date.parse(row.created_at) < 3 * 86400_000)) return false;
  const took = await restAsService<PreviewRow[]>(`site_previews?user_id=eq.${uid}&tries=eq.${row.tries}&built_at=is.null&paid_at=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ tries: row.tries + 1 }) }).catch(() => null);
  return list(took).length > 0;
}

/** The preview's build ended (api/card/build, `preview: true`): its website is kept in site_previews — never in cards — and the 7 days
 *  start. Paid meanwhile: it goes live at once. */
export async function finishPreview(job: CardJob): Promise<string> {
  const uid = job.uid;
  const built = (job.result ?? {}) as Built;
  if (job.state !== "done" || !built.card) {
    await restAsService(`site_previews?user_id=eq.${uid}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_error: `build ${job.status ?? ""}`.trim() }) }).catch(() => null);
    console.log("[site-preview] build failed", uid, job.id, job.status);
    return "build-failed";
  }
  const at = Date.now();
  const w = await restAsService(`site_previews?user_id=eq.${uid}&paid_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
    data: { card: built.card, looks: built.looks ?? [] }, built_at: new Date(at).toISOString(), until: previewUntil(at), last_error: "",
  }) });
  if (!w.ok) { console.log("[site-preview] not saved", uid, w.status, w.text.slice(0, 200)); return "not-saved"; }
  // Taken: the Make screen never offers this build to the phone (where it could be put live without payment), and the order page's
  // "finished but not saved" path never takes it either.
  await claim(uid, job.id).catch(() => false);
  console.log("[site-preview] made", uid);
  if (await hasRunningPackage(uid)) return makePreviewLive(uid);
  if (Date.now() - job.seenAt > 20_000) {
    const { row } = await previewRowOf(uid);
    if (row) await notify(uid, "site_preview", { title: "Your website preview is ready", body: "आपकी website का preview तैयार है — खोलकर देखें।", path: "/poster/site/order", ref: `preview-ready:${uid}`, channels: ["push"] }).catch(() => undefined);
  }
  return "made";
}

/** The package is paid: the preview becomes the account's website, held 24 hours, and the preview is marked paid.
 *  Answers in one word what happened. A Premium package's design follows from the order page (orderState.premiumPending → start). */
export async function makePreviewLive(uid: string): Promise<string> {
  const { row } = await previewRowOf(uid);
  if (!row || !row.built_at || row.paid_at) return "none";
  if (!(await hasRunningPackage(uid))) return "no-package";
  const [built, existing, demo] = await Promise.all([previewBuiltOf(uid), myCard(uid).catch(() => null), isDemoAccount(uid).catch(() => false)]);
  if (!built?.card) return "none";
  const mark = (paid: string | null) => restAsService<PreviewRow[]>(`site_previews?user_id=eq.${uid}${paid ? "&paid_at=is.null" : ""}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ paid_at: paid }) });
  // A website made meanwhile (a paid build won the race) stays: the preview is only marked paid.
  if (existing && (isShubhoraSellerCard(existing.data) || (existing.data as Card).site?.enabled)) { await mark(new Date().toISOString()); return "had-site"; }
  // Claimed first: the webhook and the verify both settle a payment, and only one of them makes it live.
  const claimed = list(await mark(new Date().toISOString()))[0];
  if (!claimed) return "claimed";
  const b = built as unknown as Built & { card: NonNullable<Built["card"]> };
  const prof = list(await restAsService<{ username: string | null }[]>(`profiles?id=eq.${uid}&select=username&limit=1`))[0];
  const username = existing?.username || await pickLink([b.card.name || b.card.company || "", b.card.company || ""], prof?.username ?? "", uid);
  let out = composeSite((existing?.data as Card | undefined) ?? null, b, existing?.id ?? randomUUID(), username);
  if (out.site) {
    // Held for the 24 hours the owner is told (a demo is not); a template's words are still to be written (lib/template-fill.ts applyWords).
    const site = { ...out.site, enabled: true, ...({ ordered: true } as object), ...(demo ? { noindex: true, liveToldAt: new Date().toISOString() } : {}) } as Record<string, unknown>;
    delete site.readyAt; delete site.advancedReadyAt;
    if (!demo) site.readyAt = readyIn();
    if (built.template) site.tplWords = "wait";
    out = { ...out, site: site as Card["site"] };
  }
  const w = await saveSiteCard(uid, existing?.id ?? null, out, username);
  if (!w.ok) {
    await restAsService(`site_previews?user_id=eq.${uid}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ paid_at: null, last_error: `live: ${w.status} ${w.text.slice(0, 120)}` }) });
    console.log("[site-preview] website not saved", uid, w.status, w.text.slice(0, 200));
    return "not-saved";
  }
  // Told when it goes live, by the hourly job (lib/site-live-server.ts), like every held website.
  console.log("[site-preview] paid — saved, live in 24 hours", uid, username);
  return "live";
}

/** The preview's plan follows the owner's choice on the order page (the reminders and the /pay link then ask for that one). */
export async function setPreviewPlan(uid: string, plan: SitePkg): Promise<void> {
  if (!isSitePkg(plan)) return;
  await restAsService(`site_previews?user_id=eq.${uid}&paid_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ plan }) }).catch(() => null);
}

type DueRow = PreviewRow & { company: string | null; pname: string | null };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The hourly reminders: at most 3 per preview (~1 day, ~4 days, 6 days = "ends tomorrow"), 10:00–19:00 IST, never after the
 *  payment, nothing at the end. Each one is claimed on the row before it is sent, so a second run never sends it twice. */
export async function previewReminders(now = Date.now(), maxSends = 50): Promise<{ checked: number; sent: number; skipped: number; live: number }> {
  const at = new Date(now).toISOString();
  const rows = list(await restAsService<DueRow[]>(`site_previews?select=${PREVIEW_COLS},company:data->card->>company,pname:data->card->>name&paid_at=is.null&built_at=not.is.null&until=gt.${at}&reminders=lt.3&order=built_at.asc&limit=500`));
  let sent = 0, skipped = 0, live = 0;
  for (const r of rows) {
    if (sent >= maxSends) break;
    const step = reminderDue({ ...r, has_data: true }, now);
    if (!step) continue;
    // Paid meanwhile (by a link the team made, or a package set by hand): made live, never reminded.
    if (await hasRunningPackage(r.user_id)) { if ((await makePreviewLive(r.user_id)) === "live") live++; continue; }
    // Demo accounts and test accounts (a name with "(ignore)", the same rule as lib/notify.ts) are never reminded.
    const pr = list(await restAsService<{ full_name: string | null; business: string | null }[]>(`profiles?id=eq.${r.user_id}&select=full_name,business&limit=1`).catch(() => null))[0];
    if ([r.company, r.pname, pr?.full_name, pr?.business].some((n) => typeof n === "string" && /\(ignore\)/i.test(n)) || await isDemoAccount(r.user_id).catch(() => true)) { skipped++; continue; }
    const claimed = list(await restAsService<PreviewRow[]>(`site_previews?user_id=eq.${r.user_id}&reminders=eq.${r.reminders}&paid_at=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ reminders: step, last_reminded_at: at }) }))[0];
    if (!claimed) { skipped++; continue; }
    const lang = list(await restAsService<{ lang: string | null }[]>(`poster_profiles?user_id=eq.${r.user_id}&order=is_default.desc,created_at&select=lang&limit=1`))[0]?.lang ?? "";
    const plan = PREVIEW_PKG;   // also for a preview made before 27 Dec 2026, when it was Standard
    const days = Math.max(1, Math.ceil((Date.parse(r.until ?? at) - now) / 86400_000));
    const t = reminderText(step, { hi: isHindiLang(lang), business: (r.company || r.pname || "").slice(0, 60), previewUrl: previewUrl(r.token), payUrl: previewPayUrl(r.token), days, plan, price: rupees(SITE_PKG[plan].amount), endDay: endDayIst(r.until, now) });
    await notify(r.user_id, "site_preview", { title: t.title, body: t.body, path: "/poster/site/order", ref: `preview:${r.user_id}:${step}`, whatsappText: t.whatsapp }).catch(() => undefined);
    sent++;
    await sleep(2_500);
  }
  return { checked: rows.length, sent, skipped, live };
}
