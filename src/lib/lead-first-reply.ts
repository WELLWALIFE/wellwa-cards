// The first reply to a new lead from IndiaMART, JustDial, Facebook, a webhook: within a minute of it coming in, on the OFFICIAL WhatsApp
// number only, with an approved template (Meta's rule for a number that never wrote to us; the QR-linked number is never used here:
// lib/lead-in.ts says why). Off for every shop until the owner switches it on in CRM → Settings → Reminders and names the template
// (owner_prefs.crm.first_reply, first_reply_template "name|lang", first_reply_sources "indiamart, justdial, facebook, webhook").
// {{1}} of the template = the customer's first name. Never to a number that said STOP, never while "stop all automatic sending" is on,
// never twice to one lead. IndiaMART's enquiries are pulled every 15 minutes, so for them "within a minute" is a minute after the pull.
import "server-only";
import { restAsService } from "@/lib/poster-server";
import { cloudAccount, sendCloud, logCloud } from "@/lib/wa-cloud";
import { prefsOf } from "@/lib/crm-pro";
import { autoStopFor } from "@/lib/customer-send";
import { sourceName } from "@/lib/crm-ahead";

export type FirstReplyWhy = "sent" | "off" | "source" | "no-template" | "no-api" | "stop" | "twice" | "no-lead" | "failed";
const list = <T,>(r: { ok?: boolean; data: T[] | null } | null) => (r && Array.isArray(r.data) ? r.data : []);

/** "name|lang" → the template; "" or a bad value → null. */
export function parseTemplate(v: unknown): { name: string; lang: string } | null {
  const [name = "", lang = "en"] = String(v ?? "").split("|").map((s) => s.trim());
  return /^[a-z0-9_]{1,512}$/.test(name) && /^[a-z]{2}(_[A-Z]{2})?$/.test(lang) ? { name, lang } : null;
}
/** The doors the owner named ("indiamart, justdial, facebook, webhook"); empty = every outside door (never a lead added by hand or a WhatsApp chat). */
export function sourceWanted(sources: unknown, source: string): boolean {
  const door = sourceName({ source });
  if (["form", "whatsapp", "chat", "poster", "jewellery"].includes(door)) return false;
  const want = String(sources ?? "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  return !want.length || want.includes(door);
}

/** A lead has just come in through an outside door (lib/lead-in.ts alertNewLead): the first reply, when the shop wants it. */
export async function firstReply(ownerId: string, l: { name: string; phone: string; source: string }, now = Date.now()): Promise<FirstReplyWhy> {
  const prefs = (await prefsOf(ownerId).catch(() => null)) as (Record<string, unknown> & { first_reply?: boolean }) | null;
  if (!prefs?.first_reply) return "off";
  if (!sourceWanted(prefs.first_reply_sources, l.source)) return "source";
  const tpl = parseTemplate(prefs.first_reply_template);
  if (!tpl) return "no-template";
  const acc = await cloudAccount(ownerId);
  if (!acc?.enabled) return "no-api";
  if (!/^\+\d{10,15}$/.test(l.phone)) return "no-lead";
  if (await autoStopFor(ownerId, l.phone)) return "stop";
  const phone = encodeURIComponent(l.phone);
  const lead = list(await restAsService<{ id: string; first_response_at?: string | null }[]>(`leads?owner_id=eq.${ownerId}&phone=eq.${phone}&select=id,first_response_at&order=created_at.desc&limit=1`))[0];
  if (!lead) return "no-lead";
  // Once per lead: an earlier message out to this number (ours or the owner's) means it is not the first word.
  if (lead.first_response_at || list(await restAsService<{ id: string }[]>(`wa_messages?owner_id=eq.${ownerId}&phone=eq.${phone}&direction=eq.out&select=id&limit=1`)).length) return "twice";
  const first = (l.name || "").trim().split(/\s+/)[0] || "ji";
  try {
    const id = await sendCloud(acc, l.phone, { template: tpl.name, lang: tpl.lang, components: [{ type: "body", parameters: [{ type: "text", text: first.slice(0, 60) }] }] });
    const at = new Date(now).toISOString();
    if (id) await logCloud({ ownerId, cardId: null, phone: l.phone, name: l.name, waId: id, direction: "out", sender: "bot", kind: "text", text: `📣 [${tpl.name}] first reply to a ${l.source} lead`, sentAt: at });
    await restAsService(`leads?id=eq.${lead.id}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ first_response_at: at }) }).catch(() => null);
    await restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, lead_id: lead.id, kind: "sent", text: `📤 First reply (${tpl.name}) within a minute` }) }).catch(() => null);
    return "sent";
  } catch { return "failed"; }
}
