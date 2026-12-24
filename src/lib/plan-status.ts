// What an account has, until when, and what to tell its owner (owner, 24 Dec 2026: "वेबसाइट 12 महीने … Growth plan महीने का … plan खत्म होने से
// पहले notification जाना चाहिए, और खत्म होने के बाद app में भी दिखना चाहिए"). Pure: the daily reminder job, the app's strip, the plan page
// and the tests all read this one file, so a message can never say something the screen does not.
//   Growth plan   by the month: WhatsApp AI, auto-posting, CRM automation. It ends → those pause.
//   Website       12 months from the package, or from the last paid month of a Growth subscription. The Growth plan's end never touches it.
//                 The same rule in SQL: supabase/migrations/0126_package_keeps_website.sql.
//   Services      bought alone (lib/single-services.ts); not mentioned while a Growth plan runs.
import { SAAS_PLANS, rupees } from "@/lib/billing";
import { SITE_PKG } from "@/lib/site-order";
import { SERVICE_KEYS, SERVICE_GRACE_DAYS, SINGLE_SERVICES, serviceColumn, type ServiceKey } from "@/lib/single-services";

export const DAY_MS = 86_400_000;
const GRACE_MS = SERVICE_GRACE_DAYS * DAY_MS;
/** The website's renewal opens this many days before its year ends. */
export const SITE_RENEW_DAYS = 30;

export type PlanRow = {
  plan?: string | null; plan_expires_at?: string | null; saas_tier?: string | null; saas_expires_at?: string | null;
  package?: string | null; package_until?: string | null;
  svc_wa_ai_until?: string | null; svc_crm_until?: string | null; svc_posters_until?: string | null; svc_google_until?: string | null;
};
export const PLAN_ROW_COLS = "id,full_name,business,plan,plan_expires_at,saas_tier,saas_expires_at,package,package_until,svc_wa_ai_until,svc_crm_until,svc_posters_until,svc_google_until";

/** `soon`: ends within the warning days. `grace`: past its date, still working till `stops`. `until` null = no end date. */
export type State = "active" | "soon" | "grace" | "ended";
export type Part = { state: State; until: number | null; stops: number | null; left: number | null };
export type PlanStatus = {
  growth: (Part & { autopay: boolean }) | null;
  site: (Part & { pkg: "site_standard" | "site_premium" | "custom" | "growth" }) | null;
  services: (Part & { key: ServiceKey })[];
};

const ms = (s?: string | null) => { const t = s ? Date.parse(s) : NaN; return Number.isFinite(t) ? t : null; };
/** Whole days left (1 = ends within 24 hours); 0 or less once it has ended. */
const daysTo = (until: number, now: number) => Math.ceil((until - now) / DAY_MS);
function part(until: number, stops: number, now: number, soonDays: number): Part {
  const left = daysTo(until, now);
  return { state: now >= stops ? "ended" : now >= until ? "grace" : left <= soonDays ? "soon" : "active", until, stops, left };
}
const plusYear = (t: number) => { const d = new Date(t); d.setUTCMonth(d.getUTCMonth() + 12); return d.getTime(); };

/** `lastPaid`: when the newest payment of a monthly plan came (subscriptions.created_at), if any. `autopay`: a live mandate. */
export function planStatus(p: PlanRow, now: number, o: { autopay?: boolean; lastPaid?: string | null } = {}): PlanStatus {
  const paidPlan = p.plan === "pro" || p.plan === "team";
  const planEnd = ms(p.plan_expires_at);
  const saasEnd = p.saas_tier && p.saas_tier !== "none" ? ms(p.saas_expires_at) : null;
  let growth: PlanStatus["growth"] = null;
  if (paidPlan && planEnd === null) growth = { state: "active", until: null, stops: null, left: null, autopay: !!o.autopay };
  else if (paidPlan || saasEnd !== null) {
    // A paid month: profiles.plan runs 7 days longer than the month itself, and those days are the grace. A plan given by hand has none.
    const own = paidPlan ? planEnd! : 0;
    const paidStops = saasEnd !== null ? saasEnd + GRACE_MS : 0;
    const month = saasEnd !== null && paidStops >= own;
    growth = { ...part(month ? saasEnd! : own, Math.max(own, paidStops), now, 7), autopay: !!o.autopay };
  }
  let site: PlanStatus["site"] = null;
  const pkg = p.package === "site_standard" || p.package === "site_premium" || p.package === "custom" ? p.package : null;
  const pkgEnd = pkg ? ms(p.package_until) : null, last = ms(o.lastPaid), subEnd = last === null ? null : plusYear(last);
  const siteEnd = Math.max(pkgEnd ?? 0, subEnd ?? 0);
  if (siteEnd) site = { ...part(siteEnd, siteEnd, now, SITE_RENEW_DAYS), pkg: pkgEnd !== null && pkgEnd >= (subEnd ?? 0) ? pkg! : "growth" };
  const growthOn = !!growth && growth.state !== "ended";
  const services = growthOn ? [] : SERVICE_KEYS.flatMap((key) => {
    const until = ms((p as Record<string, string | null | undefined>)[serviceColumn(key)]);
    return until === null ? [] : [{ key, ...part(until, until + GRACE_MS, now, 7) }];
  });
  return { growth, site, services };
}

