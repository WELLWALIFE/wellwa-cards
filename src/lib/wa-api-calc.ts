// The official WhatsApp API (Meta): the pure part — nothing here talks to the network, so all of it is tested
// (wa-api-calc.test.mjs). Meta's rules as read on 26 Dec 2026 (docs/whatsapp-embedded.md has the pages).

/** The Graph version of every WhatsApp call (v21.0, used until now, ends on 21 Jan 2027). */
export const WA_GRAPH_VERSION = "v26.0";

/* ---------------- Meta's connect window (Embedded Signup) ---------------- */
/** Version 5 (20 Oct 2026): a number that is on the WhatsApp Business app can be connected and stays on the app. */
export const SIGNUP_EXTRAS = { version: "v5" };

export type SignupEvent =
  | { event: "finish"; phoneId: string; wabaId: string; onPhone: boolean }
  | { event: "cancel"; step: string }
  | { event: "error"; code: string; text: string };
const id = (v: unknown): string => { const s = String(v ?? "").trim(); return /^\d{6,25}$/.test(s) ? s : ""; };
const firstId = (v: unknown): string => (Array.isArray(v) ? v.map(id).find(Boolean) ?? "" : "");

/** What Meta's window says to the page that opened it. Reads the version 5 shape and the older one; null = not from the connect window. */
export function readSignup(raw: unknown): SignupEvent | null {
  let d: unknown = raw;
  if (typeof raw === "string") { try { d = JSON.parse(raw); } catch { return null; } }
  if (!d || typeof d !== "object") return null;
  const m = d as { type?: string; event?: string; data?: Record<string, unknown> };
  if (m.type !== "WA_EMBEDDED_SIGNUP") return null;
  const x = m.data ?? {}, ev = String(m.event ?? "").toUpperCase();
  if (ev === "ERROR" || x.error_message) return { event: "error", code: String(x.error_code ?? x.error_id ?? ""), text: String(x.error_message ?? "") };
  if (ev === "CANCEL") return { event: "cancel", step: String(x.current_step ?? "") };
  if (!ev.startsWith("FINISH")) return null;
  return {
    event: "finish", phoneId: id(x.phone_number_id), wabaId: id(x.waba_id) || firstId(x.messaging_account_ids) || firstId(x.waba_ids),
    onPhone: x.is_on_biz_app === true || ev === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
  };
}
/** Meta's own error inside the window, in words a shopkeeper can act on. */
export function signupErrorText(code: string, text: string): string {
  if (code === "3441069") return "This number is on the normal WhatsApp. Move it to the WhatsApp Business app first (free, chats stay), then connect.";
  if (code === "3441077") return "Meta says this number is too new on the WhatsApp Business app. Use it for some days first, or connect another number.";
  if (code === "3441042") return "Meta does not allow this in this number's country yet.";
  return text ? `Meta says: ${text.slice(0, 200)}` : "Meta could not finish. Please try again.";
}

/* ---------------- who wrote (a phone number, or Meta's own id when the person hides the number) ---------------- */
/** "IN.13491208655302741918" (or "IN.ENT.…"): Meta's id of a person who uses a username and has not shown the number. */
export const isBsuid = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{2}\.(ENT\.)?[A-Za-z0-9]{4,128}$/.test(v.trim());
const digits = (v: unknown) => String(v ?? "").replace(/[^0-9]/g, "");

