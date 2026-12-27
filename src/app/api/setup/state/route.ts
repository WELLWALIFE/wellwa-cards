// The one set-up page (/poster/setup/all, lib/setup-all.ts): where the account's set-up stands, read in one go. It ONLY reads.
//   GET (Bearer, the business's own login) → { facts }   — every part is null when it could not be read; never a 500.
// What the phone itself knows (WhatsApp linked, who answers, notifications, the plan) the page asks as every other screen does.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { svc } from "@/lib/service";
import { shopOpen } from "@/lib/mobile-server";
import { cleanMsSetup } from "@/lib/mobile";
import { cleanFollowup } from "@/lib/crm-followup";
import { merchantPayState } from "@/lib/merchant-pay";
import { partnerOwner } from "@/lib/partner-server";
import { addonOn } from "@/lib/addons-server";
import { isThinCard } from "@/lib/card-facts";
import { NO_SERVER_FACTS, type Conn, type ServerFacts } from "@/lib/setup-all";
import type { Card } from "@/lib/types";

export const maxDuration = 20;

/** One read that may fail or hang: its answer, or null. */
const safe = <T,>(p: Promise<T>, ms = 8000): Promise<T | null> =>
  Promise.race([p.then((v) => v as T | null, () => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
const rows = async <T,>(path: string): Promise<T[] | null> => {
  const r = await svc<T[]>(path).catch(() => null);
  return r?.ok && Array.isArray(r.data) ? r.data : null;
};
const count = async (path: string, max: number) => { const r = await rows<unknown>(`${path}&limit=${max}`); return r ? r.length : null; };
const connOf = (r: { status?: string | null } | undefined): Conn => (!r ? "none" : !r.status || r.status === "ok" ? "ok" : "reconnect");

export async function GET(request: Request) {
  const me = await userFromRequest(request).catch(() => null);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (me.staff) return NextResponse.json({ error: "Only the owner can open this." }, { status: 403 });
  const id = me.id;
  let facts: ServerFacts = NO_SERVER_FACTS;
  try {
    const [cards, products, prefs, pay, open, staff, social, google, mgr, items, orders, jewellery] = await Promise.all([
      safe(rows<{ id: string; data: Card }>(`cards?owner_id=eq.${id}&select=id,data&order=created_at.desc&limit=3`)),
      safe(count(`poster_products?user_id=eq.${id}&active=eq.true&select=id`, 1)),
      safe(rows<{ crm: Record<string, unknown> | null }>(`owner_prefs?owner_id=eq.${id}&select=crm&limit=1`)),
      safe(merchantPayState(id)),
      safe(shopOpen(id).then((v) => !!v)),
      safe(count(`crm_agents?owner_id=eq.${id}&tasks=not.is.null&select=id`, 200)),
      safe(rows<{ provider: string; status: string | null; is_active: boolean | null; auto_post: boolean | null }>(`social_accounts?user_id=eq.${id}&select=provider,status,is_active,auto_post&limit=20`)),
      safe(rows<{ status: string | null; auto_post: boolean | null }>(`google_accounts?user_id=eq.${id}&refresh_token=not.is.null&select=status,auto_post&limit=1`)),
      safe(partnerOwner(id)),
      safe(count(`ms_items?owner_id=eq.${id}&active=is.true&select=id`, 1)),
      safe(addonOn(id, "orders")),
      safe(addonOn(id, "jewellery")),
    ]);

    let card: ServerFacts["card"] = null, booking = false, links = false, company = "", cardUpi = false;
    if (cards) {
      const full = cards.map((c) => ({ ...(c.data ?? {}), id: c.id }) as Card);
      const c = full.find((x) => !isThinCard(x)) ?? full[0];
      const blocks = (c?.pages ?? []).flatMap((p) => p?.blocks ?? []);
      booking = full.some((x) => !!x.site?.booking); company = c?.company?.trim() ?? "";
      cardUpi = (c?.links ?? []).some((l) => l?.type === "upi" && !!l.value);
      links = cardUpi || (c?.links ?? []).some((l) => ["instagram", "facebook", "youtube"].includes(l?.type) && !!l.value);
      card = !c ? { id: "", real: false, site: false, hours: false, taught: false } : {
        id: c.id, real: !isThinCard(c), site: full.some((x) => !!x.site?.enabled),
        hours: blocks.some((b) => b.kind === "hours" && (b.rows?.length ?? 0) > 0),
        taught: !!(c.botKnowledge ?? "").trim() || (c.botFiles?.length ?? 0) > 0,
      };
    }
    const crm = prefs ? prefs[0]?.crm ?? {} : null;
    const ms = crm ? (crm.mobileSetup ? cleanMsSetup(crm.mobileSetup) : null) : null;
    const of = (p: string) => { const all = (social ?? []).filter((a) => a.provider === p); return all.find((a) => a.is_active) ?? all[0]; };
    facts = {
      billsOpen: open,
      card, products,
      staff,
      followups: crm ? cleanFollowup(crm.followup ?? {}).on : null,
      social: social ? { facebook: connOf(of("facebook")), instagram: connOf(of("instagram")), autoPost: social.some((a) => !!a.auto_post && a.is_active !== false && (!a.status || a.status === "ok")) } : null,
      google: google ? { conn: connOf(google[0]), autoPost: !!google[0]?.auto_post && connOf(google[0]) === "ok" } : null,
      // A bill with no name of its own carries the card's, and before the first Save the card's UPI (lib/mobile-server.ts).
      bills: crm ? { shop: !!ms?.shopName || !!company, pay: !!ms?.upi || !!pay?.connected || (!ms && cardUpi) } : null,
      manager: mgr ? { name: mgr.limits.mgr_name || "AI Manager", named: !!mgr.limits.mgr_name, speak: mgr.limits.speak, line: !!mgr.line_phone } : null,
      apps: crm && cards ? { orders: orders === true, jewellery: jewellery === true, ordersSet: !!crm.jobSetup, jewelSet: !!crm.jewelSetup, items, payOn: pay ? !!pay.connected : null, repeat: Array.isArray(crm.msRecurring) ? crm.msRecurring.length : 0, booking, links } : null,
    };
  } catch { /* whatever was not read stays "could not check" */ }
  return NextResponse.json({ facts }, { headers: { "Cache-Control": "no-store" } });
}
