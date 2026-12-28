import "server-only";
// Connecting a number to the official API: the steps the one-button connect (api/wa-cloud/embedded) and the hand-filled form
// (api/wa-cloud/account) share, so both end the same way: our app hears the account, the number is switched on, the row is saved.
import { restAsService } from "@/lib/poster-server";
import { cloudAccount, friendlyGraphError, graph, GraphError, phoneInfo, type CloudAccount } from "@/lib/wa-cloud";
import { pinFor, waWebhookUrl } from "@/lib/wa-app";
import { limitOf, needsRegister, PLATFORM_SECRET, rupeeNote, type PhoneInfo } from "@/lib/wa-api-calc";

const token = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
export const phoneColumns = (i: PhoneInfo) => ({ display_phone: i.display_phone_number ?? "", verified_name: i.verified_name ?? "", quality_rating: i.quality_rating ?? "", messaging_limit: limitOf(i), official: !!i.is_official_business_account });

/** Switches the number on for the API (Meta's "register"). Nothing to do when it is on already, or is also on the WhatsApp Business app. */
export async function switchOn(acc: Pick<CloudAccount, "access_token" | "phone_number_id">, info: PhoneInfo, pin?: string): Promise<{ ok: boolean; needPin?: boolean; error?: string }> {
  if (!needsRegister(info)) return { ok: true };
  try {
    await graph(acc.access_token, `${acc.phone_number_id}/register`, { body: { messaging_product: "whatsapp", pin: pin || pinFor(acc.phone_number_id) } });
    return { ok: true };
  } catch (e) {
    if (/already/i.test((e as Error).message)) return { ok: true };
    const code = (e as GraphError).code;
    return { ok: false, needPin: code === 133005, error: code === 133005 && pin ? "That PIN is not right. If nobody remembers it, turn two-step verification off in WhatsApp Manager and try again." : friendlyGraphError(e) };
  }
}

/** What to tell about the currency Meta bills this account in (lib/wa-api-calc.ts rupeeNote). A question that fails never stops a connection. */
export async function currencyNote(accessToken: string, wabaId: string, info: PhoneInfo): Promise<string> {
  if (!wabaId) return "";
  const a = await graph<{ currency?: string }>(accessToken, wabaId, { query: { fields: "currency" } }).catch(() => null);
  return rupeeNote(a?.currency, info.display_phone_number);
}

/** `hooked`: messages reach us without anything to paste at Meta. */
export type Connected = { ok: true; onPhone: boolean; hooked: boolean; warn?: string; needPin?: boolean } | { ok: false; status: number; error: string };
/** Checks the number with Meta, saves it for this owner, points the account's messages at our webhook and switches the number on.
 *  `platform`: the token is from Shubhora's own app (the webhook is set on the app already); else the customer's own Meta app. */
export async function connectNumber(o: { ownerId: string; phoneId: string; wabaId: string; accessToken: string; platform: boolean; appSecret: string; enabled?: boolean; ai?: boolean; pin?: string }): Promise<Connected> {
  const taken = (await restAsService<{ owner_id: string }[]>(`wa_cloud_accounts?phone_number_id=eq.${o.phoneId}&select=owner_id`)).data?.[0];
  if (taken && taken.owner_id !== o.ownerId) return { ok: false, status: 409, error: "This phone number is already connected to another account." };
  let info: PhoneInfo;
  try { info = await phoneInfo(o.accessToken, o.phoneId); }   // also proves the token may use this number
  catch (e) { return { ok: false, status: 400, error: `Meta rejected these details: ${friendlyGraphError(e)}` }; }
  const cur = await cloudAccount(o.ownerId), same = cur?.phone_number_id === o.phoneId;
  const row: Partial<CloudAccount> & { owner_id: string; updated_at: string } = {
    owner_id: o.ownerId, phone_number_id: o.phoneId, waba_id: o.wabaId, access_token: o.accessToken,
    app_secret: o.platform ? PLATFORM_SECRET : o.appSecret === PLATFORM_SECRET ? "" : o.appSecret, verify_token: cur?.verify_token || token(), ...phoneColumns(info),
    // A new number starts with the AI off: the owner turns it on when they have seen the number work.
    enabled: o.enabled ?? (same ? cur!.enabled : true), ai_enabled: o.ai ?? (same ? cur!.ai_enabled : false), last_error: "", updated_at: new Date().toISOString(),
  };
  const r = await restAsService("wa_cloud_accounts?on_conflict=owner_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) });
  if (!r.ok) return { ok: false, status: 502, error: r.text.slice(0, 200) || "Could not save (run migration 0039?)." };
  const warn: string[] = []; let hooked = false;
  // Saved first: with the customer's own app Meta calls our webhook at once with this row's verify token.
  if (o.wabaId) {
    try {
      await graph(o.accessToken, `${o.wabaId}/subscribed_apps`, { method: "POST" });
      if (!o.platform) await graph(o.accessToken, `${o.wabaId}/subscribed_apps`, { body: { override_callback_uri: waWebhookUrl(), verify_token: row.verify_token } });
      hooked = true;
    } catch (e) { if (o.platform) warn.push(`Messages may not reach us yet: ${friendlyGraphError(e)}`); }   // own app: the webhook card says how to do it by hand
  }
  const on = await switchOn({ access_token: o.accessToken, phone_number_id: o.phoneId }, info, o.pin);
  if (!on.ok) warn.push(on.error!);
  const money = await currencyNote(o.accessToken, o.wabaId, info);
  if (money) warn.push(money);
  if (warn.length) await restAsService(`wa_cloud_accounts?owner_id=eq.${o.ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_error: warn.join(" ").slice(0, 400) }) });
  return { ok: true, onPhone: !!info.is_on_biz_app, hooked, ...(warn.length ? { warn: warn.join(" ") } : {}), ...(on.needPin ? { needPin: true } : {}) };
}
