// What this browser keeps for one account, and when to throw it away.
//
// Super Admin's "Clear all data" (and the demo account's own Reset) wipes the account on the server, but a phone
// that was mid-way through the setup still holds the OLD answers: the onboarding draft, the V-Card form's backup
// (the old trade's facts and product rows), the built preview, the poster draft, the current profile id. Opened
// again, those used to come back over the fresh account — a medical shop kept coming out as a school, the products
// screen showed the old rows, "About you" was skipped (owner, 4 Oct 2026: "clear ke baad steps miss ho jaate hai").
// The wipe now stamps `data_cleared_at` on the account; every screen that restores something local calls
// dropStaleLocal() with the account first, and a stamp this phone has not seen yet drops all of it.
//
// Three more ways the old answers came back (owner, 14 Oct 2026: after Reset demo the new business showed the old
// "Welcome to Sharma Paints…" About and Save failed on the old profile id):
//   - a set-up screen still open (another tab, or the page the phone kept when Back was pressed) went on writing its
//     draft and its answers over the fresh account — screens now hear the reset (onLocalReset) and stop;
//   - a draft or backup of ANOTHER account stayed on a shared phone for ever — dropStaleLocal() now removes them;
//   - the list below missed keys (the website editor's preview, the chat editor's undo copy, the card editor's draft,
//     the ad seed), so they survived a wipe.
//
// And one phone with two logins (28 Dec 2026, live check: another business's half-made ad, a scooter for Jaipur, stood in Wellwa's
// "Boost an ad"; the same held for a half-made reel, the reel's logo, held bills and a bill waiting for the internet). What is kept here is
// now one of three kinds, and local-reset.test.mjs reads the whole app: a new key has to be put into one of them, or be named there as the
// phone's own (language, sound, the way the lists are shown).
//   - dropped when another login comes in: PER_ACCOUNT_KEYS, PER_ACCOUNT_PREFIXES;
//   - kept for each login or each shop under its own name: OWN_KEYS through ownKey(), SHOP_KEYS through shopKey();
//   - written with the account's id from the start: PER_UID_PREFIXES.

/** Browser storage that belongs to one account but is not scoped by account id where it is written. */
export const PER_ACCOUNT_KEYS = ["akp-draft", "akp-video-draft", "akp-jingle-draft", "akp-profile", "akp-crm-ws", "vcard-preview", "site-edit",
  "vcard-adv-preview", "site-choose", "site-taste-pick", "ms_general"];
/** The same with something after the name: the preview of each design, each shop's item list for a day without internet. */
export const PER_ACCOUNT_PREFIXES = ["vcard-adv-preview-", "site-choose-", "ms.items.", "jw-stock-take:"];
/** Half-made work with its time in it (`at`). */
const DRAFTS = ["shubhora.adDraft.v1", "reel.draft", "explainer.draft", "textvideo.draft", "video.draft.template", "video.draft.realistic"];
/** What would be a loss is kept for each login, under `<name>:<login>`: the drafts, a name, logo or link given once for good, calls still to be
 *  filled in, a payment that waits for its confirmation. */
export const OWN_KEYS = [...DRAFTS, "reel.identity", "akp-google-review", "akp-crm-unlogged-calls", "akp-crm-service-months", "adv-pay-pending", "shubhora.tool-seen", "shubhora.plan-done"];
/** The same for a shop (`<name>:<shop>`), so its owner and its staff find it on the counter's phone: held bills, a stock count, the first steps. */
export const SHOP_KEYS = ["ms_hold_v1", "ms.stocktake.me", "shubhora.mobile-start", "shubhora.orders-start"];
/** Keys written as `<prefix><account id>…` (the card editor adds `-<card id>` and `:base` after the id). */
export const PER_UID_PREFIXES = ["onboard-draft:", "hello-draft:", "vcard-draft:", "vcard-form:", "vcard-products:", "ne-card-"];
/** Keys written per card, not per account: the chat editor's undo copy holds a whole old card. */
export const PER_CARD_PREFIXES = ["card-undo:"];
/** This tab's only: gone when the tab moves to another account (Home's score, "already sent on once" and the call just made were the last one's). */
export const SESSION_KEYS = ["setup-resume-hidden", "setup-from", "card-seed", "akp-ad-seed", "akp-photoshoot-snap", "akp-crm-pending-call", "home-health", "create.idea",
  "shubhora.choose-seen", "shubhora.fresh-seen", "shubhora.order-seen", "shubhora.resume-seen", "vcard-make-edit", "ms_again_v1"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const seenKey = (uid: string) => `shubhora.cleared:${uid}`;
/** sessionStorage: the account this tab last looked at, so the tab-only leftovers of the one before can go. */
const SESSION_UID = "shubhora.sess-uid";

/** Every localStorage key now — read first, because removing while walking the list skips keys. */
function localKeys(): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.push(k); }
  return out;
}

