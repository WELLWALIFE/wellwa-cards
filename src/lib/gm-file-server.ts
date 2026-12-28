// The AI Manager's file on the business, the server part: reads what the records hold (the account's details, the saved answers, the
// website, products, the bill book, the connections, the team, goals, papers) for src/lib/gm-file-calc.ts. It only reads. A part that
// cannot be read is null, and its item is left out: nothing is called missing on a guess. Server only.
import { svc as rest, svcCount } from "@/lib/service";
import { loadCardInputs } from "@/lib/card-inputs";
import { isThinCard } from "@/lib/card-facts";
import { googleRow } from "@/lib/google-server";
import { listAccounts } from "@/lib/social-server";
import { merchantPayState } from "@/lib/merchant-pay";
import { ownDomainOf } from "@/lib/own-domain";
import { shopOpen } from "@/lib/mobile-server";
import { fileView, type FileFacts, type FileView } from "@/lib/gm-file-calc";
import type { Card } from "@/lib/types";

const istDay = (ms = Date.now()) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);
/** A count, or null when the table could not be read (svcCount answers 0 for an error too, so the read is checked first). */
async function count(path: string): Promise<number | null> {
  const probe = await rest<unknown[]>(`${path}&limit=1`).catch(() => null);
  if (!probe?.ok) return null;
  if (!Array.isArray(probe.data) || !probe.data.length) return 0;
  return svcCount(path).catch(() => null);
}
const soft = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export async function fileFacts(me: { id: string; token?: string }): Promise<FileFacts> {
  const id = me.id, today = istDay(), soon = istDay(Date.now() + 30 * 86400_000);
  const [inputs, cardRows, products, shop, google, social, pay, team, goals, docs, due] = await Promise.all([
    loadCardInputs(me),
    // "*": cart_pay is read when it exists (migration 0146), and a database without it still answers.
    soft(rest<{ id: string; username: string; active: boolean | null; data: Card; cart_pay?: boolean }[]>(`cards?owner_id=eq.${id}&order=created_at.desc&limit=5&select=*`)),
    count(`poster_products?user_id=eq.${id}&brand_id=is.null&active=eq.true&select=id`),
    soft(shopOpen(id)),
    soft(googleRow(id)).then((g) => (g === null ? "none" as const : g.refresh_token ? (g.status === "ok" ? "ok" as const : "reconnect" as const) : "none" as const)),
    soft(listAccounts(id)).then((rows) => { if (!rows) return null; const mine = rows.filter((a) => a.provider === "facebook" || a.provider === "instagram"); return mine.some((a) => a.status === "ok") ? "ok" as const : mine.length ? "reconnect" as const : "none" as const; }),
    soft(merchantPayState(id)).then((p) => (p ? p.connected : null)),
    count(`mgr_people?owner_id=eq.${id}&active=is.true&select=id`),
    count(`gm_goals?owner_id=eq.${id}&done_at=is.null&to_day=gte.${today}&select=id`),
    count(`biz_records?owner_id=eq.${id}&kind=eq.doc&select=id`),
    soft(rest<{ title: string; day: string | null }[]>(`biz_records?owner_id=eq.${id}&kind=eq.doc&day=lte.${soon}&select=title,day&order=day.asc&limit=10`)),
  ]);
  if (!inputs) throw new Error("the owner's details could not be read");   // never a file that says "nothing is known yet"
  const s = inputs.setup, f = inputs.facts;
  const cards = cardRows?.ok && Array.isArray(cardRows.data) ? cardRows.data : null;
  const live = cards?.find((c) => c.active !== false && !!c.data?.site?.enabled && !isThinCard({ ...c.data, id: c.id } as Card)) ?? null;
  const open = !!shop;
  const [items, bills, domain] = await Promise.all([
    open ? count(`ms_items?owner_id=eq.${id}&active=eq.true&select=id`) : Promise.resolve(null),
    open ? count(`ms_bills?owner_id=eq.${id}&kind=eq.sale&status=neq.cancelled&select=id`) : Promise.resolve(null),
    live ? soft(ownDomainOf({ cardId: live.id })).then((d) => !!d) : Promise.resolve(null),
  ]);
  return {
    person: s.person, business: s.business, trade: s.categoryLabel || s.category, phone: s.phone, city: s.city, address: s.address, map: s.map, hours: f.hours ?? "",
    about: s.about, aboutGuessed: !!s.aboutGuessed, logo: s.logo, photo: s.photo, gstin: s.gstin, upi: f.upi ?? "", since: f.since ?? "", areas: f.areas ?? "",
    instagram: f.social?.instagram ?? "", facebook: f.social?.facebook ?? "", photos: Array.isArray(f.photos) ? f.photos.length : 0,
    reviews: inputs.reviewStats.count, products, site: cards ? !!live : null, domain, shop: open, items, bills, google, social,
    // Paid for on the website: the account is connected and "Pay online" is on in a website's cart (lib/shop-pay-server.ts); the keys alone are for bills.
    onlinePay: pay === null || !cards ? null : pay && cards.some((c) => c.active !== false && c.cart_pay === true), team, goals, docs,
    docsDue: due?.ok && Array.isArray(due.data) ? due.data.filter((d) => d.day).map((d) => ({ title: String(d.title ?? "").slice(0, 80), day: String(d.day) })) : [],
  };
}
export async function fileOf(me: { id: string; token?: string }): Promise<FileView> { return fileView(await fileFacts(me), istDay()); }
