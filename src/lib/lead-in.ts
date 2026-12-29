// A lead that came in from outside (CRM → Lead sources: a website form, Google Forms, IndiaMART, Zapier / Make…): the owner is told at
// once — a push, and on a paid plan a line on their own WhatsApp ("message yourself"), the same alert the card's own form sends
// (api/leads/submit). Nothing is ever sent to the customer from here: a number that never wrote to the owner on WhatsApp must not get
// an automatic message (it can get the owner's number banned).
import "server-only";
import { notify, whatsappAllowed } from "@/lib/notify";
import { restAsService } from "@/lib/poster-server";

export type IncomingLead = { name: string; phone: string; message: string; source: string };

export async function alertNewLead(ownerId: string, l: IncomingLead): Promise<void> {
  // The first reply on the OFFICIAL number with an approved template (lib/lead-first-reply.ts): off per shop; the rule above stands for the QR number.
  void import("@/lib/lead-first-reply").then((f) => f.firstReply(ownerId, l)).catch(() => undefined);
  await notify(ownerId, "new_lead", {
    title: `New lead: ${l.name || l.phone}`,
    body: [`via ${l.source}`, l.phone, l.message.slice(0, 100)].filter(Boolean).join(" · "),
    path: "/leads", channels: ["push"],
  }).catch(() => undefined);
  const p = (await restAsService<{ plan: string | null; plan_expires_at: string | null }[]>(`profiles?id=eq.${ownerId}&select=plan,plan_expires_at`).catch(() => null))?.data?.[0];
  const expiry = p?.plan_expires_at || "2999-12-31T23:59:59.000Z";
  const paid = !!p && ["pro", "team"].includes(String(p.plan)) && Date.parse(expiry) > Date.now();
  if (!paid || !(await whatsappAllowed("new_lead").catch(() => false))) return;
  await fetch("http://127.0.0.1:8787/notify-lead", {
    method: "POST",
    headers: { "content-type": "application/json", "x-neuraledge-user": ownerId, "x-neuraledge-plan-expires": expiry },
    body: JSON.stringify({ source: l.source, name: l.name, phone: l.phone, message: l.message }),
    signal: AbortSignal.timeout(2500),
  }).catch(() => undefined);
}

/** The phone as the CRM keeps it ("+91…"), out of whatever a platform sends ("+91-98765 43210", "09876543210"); "" if none. */
export function leadPhone(v: unknown): string {
  let d = String(v ?? "").replace(/[^0-9]/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length < 10 || d.length > 15) return "";
  return "+" + (d.length === 10 ? "91" + d : d);
}

/** What stands in the list until somebody says their name: nothing, our own words for it, or only the number. */
const NO_NAME = /^(website (order|visitor)|[+\d\s()-]*)$/i;
/** `tag`: the mark (or marks) the row gets; `drop`: one that goes, because it belonged to what came before; `name`: how they signed this
 *  time. It takes the place of a name nobody gave ("Website order"), never of one the shop knows them by. */
type More = { value_paise?: number; tag?: string | string[]; drop?: string; name?: string };
/** The same person writing again (a form, a popup, a website order) goes into the lead they already have, so the owner's list
 *  holds one row per mobile number, not one per enquiry (owner, 23 Dec 2026). Matches the last ten digits, whatever way the
 *  number was typed before. The new words are put on top of the old ones, with the day; the row counts as unread again.
 *  Returns true when an old lead took it (the caller then inserts nothing); false = no such lead, or no usable number. */
export async function mergeIntoLead(ownerId: string, phone: unknown, message: string, more: More = {}): Promise<boolean> {
  return !!(await mergeLeadId(ownerId, phone, message, more));
}
/** The same, answering with the old lead's id (a booking or a follow-up task then points at it); null = nothing merged. */
export async function mergeLeadId(ownerId: string, phone: unknown, message: string, more: More = {}): Promise<string | null> {
  const ten = leadPhone(phone).slice(-10);
  if (ten.length !== 10) return null;
  const old = (await restAsService<{ id: string; name: string | null; message: string | null; tags: string[] | null; value_paise: number | null }[]>(
    `leads?owner_id=eq.${ownerId}&phone=like.*${ten}&select=id,name,message,tags,value_paise&order=created_at.asc&limit=1`).catch(() => null))?.data?.[0];
  if (!old) return null;
  const day = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const text = [message.trim() && `${day}: ${message.trim()}`, (old.message ?? "").trim()].filter(Boolean).join("\n— ").slice(0, 2000);
  const kept = (old.tags ?? []).filter((t) => t !== more.drop), tags = [...kept, ...[more.tag ?? []].flat().filter((t) => !kept.includes(t))];
  const name = (more.name ?? "").replace(/\s+/g, " ").trim().slice(0, 100), nowNamed = !NO_NAME.test(name) && NO_NAME.test((old.name ?? "").trim());
  const r = await restAsService(`leads?id=eq.${old.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
    message: text, tags, unread: 1, ...(nowNamed ? { name } : {}), ...(more.value_paise ? { value_paise: more.value_paise } : {}), updated_at: new Date().toISOString() }) }).catch(() => null);
  return r?.ok ? old.id : null;
}
