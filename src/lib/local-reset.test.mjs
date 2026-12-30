// One phone, two logins (28 Dec 2026): what a person keeps on the phone is not seen, sent or lost through another login; and every key the app
// keeps on a phone is known, so a new one cannot bring the old fault back.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
class Store {
  m = new Map();
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
for (const n of ["localStorage", "sessionStorage"]) Object.defineProperty(globalThis, n, { value: new Store(), configurable: true, writable: true });
const jiti = createJiti(import.meta.url, { alias: { "@": join(root, "src") } });
const L = await jiti.import("./local-reset.ts");
const O = await jiti.import("./mobile-offline.ts");

const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002", S = "cccccccc-0000-4000-8000-000000000003";
const fresh = () => { localStorage.clear(); sessionStorage.clear(); };
const put = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
const get = (k) => localStorage.getItem(k);

test("half-made work: the next login does not see it, the first one finds it again", () => {
  fresh(); L.switchLogin(A);
  const ad = { at: Date.now(), creative: { url: "https://x/poster/other.jpg" } };
  put(L.ownKey("shubhora.adDraft.v1"), ad); put(L.ownKey("reel.identity"), { name: "TEST A" }); put(L.ownKey("adv-pay-pending"), { orderId: "o1" });
  put("akp-draft", "A's poster"); put("vcard-adv-preview-3", "{}"); put("ms.items.me", "[]"); put("ms_general", "1");
  put("akp-ui-lang", "hi"); put("wellwa-theme", "dark"); put("shubhora.by", "friend");
  assert.equal(L.switchLogin(B), true);
  for (const k of L.OWN_KEYS) assert.equal(get(L.ownKey(k)), null, `${k} is seen by the next login`);
  for (const k of ["akp-draft", "vcard-adv-preview-3", "ms.items.me", "ms_general"]) assert.equal(get(k), null, `${k} stayed`);
  assert.deepEqual([get("akp-ui-lang"), get("wellwa-theme"), get("shubhora.by")], ["hi", "dark", "friend"]);
  put(L.ownKey("shubhora.adDraft.v1"), { at: Date.now(), creative: { url: "b" } });
  L.switchLogin(A);
  assert.deepEqual(JSON.parse(get(L.ownKey("shubhora.adDraft.v1"))), ad);
  assert.equal(JSON.parse(get(L.ownKey("reel.identity"))).name, "TEST A");
  assert.equal(JSON.parse(get(L.ownKey("adv-pay-pending"))).orderId, "o1");
  assert.equal(L.switchLogin(A), false, "the same login again is no change");
});

test("what stands under the old bare name goes to the login of before, or to the account whose upload it names", () => {
  fresh(); put("shubhora.uid", A); put("reel.draft", { at: Date.now(), note: "A's reel" }); put("akp-google-review", "https://g.page/a");
  L.switchLogin(B);
  assert.equal(get("reel.draft"), null); assert.equal(get(L.ownKey("reel.draft")), null); assert.equal(get(L.ownKey("akp-google-review")), null);
  assert.equal(JSON.parse(get(`reel.draft:${A}`)).note, "A's reel"); assert.equal(get(`akp-google-review:${A}`), "https://g.page/a");
  // The live case: signed in as B, and the bare draft is an ad with A's picture in it.
  fresh(); put("shubhora.uid", B);
  put("shubhora.adDraft.v1", { at: Date.now(), creative: { url: `https://x.supabase.co/storage/v1/object/public/poster/${A}/scooter.jpg` } });
  assert.equal(get(L.ownKey("shubhora.adDraft.v1")), null);
  assert.ok(get(`shubhora.adDraft.v1:${A}`)?.includes("scooter")); assert.equal(get("shubhora.adDraft.v1"), null);
  // No picture in it: the login that is here now goes on with its own.
  fresh(); put("shubhora.uid", B); put("reel.draft", { at: 1, note: "mine" });
  assert.equal(JSON.parse(get(L.ownKey("reel.draft"))).note, "mine");
});

test("a shop's held bills and stock count: its owner and its staff find them on the counter's phone, another shop does not", () => {
  fresh(); L.switchLogin(B, S);                                          // B is a staff login of the shop S
  put(L.shopKey("ms_hold_v1"), [{ name: "kept by the staff" }]); put(L.shopKey("ms.stocktake.me"), { counts: { i: 2 } });
  L.switchLogin(S);
  assert.equal(JSON.parse(get(L.shopKey("ms_hold_v1")))[0].name, "kept by the staff"); assert.equal(JSON.parse(get(L.shopKey("ms.stocktake.me"))).counts.i, 2);
  L.switchLogin(A);
  assert.equal(get(L.shopKey("ms_hold_v1")), null); assert.equal(get(L.shopKey("ms.stocktake.me")), null);
  assert.equal(JSON.parse(get(L.shopKey("ms_hold_v1", S)))[0].name, "kept by the staff", "a person who joined the shop by code");
});

test("half-made work nobody came back to for a month goes, a name or a payment stays", () => {
  fresh(); L.switchLogin(A);
  put(L.ownKey("reel.draft"), { at: Date.now() - 40 * 86_400_000 }); put(L.ownKey("video.draft.template"), { at: Date.now() - 86_400_000 }); put(L.ownKey("reel.identity"), { name: "TEST" }); put(L.ownKey("adv-pay-pending"), { orderId: "o" });
  L.switchLogin(B);
  assert.equal(get(`reel.draft:${A}`), null);
  for (const k of ["video.draft.template", "reel.identity", "adv-pay-pending"]) assert.ok(get(`${k}:${A}`), k);
});

test("a bill made without internet goes up from its own login or its own shop, never from another business", async () => {
  const sent = []; let answer = () => Response.json({ bill: { id: "1" } });
  globalThis.fetch = async (url, init) => { if (String(url).includes("/api/mobile/bills")) sent.push(JSON.parse(init.body).client_id); return answer(); };
  const bill = (id, as) => ({ client_id: id, at: new Date().toISOString(), body: { client_id: id, ...(as ? { as } : {}) }, total: 100, name: "TEST" });
  fresh(); L.switchLogin(A);
  assert.ok(O.enqueue(bill("own"))); assert.ok(O.enqueue(bill("joined", S)));
  L.switchLogin(B);
  assert.deepEqual(await O.syncQueue(null), { sent: 0, left: 2 }); assert.deepEqual(sent, []);
  assert.ok(O.queued().every((q) => !O.canSend(q, null)));
  L.switchLogin(S);                                                      // the owner of the shop A worked in
  assert.equal((await O.syncQueue(null)).sent, 1); assert.deepEqual(sent, ["joined"]);
  assert.ok(!O.isOf(O.queued()[0], null));
  L.switchLogin(A);
  assert.ok(O.isOf(O.queued()[0], null)); assert.equal((await O.syncQueue(null)).left, 0); assert.deepEqual(sent, ["joined", "own"]);
  // A refused bill waits with the reason, and "Send now" asks once more.
  answer = () => Response.json({ error: "Only 1 left." }, { status: 409 }); O.enqueue(bill("late")); await O.syncQueue(null);
  assert.equal(O.queued()[0].error, "Only 1 left.");
  answer = () => Response.json({ bill: { id: "2" } }); await O.syncQueue(null); assert.equal(O.queued().length, 1);
  O.askAgain(null); assert.equal((await O.syncQueue(null)).left, 0);
  // Kept before a bill said who made it: it belongs to the login that was here.
  put("ms.queue", [bill("old")]); L.switchLogin(B);
  assert.deepEqual([O.queued()[0].by, O.queued()[0].shop], [A, A]); assert.equal((await O.syncQueue(null)).sent, 0);
});

test("an account cleared by itself: its drafts, held bills and waiting bills go, another login's and its own payment stay", () => {
  fresh(); L.switchLogin(B); put(L.ownKey("reel.identity"), { name: "TEST B" }); O.enqueue({ client_id: "b", at: new Date().toISOString(), body: {}, total: 1, name: "" });
  L.switchLogin(A); for (const k of L.OWN_KEYS) put(L.ownKey(k), { at: Date.now() }); for (const k of L.SHOP_KEYS) put(L.shopKey(k), []);
  O.enqueue({ client_id: "a", at: new Date().toISOString(), body: {}, total: 1, name: "" });
  assert.equal(L.dropStaleLocal({ id: A, user_metadata: { data_cleared_at: "2026-12-28T10:00:00Z" } }), true);
  for (const k of L.OWN_KEYS) assert.equal(!!get(`${k}:${A}`), k === "adv-pay-pending", k);
  for (const k of L.SHOP_KEYS) assert.equal(get(`${k}:${A}`), null, k);
  assert.equal(JSON.parse(get(`reel.identity:${B}`)).name, "TEST B"); assert.deepEqual(O.queued().map((q) => q.client_id), ["b"]);
});

/* ---- every key the app keeps on a phone ---- */

/** The phone's own, whoever is logged in: how it looks and sounds, how somebody came here, what was put away, whose turn it is. */
const PHONE = new Set(["akp-ui-lang", "ne-card-lang", "sg-lang", "wellwa-theme", "akp-ref", "shubhora.by", "shubhora.by.leg", "shubhora-franchise", "shubhora-seller", "shubhora.site-intent", "wellwa-src",
  "ne-attribution", "gm-voice", "gm-voice-name", "gm-aloud", "gm-tell", "shubhora.side", "shubhora.calendar-view", "jw-label-size", "ms.labels", "shubhora.ms-store", "ms.warm", "shubhora.installed", "shubhora-push-invite-dismissed",
  "shubhora-push-home-later", "akp-push-token", "shubhora.push-for", "shubhora.joinNudge.done", "shubhora.joinNudge.snooze", "shubhora.joinNudge.seen", "hdr-guide-done", "hdr-guide-at", "bn-guide-done", "ed-more", "ed-add-n",
  "shubhora-edit-at", "nav-moves", "shubhora.preview-ok", "shubhora.uid", "shubhora.shop", "shubhora.sess-uid", "shubhora.reset-at", "ne-tabs-nudged", "wellwa-site-settings",
  "shubhora.device", "shubhora.pay-sound", "shubhora.pay-sound.seen", "ne-admin-key", "ne-admin-scope", "ne-admin-who", "ne-admin-slot", "ne-admin-last-slot", "ne-admin-view-as", "ne-superadmin-ok", "shubhora.admin.return"]);
/** Written with an id: of a card, a product, a finished video, a login, a business profile, or the visitor of one website. */
const WITH_ID = ["adv-tries:", "site-finish-skip:", "plan-strip:", "fb:", "pro.usage.", "ms.stocktake.", "shubhora.cleared:", "shubhora.site-cleared:", "shubhora.franchise:", "tpl-asked:", "reel.endcard",
  "sh-chat:", "sh-chat-id:", "site-cart:", "site-order:", "site-bar:", "ne-popup-done:", "ne-popup-snooze:", "ne-popup-shown:", "ne-notice-seen:", "shtag:", "bench-"];
/** Small helpers that are handed the whole key: what is handed to them stands in the file itself and is read below. */
const HELPERS = { "app/poster/products/page.tsx": ["key"], "app/poster/site/advanced/page.tsx": ["key"], "app/poster/card/build/page.tsx": ["key"], "components/poster/banner-panel.tsx": ["guideKey"], "components/poster/home-reminders.tsx": ["k"],
  "components/poster/live-window.tsx": ["k"], "components/poster/plan-strip.tsx": ["k"], "components/editor/card-editor.tsx": ["draftKey", "key"], "app/poster/site/choose/page.tsx": ["key"], "lib/local-reset.ts": ["its"],
  "app/poster/ads/page.tsx": ["draftKey"], "app/poster/reel/page.tsx": ["draftKey"], "app/poster/explainer/page.tsx": ["draftKey"], "app/poster/text-video/page.tsx": ["draftKey"], "components/poster/video-maker.tsx": ["draftKey"], "lib/mobile-offline.ts": ["k"],
  // The server's own browser, which draws a page for a picture: nobody's phone.
  "lib/kit-bench-server.ts": ["key"], "lib/render-page.ts": ["key"], "lib/site-quality-gate-server.ts": ["key"] };

test("every key written to the phone is one of the known kinds", () => {
  const files = []; const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n)) files.push(p); } };
  walk(join(root, "src"));
  const text = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));
  const arg = (s, i) => { let d = 0, o = ""; for (; i < s.length; i++) { const c = s[i]; if (!d && (c === "," || c === ")")) break; if ("([{".includes(c)) d++; if (")]}".includes(c)) d--; o += c; } return o.trim(); };
  const lit = (e) => /^["'`]([^"'`$]*)/.exec(e)?.[1];
  const def = (name, f) => {
    const re = new RegExp(`(?:const|let|var|,)\\s+${name}\\s*(?::[^=]+)?=\\s*([^;\\n]+)`);
    for (const g of [f, ...files]) { const m = re.exec(text.get(g)); if (m && (g === f || /export /.test(text.get(g).slice(Math.max(0, m.index - 8), m.index + 1)))) return m[1].replace(/^\([^)]*\)[^=]*=>\s*/, ""); }
    return "";
  };
  const known = (k) => PHONE.has(k) || WITH_ID.some((p) => k.startsWith(p)) || [...L.PER_ACCOUNT_KEYS, ...L.OWN_KEYS, ...L.SHOP_KEYS, ...L.SESSION_KEYS, L.BILL_QUEUE].includes(k)
    || [...L.PER_ACCOUNT_PREFIXES, ...L.PER_UID_PREFIXES, ...L.PER_CARD_PREFIXES, "video.draft."].some((p) => k.startsWith(p));
  const strange = [], bare = []; let seen = 0;
  for (const f of files) {
    const at = relative(join(root, "src"), f).replace(/\\/g, "/"), s = text.get(f);
    for (const m of s.matchAll(/(?:localStorage|sessionStorage)\.setItem\(/g)) {
      seen++;
      let e = arg(s, m.index + m[0].length);
      const through = /^(ownKey|shopKey)\(\s*([^,)]+)/.exec(e); if (through) e = through[2].trim();
      const name = /^(?:`\$\{)?([A-Za-z_$][\w$]*)/.exec(e)?.[1] ?? "";
      if (HELPERS[at]?.includes(name)) continue;
      const k = lit(e) ?? lit(def(name, f).replace(/^[^"'`]*/, ""));
      if (k === undefined || !known(k)) strange.push(`${at}: ${e} (${k ?? "?"})`);
      // Work that is kept for each login or shop is never written under its bare name.
      else if (!through && [...L.OWN_KEYS, ...L.SHOP_KEYS].includes(k)) bare.push(`${at}: ${e}`);
    }
  }
  assert.ok(seen > 60, `only ${seen} found: does the search still work?`);
  assert.deepEqual(strange, [], "put the new key into one of the lists of lib/local-reset.ts, or name it here as the phone's own");
  assert.deepEqual(bare, [], "write it under ownKey(…) or shopKey(…)");
});