/** The login on this phone now, and the shop it works in (a staff login works in its owner's). Written by switchLogin(). */
const LAST_USER = "shubhora.uid", LAST_SHOP = "shubhora.shop";
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
export const loginNow = (): string => read(LAST_USER);
export const shopNow = (): string => read(LAST_SHOP) || read(LAST_USER);

/** `<name>:<who>`. What still stands under the bare name (written before 28 Dec 2026) is taken over once, by the account whose upload it
 *  names: it could be another login's. */
function keyFor(name: string, who: string): string {
  if (!who) return name;
  const k = `${name}:${who}`;
  try {
    const old = localStorage.getItem(name);
    if (old !== null) {
      const its = old.includes(who) ? k : `${name}:${/\/poster\/([0-9a-f-]{36})\//i.exec(old)?.[1] ?? who}`;
      if (localStorage.getItem(its) === null) localStorage.setItem(its, old);
      localStorage.removeItem(name);
    }
  } catch { /* storage full or off: the old one stays where it is */ }
  return k;
}
/** Where this login's own copy stands (a name of OWN_KEYS). */
export const ownKey = (name: string): string => keyFor(name, loginNow());
/** Where the shop's copy stands (a name of SHOP_KEYS): the shop the person joined (`ws`), else their own. */
export const shopKey = (name: string, ws?: string | null): string => keyFor(name, ws || shopNow());

/** Bills made without internet (lib/mobile-offline.ts). Each says who made it and for which shop: no other login may send it as its own. */
export const BILL_QUEUE = "ms.queue";
type Waiting = { by?: string; shop?: string; body?: { as?: unknown } };
function changeBills(change: (list: Waiting[]) => Waiting[]) {
  let list: unknown = null;
  try { list = JSON.parse(localStorage.getItem(BILL_QUEUE) ?? "null"); } catch { return; }
  if (Array.isArray(list) && list.length) localStorage.setItem(BILL_QUEUE, JSON.stringify(change(list.filter(Boolean) as Waiting[])));
}
const billShop = (q: Waiting, own: string) => q.shop || (typeof q.body?.as === "string" ? q.body.as : own);

/** A login came in on this phone (`shop`: the one it works in). When it is another than before, nothing of that one may be seen by it: what is
 *  only passing goes, what would be a loss is put under its own name. True when it is another login. */
export function switchLogin(uid: string, shop = uid): boolean {
  let prev = "", was = "";
  try { prev = localStorage.getItem(LAST_USER) ?? ""; was = localStorage.getItem(LAST_SHOP) || prev; } catch { return false; }
  try {
    if (prev === uid) { if (localStorage.getItem(LAST_SHOP) !== shop) localStorage.setItem(LAST_SHOP, shop); return false; }
    if (prev) {
      for (const k of OWN_KEYS) keyFor(k, prev);
      for (const k of SHOP_KEYS) keyFor(k, was);
      changeBills((list) => list.map((q) => (q.by ? q : { ...q, by: prev, shop: billShop(q, was) })));
    }
  } catch { /* storage full: what could not get its own name is dropped below or taken over later, as it was before */ }
  try {
    localStorage.setItem(LAST_USER, uid); localStorage.setItem(LAST_SHOP, shop);
    for (const k of PER_ACCOUNT_KEYS) localStorage.removeItem(k);
    for (const k of localKeys()) {
      if (PER_ACCOUNT_PREFIXES.some((p) => k.startsWith(p))) localStorage.removeItem(k);
      // A phone on which many people were signed up: half-made work nobody came back to for a month.
      else if (DRAFTS.some((n) => k.startsWith(`${n}:`))) {
        let at = 0;
        try { at = Number((JSON.parse(localStorage.getItem(k) ?? "null") as { at?: number } | null)?.at) || 0; } catch { /* not readable: it goes */ }
        if (Date.now() - at > 30 * 86_400_000) localStorage.removeItem(k);
      }
    }
    sessionStorage.removeItem("card-seed");
  } catch { /* private mode */ }
  return true;
}

/** The account id inside a per-account key (`onboard-draft:<id>`, `ne-card-<id>-<card>`), or "" for any other key. */
function uidIn(key: string): string {
  for (const p of PER_UID_PREFIXES) if (key.startsWith(p)) { const id = key.slice(p.length, p.length + 36); return UUID.test(id) ? id : ""; }
  return "";
}

/** Drops what this browser kept for accounts OTHER than `uid` (a shared phone, a partner signing up a team member, the
 *  owner's "Login as"), and the tab-only leftovers when this tab has just moved to another account. Safe without storage. */
