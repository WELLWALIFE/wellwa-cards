// The "Advanced features" box (bearer). GET → AddonsAnswer (src/lib/addons.ts): which advanced features this account
// may see (its kind of business, on any plan — the box asks a Standard account to upgrade — or already switched on), and
// whether a shop it works in has Orders on.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { memberships } from "@/lib/crm-server";
import { ADDONS, type AddonsAnswer } from "@/lib/addons";
import { fitsBusiness, premiumActive, readAddons } from "@/lib/addons-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const [premium, flags, teams] = await Promise.all([
    premiumActive(me.id),
    readAddons(me.id),
    memberships(me.token, me.id).catch(() => [] as { owner_id: string }[]),
  ]);
  // All at once (19 Dec 2026, Home was slow): each check used to wait for the one before it.
  const fitsAll = await Promise.all(ADDONS.map((a) => (flags[a.key]?.on === true ? Promise.resolve(true) : fitsBusiness(me.id, a))));
  const list: AddonsAnswer["list"] = [];
  ADDONS.forEach((a, i) => { const on = flags[a.key]?.on === true; const fits = on || fitsAll[i]; if (on || fits) list.push({ key: a.key, on, fits }); });
  const shops = await Promise.all((teams as { owner_id: string }[]).slice(0, 10).map((t) => readAddons(t.owner_id).catch(() => ({} as Awaited<ReturnType<typeof readAddons>>))));
  const teamOrders = shops.some((f) => f.orders?.on === true), teamJewellery = shops.some((f) => f.jewellery?.on === true), teamMobile = shops.some((f) => f.mobile?.on === true);
  const out: AddonsAnswer = { premium, list, teamOrders, teamJewellery, teamMobile };
  return NextResponse.json(out);
}