export type WaContact = { wa_id?: string; user_id?: string; profile?: { name?: string; username?: string } };
/** The person behind a message: "+91…", or their id when the number is not given; "" when neither is there. */
export function whoWrote(m: { from?: string; from_user_id?: string }, contacts: WaContact[] = []): { who: string; name: string } {
  const c = contacts.find((x) => (m.from && x.wa_id === m.from) || (m.from_user_id && x.user_id === m.from_user_id)) ?? (contacts.length === 1 ? contacts[0] : undefined);
  const num = digits(m.from) || digits(c?.wa_id), bs = isBsuid(m.from_user_id) ? m.from_user_id : isBsuid(c?.user_id) ? c!.user_id! : "";
  return { who: num.length >= 8 ? `+${num}` : bs, name: String(c?.profile?.name || c?.profile?.username || "").slice(0, 80) };
}
/** The same for a message the business sent from its phone (field smb_message_echoes). */
export const whoGot = (m: { to?: string; to_user_id?: string }, contacts: WaContact[] = []) => whoWrote({ from: m.to, from_user_id: m.to_user_id }, contacts);
/** The number a person gave by tapping our "share your number" button; "" for any other shared contact (it is somebody else's). */
export function sharedNumber(m: { type?: string; contacts?: unknown[] }): string {
  if (m.type !== "contacts") return "";
  const c = (m.contacts ?? [])[0] as { origin?: string; phones?: { wa_id?: string; phone?: string }[] } | undefined;
  if (c?.origin !== "contact_request") return "";
  const n = digits(c.phones?.[0]?.wa_id) || digits(c.phones?.[0]?.phone);
  return n.length >= 10 && n.length <= 15 ? `+${n}` : "";
}
/** The receiver part of a send. */
export const receiver = (to: string): { to: string } | { recipient: string } => (isBsuid(to) ? { recipient: to.trim() } : { to: digits(to) });

/* ---------------- the number ---------------- */
export type PhoneInfo = {
  id?: string; display_phone_number?: string; verified_name?: string; quality_rating?: string; whatsapp_business_manager_messaging_limit?: string; messaging_limit_tier?: string;
  is_official_business_account?: boolean; name_status?: string; code_verification_status?: string; platform_type?: string; status?: string; is_on_biz_app?: boolean; last_onboarded_time?: string;
};
export const PHONE_FIELDS = "display_phone_number,verified_name,quality_rating,whatsapp_business_manager_messaging_limit,is_official_business_account,name_status,code_verification_status,platform_type,status,is_on_biz_app";
export const PHONE_FIELDS_BASIC = "display_phone_number,verified_name,quality_rating";
export const limitOf = (i: PhoneInfo): string => i.whatsapp_business_manager_messaging_limit || i.messaging_limit_tier || "";
/** Must the number still be registered for the API? Never for one that is also on the WhatsApp Business app (Meta does it itself). */
export const needsRegister = (i: PhoneInfo): boolean => !i.is_on_biz_app && !(i.platform_type === "CLOUD_API" && (i.status ?? "CONNECTED") === "CONNECTED");
/** Meta's rule for India (read on its pricing page, 28 Dec 2026): from 1 January 2027 it delivers no messages of an Indian business whose
 *  WhatsApp account is billed in another currency than rupees. A number that is also on the WhatsApp Business app cannot be moved to another
 *  currency afterwards, so it has to be chosen right. `currency` = the account's, as Meta says it; "" = nothing to tell (rupees, not known,
 *  not an Indian number). */
export const RUPEE_MARK = "Billing currency at Meta";
export const rupeeNote = (currency: unknown, displayPhone: unknown): string => {
  const c = String(currency ?? "").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(c) || c === "INR" || !/^\+?91[\s-]*[6-9]/.test(String(displayPhone ?? "").trim())) return "";
  return `${RUPEE_MARK}: ${c}. Choose INR (₹) in WhatsApp Manager → Payment settings: from 1 January 2027 Meta delivers no messages of an Indian number that is billed in another currency.`;
};
/** Several numbers in one account: the one connected last. */
export function newestPhone(list: PhoneInfo[]): PhoneInfo | null {
  const at = (p: PhoneInfo) => Date.parse(p.last_onboarded_time ?? "") || 0;
  return [...list].filter((p) => id(p.id)).sort((a, b) => at(b) - at(a))[0] ?? null;
}
/** The account the token was given for (debug_token → granular_scopes; the newest stands first). */
export function wabaOfToken(d: { granular_scopes?: { scope?: string; target_ids?: string[] }[] } | undefined): string {
  return firstId(d?.granular_scopes?.find((s) => s.scope === "whatsapp_business_management")?.target_ids);
}