/** Is the website itself on (a running year, or a running Growth plan)? The same answer as card_owner_state() in the database. */
export const websiteOn = (s: PlanStatus) => (!!s.site && s.site.state !== "ended") || (!!s.growth && s.growth.state !== "ended");

// ---------------- which reminder is due ----------------
export type Mark = "d30" | "d7" | "d3" | "d1" | "ended" | "after3" | "after7";
/** Ranges, not single days: a day the job did not run is caught up on the next one. Each mark is sent once (the caller's ref). */
export function markOf(left: number | null, yearly: boolean): Mark | null {
  if (left === null) return null;
  if (yearly) { if (left >= 8 && left <= 30) return "d30"; if (left >= 2 && left <= 7) return "d7"; }
  else { if (left >= 4 && left <= 7) return "d7"; if (left === 2 || left === 3) return "d3"; }
  if (left === 1) return "d1";
  const since = -left;
  if (since >= 0 && since <= 2) return "ended";
  if (since >= 3 && since <= 6) return "after3";
  if (since >= 7 && since <= 13) return "after7";
  return null;
}
export type Due = { kind: "growth" | "site" | ServiceKey; mark: Mark; ref: string };
export function dueReminders(s: PlanStatus): Due[] {
  const out: Due[] = [];
  const add = (kind: Due["kind"], p: Part, yearly = false) => {
    const mark = markOf(p.left, yearly);
    if (mark && p.until !== null) out.push({ kind, mark, ref: `${kind}-${mark}-${new Date(p.until).toISOString().slice(0, 10)}` });
  };
  // Autopay renews by itself and Razorpay tells the customer before the debit; we speak only when the month was not renewed.
  if (s.growth && !(s.growth.autopay && (s.growth.left ?? 1) > -3)) add("growth", s.growth);
  for (const x of s.services) add(x.key, x);
  // A Growth plan that runs past the website's year keeps the website on: nothing to renew yet.
  const covered = !!s.growth && s.growth.state !== "ended" && (s.growth.until === null || s.growth.autopay || (!!s.site?.until && s.growth.stops! > s.site.until));
  if (s.site && !covered) add("site", s.site, true);
  return out;
}

// ---------------- the words ----------------
export const day = (t: number | null, hi = true) => (t === null ? "" : new Date(t).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: hi ? "long" : "short", year: "numeric", timeZone: "Asia/Kolkata" }));
export const GROWTH_PRICE = rupees(SAAS_PLANS.growth.amount);
export const sitePrice = (pkg?: string | null) => rupees(SITE_PKG[pkg === "site_premium" || pkg === "custom" ? "site_premium" : "site_standard"].amount);
export const GROWTH_PATH = "/poster/plan?renew=growth", SITE_PATH = "/poster/site/plans?renew=1";
const when = (left: number, hi: boolean) => (left <= 1 ? (hi ? "24 घंटे में" : "within 24 hours") : hi ? `${left} दिन में` : `in ${left} days`);