function dropOtherAccounts(uid: string) {
  try {
    for (const k of localKeys()) { const id = uidIn(k); if (id && id.toLowerCase() !== uid.toLowerCase()) localStorage.removeItem(k); }
    const was = sessionStorage.getItem(SESSION_UID);
    if (was && was !== uid) for (const k of SESSION_KEYS) sessionStorage.removeItem(k);
    sessionStorage.setItem(SESSION_UID, uid);
  } catch { /* private mode: nothing kept, nothing to drop */ }
}

/** Drops everything this browser kept for the account when the server says it was cleared since this phone last
 *  looked. Returns true when something was dropped (the caller then reads nothing local). Safe without storage. */
export function dropStaleLocal(user: { id?: string; user_metadata?: Record<string, unknown> } | null | undefined): boolean {
  const uid = user?.id ?? "";
  if (uid) dropOtherAccounts(uid);
  dropStaleSite(uid, String(user?.user_metadata?.site_cleared_at ?? ""));
  const stamp = String(user?.user_metadata?.data_cleared_at ?? "");
  if (!uid || !stamp) return false;
  try {
    // Only a stamp NEWER than the one seen drops anything: a session the phone still holds from before the wipe carries
    // the older stamp, and used to drop the fresh draft being typed (and then flip back when the newer one arrived).
    const seen = localStorage.getItem(seenKey(uid));
    if (seen && stamp <= seen) return false;
    for (const k of PER_ACCOUNT_KEYS) localStorage.removeItem(k);
    // Its own drafts, held bills and bills not sent yet belong to the account as it was before. (A payment waits on: that money is real.)
    for (const k of [...OWN_KEYS, ...SHOP_KEYS]) if (k !== "adv-pay-pending") { localStorage.removeItem(k); localStorage.removeItem(`${k}:${uid}`); }
    changeBills((list) => list.filter((q) => billShop(q, uid) !== uid));
    for (const k of localKeys()) { if (uidIn(k).toLowerCase() === uid.toLowerCase() || [...PER_CARD_PREFIXES, ...PER_ACCOUNT_PREFIXES].some((p) => k.startsWith(p))) localStorage.removeItem(k); }
    for (const k of SESSION_KEYS) sessionStorage.removeItem(k);
    localStorage.setItem(seenKey(uid), stamp);
    return true;
  } catch { return false; }
}

/* ---- "this phone was just reset" — told to the screens that keep a draft ---- */

const RESET_EVENT = "shubhora:local-reset";
/** localStorage: written on a reset; the `storage` event carries it to the other tabs of this browser. */
const RESET_SIGNAL = "shubhora.reset-at";

/** Called by the reset button BEFORE it clears storage: a screen that keeps a draft stops writing it (its page-hide
 *  flush would otherwise put the old answers back after the clear), and every other open tab reloads. Who listens: the set-up
 *  screen (it stops writing at once), and AccountGuard, which sits in every page and reloads the tabs that did not press the button. */
export function announceLocalReset() {
  try { window.dispatchEvent(new Event(RESET_EVENT)); } catch { /* ignore */ }
  try { localStorage.setItem(RESET_SIGNAL, String(Date.now())); } catch { /* ignore */ }
}

/** `cb(ownTab)` runs when the account on this phone is reset: from this tab's own button (ownTab true — it is about to
 *  open the welcome page itself) or from another tab (false — this one still shows the old answers and should reload).
 *  A plain `localStorage.clear()` in another tab is taken for a reset too. Returns the way to stop listening. */
export function onLocalReset(cb: (ownTab: boolean) => void): () => void {
  const own = () => cb(true);
  const other = (e: StorageEvent) => { if (e.storageArea === localStorage && (e.key === RESET_SIGNAL || e.key === null)) cb(false); };
  window.addEventListener(RESET_EVENT, own);
  window.addEventListener("storage", other);
  return () => { window.removeEventListener(RESET_EVENT, own); window.removeEventListener("storage", other); };
}

/* ---- website-only reset (17 Nov 2026): the built preview and the card editor's copies go, the form drafts stay ---- */
const SITE_KEYS = ["vcard-preview", "site-edit"];
const SITE_PREFIXES = ["ne-card-", "card-undo:"];
const siteSeenKey = (uid: string) => `shubhora.site-cleared:${uid}`;

/** Drops only this browser's copies of the old website. Safe without storage. */
export function dropLocalSite() {
  try {
    for (const k of SITE_KEYS) localStorage.removeItem(k);
    for (const k of localKeys()) if (SITE_PREFIXES.some((p) => k.startsWith(p))) localStorage.removeItem(k);
    sessionStorage.removeItem("card-seed");
  } catch { /* ignore */ }
}

function dropStaleSite(uid: string, stamp: string) {
  if (!uid || !stamp) return;
  try {
    const seen = localStorage.getItem(siteSeenKey(uid));
    if (seen && stamp <= seen) return;
    dropLocalSite();
    localStorage.setItem(siteSeenKey(uid), stamp);
  } catch { /* ignore */ }
}