/* ---------------- what Meta tells about the account (field account_update) ---------------- */
export const OFF_MARK = "Disconnected at Meta";
export type AccountNews = { do: "off" | "on" | "tell" | "none"; text: string };
export function accountNews(v: { event?: string; ban_info?: { waba_ban_state?: string }; disconnection_info?: { reason?: string }; violation_info?: { violation_type?: string } } | undefined): AccountNews {
  const why = String(v?.disconnection_info?.reason ?? "").toUpperCase();
  switch (String(v?.event ?? "")) {
    case "PARTNER_REMOVED": case "PARTNER_APP_UNINSTALLED": case "ACCOUNT_OFFBOARDED":
      return { do: "off", text: `${OFF_MARK}: ${why === "PRIMARY_INACTIVITY" ? "the phone was not opened for about 14 days" : why === "CHANGE_NUMBER" ? "the number was changed on the phone" : "the number was taken off the API"}. Press Connect again.` };
    case "ACCOUNT_DELETED": return { do: "off", text: `${OFF_MARK}: the WhatsApp Business account was deleted.` };
    case "ACCOUNT_RECONNECTED": return { do: "on", text: "" };
    case "DISABLED_UPDATE": {
      const s = String(v?.ban_info?.waba_ban_state ?? "").toUpperCase();
      if (s === "REINSTATE") return { do: "on", text: "" };
      if (s === "SCHEDULE_FOR_DISABLE") return { do: "tell", text: "Meta warns that this WhatsApp Business account will be switched off. Open WhatsApp Manager and read the reason." };
      return { do: "off", text: `${OFF_MARK}: Meta switched this WhatsApp Business account off. Open WhatsApp Manager to ask for a review.` };
    }
    case "ACCOUNT_VIOLATION": return { do: "tell", text: `Meta says a WhatsApp rule was broken${v?.violation_info?.violation_type ? ` (${v.violation_info.violation_type})` : ""}. Open WhatsApp Manager and read it.` };
    case "ACCOUNT_RESTRICTION": return { do: "tell", text: "Meta has limited this WhatsApp number for now. Open WhatsApp Manager and read the reason." };
    default: return { do: "none", text: "" };
  }
}

/* ---------------- which line a message goes out on ---------------- */
/** An account may have both: the number linked by QR and an API number. A customer is answered on the line they wrote to; one who
 *  never wrote goes by the QR line (a first message on the API needs a template). One line only: that one. */
export const wayOf = (o: { cloud: boolean; qr: boolean; last: string }): "cloud" | "qr" => (!o.cloud ? "qr" : !o.qr || o.last === "cloud" ? "cloud" : "qr");
/** The same phone number on both lines (last ten digits). */
export const sameNumber = (a: string, b: string): boolean => { const x = digits(a).slice(-10), y = digits(b).slice(-10); return x.length === 10 && x === y; };

/* ---------------- who answers on the API number ---------------- */
export type ApiMode = "ai" | "me" | "ai_then_me";
/** AI off = the people answer, whatever was chosen; on = the AI, or "AI first, then us" when that was chosen (bridge/answer-mode.mjs, modeOf). */
export const apiModeOf = (aiOn: boolean, chosen: unknown): ApiMode => (!aiOn ? "me" : chosen === "ai_then_me" ? "ai_then_me" : "ai");

/* ---------------- our own Meta app ---------------- */
/** What our webhook must hear. message_template_status_update is not used yet. */
export const WA_FIELDS = ["messages", "account_update", "smb_message_echoes"];
/** In wa_cloud_accounts.app_secret: "check the signature with Shubhora's own app secret" — the secret itself is never put in a customer's row. */
export const PLATFORM_SECRET = "platform";