/** One reminder: `title` + `body` for the phone notification and email, `whatsapp` the same with the link. */
export function reminderText(d: Due, s: PlanStatus, hi: boolean, url: string): { title: string; body: string; whatsapp: string; path: string; button: string } {
  const T = (en: string, h: string) => (hi ? h : en);
  let title = "", body = "", path = GROWTH_PATH, button = T("Renew", "Renew करें");
  if (d.kind === "site") {
    const x = s.site!; const D = day(x.until, hi); path = SITE_PATH; const price = sitePrice(x.pkg);
    button = T("Renew my website", "Website renew करें");
    if (x.state === "ended") {
      title = T("Your website's year has ended", "आपकी website का साल पूरा हो गया");
      body = T(`It ended on ${D}. Your link now shows your digital card instead of the website. Renew for ${price} a year and the website is back at once. Nothing was deleted.`,
        `यह ${D} को पूरा हुआ। अब आपके link पर website की जगह digital card दिख रहा है। ${price} में 1 साल के लिए renew करते ही website वापस आ जाएगी। कुछ भी delete नहीं हुआ है।`);
    } else {
      title = T(`Your website's year ends ${when(x.left!, false)}`, `आपकी website का साल ${when(x.left!, true)} पूरा होगा`);
      body = T(`Your website runs till ${D}. Renew for ${price} and it stays on for 12 more months. The days left are added, not lost.`,
        `आपकी website ${D} तक चालू है। ${price} में renew करें, website 12 महीने और चलेगी। बचे हुए दिन जुड़ जाएँगे।`);
    }
  } else {
    const svc = d.kind === "growth" ? null : SINGLE_SERVICES[d.kind];
    const x: Part = svc ? s.services.find((q) => q.key === d.kind)! : s.growth!;
    const name = svc ? T(svc.en, svc.hi) : T("Growth plan", "Growth plan");
    const price = svc ? rupees(svc.paise) : GROWTH_PRICE; const D = day(x.until, hi);
    if (svc) path = "/poster/plan";
    const stopsEn = svc ? `${svc.en} stops` : "WhatsApp AI replies, auto-posting and new AI videos stop", stopsHi = svc ? `${svc.hi} बंद हो जाएगा` : "WhatsApp AI के जवाब, auto-posting और नए AI videos बंद हो जाएँगे";
    const goneEn = svc ? `${svc.en} is off` : "WhatsApp AI replies, auto-posting and new AI videos are off", goneHi = svc ? `${svc.hi} बंद है` : "WhatsApp AI के जवाब, auto-posting और नए AI videos बंद हैं";
    const siteLeft = !svc && s.site && s.site.state !== "ended" ? T(` Your website stays on till ${day(s.site.until, false)}.`, ` आपकी website ${day(s.site.until)} तक चालू रहेगी।`) : "";
    if (x.state === "ended") {
      title = T(`Your ${name} has ended`, `आपका ${name} ख़त्म हो गया है`);
      body = T(`It ended on ${D}: ${goneEn}. Renew for ${price} a month and they start again.${siteLeft}`, `यह ${D} को ख़त्म हुआ। ${goneHi}। ${price} महीने में renew करते ही सब फिर चालू हो जाएगा।${siteLeft}`);
    } else if (x.state === "grace") {
      title = T(`Your ${name} ended, renew now`, `आपका ${name} ख़त्म हो गया, अभी renew करें`);
      body = T(`It ended on ${D}. Everything still works till ${day(x.stops, false)}; after that ${stopsEn}. Renew for ${price} a month.${siteLeft}`, `यह ${D} को ख़त्म हुआ। ${day(x.stops)} तक सब चलेगा, उसके बाद ${stopsHi}। ${price} महीने में renew करें।${siteLeft}`);
    } else {
      title = T(`Your ${name} ends ${when(x.left!, false)}`, `आपका ${name} ${when(x.left!, true)} ख़त्म होगा`);
      body = T(`It runs till ${D}. After that ${stopsEn}. Renew for ${price} a month so nothing stops.${siteLeft}`, `यह ${D} तक चालू है। उसके बाद ${stopsHi}। बिना रुके चलाने के लिए ${price} महीने में renew करें।${siteLeft}`);
    }
  }
  return { title, body, path, button, whatsapp: `*${title}*\n\n${body}\n\n👉 ${button}: ${url}${path}` };
}

/** What the app's strip shows: the most urgent thing, or null. Ended things are shown for 60 days, then only on the plan page. */
export type Strip = { kind: Due["kind"]; tone: "ended" | "soon"; until: number; title: string; body: string; path: string; button: string };
export function stripOf(s: PlanStatus, hi: boolean): Strip | null {
  const rank: Record<State, number> = { ended: 0, grace: 1, soon: 2, active: 9 };
  const all: { kind: Due["kind"]; p: Part }[] = [];
  if (s.growth && !(s.growth.autopay && s.growth.state !== "ended")) all.push({ kind: "growth", p: s.growth });
  if (s.site && !(s.growth && s.growth.state !== "ended" && (s.growth.until === null || s.growth.autopay || s.growth.stops! > s.site.until!))) all.push({ kind: "site", p: s.site });
  for (const x of s.services) all.push({ kind: x.key, p: x });
  const c = all.filter((a) => a.p.state !== "active" && a.p.until !== null && (a.p.left ?? 0) >= -60).sort((a, b) => rank[a.p.state] - rank[b.p.state] || (b.kind === "site" ? 1 : 0) - (a.kind === "site" ? 1 : 0))[0];
  if (!c) return null;
  const t = reminderText({ kind: c.kind, mark: "ended", ref: "" }, s, hi, "");
  return { kind: c.kind, tone: c.p.state === "ended" ? "ended" : "soon", until: c.p.until!, title: t.title, body: t.body, path: t.path, button: t.button };
}
