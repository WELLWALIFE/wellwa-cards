"use client";
// "My products": the one place a product is saved. Photo, name and ₹ price are all most shops need — everything
// else sits under "More details". The same rows feed the V-Card, the website and the daily posters.
// Owner's call (26 Sep 2026): two prices — the offer price and an optional MRP. When the MRP is higher, the card
// shows it struck out next to the offer price, with "% OFF" and "You save ₹…" (card-compose / card-view).
import { FinishNext } from "@/components/poster/site-finish";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { showPlace, useEmbedForm } from "@/components/poster/embed-mode";
import Link from "next/link";
import { ClipboardList, LoaderCircle, Plus, Search, Trash2, Camera, Images, ChevronLeft, Package, RefreshCw, Sparkles } from "lucide-react";
import { api, authHeaders, isLoggedIn, uploadImage } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { dropStaleLocal } from "@/lib/local-reset";
import { fetchMyCardsStrict, publishCard } from "@/lib/cloud";
import { syncProductsToCard, setupCard } from "@/lib/card-personalize";
import { DETAIL, DETAIL_LABEL, detailLine, detailRoom, rowOfItem, siteOnly, takeOff, takenOver, type ProductSync } from "@/lib/card-products";
import { isShubhoraSellerCard } from "@/lib/shubhora-page";
import { LiveWindow, type LiveFocus } from "@/components/poster/live-window";
import type { Card as LiveCard, CardBlock as LiveBlock, ProductItem } from "@/lib/types";
import { compressToFile } from "@/lib/image-utils";
import { useT } from "@/lib/poster-i18n";
import { Guide } from "@/components/poster/guide";
import { UnlockDialog } from "@/lib/ai-access";
import { BulkAdd } from "@/components/poster/bulk-add";
import { ProductCheckSheet } from "@/components/poster/product-check-sheet";
import { ProfileSteps } from "@/components/poster/profile-steps";
import { PHOTO_VIEWS, type ProductPhoto, type PhotoView } from "@/lib/media/product-facts";
import { isThinCard, normalizeFacts, type CardFacts, type FactsResponse } from "@/lib/card-facts";
import { PRODUCT_FACT_KEYS, pickFacts, type FactsPatch } from "@/components/poster/facts-fields";
import { catalogCopyFor, categoryExampleFor, tradeNeeds } from "@/lib/catalog-copy";
import { Help } from "@/components/poster/field-help";
import { SETUP_SCREENS, screenNo } from "@/lib/setup-steps";
import { goBack } from "@/lib/nav-back";
import { rupeeCommas } from "@/lib/cart";


type Product = { id: string; name: string; brand_id?: string | null; photo_url: string | null; benefits: string[]; offer: string; active: boolean; category?: string; price?: string; mrp?: string | null; brand?: string; photos?: ProductPhoto[]; facts_confirmed_at?: string | null; cta_label?: string | null; variants?: string[] | null };
type Draft = { id?: string; name: string; photo_url: string | null; benefits: string; offer: string; category: string; price: string; mrp?: string; brand: string; photos: ProductPhoto[];
  /** The product's own button words and its colours / sizes, comma separated (migration 0114; the fields show only once it has run). */ cta_label?: string; variantText?: string;
  /** "Add to my list": the product as it stands on the website, and the form as it was filled from it. Never sent. */ site?: { it: ProductItem; filled: ProductSync } };
/** The form as a row of the list, to compare it with what it was filled with. */
const rowOf = (d: Omit<Draft, "site">): ProductSync => ({ name: d.name, brand: d.brand, price: d.price, mrp: d.mrp, offer: d.offer, benefits: d.benefits.split("\n"), photo_url: d.photo_url, photos: d.photos, cta_label: d.cta_label, variants: (d.variantText ?? "").split(/[,،\n]/) });

/** A detail (size, material…) is one benefit line written "Label: value" (no new column: the poster and the website both read the same lines). */
type SpecRow = { label: string; value: string };
const specsOf = (text: string): SpecRow[] => text.split("\n").map((l) => l.trim()).flatMap((l) => { const m = l.match(DETAIL); return m ? [{ label: m[1].trim(), value: m[2].trim() }] : []; });
const benefitText = (text: string) => text.split("\n").filter((l) => !DETAIL.test(l.trim())).join("\n");
/** The benefit lines as typed (kept raw in the box so Enter and half-typed lines survive) + the specification rows, within the server's
 *  limits: 12 lines of 80 characters, the specs first in line (a spec is cut by the limit last, never mid-row). */
const joinBenefits = (benefits: string, rows: SpecRow[]) => {
  const specs = rows.filter((r) => r.label.trim() && r.value.trim()).slice(0, 6).map((r) => detailLine(r.label, r.value));
  const lines = benefits.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.slice(0, 80)).slice(0, Math.max(0, 12 - specs.length));
  return [...lines, ...specs].join("\n");
};
const EMPTY: Draft = { name: "", photo_url: null, benefits: "", offer: "", category: "", price: "", mrp: "", brand: "", photos: [] };

/** The first number in a price ("1,200/kg" → 1200), or NaN — the same reading as card-compose. */
const amount = (v: string | null | undefined) => { const m = /\d[\d,]*(?:\.\d+)?/.exec(v ?? ""); return m ? Number(m[0].replace(/,/g, "")) : NaN; };
/** ₹ only before a number ("₹On request" / "₹FREE" read wrong), with commas as the website writes it. */
const rs = (v: string) => rupeeCommas(/^\s*[\d,.]/.test(v) ? `₹${v.trim()}` : v.trim());
/** The MRP is shown (struck out) only when it is more than the offer price — exactly when the card shows it. */
const mrpShown = (price: string | null | undefined, mrp: string | null | undefined) => !!(price?.trim() && mrp?.trim()) && amount(mrp) > amount(price);

/* Owner's call (5 Oct 2026): the "a little more" answers were saved only by Continue — typing, then the back arrow
   or a step pill, lost them. Now the build form's autosave: 1.2 s after an edit → PATCH the product keys, a backup
   on this phone first (vcard-products:<uid>, like vcard-form) so a reload keeps them, and one last keepalive PATCH
   when the page is left. Storage is never trusted (private mode / a full disk throw). The backup also keeps `base`,
   the server's values the edits were typed over (and `sent`, the last slice a PATCH carried): on a later load a key
   is restored only where the server still holds one of those — an answer changed since on the build form is never
   written over by an old backup. */
type FactsBackup = { facts: Partial<CardFacts>; base?: Partial<CardFacts>; sent?: Partial<CardFacts>; dirty: boolean; savedAt: number };
const backupKey = (uid: string) => `vcard-products:${uid}`;
const DAY = 24 * 60 * 60 * 1000;
function readJson<T>(key: string): T | null { try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; } }
function writeJson(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } }
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");
const blank = (v: unknown) => v == null || v === "" || (Array.isArray(v) && !v.length);

