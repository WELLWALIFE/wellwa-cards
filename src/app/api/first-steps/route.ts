// What the signed-in owner has already done of the seven steps (lib/first-steps.ts). It only reads; a part that cannot be read is null.
// Is WhatsApp linked is asked by the screen itself (/api/wa/status), as every other screen does.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { svc } from "@/lib/service";
import { shopOpen } from "@/lib/mobile-server";
import { isThinCard } from "@/lib/card-facts";
import type { FirstFacts } from "@/lib/first-steps";
import type { Card } from "@/lib/types";

const rows = async <T,>(path: string): Promise<T[] | null> => {
  const r = await svc<T[]>(path).catch(() => null);
  return r?.ok && Array.isArray(r.data) ? r.data : null;
};
/** Is there at least one (1), none (0), or not known (null). */
const any = async (path: string) => { const r = await rows(`${path}&limit=1`); return r ? r.length : null; };

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const id = me.id;
  const [cards, open, products, bills, told, social, google, logins, team, who] = await Promise.all([
    rows<{ id: string; data: Card }>(`cards?owner_id=eq.${id}&select=id,data&order=created_at.desc&limit=5`),
    shopOpen(id).then((v) => !!v, () => null),
    any(`poster_products?user_id=eq.${id}&active=eq.true&select=id`),
    any(`ms_bills?owner_id=eq.${id}&kind=eq.sale&status=neq.cancelled&select=id`),
    any(`gm_commands?owner_id=eq.${id}&status=eq.done&select=id`),
    any(`social_accounts?user_id=eq.${id}&provider=in.(facebook,instagram)&select=id`),
    any(`google_accounts?user_id=eq.${id}&refresh_token=not.is.null&select=user_id`),
    any(`crm_agents?owner_id=eq.${id}&tasks=not.is.null&select=id`),
    any(`mgr_people?owner_id=eq.${id}&active=is.true&select=id`),
    rows<{ created_at: string }>(`profiles?id=eq.${id}&select=created_at&limit=1`),
  ]);
  const facts: FirstFacts = {
    card: cards ? cards.some((c) => !isThinCard({ ...c.data, id: c.id } as Card)) : null,
    paid: open, products, bills, told, social: social === null ? null : social > 0, google: google === null ? null : google > 0,
    people: logins || team || (logins === null && team === null ? null : 0),
    since: who?.[0]?.created_at ?? "",
  };
  return NextResponse.json({ facts }, { headers: { "Cache-Control": "no-store" } });
}
