// Where the account's set-up stands, read in one go: the server's part of the Set-up page's facts (src/lib/setup-all.ts). It ONLY
// reads. Used by /api/setup/state (the page) and by the AI Manager for "where do I begin" (src/lib/gm-tell-server.ts, "start").
// Every part is null when it could not be read; never throws.
import { svc } from "@/lib/service";
import { shopOpen } from "@/lib/mobile-server";
import { cleanMsSetup } from "@/lib/mobile";
import { cleanFollowup } from "@/lib/crm-followup";
import { merchantPayState } from "@/lib/merchant-pay";
import { partnerOwner } from "@/lib/partner-server";
import { addonOn } from "@/lib/addons-server";
import { isThinCard } from "@/lib/card-facts";
import { loadCardInputs } from "@/lib/card-inputs";
import { NO_FACTS, NO_SERVER_FACTS, cleanNeed, cleanSkip, type Conn, type ServerFacts, type SetupFacts } from "@/lib/setup-all";
import { ownApi } from "@/lib/gm-tell-server";
import { planState } from "@/lib/gm-plan-server";
import { posterQuota } from "@/lib/poster-server";
import { runningUntil, serviceDates } from "@/lib/single-services-server";
import type { Card } from "@/lib/types";

/** One read that may fail or hang: its answer, or null. */
const safe = <T,>(p: Promise<T>, ms = 8000): Promise<T | null> =>
  Promise.race([p.then((v) => v as T | null, () => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
const rows = async <T,>(path: string): Promise<T[] | null> => {
  const r = await svc<T[]>(path).catch(() => null);
  return r?.ok && Array.isArray(r.data) ? r.data : null;
};
/** Is there one? false also for a table this database does not have yet (404); null = no answer. */
const any = async (path: string): Promise<boolean | null> => { const r = await svc<unknown[]>(`${path}&limit=1`).catch(() => null); return r?.ok && Array.isArray(r.data) ? r.data.length > 0 : r?.status === 404 ? false : null; };
/** Leads that come in by themselves from outside: the names the doors write (lib/crm-ahead.ts). */
const OUTSIDE_LEADS = ["indiamart", "justdial", "tradeindia", "facebook", "google"].map((k) => `source.ilike.*${k}*`).join(",");
const count = async (path: string, max: number) => { const r = await rows<unknown>(`${path}&limit=${max}`); return r ? r.length : null; };
const connOf = (r: { status?: string | null } | undefined): Conn => (!r ? "none" : !r.status || r.status === "ok" ? "ok" : "reconnect");

/** The e-invoice login is whole: the secret and the password are there (kept sealed, lib/einvoice-server.ts); nothing of them is read. */
const gspWhole = (v: unknown) => { const k = (v && typeof v === "object" ? v : {}) as Record<string, unknown>; return !!k.provider && !!k.secret && !!k.password; };

export async function setupFacts(me: { id: string; token?: string }, details = loadCardInputs(me)): Promise<ServerFacts> {
  const id = me.id;
  let facts: ServerFacts = NO_SERVER_FACTS;
  try {
    const [cards, products, prefs, pay, open, staff, social, google, mgr, items, orders, jewellery, inputs, looks, waApi, books, calls, indiamart, fbLeads, outside, who] = await Promise.all([
      safe(rows<{ id: string; data: Card }>(`cards?owner_id=eq.${id}&select=id,data&order=created_at.desc&limit=3`)),
      safe(count(`poster_products?user_id=eq.${id}&active=eq.true&select=id`, 1)),
      safe(rows<{ crm: Record<string, unknown> | null }>(`owner_prefs?owner_id=eq.${id}&select=crm&limit=1`)),
      safe(merchantPayState(id)),
      safe(shopOpen(id).then((v) => !!v)),
      safe(rows<{ id: string; tasks: string[] | null; active: boolean | null }>(`crm_agents?owner_id=eq.${id}&tasks=not.is.null&select=id,tasks,active&limit=200`)),
      safe(rows<{ provider: string; status: string | null; is_active: boolean | null; auto_post: boolean | null; ad_account_id: string | null }>(`social_accounts?user_id=eq.${id}&select=provider,status,is_active,auto_post,ad_account_id&limit=20`)),
      safe(rows<{ status: string | null; auto_post: boolean | null }>(`google_accounts?user_id=eq.${id}&refresh_token=not.is.null&select=status,auto_post&limit=1`)),
      safe(partnerOwner(id)),
      safe(count(`ms_items?owner_id=eq.${id}&active=is.true&select=id`, 1)),
      safe(addonOn(id, "orders")),
      safe(addonOn(id, "jewellery")),
      safe(details),
      safe(rows<{ is_default: boolean | null; layout: { audience?: string; usps?: unknown[] } | null }>(`poster_profiles?user_id=eq.${id}&select=is_default,layout&order=is_default.desc,created_at.asc&limit=1`)),
      safe(any(`wa_cloud_accounts?owner_id=eq.${id}&enabled=is.true&select=owner_id`)),
      safe(any(`ms_books?owner_id=eq.${id}&select=owner_id`)),
      safe(any(`phone_ai_settings?owner_id=eq.${id}&enabled=is.true&select=owner_id`)),
      safe(any(`crm_integrations?owner_id=eq.${id}&indiamart_key=neq.&select=owner_id`)),
      safe(any(`fb_lead_pages?owner_id=eq.${id}&select=page_id`)),
      safe(any(`leads?owner_id=eq.${id}&or=(${OUTSIDE_LEADS})&select=id`)),
      safe(rows<{ created_at: string }>(`profiles?id=eq.${id}&select=created_at&limit=1`)),
    ]);

    let card: ServerFacts["card"] = null, domain: boolean | null = null, seo: boolean | null = null, gsc: boolean | null = null, booking = false, links = false, company = "", cardUpi = false;
    if (cards) {
      const full = cards.map((c) => ({ ...(c.data ?? {}), id: c.id }) as Card);
      const c = full.find((x) => !isThinCard(x)) ?? full[0];
      const blocks = (c?.pages ?? []).flatMap((p) => p?.blocks ?? []);
      booking = full.some((x) => !!x.site?.booking); company = c?.company?.trim() ?? "";
      cardUpi = (c?.links ?? []).some((l) => l?.type === "upi" && !!l.value);
      links = (c?.links ?? []).some((l) => ["instagram", "facebook", "youtube"].includes(l?.type) && !!l.value);
      card = !c ? { id: "", real: false, site: false, hours: false, taught: false } : {
        id: c.id, real: !isThinCard(c), site: full.some((x) => !!x.site?.enabled),
        hours: blocks.some((b) => b.kind === "hours" && (b.rows?.length ?? 0) > 0),
        taught: !!(c.botKnowledge ?? "").trim() || (c.botFiles?.length ?? 0) > 0,
      };
      const words = full.map((x) => x.seo ?? {});
      seo = words.some((w) => !!w.city?.trim() && !!w.category?.trim() && (w.areas ?? []).some(Boolean));
      gsc = words.some((w) => !!w.googleVerify?.trim());
      domain = full.length ? await safe(any(`card_domains?card_id=in.(${full.map((x) => encodeURIComponent(x.id)).join(",")})&verified=is.true&select=domain`)) : false;
    }
    const crm = prefs ? prefs[0]?.crm ?? {} : null;
    const ms = crm ? (crm.mobileSetup ? cleanMsSetup(crm.mobileSetup) : null) : null;
    const of = (p: string) => { const all = (social ?? []).filter((a) => a.provider === p); return all.find((a) => a.is_active) ?? all[0]; };
    facts = {
      billsOpen: open,
      card, products,
      staff: staff ? staff.length : null,
      followups: crm ? cleanFollowup(crm.followup ?? {}).on : null,
      social: social ? { facebook: connOf(of("facebook")), instagram: connOf(of("instagram")), autoPost: social.some((a) => !!a.auto_post && a.is_active !== false && (!a.status || a.status === "ok")) } : null,
      google: google ? { conn: connOf(google[0]), autoPost: !!google[0]?.auto_post && connOf(google[0]) === "ok" } : null,
      // A bill with no name of its own carries the card's, and before the first Save the card's UPI (lib/mobile-server.ts).
      bills: crm ? { shop: !!ms?.shopName || !!company, pay: !!ms?.upi || !!pay?.connected || (!ms && cardUpi) } : null,
      manager: mgr ? { name: mgr.limits.mgr_name || "AI Manager", named: !!mgr.limits.mgr_name, speak: mgr.limits.speak, line: !!mgr.line_phone } : null,
      apps: crm && cards ? { orders: orders === true, jewellery: jewellery === true, ordersSet: !!crm.jobSetup, jewelSet: !!crm.jewelSetup, items, payOn: pay ? !!pay.connected : null, repeat: Array.isArray(crm.msRecurring) ? crm.msRecurring.length : 0, booking, links: links || !!(inputs?.facts.social?.instagram || inputs?.facts.social?.facebook || inputs?.facts.social?.youtube) } : null,
      // The same read as the business's details everywhere else; an About the app wrote from the name alone is not the owner's yet.
      values: inputs ? { address: inputs.setup.address, about: inputs.setup.aboutGuessed ? "" : inputs.setup.about, map: inputs.setup.map, gstin: inputs.setup.gstin, hours: inputs.facts.hours ?? "", upi: inputs.facts.upi ?? "" } : null,
      more: {
        domain, seo, gsc, waApi, books, calls,
        reviews: inputs ? inputs.reviewStats.count > 0 : null,
        buyers: looks ? !!looks[0]?.layout?.audience?.trim() || (looks[0]?.layout?.usps?.length ?? 0) > 0 : null,
        adAccount: social ? social.some((a) => a.provider === "facebook" && !!a.ad_account_id) : null,
        gst: !crm ? null : ms?.gstOn && ms.gstin ? "on" : ms?.gstin || inputs?.setup.gstin ? "number" : "off",
        einvoice: !crm ? null : gspWhole(crm.msGsp) ? "on" : crm.msGst || crm.msGsp ? "half" : "off",
        ca: staff ? staff.some((s) => s.active !== false && !!s.tasks?.includes("ca")) : null,
        // Any one door open is enough; "none" only when every one of them answered.
        sources: indiamart || fbLeads || outside ? true : indiamart === null || fbLeads === null || outside === null ? null : false,
        // The plan is kept with the AI Manager's settings (lib/gm-plan-server.ts): null = that could not be read.
        bizplan: await safe(planState(id)).then((x) => (x ? !!x.plan : null)),
      },
      skip: crm ? cleanSkip(crm.setupSkip) : null,
      need: crm && Array.isArray(crm.setupNeed) ? cleanNeed(crm.setupNeed) : null,
      since: who?.[0]?.created_at ?? "",
    };
  } catch { /* whatever was not read stays "could not check" */ }
  return facts;
}

/** The same facts as the Set-up page has, read here alone, for the AI Manager: what the page asks the phone (lib/use-setup.ts) is asked by
 *  the same addresses with the owner's own login. A part that gives no answer stays "could not check". */
export async function setupFull(me: { id: string; token: string }): Promise<SetupFacts> {
  const api = ownApi(me.token), details = loadCardInputs(me).catch(() => null), ms = 8000;
  const [server, inp, wa, who, plan, posters, services, push] = await Promise.all([
    setupFacts(me, details), details,
    api<{ state?: string; linkBroken?: boolean }>("/api/wa/status", { ms }).catch(() => null),
    api<{ mode?: string }>("/api/wa/who-answers", { ms }).catch(() => null),
    posterQuota(me.token, me.id).then((q) => q.plan, () => null),
    posterQuota(me.token, me.id, { posters: true }).then((q) => q.plan, () => null),
    serviceDates(me.id).catch(() => null),
    any(`push_subscriptions?user_id=eq.${me.id}&select=user_id`),
  ]);
  const linked = wa?.ok ? wa.data?.state === "connected" : null, mode = who?.ok ? who.data?.mode : null;
  // Never chosen who answers: the AI's own switch tells, as on the page.
  const cfg = linked && who?.ok && mode !== "ai" && mode !== "me" && mode !== "ai_then_me" ? await api<{ enabled?: boolean }>("/api/wa/config", { ms }).catch(() => null) : null;
  return {
    ...NO_FACTS, ...server,
    aiOn: cfg?.ok ? cfg.data?.enabled === true : null,
    business: inp ? { name: !!inp.setup.business, kind: !!(inp.setup.category || inp.setup.categoryLabel) } : null,
    logo: inp ? !!inp.setup.logo : null, mobile: inp ? !!inp.setup.phone : null,
    wa: wa?.status === 402 ? { linked: false, broken: false } : linked === null ? null : { linked, broken: linked && wa?.data?.linkBroken === true },
    who: mode === "ai" || mode === "me" || mode === "ai_then_me" ? mode : null,
    aiPlan: plan === null ? null : plan !== "free" || !!runningUntil(services?.wa_ai),
    postsPlan: posters === null ? null : posters !== "free",
    push: push === null ? null : push ? "on" : "off",
  };
}