export default function ProductsPage() {
  const router = useRouter();
  const { t, lang } = useT();
  const en = lang === "en";
  const [list, setList] = useState<Product[] | null>(null);
  // ?setup=1 — reached from the setup journey: show the way on to the card (with or without products).
  const [setupMode, setSetupMode] = useState(false);
  // (The set-up's last Save already wrote setup_pos "products"; writing it here again on every open moved the account's
  // version under a set-up screen still being typed on and dropped its draft.)
  /** ?back=… — opened from Card & Website → Edit: where the arrow goes when the app has no earlier screen (opened fresh); with one, the arrow is Back. */
  const [backTo, setBackTo] = useState("");
  /** A live card exists: products added here reach the website only through Write again (the AI lays them out). */
  const [hasLive, setHasLive] = useState(false);
  // The live window (owner, 24 Oct 2026): the website as it is after each save, opened at the products.
  const [live, setLive] = useState<LiveCard | null>(null);
  const [liveFocus, setLiveFocus] = useState<LiveFocus>(null);
  async function refreshLive(name?: string, now?: LiveCard | null) {
    const c = now ?? await setupCard().catch(() => null);
    if (!c) return;
    const title = (c.pages.flatMap((pg) => pg.blocks).find((b: LiveBlock) => b.kind === "product") as { title?: string } | undefined)?.title?.trim();
    setLive(c);
    setLiveFocus(name?.trim() ? { text: name.trim().slice(0, 30) } : title ? { text: title } : null);
  }
  useEffect(() => { if (hasLive) void refreshLive(); }, [hasLive]); // eslint-disable-line react-hooks/exhaustive-deps
  /** …and its website is switched on (the builder's own "live" test): then `?make=1` opens the finished screen, not Make. */
  const [siteLive, setSiteLive] = useState(false);
  useEffect(() => { try { const q = new URLSearchParams(window.location.search); setSetupMode(q.get("setup") === "1"); const b = q.get("back") ?? ""; if (/^\/(?![/\\])[^\s]*$/.test(b)) setBackTo(b); } catch { /* ignore */ } }, []);
  const [brandAdmin, setBrandAdmin] = useState<string | null>(null);
  const [forBrand, setForBrand] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  // The specification rows being typed (an empty row must stay while its value is typed); they come from the product's own
  // "Label: value" lines whenever a product opens, and go back into those lines on every keystroke.
  const [specRows, setSpecRows] = useState<SpecRow[]>([]);
  const [benText, setBenText] = useState("");   // the benefits box exactly as typed; a line written "Label: value" becomes a specification when the product is saved
  // Every new-product form gets a number of its own (newDraft): "Save & add another" opens a new form under the same "new" name, and the
  // studio note, the specification rows and a picture still on its way must not carry over from the product just saved.
  const [newSeq, setNewSeq] = useState(0);
  const draftKey = draft ? (draft.id ?? `new${newSeq}`) : "";
  // "Make this photo professional": a camera photo made studio-clean by the AI (1 credit, only when tapped; the original is kept).
  const [studio, setStudio] = useState<{ busy: boolean; note: string; orig: string | null }>({ busy: false, note: "", orig: null });
  const [pay, setPay] = useState(false);
  const [tradeLabel, setTradeLabel] = useState("");
  const [cityName, setCityName] = useState("");
  const [bulk, setBulk] = useState(false);       // "Add many at once" is open
  const [bulkMsg, setBulkMsg] = useState("");   // not enough credits: the Razorpay popup
  /** "Add pictures to products without one": the free name-matched stock photos for every active product that has none. */
  const [fill, setFill] = useState<{ busy: boolean; msg: string; tone: "good" | "amber" | "bad" }>({ busy: false, msg: "", tone: "good" });
  const [unmatched, setUnmatched] = useState<string[]>([]);   // products the last try found no clear picture for (not offered again until the page is opened anew)
  const [noPicId, setNoPicId] = useState("");                // the product just saved without a picture (the note under the form is about it)
  /** A new product form: empty (the group and brand can be kept for a run of similar things), or filled from a product of the website. */
  function newDraft(keep?: Partial<Draft>) { setNewSeq((n) => n + 1); setDraft({ ...EMPTY, ...keep }); }
  useEffect(() => { setStudio({ busy: false, note: "", orig: null }); }, [draftKey]);
  const draftKeyRef = useRef("");
  // A message belongs to the product it was shown for: another product opened (or the form closed) → no stale error, note or "added" line is left behind.
  useEffect(() => {
    setPhotoErr(""); setAiErr(""); setPriceErr(""); setErr(""); setRowErr(null);
    if (draftKey) { setBulkMsg(""); setFill((f) => (f.busy || !f.msg ? f : { busy: false, msg: "", tone: "good" })); }
  }, [draftKey]);
  useEffect(() => { draftKeyRef.current = draftKey; }, [draftKey]);
  // The form that opened is what shows: a product tapped far down the list opened its form at the top of this screen, out of sight
  // (owner, 23 Dec 2026: "click kiya page ke bottom mein, page khul gaya upar se").
  const formTop = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!draftKey) return; const t = setTimeout(() => showPlace(formTop.current), 80); return () => clearTimeout(t); }, [draftKey]);
  /** What a failed call to a picture or AI route says. The server's text is English: in Hindi the line for its `code` is used (else for
   *  its status). `what` only changes the "already running" line. A gateway that gives up sends no JSON, so there is no text then. */
  function replyText(status: number, code: string | undefined, text: string | undefined, what: "fill" | "find" | "other" = "other", fallback = t.error): string {
    if (en) return text || fallback;
    const by: Record<string, string> = {
      busy: what === "fill" ? "Pictures पहले से लग रही हैं। थोड़ा रुकें।" : what === "find" ? "एक picture अभी ढूँढी जा रही है। थोड़ा रुकें।" : "पिछला काम अभी चल रहा है। थोड़ा रुकें।",
      crowded: "अभी बहुत लोग pictures लगा रहे हैं। एक मिनट बाद दोबारा try करें।",
      limit: "एक घंटे में बहुत बार try हो गया। थोड़ा रुकें।",
      read: "आपके products पढ़े नहीं जा सके। दोबारा try करें।",
      nomatch: "सही picture नहीं बन पाई। कोई credit नहीं कटा — दोबारा try करें या अपनी photo जोड़ें।",
      slow: "Picture ढूँढने में बहुत समय लग गया। कोई credit नहीं कटा। दोबारा try करें।",
      trouble: "कुछ गड़बड़ हुई। कोई credit नहीं कटा। दोबारा try करें।",
      start: "अभी शुरू नहीं हो सका। कोई credit नहीं कटा। दोबारा try करें।",
      name: "पहले product का नाम लिखें।",
      big: "यह बहुत बड़ा है। दोबारा try करें।",
      login: "दोबारा log in करें।",
    };
    if (code && by[code]) return by[code];
    if (status === 401) return by.login;
    if (status === 409) return by.busy;
    if (status === 413) return by.big;
    if (status === 429) return by.limit;
    return fallback;
  }   // read after the studio picture arrives, to see whether the same product is still open
  async function studioPhoto() {
    if (!draft?.photo_url || studio.busy) return;
    const was = draft.photo_url, forKey = draftKey;
    setStudio((x) => ({ ...x, busy: true, note: "" }));
    try {
      const r = await api<{ url?: string; error?: string }>("/api/card/product-photo", { method: "POST", json: { photo_url: was, product: draft.name, brand: draft.brand, category: draft.category, about: [draft.offer, benefitText(draft.benefits)].filter(Boolean).join(". ").slice(0, 400), allowPaid: true, product_id: draft.id } });
      if (draftKeyRef.current !== forKey) return;   // the owner closed this product (or opened another) meanwhile: the picture is on the product itself when it was saved
      if (r.ok && r.data.url) {
        const url = r.data.url;
        // The studio picture is the product's FRONT photo from now on (the server picks the main photo from "front"); the original steps back.
        setDraft((d) => (d ? { ...d, photo_url: url, photos: [{ url, view: "front" as PhotoView, role: "identity" as const }, ...d.photos.filter((p) => p.url !== url).map((p) => (p.view === "front" ? { ...p, view: "other" as PhotoView } : p))].slice(0, 6) } : d));
        setStudio({ busy: false, note: "ok", orig: studio.orig ?? was });
      } else if (r.status === 402) { setStudio((x) => ({ ...x, busy: false, note: "" })); setPay(true); } else setStudio((x) => ({ ...x, busy: false, note: r.data.error ?? (en ? "Your photo is kept as it is." : "आपकी photo वैसी ही रहेगी।") }));
    } catch { if (draftKeyRef.current === forKey) setStudio((x) => ({ ...x, busy: false, note: en ? "No internet — please try again." : "Internet नहीं है — दोबारा try करें।" })); }
  }
  function useOriginalPhoto() {
    const o = studio.orig;
    if (!draft || !o) return;
    setDraft({ ...draft, photo_url: o, photos: [{ url: o, view: "front" as PhotoView, role: "identity" as const }, ...draft.photos.filter((p) => p.url !== o && p.url !== draft.photo_url)].slice(0, 6) });
    setStudio({ busy: false, note: "", orig: null });
  }
  useEffect(() => { setSpecRows(draft ? specsOf(draft.benefits) : []); setBenText(draft ? benefitText(draft.benefits) : ""); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  const [checking, setChecking] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  /** A photo button's own error: shown right under the photo buttons (the page error sits far below, by Save — owner, 15 Oct 2026: "error saath me hi dikhana chahiye"). */
  const [photoErr, setPhotoErr] = useState("");
  /** Each of these belongs to ONE control and is shown right under it (E1): the AI-fill button, the price fields, one product's row (hide / show / delete), the Shubhora buttons. */
  const [aiErr, setAiErr] = useState("");
  const [priceErr, setPriceErr] = useState("");
  const [rowErr, setRowErr] = useState<{ id: string; msg: string } | null>(null);
  const [shubErr, setShubErr] = useState("");
  // Step 3 of the profile (owner's flow, 2 Oct 2026): with the products, what makes you special, who buys, the
  // offer and your work in your words — saved to the card facts on "Continue".
  const [facts, setFacts] = useState<CardFacts | null>(null);
  const [hasAbout, setHasAbout] = useState(false);
  // The trade decides what this step is called and asks (owner's call, 2 Oct 2026: a school lists classes and
  // fees, not "products"; each trade is asked only what its website needs).
  const [category, setCategory] = useState<string>("");
  const copy = catalogCopyFor(category);
  const needs = tradeNeeds(category);
  const C = (e: string, h: string) => (en ? e : h);
  const factsDirty = useRef(false);
  const [edits, setEdits] = useState(0);
  const uid = useRef("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  /** The product keys not yet on the server, and the headers a leaving-page PATCH can still send without awaiting. */
  const pending = useRef<Record<string, unknown> | null>(null);
  const authRef = useRef<Record<string, string> | null>(null);
  /** The server's product slice the current edits started from (what a restored backup must still find there). */
  const base = useRef<Record<string, unknown> | null>(null);
  /** The slice the latest PATCH carried — the server may hold it when the next one never landed (tab closed). */
  const sent = useRef<Record<string, unknown> | null>(null);
  const saveSeq = useRef(0);
  /** PATCHes go one after the other (the route has no version check: two in flight could land in either order and the
   *  older slice would win), and a response marks the backup clean only when no newer edit has happened since. */
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const inflight = useRef(0);
  const setF = (p: FactsPatch) => { factsDirty.current = true; setEdits((n) => n + 1); setFacts((f) => ({ ...(f ?? normalizeFacts({})), ...p, social: { ...(f ?? normalizeFacts({})).social, ...(p.social ?? {}) } })); };
  const [going, setGoing] = useState(false);
  const send = useCallback((body: Record<string, unknown>, seq: number, keepalive: boolean): Promise<boolean> => {
    const go = () => fetch("/api/card/facts", { method: "PATCH", headers: authRef.current ?? { "content-type": "application/json" }, body: JSON.stringify({ facts: body }), ...(keepalive ? { keepalive: true } : {}) })
      .then((r) => {
        if (!r.ok || seq !== saveSeq.current) return r.ok; // typed again meanwhile: that run owns the backup
        pending.current = null; factsDirty.current = false; base.current = body;
        if (uid.current) writeJson(backupKey(uid.current), { facts: body, base: body, dirty: false, savedAt: Date.now() });
        return true;
      }, () => false);
    sent.current = body;
    const p = inflight.current > 0 ? chain.current.then(go, go) : go();
    inflight.current++;
    const done = p.finally(() => { inflight.current--; });
    chain.current = done;
    return done;
  }, []);
  useEffect(() => {
    (async () => {
      const sb = getBrowserSupabase();
      const who = await sb?.auth.getUser().catch(() => null);
      // getUser() asks the auth server; when that call fails but the facts still load, the local session names the
      // account — the autosave must not stop because one auth call hiccupped.
      const me = who?.data.user?.id || (await sb?.auth.getSession().catch(() => null))?.data.session?.user.id || "";
      const cleared = dropStaleLocal(who?.data.user);
      uid.current = me;
      authRef.current = await authHeaders();
      const r = await api<FactsResponse>("/api/card/facts");
      if (!r.ok || !r.data.facts) return;
      let f = r.data.facts;
      const server = pickFacts(f, PRODUCT_FACT_KEYS);
      base.current = server;
      // A backup whose PATCH never landed (offline, page killed): its changed keys go over the server's copy and are
      // saved now — but only where the server still holds what they were typed over, or the slice of the PATCH
      // before (an older backup without a base: only where the server has nothing). A key changed since elsewhere
      // stands; a backup with nothing left to restore is finished with.
      const b = me && !cleared ? readJson<FactsBackup>(backupKey(me)) : null;
      if (b?.dirty && Date.now() - (b.savedAt ?? 0) < 7 * DAY) {
        const restored: Partial<CardFacts> = {};
        for (const k of PRODUCT_FACT_KEYS) {
          if (!(k in (b.facts ?? {})) || same(b.facts[k], server[k])) continue;
          const untouched = b.base ? same(server[k], b.base[k]) || (!!b.sent && same(server[k], b.sent[k])) : blank(server[k]);
          if (untouched) (restored as Record<string, unknown>)[k] = b.facts[k];
        }
        if (Object.keys(restored).length) { f = { ...f, ...restored }; factsDirty.current = true; setEdits((n) => n + 1); }
        else writeJson(backupKey(me), { ...b, dirty: false });
      }
      setFacts(f); setHasAbout(!!r.data.setup?.about?.trim()); setCategory(r.data.setup?.category ?? ""); setTradeLabel(r.data.setup?.categoryLabel ?? ""); setCityName(r.data.setup?.city ?? "");
    })().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!edits || !facts) return;
    const slice = pickFacts(facts, PRODUCT_FACT_KEYS);
    pending.current = slice;
    const seq = ++saveSeq.current;
    if (uid.current) writeJson(backupKey(uid.current), { facts: slice, base: base.current ?? {}, ...(sent.current ? { sent: sent.current } : {}), dirty: true, savedAt: Date.now() });
    setSaveState("saving");
    const t = setTimeout(async () => {
      try {
        authRef.current = await authHeaders();
        const ok = await send(slice, seq, false);
        if (seq !== saveSeq.current) return; // typed again meanwhile: that run reports
        setSaveState(ok ? "saved" : "failed"); /* failed / offline: the backup keeps the answers */
      } catch { if (seq === saveSeq.current) setSaveState("failed"); }
    }, 1200);
    return () => clearTimeout(t);
  }, [edits, facts, send]);
  // Left before the 1.2 s (back arrow, a step pill, the tab closed): send what is pending at once, after any PATCH
  // still in flight. sendBeacon cannot carry the Bearer header /api/card/facts needs, so a keepalive fetch does the
  // same job.
  useEffect(() => {
    const flush = () => {
      const body = pending.current;
      if (!body || !authRef.current) return;
      pending.current = null;
      try { send(body, saveSeq.current, true).catch(() => undefined); } catch { /* the backup on this phone keeps them */ }
    };
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [send]);
  async function continueToSite() {
    setGoing(true);
    try { if (facts && factsDirty.current) await send(pickFacts(facts, PRODUCT_FACT_KEYS), saveSeq.current, false); } catch { /* the build form shows them again */ }
    await getBrowserSupabase()?.auth.updateUser({ data: { setup_pos: "make" } }).catch(() => undefined);
    router.push("/poster/card/build?make=1");
  }

  // A 401/500/503 is NOT an empty shop: api() resolves on any status, so the status is checked before the
  // list is replaced — otherwise a returning owner is told "No products yet" and adds everything again.
  async function load() {
    setErr("");
    try {
      const r = await api<{ products?: Product[]; brand_admin_of?: string | null; error?: string }>("/api/poster/products");
      if (!r.ok) { setErr(r.data?.error || t.error); return; }
      setList(r.data.products ?? []); setBrandAdmin(r.data.brand_admin_of ?? null);
      fetchMyCardsStrict().then((cs) => { setHasLive(cs.some((c) => c.active !== false && !isThinCard(c))); setSiteLive(cs.some((c) => c.active !== false && !!c.site?.enabled && !isThinCard(c))); }).catch(() => undefined);
    } catch {
      setErr(t.error);
    }
  }
  // Replace, not push: Back from the login page must not land here again and bounce straight back to it.
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(`/poster/products${window.location.search}`)}`); return; } load(); })(); }, [router]); // eslint-disable-line react-hooks/exhaustive-deps

  // Inside Website edit the one Save on the top bar saves the open product form (embed-mode.tsx useEmbedForm).
  const [savedN, setSavedN] = useState(0);
  useEmbedForm(draft ? JSON.stringify(draft) : null, () => void save(), savedN, err || priceErr);

  // The button words / colours fields exist once migration 0114 has run: the list's rows then carry the columns.
  const hasExtras = (list ?? []).some((p) => p.cta_label !== undefined);
  async function save(again = false) {
    if (!draft) return;
    // The editor's top Save can be pressed with the name still empty (the form's own Save is greyed out then): say it, save nothing.
    if (!draft.name.trim()) { setErr(en ? "Write the name to save." : "Save करने के लिए नाम लिखें।"); return; }
    if (draft.mrp?.trim() && !draft.price.trim()) {
      // Shown under the price fields themselves (the form is long: the field is focused so it is on screen).
      setPriceErr(en ? "Write the offer price too — the MRP is shown struck out next to it." : "ऑफ़र दाम भी लिखें — MRP उसके साथ कटा हुआ दिखता है।");
      document.getElementById("product-price")?.focus();
      return;
    }
    setBusy(true); setErr(""); setPriceErr("");
    const { site: from, ...sent } = draft;
    try {
      const r = await api<{ product?: Product; error?: string }>("/api/poster/products", { method: "POST", json: {
        ...sent, benefits: draft.benefits.split("\n"), ...(brandAdmin ? { for_brand: forBrand } : {}),
        ...(draft.variantText !== undefined ? { variants: draft.variantText.split(/[,،\n]/).map((v) => v.trim()).filter(Boolean) } : {}),
      } });
      if (!r.ok) { setErr(replyText(r.status, (r.data as { code?: string }).code, r.data.error, "other", t.saveFail)); return; }
      // A new product saved with no picture: the note under the form offers the fix (never spends credits by itself).
      setNoPicId(!draft.id && !draft.photo_url && !draft.photos.length && r.data.product?.id ? r.data.product.id : "");
      // "Save and add another" keeps the group and brand, so a run of similar things is quick.
      lastSaved.current = draft.name;
      if (again) newDraft({ category: draft.category, brand: draft.brand }); else setDraft(null);
      setSavedN((n) => n + 1);
      // The product as it stood before this save: a new name is then the same product, and a price typed here stands on the website too.
      const was = draft.id ? list?.find((p) => p.id === draft.id) : from && r.data.product?.id ? takenOver(from.it, from.filled, rowOf(sent), r.data.product.id) : null;
      await load();
      void liveSync(was);
    } catch {
      setErr(t.saveFail);
    } finally {
      setBusy(false);
    }
  }
  async function pick(file: File | null) {
    if (!file || !draft) return; if (draft.photos.length >= 6) { setPhotoErr(en ? "Up to 6 photos." : "ज़्यादा से ज़्यादा 6 photos।"); return; }
    const forKey = draftKey;
    setBusy(true); setErr(""); setPhotoErr(""); setStudio((x) => (x.note && x.note !== "ok" ? { ...x, note: "" } : x));
    try {
      const small = await compressToFile(file, "product.jpg");
      const u = await uploadImage(small, "product");
      if (draftKeyRef.current !== forKey) return;   // this product was closed (or another opened) while the photo went up: it must not land on another one
      if (!u) { setPhotoErr(en ? "Could not upload the photo. Please try again." : "Photo upload नहीं हुई। दोबारा try करें।"); return; }
      // Added to the product AS IT IS NOW (not as it was when the photo was chosen): what was typed meanwhile, and a photo that arrived meanwhile, stay.
      setDraft((d) => {
        if (!d || d.photos.length >= 6) return d;
        const view: PhotoView = d.photos.length === 0 ? "front" : "other";
        return { ...d, photo_url: d.photo_url ?? u, photos: [...d.photos, { url: u, view, role: "identity" }] };
      });
    } catch {
      setPhotoErr(en ? "Could not upload the photo. Please try again." : "Photo upload नहीं हुई। दोबारा try करें।");
    } finally {
      setBusy(false);
    }
  }
  /** A clean, recent stock photo chosen by the product's name — 1 credit (the popup opens when there are none). */
  async function findMatch(mode: "stock" | "ai" = "stock") {
    if (!draft) return;
    if (!draft.name.trim()) {
      setPhotoErr(en ? "Write the product name first — the picture is found by the name." : "पहले product का नाम लिखें — picture नाम से ढूँढी जाती है।");
      document.getElementById("product-name")?.focus();
      return;
    }
    const forKey = draftKey;
    setBusy(true); setErr(""); setPhotoErr(""); setStudio((x) => (x.note && x.note !== "ok" ? { ...x, note: "" } : x));
    try {
      const r = await api<{ url?: string; error?: string; code?: string }>("/api/poster/products/stock-photo", { method: "POST", json: { name: draft.name, mode, brand: draft.brand, category: draft.category, about: [draft.offer, benefitText(draft.benefits)].filter(Boolean).join(". ").slice(0, 400) } });
      if (r.status === 402) { setPay(true); return; }
      if (draftKeyRef.current !== forKey) return;   // the owner moved to another product meanwhile: the picture must not land on that one
      if (!r.ok || !r.data.url) { setPhotoErr(replyText(r.status, r.data.code, r.data.error, "find")); return; }
      const u = r.data.url;
      setDraft((d) => (d ? { ...d, photo_url: u, photos: [{ url: u, view: "front" as PhotoView, role: "identity" as const }, ...d.photos.filter((x) => x.view !== "front")].slice(0, 6) } : d));
    } catch { setPhotoErr(t.error); } finally { setBusy(false); }
  }
  async function fillWithAi() {
    if (!draft) return;
    const forKey = draftKey;
    setBusy(true); setErr(""); setAiErr("");
    try {
      const r = await api<{ name?: string; benefits?: string[]; offer?: string; error?: string }>("/api/poster/products/ai", { method: "POST", json: { name: draft.name, photo_url: draft.photo_url, lang: en ? "en" : "hi" } });
      if (draftKeyRef.current !== forKey) return;   // another product is open now
      if (!r.ok) { setAiErr(replyText(r.status, undefined, r.data.error)); return; }   // under the AI button, not down by Save
      const aiLines = (r.data.benefits ?? []).map((x) => String(x).trim()).filter(Boolean).slice(0, 6).join("\n");
      setBenText(aiLines);   // the AI's lines replace the benefits box; the specification rows stay
      // Written onto the product as it is now: a picture that arrived while the AI was thinking (studio photo, upload) is kept.
      setDraft((d) => (d ? { ...d, name: d.name || r.data.name || "", benefits: joinBenefits(aiLines, specRows), offer: d.offer || r.data.offer || "" } : d));
    } catch {
      if (draftKeyRef.current === forKey) setAiErr(t.error);
    } finally {
      setBusy(false);
    }
  }
  // No products of their own? Anyone can sell Shubhora itself — the same three plans as the V-Card seller template,
  // with the curated plan pictures (served by /api/stock, accepted by the products API as same-site paths).
  const SHUBHORA: Draft[] = [
    { name: "Shubhora Website Standard — Dynamic website", price: "2,999 / year", brand: "Shubhora", category: "Shubhora", photo_url: "/api/stock/vcard/plan-website-standard.jpg", photos: [{ url: "/api/stock/vcard/plan-website-standard.jpg", view: "front", role: "identity" }], offer: "All 12 designs, ready in 24 to 48 hours", benefits: ["Website + Digital vCard (one link + QR)", "All 12 designs, ready in 24 to 48 hours", "Change photos, words, products yourself", "Product catalogue + WhatsApp order", "Basic SEO: home & main pages", "Google Profile: posts & review replies", "AI Ad Maker & Video Maker (credits)", "₹2,999 a year, GST included"].join("\n") },
    { name: "Shubhora Website Premium — Dynamic & Progressive website", price: "5,999 / year", brand: "Shubhora", category: "Shubhora", photo_url: "/api/stock/vcard/plan-website-premium.jpg", photos: [{ url: "/api/stock/vcard/plan-website-premium.jpg", view: "front", role: "identity" }], offer: "Installs on the phone like an app", benefits: ["Everything in Website Standard", "Complete SEO: every product & service page", "GEO: ChatGPT & Gemini search", "AI chat on your website", "Installs on phone like an app · AI design for you", "Growth Plan: 1st month FREE"].join("\n") },
    { name: "Shubhora Growth Plan — Posters, WhatsApp AI and CRM", price: "2,999 / month", brand: "Shubhora", category: "Shubhora", photo_url: "/api/stock/vcard/plan-growth-monthly.jpg", photos: [{ url: "/api/stock/vcard/plan-growth-monthly.jpg", view: "front", role: "identity" }], offer: "1st month free with Website Premium", benefits: ["Daily posters", "Facebook & Instagram auto-post", "WhatsApp AI chatbot 24×7", "CRM & lead follow-ups", "Google posts & review replies", "WhatsApp broadcasts", "Monthly report", "Ads & reels on credits (1 = ₹10)"].join("\n") },
    { name: "Shubhora Custom Solutions — Software & Automation", price: "On request — contact us", brand: "Shubhora", category: "Shubhora", photo_url: "/api/stock/vcard/plan-custom-solutions.jpg", photos: [{ url: "/api/stock/vcard/plan-custom-solutions.jpg", view: "front", role: "identity" }], offer: "Every kind of software and automation. Tell us what you need", benefits: ["A manager from Shubhora just for you", "Software, apps and websites built for you", "Shubhora set up the way your business works", "Daily work done by itself: WhatsApp, follow-ups, billing, reports", "Your own CRM and business software, with logins for your team", "Screens that show your numbers", "AI assistants and chat bots taught about your business", "Works with online payments, Tally, Google Sheets and your tools", "More brands and branches on one account", "Price on request, quoted per requirement"].join("\n") },
  ];
  const hasShubhora = (list ?? []).some((p) => /shubhora/i.test(p.name) || /shubhora/i.test(p.brand ?? ""));
  const offCount = (list ?? []).filter((p) => p.active === false).length;
  // Products on the card with no photo at all (the same ones the server fills), minus those the last try found nothing clear for.
  const noPhoto = (list ?? []).filter((p) => p.active !== false && !p.photo_url && !p.photos?.length);
  const fillable = noPhoto.filter((p) => !unmatched.includes(p.id));
  const noPicProduct = noPicId ? fillable.find((p) => p.id === noPicId) : undefined;
  const isShubhoraPlan = (p: Product) => /shubhora/i.test(p.name) || /shubhora/i.test(p.brand ?? "") || /shubhora/i.test(p.category ?? "");
  const mixedWithShubhora = (list ?? []).some((p) => p.active !== false && isShubhoraPlan(p)) && (list ?? []).some((p) => p.active !== false && !isShubhoraPlan(p));
  async function hideShubhora() {
    setShubErr("");
    try {
      for (const p of (list ?? []).filter((x) => x.active !== false && isShubhoraPlan(x))) {
        const r = await api<{ error?: string }>("/api/poster/products", { method: "POST", json: { id: p.id, active: false } });
        if (!r.ok) { setShubErr(r.data?.error || t.saveFail); break; }
      }
    } catch { setShubErr(t.error); }
    load();
  }
  /** Keep the row, keep it off the card: the build only takes active products. */
  async function toggle(p: Product) {
    setRowErr(null);
    setList((cur) => (cur ?? []).map((x) => (x.id === p.id ? { ...x, active: p.active === false } : x)));
    try {
      const r = await api<{ error?: string }>("/api/poster/products", { method: "POST", json: { id: p.id, active: p.active === false } });
      if (!r.ok) { setRowErr({ id: p.id, msg: r.data?.error || t.saveFail }); load(); } else void liveSync();   // the message sits under this product's row
    } catch { setRowErr({ id: p.id, msg: t.error }); load(); }
  }
  /** What was just saved here goes onto the live website too (audit, 7 Oct 2026) — a changed price, a new photo,
   *  a product switched off — without "Write again". Best effort, after the save. */
  // Once per visit, when the list is first read: whatever the website is missing (products that landed on a hidden page before, a failed earlier sync) is put right.
  const healed = useRef(false);
  /** The product just saved: the live window goes to it. */
  const lastSaved = useRef("");
  useEffect(() => { if (!healed.current && hasLive && list && list.length) { healed.current = true; void liveSync(); } }, [hasLive, list]); // eslint-disable-line react-hooks/exhaustive-deps
  /** One change of the website after the other: two quick saves must not lay an older copy over a newer one. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const inLine = <T,>(go: () => Promise<T>): Promise<T> => { const p = line.current.then(go, go); line.current = p.catch(() => undefined); return p; };
  /** `was`: the product just saved, as it stood before. `gone`: one just deleted from the list. */
  async function liveSync(was?: ProductSync | null, gone?: ProductSync) {
    if (!hasLive) return;
    try {
      await inLine(async () => {
        const r = await api<{ products?: Product[] }>("/api/poster/products");
        const rows: ProductSync[] = [...(r.ok ? r.data.products ?? [] : []), ...(gone ? [{ ...gone, active: false, gone: true }] : [])];
        const now = rows.length ? await syncProductsToCard(rows, was) : null;
        void refreshLive(lastSaved.current, now);
        lastSaved.current = "";
      });
    } catch { /* the Products page saved; the website follows next time */ }
  }
  /** What stands on the website and is in no list: products that came with the design, or were typed on the page. They could not be changed
   *  here at all (28 Dec 2026). A Shubhora seller card's plans are the company's own. */
  const extra = useMemo(() => (live && list && !setupMode && live.kb !== "shubhora" && !isShubhoraSellerCard(live) ? siteOnly(live, list) : []), [live, list, setupMode]);
  const [allExtra, setAllExtra] = useState(false);
  const [siteBusy, setSiteBusy] = useState("");   // the name being removed, "*" = all of them
  const [siteErr, setSiteErr] = useState("");
  function intoList(it: ProductItem) {
    const f = rowOfItem(it);
    const filled = { ...EMPTY, name: f.name, price: f.price, mrp: f.mrp, offer: f.offer, category: f.category, benefits: f.benefits.join("\n"), photo_url: f.photos[0] ?? null, photos: f.photos.map((url, i): ProductPhoto => ({ url, view: i ? "other" : "front", role: "identity" })) };
    setForBrand(false); setSiteErr(""); newDraft({ ...filled, site: { it, filled: rowOf(filled) } });
  }
  async function offSite(items: ProductItem[]) {
    const one = items.length === 1 ? items[0].name : "", names = items.slice(0, 6).map((x) => x.name).join(", ");
    const bare = items.length === extra.length && !(list ?? []).some((p) => p.active !== false);
    if (!(await confirmSheet({
      title: one ? C(`Remove "${one}" from the website?`, `"${one}" को website से हटाएँ?`) : C(`Remove these ${items.length} from the website?`, `ये ${items.length} website से हटाएँ?`),
      body: [one ? "" : `${names}${items.length > 6 ? "…" : ""}`, bare ? C("Your website will then show no products until you add your own.", "फिर website पर कोई product नहीं दिखेगा, जब तक आप अपने न जोड़ें।") : "", C("The website as it is now stays in “Earlier versions”.", "अभी वाली website “पुराने versions” में रहेगी।")].filter(Boolean).join(" · "),
      ok: C("Remove", "हटाएँ"), danger: true, hi: !en }))) return;
    setSiteBusy(one || "*"); setSiteErr("");
    try {
      const now = await inLine(async () => {
        const c = await setupCard(), next = c ? takeOff(c, items) : null;
        return next && (next === c || (await publishCard(next)).ok) ? next : null;
      });
      if (now) { setSavedN((n) => n + 1); void refreshLive("", now); } else setSiteErr(C("The website could not be changed. Please try again.", "Website नहीं बदल पाई। दोबारा try करें।"));
    } catch { setSiteErr(t.error); } finally { setSiteBusy(""); }
  }
  /** "Add pictures to products without one": free, name-matched stock photos for up to 15 products a tap (the server never touches a
   *  product that has a photo). Then the list is read again and what changed goes onto the live website like any other save.
   *  While it runs (up to about 2 minutes) nothing that edits a product can be opened, so a form saved meanwhile cannot wipe a picture just added. */
  async function fillPhotos() {
    if (fill.busy) return;
    setFill({ busy: true, msg: "", tone: "good" });
    try {
      const r = await api<{ filled?: number; skipped?: number; left?: number; failed?: number; skippedIds?: string[]; error?: string; code?: string }>("/api/poster/products/fill-photos", { method: "POST", json: {} });
      if (!r.ok) { setFill({ busy: false, msg: replyText(r.status, r.data.code, r.data.error, "fill"), tone: "bad" }); return; }
      const f = r.data.filled ?? 0, s = r.data.skipped ?? 0, l = r.data.left ?? 0, ff = Math.min(l, r.data.failed ?? 0), wait = l - ff;
      setUnmatched(r.data.skippedIds ?? []);
      await load(); void liveSync();
      const parts: string[] = [];
      if (f > 0) parts.push(en ? `${f} ${f === 1 ? "product has" : "products have"} a picture now.` : `${f} ${f === 1 ? "product" : "products"} में picture लग गई।`);
      if (s > 0) parts.push(f > 0
        ? (en ? `${s} could not be matched — add ${s === 1 ? "that photo" : "those photos"} yourself.` : `${s} के लिए सही picture नहीं मिली — ${s === 1 ? "उसकी" : "उनकी"} photo खुद जोड़ें।`)
        : (en ? `No clear matching picture was found for ${s} ${s === 1 ? "product" : "products"}. Add the photo yourself (tap Edit), or use “Find a picture” inside the product.` : `${s} ${s === 1 ? "product" : "products"} के लिए सही picture नहीं मिली। Photo खुद जोड़ें (बदलें दबाएँ), या product के अंदर “Picture खोजें” दबाएँ।`));
      if (wait > 0) parts.push(en ? `${wait} more ${wait === 1 ? "is" : "are"} waiting — tap the button again.` : `${wait} और बाक़ी ${wait === 1 ? "है" : "हैं"} — बटन फिर दबाएँ।`);
      // Running out of time or a service having a bad moment is not "no match": those products are tried again at the next tap.
      if (ff > 0) parts.push(en ? `${ff} ${ff === 1 ? "product" : "products"} could not be done this time. Please try again in a little while.` : `${ff} ${ff === 1 ? "product इस बार नहीं हो पाया" : "products इस बार नहीं हो पाए"}। थोड़ी देर बाद फिर try करें।`);
      if (!parts.length) parts.push(en ? "Every product already has a picture." : "हर product में पहले से picture है।");
      // Green with a tick only when something was done (or nothing was needed); amber when the tap added no picture.
      setFill({ busy: false, msg: parts.join(" "), tone: f === 0 && (s > 0 || l > 0) ? "amber" : "good" });
    } catch { setFill({ busy: false, msg: en ? "No internet — please try again." : "Internet नहीं है — दोबारा try करें।", tone: "bad" }); }
  }
  /** "Make my Shubhora seller card" asks first (owner's call, 7 Oct 2026: a tap used to build it at once, which was
   *  wrong): the sheet says what will happen, and only "Yes, make it" runs it. */
  const [askShubhora, setAskShubhora] = useState(false);
  async function promoteShubhora() {
    setAskShubhora(false);
    setBusy(true); setShubErr("");
    try {
      for (const d of SHUBHORA) {
        const r = await api<{ error?: string }>("/api/poster/products", { method: "POST", json: { ...d, benefits: d.benefits.split("\n") } });
        if (!r.ok) { setShubErr(r.data?.error || t.saveFail); setBusy(false); return; }   // shown under the "Make my Shubhora seller card" button; the button works again
      }
      // …then the ready-made Shubhora seller card (banner, logo, plans, demo videos, business plan) in the editor — as a
      // card of its own when the owner already has a real card of their business, which stays exactly as it is.
      const cards = await fetchMyCardsStrict().catch(() => []);
      const own = cards.find((c) => c.active !== false && !isThinCard(c));
      router.push(own || !cards[0] ? "/poster/d/editor?id=new&template=vcard-reseller" : `/poster/d/editor?id=${cards[0].id}&template=vcard-reseller`);
    } catch { setShubErr(t.saveFail); setBusy(false); }
  }
  async function remove(p: Product) {
    if (!(await confirmSheet({ title: C(`Delete "${p.name}"?`, `"${p.name}" हटा दें?`), body: C("It goes from your product list. It cannot be brought back.", "यह आपकी product list से हट जाएगा। वापस नहीं आएगा।"), ok: C("Delete", "हटाएँ"), danger: true, hi: !en }))) return;
    setRowErr(null);
    try {
      const r = await api<{ error?: string }>(`/api/poster/products?id=${p.id}`, { method: "DELETE" });
      if (!r.ok) { setRowErr({ id: p.id, msg: r.data?.error || t.error }); load(); return; }   // a refused delete says so under this product's row (it used to look like nothing happened); the list still refreshes (a stale row, e.g. already deleted elsewhere, goes away)
    } catch { setRowErr({ id: p.id, msg: t.error }); load(); return; }
    load();
    void liveSync(null, p);   // deleted → off the website (it is no longer in the list, so it goes along marked as gone)
  }

  if (list === null) return err ? (
    <div className="py-20 grid place-items-center gap-3 text-center">
      <p className="font-semibold">{err}</p>
      <button type="button" onClick={() => load()} className="inline-flex items-center gap-2 rounded-xl grad-brand px-5 py-3 text-base font-semibold text-white">
        <RefreshCw className="h-5 w-5" /> {en ? "Try again" : "फिर कोशिश करें"}
      </button>
    </div>
  ) : <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const inp = "w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand";
  /** Pictures are being added to the list, or a paid picture is on its way for the open form: nothing that opens or closes a product works
   *  meanwhile (a form saved while the pictures land would send "no photo" and wipe them; Cancel on a paid search would lose the credit's picture). */
  const locked = fill.busy;
  const working = busy || studio.busy;
  /** The header arrow. An open product form or "add many" box has its own Cancel / Close, so the arrow closes that first (the way Cancel does,
   *  and not while a photo or a paid picture is on its way); otherwise Back = the screen the owner was just on (lib/nav-back). Opened fresh:
   *  the ?back= it came with (Card & Website → Edit), else the Create tab this list hangs off. */
  function goUp(parent: string) {
    if (draft) { if (!working) setDraft(null); return; }
    if (bulk) { setBulk(false); return; }
    goBack(router, backTo || parent);
  }
  const fillBtn = (
    <button type="button" onClick={() => void fillPhotos()} disabled={fill.busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
      {fill.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Images className="h-4 w-4" />} {fill.busy ? C("Finding pictures…", "Pictures ढूँढ रहे हैं…") : C("Add pictures to products without one", "बिना photo वाले products में picture लगाएँ")}
    </button>
  );
  return (
    <div className="space-y-4">
      {pay && <UnlockDialog onClose={() => setPay(false)} />}
      {!setupMode && hasLive && <LiveWindow card={live} k="products-live" focus={liveFocus} hi={!en} />}
      {setupMode && <ProfileSteps current="products" category={category} screen="products" onBack={() => goUp("/poster/onboard?step=about")} />}
      {setupMode ? (
        /* The set-up step, plain (owner's call, 7 Oct 2026: "step 10 of 11 page bada confusing hai"): the bar above counts
           the step and holds Back; here the title, one line on what to do, one big Add button, the way on at the bottom. */
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{C(copy.title, copy.titleHi)}<Help k="product" className="translate-y-0" /></h1>
            <p className="mt-1 text-sm text-muted">{C(`Add what you sell or do, with a photo and price. Or skip and add ${copy.short.toLowerCase()} later.`, `जो बेचते या करते हैं वो जोड़ें, photo और दाम के साथ। या अभी छोड़ें, ${copy.shortHi} बाद में जोड़ें।`)}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button type="button" data-embed-hide onClick={() => goUp("/poster")} className="text-muted" aria-label={C("Back", "पीछे")}><ChevronLeft className="h-5 w-5" /></button>
          <h1 data-embed-hide className="flex-1 text-xl font-bold tracking-tight">{C(copy.title, copy.titleHi)}</h1>
          {!draft && <button type="button" disabled={locked} onClick={() => { setForBrand(false); newDraft(); }} className="ml-auto inline-flex items-center gap-1 rounded-full grad-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"><Plus className="h-4 w-4" /> {C(copy.add, copy.addHi)}</button>}
        </div>
      )}
      {/* Inside the website editor the list comes first: the tip and the "write again" note are not drawn there. */}
      {!setupMode && <div data-embed-hide><Guide hi={copy.guideHi} en={copy.guide} /></div>}
      {!setupMode && !draft && !bulk && list && list.length > 0 && (
        <button type="button" disabled={locked} onClick={() => { setBulkMsg(""); setBulk(true); }} className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand/50 bg-brand-soft/40 py-2.5 text-sm font-semibold text-brand-ink disabled:opacity-60"><ClipboardList className="h-4 w-4" /> {C("Add many products at once", "बहुत से products एक साथ जोड़ें")}</button>
      )}
      {bulkMsg && !bulk && <p className="rounded-xl border border-good/40 bg-good/10 px-3 py-2 text-sm font-semibold text-good">✓ {bulkMsg}</p>}
      {!setupMode && bulk && !draft && <BulkAdd en={en} trade={tradeLabel} city={cityName} onClose={() => setBulk(false)} onAdded={async (n, withPicture) => {
        setBulk(false);
        // Pictures are looked up for each product while it is added; the ones nothing fitted for are said here, and the button below fills them later.
        const noPic = withPicture === undefined ? 0 : Math.max(0, n - withPicture);
        setBulkMsg(n > 0
          ? (en ? `${n} ${n === 1 ? "product" : "products"} added.${noPic ? ` ${noPic} ${noPic > 1 ? "have" : "has"} no picture yet — tap “Add pictures to products without one” to add ${noPic > 1 ? "them" : "it"} free.` : ""}` : `${n} ${n === 1 ? "product जुड़ गया" : "products जुड़ गए"}।${noPic ? ` ${noPic} में अभी picture नहीं है — free में लगाने के लिए “बिना photo वाले products में picture लगाएँ” दबाएँ।` : ""}`)
          : (en ? "These were already on your list." : "ये पहले से आपकी लिस्ट में हैं।"));
        await load(); void liveSync();
      }} />}
      {err && !draft && <p className="text-sm text-danger">{err}</p>}
      {/* The truth about the live website (audit, 7 Oct 2026): the AI laid the products out at build time, so a product
          added here reaches the website through Write again — said here, with the button, instead of silently not. */}
      {!setupMode && hasLive && list.length > 0 && !draft && (
        <div data-embed-hide className="flex flex-wrap items-center gap-2 rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-xs">
          <span className="min-w-0 flex-1">{C("Changes here show on your card, website and posters at once. Want the website's words written again around your products? That is optional.", "यहाँ के बदलाव card, website और poster पर तुरंत आ जाते हैं। Website के शब्द products के हिसाब से दोबारा लिखवाने हों तो — ये ज़रूरी नहीं।")}</span>
          <Link href="/poster/card/build?improve=1&ask=1" className="shrink-0 rounded-lg grad-brand px-2.5 py-1.5 font-semibold text-white">{C("Write website again", "Website दोबारा लिखवाएँ")}</Link>
        </div>
      )}
      {setupMode && !draft && (
        <button type="button" disabled={locked} onClick={() => { setForBrand(false); newDraft(); }} className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/50 bg-brand-soft/40 py-4 text-base font-semibold text-brand-ink disabled:opacity-60">
          <Plus className="h-5 w-5" /> {C(copy.add, copy.addHi)}
        </button>
      )}
      {/* What a website of THIS trade must say — the step's checklist, from the trade data (a school: classes, board,
          campus, admission; a sweet shop: freshness, bulk orders). Folded away: help for the few who want it. */}
      {setupMode && needs && !draft && (
        <details className="rounded-xl border border-border bg-surface2/60 px-3 py-2">
          <summary className="cursor-pointer text-sm font-semibold">{C(`What should I add?`, `क्या-क्या जोड़ूँ?`)}</summary>
          <ul className="mt-1.5 space-y-1 text-xs text-muted">
            {needs.items.map((x) => <li key={x} className="flex gap-1.5"><span className="text-brand">•</span><span>{x}</span></li>)}
          </ul>
        </details>
      )}
      {/* Products with no photo: one free tap finds a clean picture that matches each name (up to 15 a tap). Shown beside the list, not while
          a form is open (the note under the form says the same then). */}
      {!draft && !bulk && fillable.length > 0 && !noPicProduct && (
        <div className="space-y-1.5 rounded-xl border border-brand/50 bg-brand-soft/40 p-3">
          <p className="text-xs text-muted">{en ? `${fillable.length} ${fillable.length === 1 ? "product has" : "products have"} no photo. Adding pictures is free.` : `${fillable.length} ${fillable.length === 1 ? "product" : "products"} में photo नहीं है। Picture लगाना free है।`}</p>
          {fillBtn}
        </div>
      )}
      {draft && (
        <div ref={formTop} className="scroll-mt-24 rounded-xl border border-brand bg-brand-soft/40 p-3 space-y-3">
          <p className="text-base font-bold">{draft.id ? C("Edit product", "Product बदलें") : C(copy.add, copy.addHi)}</p>
          <div className="flex items-center gap-3">
            <span className="h-20 w-20 rounded-xl bg-surface border border-border grid place-items-center overflow-hidden shrink-0">
              {draft.photo_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={draft.photo_url} alt="" className="h-full w-full object-contain" /> : busy ? <LoaderCircle className="h-5 w-5 animate-spin text-muted" /> : <Camera className="h-6 w-6 text-muted" />}
            </span>
            <div className="flex-1 space-y-1.5">
              <span className="text-sm font-semibold block">{C("Photo", "फ़ोटो")}<Help k="productPhoto" /></span>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium cursor-pointer">
                  <Camera className="h-3.5 w-3.5" /> {en ? "Take photo" : "photo खींचें"}
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                </label>
                <label className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium cursor-pointer">
                  <Images className="h-3.5 w-3.5" /> {en ? "Choose from phone" : "फ़ोन से चुनें"}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                </label>
                <button type="button" onClick={() => void findMatch("stock")} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-brand px-2.5 py-1.5 text-xs font-semibold text-brand-ink disabled:opacity-60"><Search className="h-3.5 w-3.5" /> {en ? "Find a picture · 1 credit" : "Picture खोजें · 1 credit"}</button>
                <button type="button" onClick={() => void findMatch("ai")} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-brand px-2.5 py-1.5 text-xs font-semibold text-brand-ink disabled:opacity-60"><Sparkles className="h-3.5 w-3.5" /> {en ? "Make by AI · 1 credit" : "AI से बनाएँ · 1 credit"}</button>
              </div>
              <p className="text-[11px] text-muted"><b className="font-semibold text-ink">{en ? "Size: 1000 × 1000 px (square)." : "Size: 1000 × 1000 px (चौकोर)।"}</b> {en ? "Any photo works. Keep the product in the middle." : "कोई भी photo चलेगी। Product बीच में रखें।"}</p>
              {photoErr && <p className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{photoErr}</p>}
              {draft.photo_url && (
                <div className="space-y-1">
                  <button type="button" onClick={studioPhoto} disabled={studio.busy || busy} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand bg-brand-soft px-2.5 py-2 text-xs font-semibold text-brand-ink disabled:opacity-60">
                    {studio.busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {studio.busy ? (en ? "Making it professional… about 30 seconds" : "Professional बन रही है… लगभग 30 सेकंड") : (en ? "Make this photo perfect with AI · 1 credit" : "AI से इस photo को perfect बनाएँ · 1 credit")}
                  </button>
                  {studio.note === "ok" && <p className="text-[11px] font-semibold text-good">✨ {en ? "Studio photo ready — same product, clean background." : "Studio photo तैयार — वही product, साफ़ background।"} {studio.orig && <button type="button" onClick={useOriginalPhoto} className="underline text-muted">{en ? "Use my original" : "मेरी original रखें"}</button>}</p>}
                  {studio.note && studio.note !== "ok" && <p className="text-[11px] font-semibold text-danger">{studio.note}</p>}
                  {!studio.note && !studio.busy && <p className="text-[11px] text-muted">{en ? "Your original is kept." : "आपकी original photo भी रहेगी।"}</p>}
                </div>
              )}
            </div>
          </div>
          <label className="block space-y-1">
            <span className="block text-xs font-semibold">{C("Name", "नाम")} <span className="text-danger">*</span></span>
            <input id="product-name" className={inp} placeholder={C(copy.name, copy.nameHi)} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          {/* Two prices: the offer price (what the customer pays) and, if there is a discount, the MRP. */}
          {/* An honour, a medal, a katha or a news story has no price (copy.price empty, 20 Dec 2026): no price box. */}
          {!!copy.price && <div className={`grid gap-2 ${copy.mrp ? "grid-cols-2" : "grid-cols-1"}`}>
            <label className="block space-y-1">
              <span className="block text-xs font-semibold">{C(copy.price, copy.priceHi)}<Help k="price" /></span>
              <input id="product-price" className={inp} inputMode="decimal" placeholder={C(copy.priceEg, copy.priceEgHi)} value={draft.price} onChange={(e) => { setPriceErr(""); setDraft({ ...draft, price: e.target.value }); }} />
            </label>
            {copy.mrp && (
              <label className="block space-y-1">
                <span className="block text-xs font-semibold">MRP ₹ <span className="font-normal text-muted">(optional)</span></span>
                <input className={inp} inputMode="decimal" placeholder={en ? "e.g. 1,100" : "जैसे 1,100"} value={draft.mrp ?? ""} onChange={(e) => { setPriceErr(""); setDraft({ ...draft, mrp: e.target.value }); }} />
              </label>
            )}
          </div>}
          {priceErr && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{priceErr}</p>}
          {mrpShown(draft.price, draft.mrp) && (() => {
            const off = Math.round(((amount(draft.mrp) - amount(draft.price)) / amount(draft.mrp)) * 100);
            return (
              <p className="text-xs text-muted">
                {en ? "On your card:" : "Card पर:"} <b className="text-ink">{rs(draft.price)}</b> <s>{rs(draft.mrp ?? "")}</s>
                {off > 0 && <span className="ml-1.5 rounded bg-good/10 px-1 py-0.5 text-[11px] font-semibold text-good">{off}% OFF</span>}
              </p>
            );
          })()}
          {!!draft.mrp?.trim() && !!draft.price.trim() && !mrpShown(draft.price, draft.mrp) && (
            <p className="text-xs text-muted">{en ? "The MRP shows on the card only when it is more than the offer price." : "MRP card पर तभी दिखेगा जब वह ऑफ़र दाम से ज़्यादा हो।"}</p>
          )}
          {copy.brand && <input className={inp} placeholder={en ? "Brand (optional) — only if you sell a company's product" : "Brand (optional) — सिर्फ़ किसी कंपनी का product बेचते हों तो"} value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} />}

          <details open className="rounded-lg border border-border bg-surface/70">
            <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold">{en ? "More details (optional)" : "और जानकारी (optional)"}</summary>
            <div className="space-y-3 border-t border-border p-3">
              {draft.photos.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted">{en ? <>Photos of this product ({draft.photos.length}/6). Your website and card show the first one. The others are used when you make a <b>Product video</b> (Create → Video): choose what each photo shows so the AI picks the right one for each scene. Best of all: one photo of the product <b>being used</b>.</> : <>इस product की photos ({draft.photos.length}/6)। आपकी website और card पर पहली photo दिखती है। बाक़ी तब काम आती हैं जब आप <b>Product video</b> बनाते हैं (Create → Video): हर photo के लिए चुनिए कि वह क्या दिखाती है, ताकि AI हर scene के लिए सही photo ले। सबसे अच्छी: product <b>इस्तेमाल होते हुए</b> की एक photo।</>}</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {draft.photos.map((ph, i) => (
                      <div key={ph.url} className="w-24 shrink-0 space-y-1">
                        <div className="relative h-24 w-24 overflow-hidden rounded-lg border border-border bg-surface">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={ph.url} alt="" className="h-full w-full object-contain" />
                          {!ph.generated_crop && <button type="button" onClick={() => { const photos = draft.photos.filter((_, k) => k !== i); setDraft({ ...draft, photos, photo_url: photos[0]?.url ?? null }); }} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" aria-label="Remove photo"><Trash2 className="h-3 w-3" /></button>}
                        </div>
                        <span className="block text-[10px] font-semibold text-muted">{en ? "This photo shows:" : "ये photo क्या दिखाती है:"}</span>
                        <select value={ph.view} disabled={!!ph.generated_crop} onChange={(e) => setDraft({ ...draft, photos: draft.photos.map((x, k) => (k === i ? { ...x, view: e.target.value as PhotoView } : x)) })} className="w-full rounded-md border border-border bg-surface px-1 py-1 text-[11px]">
                          {PHOTO_VIEWS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <button type="button" disabled={busy || (!draft.name && !draft.photo_url)} onClick={fillWithAi}
                className="w-full rounded-lg border border-brand bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink disabled:opacity-50">✨ {en ? "Fill benefits/offer with AI (from the photo)" : "AI से खूबियाँ/ऑफ़र भरो (photo देखकर)"}</button>
              {/* Why it did nothing / why it failed, right under the button (E1, E3). */}
              {aiErr && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{aiErr}</p>}
              {!aiErr && !busy && !draft.name && !draft.photo_url && <p className="text-[11px] text-muted">{en ? "Write the name or add a photo first — the AI reads them." : "पहले नाम लिखें या photo जोड़ें — AI उन्हें पढ़ता है।"}</p>}
              <label className="block space-y-1">
                <span className="block text-xs font-semibold">{C("Benefits / offer lines", "खूबियाँ / ऑफ़र की लाइनें")}</span>
                <textarea className={`${inp} w-full leading-relaxed`} rows={4} placeholder={C(copy.lines, copy.linesHi)} value={benText} onChange={(e) => { setBenText(e.target.value); setDraft({ ...draft, benefits: joinBenefits(e.target.value, specRows) }); }} />
                <span className="block text-[11px] text-muted">{C("A line written like “Size: 20 litre” becomes a detail.", "“Size: 20 litre” जैसी लाइन detail बन जाती है।")}</span>
              </label>
              {/* Details: size, material, finish, warranty… — a small table on the product's page of the website (the site calls it "Details"). */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold">{C("Details", "Details")} <span className="font-normal text-muted">({C("optional · size, material, finish…", "optional · size, material, finish…")})</span></span>
                {specRows.map((r, k) => (
                  <div key={k} className="flex items-center gap-1.5">
                    <input className={`${inp} min-w-0 flex-1`} placeholder={C("e.g. Size", "जैसे Size")} value={r.label} maxLength={DETAIL_LABEL} onChange={(e) => { const rows = specRows.map((x, n) => (n === k ? { ...x, label: e.target.value } : x)); setSpecRows(rows); setDraft({ ...draft, benefits: joinBenefits(benText, rows) }); }} />
                    <input className={`${inp} min-w-0 flex-[1.4]`} placeholder={C("e.g. 20 litre", "जैसे 20 litre")} value={r.value} maxLength={detailRoom(r.label.trim())} onChange={(e) => { const rows = specRows.map((x, n) => (n === k ? { ...x, value: e.target.value } : x)); setSpecRows(rows); setDraft({ ...draft, benefits: joinBenefits(benText, rows) }); }} />
                    <button type="button" aria-label={C("Remove", "हटाएँ")} onClick={() => { const rows = specRows.filter((_, n) => n !== k); setSpecRows(rows); setDraft({ ...draft, benefits: joinBenefits(benText, rows) }); }} className="p-2 text-muted"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                {specRows.length < 6 && <button type="button" onClick={() => setSpecRows([...specRows, { label: "", value: "" }])} className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-3 py-2 text-xs font-semibold"><Plus className="h-3.5 w-3.5" /> {C("Add a detail", "Detail जोड़ें")}</button>}
              </div>
              <input className={inp} placeholder={t.offerLabel} value={draft.offer} onChange={(e) => setDraft({ ...draft, offer: e.target.value })} />
              {/* The button's own words and the colours / sizes: here with everything else about the product (shown once the list has the columns). */}
              {hasExtras && <>
                <input className={inp} maxLength={24} placeholder={en ? "Button words (optional) e.g. Book a demo" : "बटन के शब्द (ज़रूरी नहीं) जैसे: Demo book करें"} value={draft.cta_label ?? ""} onChange={(e) => setDraft({ ...draft, cta_label: e.target.value })} />
                <input className={inp} placeholder={en ? "Colours / sizes (optional), with commas: Red, Blue, XL" : "रंग / size (ज़रूरी नहीं), comma से: लाल, नीला, XL"} value={draft.variantText ?? ""} onChange={(e) => setDraft({ ...draft, variantText: e.target.value })} />
              </>}
              <input className={inp} list="product-cats" placeholder={en ? `Category (optional) e.g. ${categoryExampleFor(category).split(", ").slice(0, 3).join(", ")}` : `Category (optional) जैसे ${categoryExampleFor(category).split(", ").slice(0, 3).join(", ")}`} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
              <datalist id="product-cats">{[...new Set([...(list ?? []).map((p) => p.category), ...categoryExampleFor(category).split(", ")].filter(Boolean))].map((c) => <option key={c} value={c} />)}</datalist>
              {brandAdmin && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={forBrand} onChange={(e) => setForBrand(e.target.checked)} /> {en ? "For the whole team (company product)" : "पूरी team / सभी members के लिए (company product)"}</label>}
            </div>
          </details>

          {err && <p className="text-sm text-danger">{err}</p>}
          {!draft.name.trim() && !working && <p className="text-xs text-muted">{C("Write the name to save.", "Save करने के लिए नाम लिखें।")}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setDraft(null)} disabled={working} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{C("Cancel", "रहने दें")}</button>
            {!draft.id && <button type="button" onClick={() => void save(true)} disabled={busy || studio.busy || !draft.name.trim()} className="rounded-xl border border-brand px-3 py-2.5 text-sm font-semibold text-brand-ink disabled:opacity-60">{C("Save & add another", "Save करें और एक और जोड़ें")}</button>}
            <button type="button" data-embed-hide onClick={() => void save()} disabled={busy || studio.busy || !draft.name.trim()} className="flex-1 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{t.save}</button>
          </div>
        </div>
      )}
      {/* Just saved without a picture: the same one-tap fix, right here (a picture can also be found for 1 credit — never spent without a tap). */}
      {noPicProduct && !bulk && !draft && (
        <div className="space-y-2 rounded-xl border border-amber/40 bg-amber/10 p-3">
          <p className="text-xs">{en ? `“${noPicProduct.name}” has no picture yet. You can find one for 1 credit (tap Edit on it, then “Find a picture”), or add pictures free to all products without one:` : `“${noPicProduct.name}” में अभी picture नहीं है। 1 credit में खोज सकते हैं (उस पर बदलें दबाएँ, फिर “Picture खोजें”), या बिना picture वाले सभी products में free picture लगाएँ:`}</p>
          {fillBtn}
        </div>
      )}
      {(fill.busy || fill.msg) && !bulk && (
        <p role="status" className={`rounded-xl border px-3 py-2 text-sm font-semibold ${fill.busy ? "border-border bg-surface2 text-muted" : fill.tone === "bad" ? "border-danger/40 bg-danger/10 text-danger" : fill.tone === "amber" ? "border-amber/40 bg-amber/10 text-ink" : "border-good/40 bg-good/10 text-good"}`}>
          {fill.busy ? C("Finding a clean, matching picture for each product… this can take up to 2 minutes. Please keep this page open.", "हर product के लिए साफ़ और मिलती-जुलती picture ढूँढ रहे हैं… दो मिनट तक लग सकता है। यह page खुला रखें।") : `${fill.tone === "good" ? "✓ " : ""}${fill.msg}`}
        </p>
      )}
      {/* A seller who later adds their own range ends up with both on one card. One tap keeps the plans off it. */}
      {mixedWithShubhora && (
        <div className="rounded-xl border border-amber/50 bg-amber/10 p-3">
          <p className="text-sm font-semibold">{en ? "Shubhora's plans are on your card next to your own products." : "आपके अपने products के साथ Shubhora के plan भी card पर हैं।"}</p>
          <p className="mt-0.5 text-xs text-muted">{en ? "Selling Shubhora too? Leave them. Otherwise hide them — they stay here for later." : "Shubhora भी बेचते हैं? रहने दें। वरना छिपा दें — यहीं रखे रहेंगे।"}</p>
          <button type="button" onClick={hideShubhora} className="mt-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-semibold">{en ? "Hide the Shubhora plans" : "Shubhora के plan छिपाएँ"}</button>
          {shubErr && <p role="alert" className="mt-2 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{shubErr}</p>}
        </div>
      )}
      {offCount > 0 && (
        <p className="rounded-xl bg-surface2 px-3 py-2 text-xs text-muted">{en
          ? `${offCount} product${offCount > 1 ? "s" : ""} hidden — they stay here but do not go on your card, website or posters.`
          : `${offCount} product ${offCount === 1 ? "छिपा है" : "छिपे हैं"} — यहाँ ${offCount === 1 ? "रहेगा" : "रहेंगे"}, पर card, website और poster पर नहीं ${offCount === 1 ? "जाएगा" : "जाएँगे"}।`}</p>
      )}
      <div className="space-y-2">
        {list.length === 0 && !draft && !setupMode && (
          <div className="rounded-3xl border-2 border-dashed border-brand/40 bg-brand-soft/30 p-5 text-center">
            <Package className="mx-auto h-8 w-8 text-brand" />
            <p className="mt-2 text-base font-bold">{C("No products yet", "अभी कोई product नहीं")}</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{C("Photo, name and price. Shows on your card, website and posters.", "Photo, नाम और दाम। Card, website और poster पर दिखेगा।")}</p>
            <button type="button" disabled={locked} onClick={() => setBulk(true)} className="mt-3 mr-2 inline-flex items-center gap-2 rounded-xl border-2 border-brand px-4 py-3 text-sm font-semibold text-brand-ink disabled:opacity-60"><ClipboardList className="h-4 w-4" /> {C("Add many at once", "बहुत से एक साथ")}</button>
            <button type="button" disabled={locked} onClick={() => { setForBrand(false); newDraft(); }} className="mt-3 inline-flex items-center gap-2 rounded-xl grad-brand px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"><Plus className="h-4 w-4" /> {C(copy.add, copy.addHi)}</button>
          </div>
        )}
        {list.map((p) => (
          <div key={p.id}>
          <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border p-3 shadow-sm sm:flex-nowrap ${p.active === false ? "border-border bg-surface2 opacity-70" : "border-border bg-surface"}`}>
            <div className="h-14 w-14 rounded-xl bg-surface2 overflow-hidden grid place-items-center shrink-0">{p.photo_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.photo_url} alt="" className="h-full w-full object-contain" /> : "📦"}</div>
            {/* On a phone the name and price take the first line and the buttons go under them: beside four buttons the name had no room at all
                and the row showed no name (found on the live walk, 19 Nov 2026). */}
            <div className="min-w-0 flex-1 basis-[calc(100%-4.5rem)] sm:basis-0">
              <p className="text-sm font-semibold truncate">{p.name}</p>
              {/* ₹ only before a number ("₹On request" / "₹FREE" read wrong); no internal counts like "0 lines". */}
              <p className="text-xs text-muted truncate">{p.price ? <b className="text-ink">{rs(p.price)}</b> : null}{mrpShown(p.price, p.mrp) ? <> <s>{rs(p.mrp ?? "")}</s></> : null}{p.price && (p.brand || p.category) ? " · " : ""}{[p.brand, p.category].filter(Boolean).join(" · ")}</p>
            </div>
            {!setupMode && <button type="button" disabled={locked} onClick={() => setChecking(p)} className={`rounded-full border px-2 py-1 text-[11px] font-semibold disabled:opacity-60 ${p.facts_confirmed_at ? "border-good/40 bg-good/10 text-good" : "border-lead/50 bg-lead/10 text-lead"}`}>{p.facts_confirmed_at ? "✓ Product check" : "Product check"}</button>}
            <button type="button" disabled={locked || working} onClick={() => { setForBrand(!!brandAdmin && p.brand_id === brandAdmin); setDraft({ id: p.id, name: p.name, photo_url: p.photo_url, benefits: (p.benefits ?? []).join("\n"), offer: p.offer ?? "", category: p.category ?? "", price: p.price ?? "", mrp: p.mrp ?? "", brand: p.brand ?? "", photos: p.photos?.length ? p.photos : p.photo_url ? [{ url: p.photo_url, view: "front", role: "identity" }] : [], ...(p.cta_label !== undefined ? { cta_label: p.cta_label ?? "", variantText: (Array.isArray(p.variants) ? p.variants : []).join(", ") } : {}) }); }} className="p-2 text-muted text-xs disabled:opacity-50">{C("Edit", "बदलें")}</button>
            {/* One tap decides whether this product is on the card at all — the Shubhora plans and an old
                range do not have to be deleted to be kept off it. */}
            <button type="button" onClick={() => toggle(p)} title={p.active === false ? (en ? "Show on my card" : "Card पर दिखाओ") : (en ? "Hide from my card" : "Card से हटाओ")}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${p.active === false ? "border-border text-muted" : "border-good/40 bg-good/10 text-good"}`}>
              {p.active === false ? (en ? "Hidden" : "छिपा है") : (en ? "On card" : "Card पर")}
            </button>
            <button type="button" onClick={() => remove(p)} aria-label={C("Delete", "हटाएँ")} className="p-2 text-muted"><Trash2 className="h-4 w-4" /></button>
          </div>
          {rowErr?.id === p.id && <p role="alert" className="mt-1 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{rowErr.msg}</p>}
          </div>
        ))}
        {!draft && !bulk && extra.length > 0 && (
          <section className="space-y-2 pt-3">
            <div>
              <h2 className="text-base font-bold">{C("On your website, not in this list", "Website पर हैं, इस list में नहीं")} <span className="font-semibold text-muted">({extra.length})</span></h2>
              <p className="mt-0.5 text-xs text-muted">{C("They came with the design or were written on the page. Add one to your list to change its price or photo. Remove what you do not sell.", "ये design के साथ आए हैं या page पर लिखे गए थे। दाम या photo बदलनी हो तो अपनी list में जोड़ें। जो आप नहीं बेचते, उसे हटा दें।")}</p>
            </div>
            {(allExtra || extra.length <= 7 ? extra : extra.slice(0, 6)).map((it) => {
              const pic = it.images?.[0] ?? it.imageUrl;
              return (
                <div key={it.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-dashed border-border bg-surface p-3 sm:flex-nowrap">
                  <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {pic ? <img src={pic} alt="" loading="lazy" className="h-full w-full object-contain" /> : "📦"}
                  </div>
                  <div className="min-w-0 flex-1 basis-[calc(100%-4.5rem)] sm:basis-0">
                    <p className="truncate text-sm font-semibold">{it.name}</p>
                    <p className="truncate text-xs text-muted">{it.price ? <b className="text-ink">{rs(it.price)}</b> : C("No price", "दाम नहीं लिखा")}</p>
                  </div>
                  <button type="button" disabled={locked || working || !!siteBusy} onClick={() => intoList(it)} className="inline-flex items-center gap-1 rounded-full border border-brand px-3 py-1.5 text-xs font-semibold text-brand-ink disabled:opacity-60"><Plus className="h-3.5 w-3.5" /> {C("Add to my list", "मेरी list में जोड़ें")}</button>
                  <button type="button" disabled={locked || !!siteBusy} onClick={() => void offSite([it])} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-muted disabled:opacity-60">{siteBusy === it.name ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} {C("Remove", "हटाएँ")}</button>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {extra.length > 7 && <button type="button" onClick={() => setAllExtra((x) => !x)} className="py-1.5 text-sm font-semibold text-brand-ink">{allExtra ? C("Show fewer", "कम दिखाएँ") : C(`Show all ${extra.length}`, `सभी ${extra.length} दिखाएँ`)}</button>}
              {extra.length > 1 && <button type="button" disabled={locked || !!siteBusy} onClick={() => void offSite(extra)} className="inline-flex items-center gap-1 py-1.5 text-sm font-semibold text-danger disabled:opacity-60">{siteBusy === "*" && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />} {C(`Remove all ${extra.length} from the website`, `सभी ${extra.length} website से हटाएँ`)}</button>}
            </div>
            {siteErr && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{siteErr}</p>}
          </section>
        )}
        {/* Setup journey: the person just chose "my own business" — selling Shubhora is not offered here. */}
        {!draft && !hasShubhora && !setupMode && (
          <details className="rounded-xl border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">{en ? "No products of your own? Sell the V-Card itself." : "Apna koi product nahi? V-Card hi sell karo."}</summary>
            <p className="mt-0.5 text-xs text-muted">{en ? "Adds the Shubhora plans (Website Standard, Website Premium, Growth Plan) as your products for posters, and opens the ready-made Shubhora seller card — banner, logo, plans, demo videos and the business plan. Put your name and number on it and publish." : "Shubhora ke plan (Website Standard, Website Premium, Growth Plan) poster ke liye product ban jaayenge, aur Shubhora ka bana-banaya seller card khulega — banner, logo, plans, demo video, business plan. Apna naam-number daal ke publish kar do."}</p>
            <button type="button" onClick={() => setAskShubhora(true)} disabled={busy || locked} className="mt-2 inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {en ? "Make my Shubhora seller card" : "Shubhora seller card banao"}
            </button>
            {shubErr && <p role="alert" className="mt-2 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{shubErr}</p>}
          </details>
        )}
        {askShubhora && (
          <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={() => setAskShubhora(false)}>
            <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" className="w-full max-w-md space-y-3 rounded-2xl bg-surface p-4 shadow-float">
              <p className="text-lg font-bold">{en ? "Make a Shubhora seller card?" : "Shubhora seller card बनाएँ?"}</p>
              <ul className="space-y-1.5 text-sm">
                <li className="flex gap-2"><span className="text-brand">•</span><span>{en ? "Shubhora's plans (Website Standard, Website Premium, Growth Plan) are added to your products." : "Shubhora के plan (Website Standard, Website Premium, Growth Plan) आपके products में जुड़ेंगे।"}</span></li>
                <li className="flex gap-2"><span className="text-brand">•</span><span>{en ? "The ready-made Shubhora card opens in the editor — put your name and number on it and publish." : "बना-बनाया Shubhora card editor में खुलेगा — अपना नाम-number डालकर publish करें।"}</span></li>
                <li className="flex gap-2"><span className="text-brand">•</span><span>{en ? "Your own business card and website stay exactly as they are; this is a second card on its own link." : "आपका अपना business card और website वैसे ही रहेंगे; ये अपने अलग link पर दूसरा card है।"}</span></li>
              </ul>
              <div className="flex gap-2">
                <button type="button" onClick={() => setAskShubhora(false)} className="flex-1 rounded-xl border border-border px-4 py-3 text-sm font-semibold">{en ? "Cancel" : "रहने दें"}</button>
                <button type="button" onClick={promoteShubhora} className="flex-1 rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white">{en ? "Yes, make it" : "हाँ, बनाओ"}</button>
              </div>
            </div>
          </div>
        )}
        {list.length === 0 && !draft && setupMode && <p className="text-sm text-muted">{C(copy.empty, copy.emptyHi)}</p>}
      </div>
      {/* Setup journey (?setup=1): a product is not required to make the card — one clear way on, with or without. */}
      {setupMode && !draft && (
        <div className="app-bar-lift-2 sticky bottom-20 z-[31] rounded-2xl border border-border bg-surface p-3 shadow-float">
          <button type="button" onClick={continueToSite} disabled={going} className="w-full inline-flex items-center justify-center gap-2 rounded-xl grad-brand py-3.5 text-base font-semibold text-white disabled:opacity-60">
            {going ? <LoaderCircle className="h-5 w-5 animate-spin" /> : null}
            {/* /poster/card/build?make=1 on an account whose website is already live opens the finished screen, never a second build — so then it is not "make". */}
            {siteLive ? C("Done → my website", "हो गया → मेरी website") : list.length > 0 ? C("Next → make my card", "आगे → मेरा card बनाएँ") : C(`Skip for now → make my card`, `अभी छोड़ें → card बनाएँ`)}
          </button>
          {list.length === 0 && <p className="mt-1.5 text-center text-[11px] text-muted">{C(`Add ${copy.short.toLowerCase()} any time later.`, `${copy.shortHi} बाद में कभी भी जोड़ें।`)}</p>}
        </div>
      )}
      {!draft && !bulk && <FinishNext hi={!en} />}
      {checking && <ProductCheckSheet productId={checking.id} productName={checking.name} onClose={() => { setChecking(null); load(); }} />}
    </div>
  );
}
