// Where each outside connection stands, in one word, for the Connections strip on Home (owner, 26 Dec 2026: the option could not be
// found on Home). Pure, so the test can read it. "unknown" = we could not ask: never shown as "not connected".
export type ConnKey = "whatsapp" | "facebook" | "instagram" | "google";
export type ConnState = "on" | "fix" | "off" | "unknown";
export type ConnInput = {
  accounts: { provider: string; status: string; is_active: boolean; auto_post: boolean }[];
  google: { connected: boolean; status: string };
  /** `down`: the WhatsApp service did not answer. `api`: a number on WhatsApp's official API is on. */
  wa: { linked: boolean; broken?: boolean; api?: boolean; down?: boolean } | null;
  /** Which answers came back. */
  read: { social: boolean; google: boolean };
};
/** A linked account that is not "ok" cannot post or reply (the same rule as needsReconnect in components/poster/automations.tsx). */
const bad = (s?: string | null) => !!s && s !== "ok" && s !== "none";

export function connStates(c: ConnInput): { key: ConnKey; state: ConnState }[] {
  const social = (p: "facebook" | "instagram"): ConnState => {
    if (!c.read.social) return "unknown";
    const a = c.accounts.find((x) => x.provider === p && x.is_active);
    return !a ? "off" : bad(a.status) ? "fix" : "on";
  };
  const status = c.accounts.find((x) => x.provider === "whatsapp");
  // The daily Status is switched on but no number is linked: it was linked once and fell off.
  const wa: ConnState = !c.wa ? "unknown" : c.wa.linked ? (c.wa.broken ? "fix" : "on") : c.wa.api ? "on" : c.wa.down ? "unknown" : status?.auto_post ? "fix" : "off";
  const google: ConnState = !c.read.google ? "unknown" : !c.google.connected ? "off" : bad(c.google.status) ? "fix" : "on";
  return [{ key: "whatsapp", state: wa }, { key: "facebook", state: social("facebook") }, { key: "instagram", state: social("instagram") }, { key: "google", state: google }];
}
