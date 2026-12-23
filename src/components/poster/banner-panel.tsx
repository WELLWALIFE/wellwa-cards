"use client";
/* The Home banner panel (owner, 15 Dec 2026: "banner ko perfect banana hai… user sab khud kar paye, kisi se poochna na pade").
 * Everything about the banner in one place, step by step: design and height, the words and where they sit, the photo, the two
 * buttons, the sliding banners, the offer tag and the trust numbers. The settings are ONE object, card.site.banner
 * (lib/site-banner.ts); the words, photo and slides stay in site.hero and are edited through the slots the editor page hands in.
 * A control a design cannot draw is not shown (bannerCan) — a line says why and what to pick instead. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, HelpCircle, ListOrdered, LoaderCircle, RotateCcw, Smartphone, Trash2 } from "lucide-react";
import { BANNER_LIMITS, HEAD_LIMITS, bannerWarnings, cleanBanner, type BannerSide, type BannerPlace, type BannerBtn, type BannerBtnKind, type BannerCan, type HeadKind, type PageHead, type SiteBanner } from "@/lib/site-banner";

type Fact = { value: string; label: string };
export type BannerPanelProps = {
  hi: boolean;
  banner: SiteBanner | undefined;
  /** undefined = nothing stored (the design's own banner). */
  onChange: (b: SiteBanner | undefined) => void;
  can: BannerCan;
  /** "adv" = Premium made of sections, "whole" = a whole-page design, "basic" = the simple website. */
  kind: "adv" | "whole" | "basic";
  headline: string; sub: string; headlineHint: string; subHint: string;
  onWords: (w: { headline?: string; sub?: string }) => void;
  /** Sliding banners are on: the two lines above are the first banner's. */
  slideOn: boolean; slidesCount: number;
  /** The small line the website writes by itself ("Jeweller · Rewari"). */
  autoKicker: string;
  /** The two buttons the website draws with nothing stored. */
  autoBtns: { primary: string; secondary?: string };
  pages: { id: string; label: string }[];
  hasWa: boolean; hasPhone: boolean; hasMap: boolean;
  /** Opens the screen where the phone number, WhatsApp and address are kept. */
  onNumbers: () => void;
  /** The name of the full-photo banner design, as the design picker shows it. */
  fullName: string;
  designSlot?: ReactNode; photoSlot: ReactNode; slidesSlot: ReactNode; wordsSlot?: ReactNode; buttonsSlot?: ReactNode; offerSlot?: ReactNode;
  /** The owner's own trust numbers; undefined = worked out from the card. */
  stats: Fact[] | undefined; autoStats: Fact[]; onStats: (s: Fact[] | undefined) => void;
  phoneView: boolean; onPhoneView: (phone: boolean) => void;
  onPhonePhoto: (file: File | null) => void; phoneBusy: boolean; phoneNote?: ReactNode;
  unsaved: boolean;
  /** The row of pages on top (Home · About · …): the same panel edits every page's banner. */
  pageBar?: ReactNode;
  /** A step of the guide was opened: the editor moves the window to the banner. */
  onStep?: () => void;
  /** The sliding banners (2 or more): each may have its own place for its words. `onShowSlide` brings that banner up in the window. */
  slideSpots?: { name: string; side?: BannerSide; place?: BannerPlace }[];
  onSlideSpot?: (i: number, patch: { side?: BannerSide; place?: BannerPlace }) => void;
  onShowSlide?: (i: number) => void;
};

const GUIDE_KEY = "bn-guide-done";
const NO_KEEP: readonly string[] = [];
const BTN = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-semibold text-ink hover:bg-brand-soft/40 disabled:opacity-40";
const FIELD = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand";
const NOTE = "rounded-lg bg-brand-soft/40 px-3 py-2 text-[12px] leading-snug text-ink";
const WARN = "rounded-lg border border-[#f0c36d] bg-[#fff8e6] px-3 py-2 text-[12px] leading-snug text-[#6b4a00]";
const CAP = "flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink before:h-3.5 before:w-1 before:shrink-0 before:rounded-full before:bg-brand before:content-['']";
/** One setting with its choices: its own tinted box, so each is seen apart from the next (owner, 16 Dec 2026: "box thode highlighted dikhne chahiye"). */
const GROUP = "rounded-xl border border-border bg-surface2/70 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]";
const chip = (on: boolean) => `inline-flex items-center justify-center gap-1.5 rounded-lg border-[1.5px] px-2.5 py-2 text-[13px] font-semibold transition ${on ? "border-brand bg-brand text-white shadow-[0_6px_14px_-6px_rgba(47,91,245,0.7)]" : "border-border bg-surface text-ink shadow-[0_1px_2px_rgba(16,24,40,0.08)] hover:border-brand/60 hover:bg-brand-soft/40"}`;

/** The "?" beside a word: a tap shows two short lines of plain help right there. */
function Help({ label, children }: { label: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={on} aria-label={label} title={label} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOn(!on); }}
        className={`inline-grid h-6 w-6 shrink-0 place-items-center rounded-full align-middle ${on ? "bg-brand text-white" : "text-muted hover:bg-brand-soft hover:text-brand-ink"}`}><HelpCircle className="h-4 w-4" /></button>
      {on && <span role="note" className={`${NOTE} mt-1 block w-full basis-full font-normal normal-case tracking-normal`}>{children}</span>}
    </>
  );
}

/** A banner drawn small: where the words sit (three short bars) inside the picture. */
function Spot({ x, y }: { x: "left" | "center" | "right"; y: "top" | "middle" | "bottom" }) {
  const jx = x === "left" ? "items-start" : x === "right" ? "items-end" : "items-center";
  const jy = y === "top" ? "justify-start" : y === "bottom" ? "justify-end" : "justify-center";
  return (
    <span aria-hidden="true" className={`flex h-7 w-10 shrink-0 flex-col gap-[2px] rounded-[4px] border border-black/10 bg-[#e6e9f2] p-1 ${jx} ${jy}`}>
      <i className="block h-[3px] w-5 rounded-full bg-[#1f2937]" /><i className="block h-[2px] w-3.5 rounded-full bg-[#6b7280]" />
    </span>
  );
}

export function BannerPanel(p: BannerPanelProps) {
  const { hi, banner, onChange, can } = p;
  const T = (en: string, hin: string) => (hi ? hin : en);
  const b = banner ?? {};
  // One place every change goes through: a setting put back to "as the design" leaves the banner, and a banner with nothing set is none.
  const put = (patch: Partial<SiteBanner>) => {
    const n: SiteBanner = { ...b, ...patch };
    (Object.keys(n) as (keyof SiteBanner)[]).forEach((k) => { if (n[k] === undefined || n[k] === "") delete n[k]; });
    onChange(Object.keys(n).length ? n : undefined);
  };
  const reset = (keys: (keyof SiteBanner)[]) => put(Object.fromEntries(keys.map((k) => [k, undefined])) as Partial<SiteBanner>);
  const has = (keys: (keyof SiteBanner)[]) => keys.some((k) => b[k] !== undefined);
  /** "Put it back as before": this step's own settings off, nothing else touched. */
  const back = (keys: (keyof SiteBanner)[]) => has(keys)
    ? <button type="button" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted hover:text-ink hover:underline" onClick={() => reset(keys)}><RotateCcw className="h-3.5 w-3.5" />{T("Put this step back as before", "यह चरण पहले जैसा कर दें")}</button>
    : null;

  const steps = [
    { k: "design", name: T("Design & height", "Design और ऊँचाई"), sub: T("How the banner is built, and how tall", "Banner कैसा बने और कितना ऊँचा") },
    { k: "words", name: T("Words", "शब्द"), sub: T("The three lines, where they sit and how big", "तीन lines, कहाँ दिखें और कितनी बड़ी") },
    { k: "photo", name: T("Photo", "Photo"), sub: T("Change it, keep the right part, a phone photo", "बदलें, सही हिस्सा रखें, phone की photo") },
    { k: "buttons", name: T("Buttons", "बटन"), sub: T("Two buttons: what each does and says", "दो बटन: क्या करें और क्या लिखा हो") },
    { k: "slides", name: T("Sliding banners", "बदलते banner"), sub: T("2–3 banners that change by themselves", "2–3 banner जो अपने-आप बदलें") },
    { k: "offer", name: T("Offer tag & trust numbers", "Offer tag और भरोसे के आँकड़े"), sub: T("A small offer over the words; your own numbers", "शब्दों के ऊपर छोटा offer; आपके अपने आँकड़े") },
  ];
  // Whose words are being placed: all banners (-1), or one sliding banner.
  const spots = p.slideSpots && p.slideSpots.length >= 2 && p.onSlideSpot ? p.slideSpots : null;
  const [tgt0, setTgt] = useState(-1);
  const tgt = spots && tgt0 < spots.length ? tgt0 : -1;
  const one = tgt >= 0 && spots ? spots[tgt] : null;
  // No "as the design" / "same as all" button (owner, 16 Dec 2026: "unnecessary confusion"): the place in use is the one shown picked.
  // A pick equal to what it would be anyway is stored as nothing, so the page stays as it was and a banner keeps following "all".
  const allSide = b.side ?? can.home.side, allPlace = b.place ?? can.home.place;
  const sideNow = one ? one.side ?? allSide : allSide, placeNow = one ? one.place ?? allPlace : allPlace;
  const setSide = (k: BannerSide) => { if (one) { p.onSlideSpot!(tgt, { side: k === allSide ? undefined : k }); p.onShowSlide?.(tgt); } else put({ side: k === can.home.side ? undefined : k }); };
  const setPlace = (k: BannerPlace) => { if (one) { p.onSlideSpot!(tgt, { place: k === allPlace ? undefined : k }); p.onShowSlide?.(tgt); } else put({ place: k === can.home.place ? undefined : k }); };
  const SIDE_NAME = { left: T("Left", "बाएँ"), center: T("Centre", "बीच में"), right: T("Right", "दाएँ") };
  const PLACE_NAME = { top: T("Top", "ऊपर"), middle: T("Middle", "बीच"), bottom: T("Bottom", "नीचे") };
  const cant = (what: string, here = false) => <p className={NOTE}>{p.kind === "whole"
    ? T(`This design draws ${what} itself, so it cannot be changed here.`, `इस design में ${what} design खुद तय करता है, इसलिए यहाँ नहीं बदलता।`)
    : p.kind === "basic"
    ? T(`The simple website places ${what} itself. A Premium design lets you change it.`, `साधारण website ${what} खुद तय करती है। Premium design में यह बदला जा सकता है।`)
    : T(`This banner design places ${what} itself. Pick “${p.fullName}” ${here ? "above" : "in step 1"} to change it.`, `यह banner design ${what} खुद तय करता है। बदलने के लिए ${here ? "ऊपर" : "चरण 1 में"} “${p.fullName}” चुनें।`)}</p>;
  const warn = bannerWarnings({ headline: p.headline, sub: p.sub });

  /* ---------- buttons ---------- */
  const KIND: Record<Exclude<BannerBtnKind, "none">, [string, boolean, string]> = {
    whatsapp: ["WhatsApp", p.hasWa, T("Add your WhatsApp number first.", "पहले अपना WhatsApp नंबर जोड़ें।")],
    call: [T("Call", "Call"), p.hasPhone, T("Add your phone number first.", "पहले अपना phone नंबर जोड़ें।")],
    page: [T("Open a page", "कोई page खोले"), p.pages.length > 0, T("Your website has no other page yet.", "आपकी website पर अभी दूसरा page नहीं है।")],
    map: [T("Directions (map)", "रास्ता (map)"), p.hasMap, T("Add your address or Google Maps link first.", "पहले अपना पता या Google Maps link जोड़ें।")],
    link: [T("A link", "कोई link"), true, ""],
  };
  const btnBox = (key: "btn1" | "btn2", n: 1 | 2) => {
    const v: BannerBtn = b[key] ?? {};
    const auto = n === 1 ? p.autoBtns.primary : p.autoBtns.secondary;
    const setBtn = (patch: Partial<BannerBtn> | null) => {
      if (!patch) { put({ [key]: undefined }); return; }
      const n2: BannerBtn = { ...v, ...patch };
      (Object.keys(n2) as (keyof BannerBtn)[]).forEach((k) => { if (n2[k] === undefined || n2[k] === "") delete n2[k]; });
      if (n2.kind !== "page") delete n2.page;
      if (n2.kind !== "link") delete n2.url;
      put({ [key]: Object.keys(n2).length ? n2 : undefined });
    };
    const pick = (k: string) => {
      if (k === "") setBtn({ kind: undefined });
      else if (k === "none") put({ [key]: { kind: "none" } });
      else if (k === "page") setBtn({ kind: "page", page: v.page ?? p.pages[0]?.id });
      else setBtn({ kind: k as BannerBtnKind });
    };
    const off = v.kind === "none";
    const blocked = v.kind && v.kind !== "none" && !KIND[v.kind][1];
    const badLink = v.kind === "link" && !cleanBanner({ btn1: v });
    return (
      <div className="space-y-2 rounded-xl border border-border p-3">
        <p className="text-[13px] font-semibold text-ink">{n === 1 ? T("Button 1 — the filled one", "बटन 1 — भरा हुआ") : T("Button 2 — the plain one", "बटन 2 — सादा")}</p>
        <label className={`block ${GROUP}`}><span className={CAP}>{T("What it does", "यह क्या करे")}</span>
          <select className={FIELD} value={v.kind ?? ""} onChange={(e) => pick(e.target.value)}>
            <option value="">{T("Automatic", "अपने-आप")}{auto ? ` — ${auto}` : n === 2 ? T(" — none", " — कोई नहीं") : ""}</option>
            {(Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => <option key={k} value={k} disabled={!KIND[k][1]}>{KIND[k][0]}{KIND[k][1] ? "" : T(" — not ready", " — अभी नहीं")}</option>)}
            <option value="none">{T("No button here", "यहाँ बटन नहीं")}</option>
          </select>
        </label>
        {(Object.keys(KIND) as (keyof typeof KIND)[]).filter((k) => !KIND[k][1] && (k === "whatsapp" || k === "call" || k === "map")).length > 0 && n === 1 && (
          <p className="text-[11.5px] text-muted">{T("A greyed choice needs a number or an address first. ", "धुँधला विकल्प पहले नंबर या पता माँगता है। ")}<button type="button" className="font-semibold text-brand-ink hover:underline" onClick={p.onNumbers}>{T("Add them →", "यहाँ जोड़ें →")}</button></p>
        )}
        {blocked && <p className={WARN}>{KIND[v.kind as keyof typeof KIND][2]} {T("Until then the website keeps its own button.", "तब तक website अपना बटन दिखाती है।")}</p>}
        {v.kind === "page" && (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("Which page", "कौन-सा page")}</span>
            <select className={FIELD} value={v.page ?? ""} onChange={(e) => setBtn({ page: e.target.value })}>{p.pages.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
          </label>
        )}
        {v.kind === "link" && (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("The link", "Link")}</span>
            <input className={FIELD} inputMode="url" placeholder="https://" maxLength={BANNER_LIMITS.url} value={v.url ?? ""} onChange={(e) => put({ [key]: { ...v, url: e.target.value.trim() } })} />
            {badLink && <span className={`${WARN} mt-1 block`}>{T("Paste the full link, starting with https:// — until then the website keeps its own button.", "पूरा link डालें, https:// से शुरू — तब तक website अपना बटन दिखाती है।")}</span>}
          </label>
        )}
        {!off && !v.kind && !auto && <p className="text-[12px] text-muted">{T("The website draws no button here by itself. Choose above what this button should do.", "Website यहाँ खुद कोई बटन नहीं बनाती। ऊपर चुनें कि यह बटन क्या करे।")}</p>}
        {!off && (v.kind || auto) && (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("Words on the button", "बटन पर लिखा")}<Help label={T("About the words", "शब्दों के बारे में")}>{T("Leave it empty and the website writes the words itself. 2–3 words read best.", "ख़ाली छोड़ें तो website खुद लिखती है। 2–3 शब्द सबसे अच्छे लगते हैं।")}</Help></span>
            <input className={FIELD} maxLength={BANNER_LIMITS.label} value={v.label ?? ""} placeholder={v.kind ? KIND[v.kind as keyof typeof KIND][0] : auto ?? ""} onChange={(e) => setBtn({ label: e.target.value })} />
          </label>
        )}
        {off && <p className="text-[12px] text-muted">{T("This button is taken off.", "यह बटन हटा दिया गया है।")} <button type="button" className="font-semibold text-brand-ink hover:underline" onClick={() => setBtn(null)}>{T("Put it back", "वापस लगाएँ")}</button></p>}
      </div>
    );
  };

  /* ---------- trust numbers ---------- */
  const own = p.stats;
  const rows: Fact[] = own ? [...own, ...Array.from({ length: Math.max(0, 4 - own.length) }, () => ({ value: "", label: "" }))].slice(0, 4) : [];
  const setRow = (i: number, patch: Partial<Fact>) => p.onStats(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const filled = rows.filter((r) => r.value.trim() && r.label.trim()).length;

  const body: Record<string, ReactNode> = {
    design: (
      <div className="space-y-3">
        {p.designSlot}
        <div className={GROUP}>
          <p className={CAP}>{T("Height", "ऊँचाई")}<Help label={T("About height", "ऊँचाई के बारे में")}>{T("Small leaves room for what comes next. Full screen fills the first screen with the banner.", "छोटा रखने पर नीचे की चीज़ें जल्दी दिखती हैं। पूरी screen पर पहली screen में सिर्फ़ banner दिखता है।")}</Help></p>
          {can.height ? (
            <div className="mt-1.5 flex flex-wrap gap-2">
              {([[undefined, T("As the design", "Design जैसा")], ["s", T("Small", "छोटा")], ["m", T("Medium", "मध्यम")], ["l", T("Full screen", "पूरी screen")]] as const).map(([k, l]) => <button key={l} type="button" className={chip(b.height === k)} onClick={() => put({ height: k })}>{l}</button>)}
            </div>
          ) : <div className="mt-1.5">{cant(T("the height", "ऊँचाई"), true)}</div>}
        </div>
        {back(["height"])}
      </div>
    ),
    words: (
      <div className="space-y-3">
        {p.slideOn && <p className={NOTE}>{T("Sliding banners are on — these lines are on the first banner. The other banners' lines are in step 5.", "बदलते banner चालू हैं — ये lines पहले banner की हैं। बाकी banner की lines चरण 5 में।")}</p>}
        {can.kicker && (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("Small line on top", "ऊपर की छोटी line")}<Help label={T("About the small line", "छोटी line के बारे में")}>{T("A few words over the big line, like “Since 1998” or “Jeweller · Rewari”. Empty = the website writes your trade and city.", "बड़ी line के ऊपर कुछ शब्द, जैसे “1998 से” या “ज्वेलर · रेवाड़ी”। ख़ाली = website आपका काम और शहर लिखती है।")}</Help></span>
            <input className={FIELD} maxLength={BANNER_LIMITS.kicker} value={b.kicker ?? ""} placeholder={p.autoKicker} onChange={(e) => put({ kicker: e.target.value })} />
          </label>
        )}
        <label className={`block ${GROUP}`}><span className={CAP}>{T("Big line", "बड़ी line")}</span>
          <input className={FIELD} maxLength={90} value={p.headline} placeholder={p.headlineHint} onChange={(e) => p.onWords({ headline: e.target.value })} />
          {warn.headline && <span className={`${WARN} mt-1 block`}>{T("This line is long — it is drawn smaller and may cover the photo. 4–7 words look best.", "यह line लंबी है — छोटी दिखेगी और photo ढक सकती है। 4–7 शब्द सबसे अच्छे।")}</span>}
        </label>
        <label className={`block ${GROUP}`}><span className={CAP}>{T("Line under it", "उसके नीचे की line")}</span>
          <textarea className={FIELD} rows={2} maxLength={240} value={p.sub} placeholder={p.subHint} onChange={(e) => p.onWords({ sub: e.target.value })} />
          {warn.sub && <span className={`${WARN} mt-1 block`}>{T("Long — one or two short lines read best here.", "लंबी है — यहाँ एक-दो छोटी lines सबसे अच्छी।")}</span>}
        </label>
        <div className={GROUP}>
          <p className={CAP}>{T("Where the words sit", "शब्द कहाँ दिखें")}<Help label={T("About the position", "जगह के बारे में")}>{T("If the words cover the important part of your photo, move them to the other side.", "अगर शब्द photo का ज़रूरी हिस्सा ढक रहे हैं तो उन्हें दूसरी तरफ़ कर दें।")}</Help></p>
          {spots && (can.side.length > 0 || can.place) && (
            <div className="mt-2 rounded-xl border-2 border-brand/60 bg-brand-soft/60 p-2.5">
              <p className="text-[12.5px] font-semibold text-ink">{T("You have sliding banners. Whose words are you placing?", "आपके पास बदलते banner हैं। किसके शब्दों की जगह तय कर रहे हैं?")}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="tablist">
                <button type="button" role="tab" aria-selected={tgt < 0} className={chip(tgt < 0)} onClick={() => setTgt(-1)}>{T("All banners", "सभी banner")}</button>
                {spots.map((sp, i) => <button key={i} type="button" role="tab" aria-selected={tgt === i} title={sp.name} className={chip(tgt === i)} onClick={() => { setTgt(i); p.onShowSlide?.(i); }}>{T(`Banner ${i + 1}`, `Banner ${i + 1}`)}{sp.side || sp.place ? " •" : ""}</button>)}
              </div>
              <p className="mt-1.5 text-[12px] text-muted">{one
                ? T(`Banner ${tgt + 1}: “${one.name}”. What you pick below is only for this banner — the window shows it.`, `Banner ${tgt + 1}: “${one.name}”। नीचे जो चुनेंगे वह सिर्फ़ इसी banner के लिए है — preview में यही दिख रहा है।`)
                : T("What you pick below is for every banner. To place one banner differently, tap “Banner 1”, “Banner 2”…", "नीचे जो चुनेंगे वह हर banner के लिए है। किसी एक banner को अलग रखना हो तो “Banner 1”, “Banner 2”… दबाएँ।")}</p>
            </div>
          )}
          {can.side.length ? (
            <div className={`mt-2 grid gap-2 ${can.side.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
              {can.side.map((k) => <button key={k} type="button" aria-pressed={sideNow === k} className={chip(sideNow === k)} onClick={() => setSide(k)}><Spot x={k} y={placeNow} />{SIDE_NAME[k]}</button>)}
            </div>
          ) : <div className="mt-1.5">{cant(T("the words", "शब्दों की जगह"))}</div>}
        </div>
        {can.place && (
          <div className={GROUP}>
            <p className={CAP}>{T("Top, middle or bottom", "ऊपर, बीच या नीचे")}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["top", "middle", "bottom"] as const).map((k) => <button key={k} type="button" aria-pressed={placeNow === k} className={chip(placeNow === k)} onClick={() => setPlace(k)}><Spot x={sideNow} y={k} />{PLACE_NAME[k]}</button>)}
            </div>
          </div>
        )}
        <div className={GROUP}>
          <p className={CAP}>{T("Size of the big line", "बड़ी line का size")}</p>
          {can.size ? (
            <div className="mt-1.5 flex flex-wrap gap-2">
              {([["s", T("Small", "छोटा"), "text-[12px]"], [undefined, T("Normal", "सामान्य"), "text-[15px]"], ["l", T("Large", "बड़ा"), "text-[18px]"]] as const).map(([k, l, c]) => <button key={l} type="button" className={chip(b.size === k)} onClick={() => put({ size: k })}><span aria-hidden="true" className={`font-bold leading-none ${c}`}>A</span>{l}</button>)}
            </div>
          ) : <div className="mt-1.5">{cant(T("the size", "size"))}</div>}
        </div>
        {can.ink && (
          <div className={GROUP}>
            <p className={CAP}>{T("Colour of the words", "शब्दों का रंग")}<Help label={T("About the colour", "रंग के बारे में")}>{T("White words suit a dark photo. On a light photo, pick dark words so they can be read.", "गहरी photo पर सफ़ेद शब्द अच्छे लगते हैं। हल्की photo पर गहरे शब्द चुनें ताकि पढ़े जा सकें।")}</Help></p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <button type="button" className={chip(!b.ink)} onClick={() => put({ ink: undefined })}><span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded bg-ink text-[11px] font-bold text-white">A</span>{T("Light words", "हल्के शब्द")}</button>
              <button type="button" className={chip(b.ink === "dark")} onClick={() => put({ ink: "dark" })}><span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded border border-border bg-white text-[11px] font-bold text-ink">A</span>{T("Dark words", "गहरे शब्द")}</button>
            </div>
          </div>
        )}
        {p.wordsSlot}
        {back(["kicker", "side", "place", "size", "ink"])}
      </div>
    ),
    photo: (
      <div className="space-y-3">
        <p className={NOTE}>{T("Best: a wide photo, 1600 px or more across, with the main thing away from where the words sit. A small photo looks blurred when stretched.", "सबसे अच्छा: चौड़ी photo, 1600 px या ज़्यादा, जिसमें ख़ास चीज़ शब्दों की जगह से हटकर हो। छोटी photo खिंचने पर धुँधली दिखती है।")}</p>
        {p.photoSlot}
        {can.shade && (
          <div className={GROUP}>
            <p className={CAP}>{T("Darkness over the photo", "Photo पर गहरापन")}<Help label={T("About darkness", "गहरेपन के बारे में")}>{T("A soft dark veil keeps the words readable. Deeper = words clearer, photo dimmer.", "हल्का गहरा पर्दा शब्दों को पढ़ने लायक रखता है। ज़्यादा गहरा = शब्द साफ़, photo थोड़ी दबी।")}</Help></p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {([["light", T("Light", "हल्का")], [undefined, T("Medium", "मध्यम")], ["deep", T("Deep", "गहरा")]] as const).map(([k, l]) => <button key={l} type="button" className={chip(b.shade === k)} onClick={() => put({ shade: k })}>{l}</button>)}
            </div>
          </div>
        )}
        {can.phone && (
          <div className={GROUP}>
            <p className={CAP}>{T("A separate photo for phones", "Phone के लिए अलग photo")}<Help label={T("About the phone photo", "Phone की photo के बारे में")}>{T("A wide photo gets cut at the sides on a phone. Add an upright one (like 1080 × 1350) and phones show that instead.", "चौड़ी photo phone पर किनारों से कट जाती है। एक खड़ी photo (जैसे 1080 × 1350) लगाएँ, phone पर वही दिखेगी।")}</Help></p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small thumbnail of the owner's own upload */}
              {b.phone && <img src={b.phone} alt="" className="h-16 w-12 rounded-lg border border-border object-cover" />}
              <label className={`${BTN} cursor-pointer`}>{p.phoneBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}{b.phone ? T("Change", "बदलें") : T("Add a phone photo", "Phone की photo जोड़ें")}<input type="file" accept="image/*" className="hidden" onChange={(e) => { p.onPhonePhoto(e.target.files?.[0] ?? null); e.target.value = ""; }} /></label>
              {b.phone && <button type="button" className={BTN} onClick={() => put({ phone: undefined })}><Trash2 className="h-4 w-4" />{T("Remove", "हटाएँ")}</button>}
              {b.phone && !p.phoneView && <button type="button" className="text-[12px] font-semibold text-brand-ink hover:underline" onClick={() => p.onPhoneView(true)}>{T("See it on the phone view →", "Phone view में देखें →")}</button>}
            </div>
            {p.phoneNote}
          </div>
        )}
        {back(["shade", "phone"])}
      </div>
    ),
    buttons: (
      <div className="space-y-3">
        {can.buttons
          ? <>{btnBox("btn1", 1)}{btnBox("btn2", 2)}</>
          : cant(T("its buttons", "अपने बटन"))}
        {p.buttonsSlot}
        {back(["btn1", "btn2"])}
      </div>
    ),
    slides: (
      <div className="space-y-3">
        {p.slidesSlot}
        {can.speed && (
          <div className={GROUP}>
            <p className={CAP}>{T("How fast they change", "कितनी देर में बदलें")}</p>
            {p.slidesCount >= 2 ? (
              <div className="mt-1.5 flex flex-wrap gap-2">
                {([[undefined, T("As the design", "Design जैसा")], [3, T("3 sec", "3 सेकंड")], [5, T("5 sec", "5 सेकंड")], [8, T("8 sec", "8 सेकंड")], [12, T("12 sec", "12 सेकंड")], [0, T("Only on a tap", "सिर्फ़ दबाने पर")]] as const).map(([k, l]) => <button key={l} type="button" className={chip(b.speed === k)} onClick={() => put({ speed: k })}>{l}</button>)}
              </div>
            ) : <p className="mt-1 text-[12px] text-muted">{T("Add a second banner above — then you can set the speed.", "ऊपर दूसरा banner जोड़ें — फिर speed तय कर सकते हैं।")}</p>}
          </div>
        )}
        {back(["speed"])}
      </div>
    ),
    offer: (
      <div className="space-y-3">
        {can.badge ? (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("Offer tag over the words", "शब्दों के ऊपर offer tag")}<Help label={T("About the offer tag", "Offer tag के बारे में")}>{T("A small coloured tag, like “20% off this week” or “Free home delivery”. Empty = no tag.", "छोटा रंगीन tag, जैसे “इस हफ़्ते 20% छूट” या “Free home delivery”। ख़ाली = tag नहीं।")}</Help></span>
            <input className={FIELD} maxLength={BANNER_LIMITS.badge} value={b.badge ?? ""} placeholder={T("20% off this week", "इस हफ़्ते 20% छूट")} onChange={(e) => put({ badge: e.target.value })} />
          </label>
        ) : cant(T("the offer tag", "offer tag"))}
        <div className="space-y-2">
          <p className={CAP}>{T("Trust numbers (the strip under the banner)", "भरोसे के आँकड़े (banner के नीचे की पट्टी)")}<Help label={T("About trust numbers", "भरोसे के आँकड़ों के बारे में")}>{T("Short facts a new customer trusts: “500+ happy customers”, “Since 1998”. Write only what is true for you.", "छोटे तथ्य जिन पर नया ग्राहक भरोसा करे: “500+ ख़ुश ग्राहक”, “1998 से”। वही लिखें जो आपके लिए सच है।")}</Help></p>
          {!own ? (
            <>
              <p className="text-[12px] text-muted">{p.autoStats.length ? T("Now the website writes these by itself:", "अभी website ये खुद लिखती है:") : T("The website has nothing to show here yet.", "अभी website के पास यहाँ दिखाने को कुछ नहीं है।")}</p>
              {p.autoStats.length > 0 && <ul className="flex flex-wrap gap-1.5">{p.autoStats.map((s, i) => <li key={i} className="rounded-lg bg-surface2 px-2.5 py-1.5 text-[12px]"><b>{s.value}</b> {s.label}</li>)}</ul>}
              <button type="button" className={BTN} onClick={() => p.onStats(p.autoStats.length ? p.autoStats.slice(0, 4) : [{ value: "", label: "" }])}>{T("Write my own", "मैं खुद लिखूँ")}</button>
            </>
          ) : (
            <>
              {rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2">
                  <input className={FIELD} maxLength={24} value={r.value} placeholder={["500+", "4.8 ★", "1998", "24 hr"][i]} aria-label={T(`Number ${i + 1}`, `आँकड़ा ${i + 1}`)} onChange={(e) => setRow(i, { value: e.target.value })} />
                  <input className={FIELD} maxLength={40} value={r.label} placeholder={[T("happy customers", "ख़ुश ग्राहक"), T("rating", "rating"), T("serving since", "से सेवा में"), T("delivery", "delivery")][i]} aria-label={T(`What it counts ${i + 1}`, `किसका आँकड़ा ${i + 1}`)} onChange={(e) => setRow(i, { label: e.target.value })} />
                </div>
              ))}
              <p className={filled === 1 ? WARN : "text-[12px] text-muted"}>{filled === 1
                ? T("One number alone is not drawn as a strip — write at least two.", "सिर्फ़ एक आँकड़े से पट्टी नहीं बनती — कम से कम दो लिखें।")
                : T("Fill both boxes of a row; an empty row is not shown. 2–4 rows.", "एक लाइन के दोनों ख़ाने भरें; ख़ाली लाइन नहीं दिखती। 2–4 लाइन।")}</p>
              <button type="button" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted hover:text-ink hover:underline" onClick={() => p.onStats(undefined)}><RotateCcw className="h-3.5 w-3.5" />{T("Back to automatic", "वापस अपने-आप")}</button>
            </>
          )}
        </div>
        {p.offerSlot}
        {back(["badge"])}
      </div>
    ),
  };

  return (
    <StepShell hi={hi} steps={steps} body={body} guideKey={GUIDE_KEY} startGuided={!banner} firstOpen="" pageBar={p.pageBar} onStep={p.onStep}
      phoneView={p.phoneView} onPhoneView={p.onPhoneView} unsaved={p.unsaved}
      title={T("Home banner — the first thing a visitor sees", "Home banner — visitor सबसे पहले यही देखता है")}
      intro={T("Banner = the big picture and words a visitor sees first. A few easy steps; every change shows in the preview at once.", "Banner = बड़ी photo और शब्द जो visitor सबसे पहले देखता है। कुछ आसान चरण; हर बदलाव preview में तुरंत दिखता है।")}
      note={p.kind === "whole" ? T("This design draws its own banner: here you change the words, the photo and the trust numbers. Its look and buttons are part of the design.", "इस design का अपना banner है: यहाँ शब्द, photo और भरोसे के आँकड़े बदलें। इसका रूप और बटन design का हिस्सा हैं।") : undefined} />
  );
}

/* ================= the shell both panels share: steps one by one (first visit) or all in a list ================= */

/** The numbered steps of a part's panel: a guide (one step at a time, Back / Next) or all rows at once. Shared by the Banner panels
 *  and the Products / Services panel (catalog-panel.tsx). */
export function StepShell({ hi, steps, body, guideKey, startGuided, firstOpen, pageBar, onStep, unsaved, title, intro, note, keep = NO_KEEP, modeLock }: {
  /** Steps whose body stays on the page while closed (a screen of its own inside: closing its row must not throw its typing away). */
  keep?: readonly string[];
  /** Set while such a screen has typing not saved: guide ⇄ all-at-once would re-load it, so the switch shows this line instead. */
  modeLock?: string;
  hi: boolean; steps: { k: string; name: string; sub: string }[]; body: Record<string, ReactNode>;
  guideKey: string; startGuided: boolean; firstOpen: string; pageBar?: ReactNode; onStep?: () => void;
  phoneView: boolean; onPhoneView: (phone: boolean) => void; unsaved: boolean; title: string; intro: string; note?: string;
}) {
  const T = (en: string, hin: string) => (hi ? hin : en);
  const [guided, setGuided] = useState(false);
  const [at, setAt] = useState(0);
  const [openK, setOpenK] = useState(firstOpen);
  const [locked, setLocked] = useState(false);
  const lockNote = locked && modeLock ? <p className={WARN}>{modeLock}</p> : null;
  if (locked && !modeLock) setLocked(false);   // saved: the line is not owed any more
  // The first visit to this panel, when nothing was ever set here, walks the steps one by one.
  useEffect(() => {
    let done = false;
    try { done = !!localStorage.getItem(guideKey); } catch { /* private window */ }
    if (!done && startGuided) setGuided(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- decided once, when the panel opens
  }, []);
  // "Next" / "Back" / starting the guide: the panel comes to the start of that step, and the window to the part it changes (owner,
  // 15 Dec 2026: "Next dabane par page sahi position par open hona chahiye"). Before, the screen stayed where the last step ended.
  const topRef = useRef<HTMLElement>(null);
  const stepSeen = useRef(false);
  useEffect(() => {
    if (!stepSeen.current) { stepSeen.current = true; if (!guided) return; }
    if (!guided) return;
    const el = topRef.current;
    if (el) { const y = el.getBoundingClientRect().top; if (y < 90 || y > window.innerHeight * 0.45) window.scrollTo({ top: Math.max(0, window.scrollY + y - 96), behavior: "smooth" }); }
    onStep?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the step changes
  }, [at, guided]);
  // A row tapped in the list: the row that opened is what shows. When an open row above it closes, everything below moves up, and the
  // tapped row used to slide off the screen (owner, 23 Dec 2026: "jis portion pe click kare wahi portion khule").
  const listRef = useRef<HTMLElement>(null);
  const openSeen = useRef(false);
  useEffect(() => {
    if (!openSeen.current) { openSeen.current = true; return; }
    if (guided || !openK) return;
    const t = setTimeout(() => {
      const el = listRef.current?.querySelector(`[data-step="${openK}"]`);
      if (el) { const y = el.getBoundingClientRect().top; if (y < 90 || y > window.innerHeight * 0.45) window.scrollTo({ top: Math.max(0, window.scrollY + y - 96), behavior: "smooth" }); }
    }, 60);
    return () => clearTimeout(t);
  }, [openK, guided]);
  const endGuide = () => { try { localStorage.setItem(guideKey, "1"); } catch { /* ignore */ } setGuided(false); setOpenK(""); };
  const next = () => { if (at >= steps.length - 1) { if (modeLock) setLocked(true); else endGuide(); } else setAt(at + 1); };
  const saveLine = unsaved ? <p className={`${WARN} font-semibold`}>{T("Looks right? Press Save on top — then it is on your website.", "ठीक लगे तो ऊपर Save दबाएँ — तभी website पर जाएगा।")}</p> : null;
  const SHELL = "rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]";

  if (guided) {
    const st = steps[Math.min(at, steps.length - 1)];
    return (
      <section ref={topRef} className={`space-y-3 ${SHELL}`}>
        {pageBar}
        {at === 0 && <p className={NOTE}>{intro}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] font-semibold text-brand-ink">{T(`Step ${at + 1} of ${steps.length}`, `चरण ${at + 1} / ${steps.length}`)}</p>
          <div className="flex items-center gap-2"><button type="button" className="text-[12px] font-semibold text-muted hover:underline" onClick={() => { if (modeLock) setLocked(true); else endGuide(); }}>{T("See all at once", "सब एक साथ देखें")}</button></div>
        </div>
        <div className="flex gap-1" aria-hidden="true">{steps.map((s, i) => <span key={s.k} className={`h-1 flex-1 rounded-full ${i <= at ? "bg-brand" : "bg-border"}`} />)}</div>
        <div><p className="text-[15px] font-semibold text-ink">{st.name}</p><p className="text-[12px] text-muted">{st.sub}</p></div>
        {lockNote}
        {steps.map((s) => (keep.includes(s.k) ? <div key={s.k} hidden={s.k !== st.k}>{body[s.k]}</div> : s.k === st.k ? <div key={s.k}>{body[s.k]}</div> : null))}
        {at >= steps.length - 1 && saveLine}
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <button type="button" className={BTN} disabled={at === 0} onClick={() => setAt(at - 1)}>{T("← Back", "← पीछे")}</button>
          <div className="flex items-center gap-2">
            {at < steps.length - 1 && <button type="button" className="text-[12.5px] font-semibold text-muted hover:underline" onClick={next}>{T("Skip", "छोड़ें")}</button>}
            <button type="button" className="inline-flex items-center justify-center rounded-lg grad-brand px-4 py-2 text-[13px] font-semibold text-white" onClick={next}>{at >= steps.length - 1 ? T("Done", "हो गया") : T("Next →", "आगे →")}</button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section ref={listRef} className={`space-y-2 ${SHELL}`}>
      {pageBar}
      {/* One plain line (owner, 22 Dec 2026: "bada confusing hai … easily samajh aaye"): the part's name is already the heading above
          this box, and Computer / Phone is on the top bar — both were here a second time. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-1 text-[13.5px] font-semibold text-ink" title={title}>{T("What do you want to change? Tap a row.", "क्या बदलना है? उस लाइन को दबाएँ।")}
          <Help label={T("How this screen works", "यह screen कैसे चलती है")}>{T("Tap a row to open it. A change shows in the preview at once; press Save on top to put it on your website.", "कोई लाइन दबाकर खोलें। बदलाव preview में तुरंत दिखता है; website पर डालने के लिए ऊपर Save दबाएँ।")}</Help></p>
      </div>
      {/* The guide is a button one cannot miss (owner, 15 Dec 2026: "highlight kariye taaki saamne wala use dekhe aur us par jaaye"). */}
      {lockNote}
      <button type="button" onClick={() => { if (modeLock) { setLocked(true); return; } setAt(0); setGuided(true); }} className="flex w-full items-center gap-3 rounded-xl border-2 border-brand bg-brand-soft px-3 py-2.5 text-left shadow-[0_6px_16px_-8px_rgba(79,70,229,0.55)] transition hover:brightness-[0.97]">
        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full grad-brand text-white"><ListOrdered className="h-[18px] w-[18px]" /><span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-brand" /><span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold text-brand-ink">{T("Guide me step by step", "मुझे एक-एक चरण में बताइए")}</span><span className="block text-[12px] text-ink">{T(`${steps.length} easy steps, one at a time — nothing is missed`, `${steps.length} आसान चरण, एक-एक करके — कुछ छूटता नहीं`)}</span></span>
        <span className="shrink-0 rounded-lg grad-brand px-3 py-1.5 text-[12.5px] font-semibold text-white">{T("Start →", "शुरू करें →")}</span>
      </button>
      {note && <p className={NOTE}>{note}</p>}
      {steps.map((s, i) => {
        const on = openK === s.k;
        return (
          <div key={s.k} data-step={s.k} className={`overflow-hidden rounded-xl border-[1.5px] ${on ? "border-brand/70 shadow-[0_8px_20px_-12px_rgba(47,91,245,0.6)]" : "border-border shadow-[0_1px_2px_rgba(16,24,40,0.06)]"}`}>
            <button type="button" aria-expanded={on} onClick={() => setOpenK(on ? "" : s.k)} className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left ${on ? "bg-brand-soft" : "bg-surface2/70 hover:bg-brand-soft/50"}`}>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12.5px] font-bold ${on ? "bg-brand text-white" : "bg-brand-soft text-brand-ink"}`}>{i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold text-ink">{s.name}</span><span className="block truncate text-[11.5px] text-muted">{s.sub}</span></span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${on ? "rotate-180" : ""}`} />
            </button>
            {(on || keep.includes(s.k)) && <div className={on ? "border-t border-brand/30 bg-surface p-3" : "hidden"}>{body[s.k]}</div>}
          </div>
        );
      })}
      {saveLine}
    </section>
  );
}

/* ================= the row of pages on top ================= */

/** Home · About · Products …: which page's banner the panel is editing. A tap moves the preview to that page too. */
export function BannerPageBar({ hi, pages, current, onPick }: { hi: boolean; pages: { slug: string; label: string; home?: boolean }[]; current: string; onPick: (slug: string) => void }) {
  if (pages.length < 2) return null;
  return (
    <label className="flex flex-wrap items-center gap-2 border-b border-border pb-2.5 text-[12.5px] font-semibold text-muted">
      {hi ? "किस page का banner:" : "Banner of which page:"}
      <select value={current} onChange={(e) => onPick(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2.5 py-2 text-[13px] font-semibold text-ink outline-none focus:border-brand">
        {pages.map((p) => <option key={p.slug} value={p.slug}>{p.label}</option>)}
      </select>
    </label>
  );
}

/* ================= the banner of a page other than Home ================= */

export type PageBannerPanelProps = {
  hi: boolean;
  /** The page's name as stored. */ label: string;
  head: PageHead | undefined;
  /** A patch of the page's top; a value of undefined takes that setting off. */
  onHead: (patch: Partial<PageHead> & { label?: string }) => void;
  /** The shape the design gives this page when none is picked, and the shape drawn now. */
  autoKind: HeadKind; drawn: HeadKind;
  photoSlot: ReactNode;
  /** Pages a button can open (not this one). */
  pages: { id: string; label: string }[];
  hasWa: boolean; hasPhone: boolean; hasMap: boolean; onNumbers: () => void;
  /** "Use this look on all pages": how many other pages there are, and whether any of them looks different now. */
  others: number; differs: boolean; onAll: () => void;
  phoneView: boolean; onPhoneView: (phone: boolean) => void; unsaved: boolean; pageBar?: ReactNode; onStep?: () => void;
};

const PAGE_GUIDE_KEY = "bn-page-guide-done";

export function PageBannerPanel(p: PageBannerPanelProps) {
  const { hi } = p;
  const T = (en: string, hin: string) => (hi ? hin : en);
  const h = p.head ?? {};
  const put = p.onHead;
  const back = (keys: (keyof PageHead)[]) => keys.some((k) => h[k] !== undefined && h[k] !== "" && h[k] !== false)
    ? <button type="button" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted hover:text-ink hover:underline" onClick={() => put(Object.fromEntries(keys.map((k) => [k, undefined])) as Partial<PageHead>)}><RotateCcw className="h-3.5 w-3.5" />{T("Put this step back as before", "यह चरण पहले जैसा कर दें")}</button>
    : null;
  const KIND_NAME: Record<HeadKind, string> = { ink: T("Photo band", "Photo की पट्टी"), split: T("Photo card beside the name", "नाम के बगल में photo"), type: T("Big letters", "बड़े अक्षर"), poster: T("Centred letters", "बीच में अक्षर") };
  const split = p.drawn === "split";
  const sides: ("left" | "center" | "right")[] = split ? ["left", "right"] : ["left", "center", "right"];
  const lineLen = Array.from((h.line ?? "").trim()).length;

  /* the one button */
  const v: BannerBtn = h.btn ?? {};
  const KIND: Record<Exclude<BannerBtnKind, "none">, [string, boolean, string]> = {
    whatsapp: ["WhatsApp", p.hasWa, T("Add your WhatsApp number first.", "पहले अपना WhatsApp नंबर जोड़ें।")],
    call: [T("Call", "Call"), p.hasPhone, T("Add your phone number first.", "पहले अपना phone नंबर जोड़ें।")],
    page: [T("Open a page", "कोई page खोले"), p.pages.length > 0, T("Your website has no other page yet.", "आपकी website पर अभी दूसरा page नहीं है।")],
    map: [T("Directions (map)", "रास्ता (map)"), p.hasMap, T("Add your address or Google Maps link first.", "पहले अपना पता या Google Maps link जोड़ें।")],
    link: [T("A link", "कोई link"), true, ""],
  };
  const pickBtn = (k: string) => {
    if (!k) { put({ btn: undefined }); return; }
    if (k === "none") { put({ btn: { kind: "none" } }); return; }
    const kind = k as Exclude<BannerBtnKind, "none">;
    put({ btn: { kind, ...(v.label ? { label: v.label } : {}), ...(kind === "page" ? { page: v.page ?? p.pages[0]?.id } : {}), ...(kind === "link" && v.url ? { url: v.url } : {}) } });
  };
  const bk = v.kind && v.kind !== "none" ? v.kind : undefined;
  const blocked = bk && !KIND[bk][1];
  const badLink = bk === "link" && !cleanBanner({ btn1: v });
  const gonePage = bk === "page" && !p.pages.some((x) => x.id === v.page);

  const steps = [
    { k: "name", name: T("Name & line", "नाम और line"), sub: T("The page's name and a short line under it", "Page का नाम और उसके नीचे छोटी line") },
    { k: "photo", name: T("Photo", "Photo"), sub: T("Automatic, your own, or none", "अपने-आप, आपकी अपनी, या कोई नहीं") },
    { k: "shape", name: T("Shape & height", "रूप और ऊँचाई"), sub: T("How the top of this page is built, and how tall", "Page का ऊपरी हिस्सा कैसा बने और कितना ऊँचा") },
    { k: "words", name: T("Position & size of the words", "शब्दों की जगह और size"), sub: T("Left, centre or right; smaller or bigger", "बाएँ, बीच या दाएँ; छोटा या बड़ा") },
    { k: "button", name: T("Button", "बटन"), sub: T("One button under the words, if you want", "शब्दों के नीचे एक बटन, चाहें तो") },
    { k: "all", name: T("Same look on all pages", "यही रूप सब pages पर"), sub: T("One tap: every page gets this shape, position, size and height", "एक बार दबाएँ: हर page को यही रूप, जगह, size और ऊँचाई") },
  ];
  const body: Record<string, ReactNode> = {
    name: (
      <div className="space-y-3">
        <label className={`block ${GROUP}`}><span className={CAP}>{T("Page name", "Page का नाम")}<Help label={T("About the name", "नाम के बारे में")}>{T("The big words on top of this page. The menu shows the same name.", "इस page के ऊपर के बड़े शब्द। Menu में भी यही नाम दिखता है।")}</Help></span>
          <input className={FIELD} maxLength={HEAD_LIMITS.label} value={p.label} onChange={(e) => put({ label: e.target.value })} />
          {!p.label.trim() && <span className={`${WARN} mt-1 block`}>{T("A page needs a name — the old name stays until you write one.", "Page को नाम चाहिए — जब तक नया न लिखें, पुराना ही रहेगा।")}</span>}
        </label>
        <label className={`block ${GROUP}`}><span className={CAP}>{T("Short line under the name (optional)", "नाम के नीचे छोटी line (चाहें तो)")}</span>
          <textarea className={FIELD} rows={2} maxLength={HEAD_LIMITS.line} value={h.line ?? ""} placeholder={T("e.g. Fresh arrivals every Friday", "जैसे: हर शुक्रवार नया माल")} onChange={(e) => put({ line: e.target.value })} />
          {lineLen > 110 && <span className={`${WARN} mt-1 block`}>{T("Long — one short line reads best here.", "लंबी है — यहाँ एक छोटी line सबसे अच्छी।")}</span>}
        </label>
        {back(["line"])}
      </div>
    ),
    photo: (
      <div className="space-y-3">
        <p className={NOTE}>{T("Best: a wide photo, 1600 × 686 px (21:9): it fills a computer screen edge to edge. 1600 × 900 (16:9) works too. A small photo looks blurred when stretched.", "सबसे अच्छा: चौड़ी photo, 1600 × 686 px (21:9): यह computer की screen को किनारे से किनारे तक भरती है। 1600 × 900 (16:9) भी चलेगी। छोटी photo खिंचने पर धुँधली दिखती है।")}</p>
        {p.photoSlot}
        {back(["photo", "noPhoto", "focus"])}
      </div>
    ),
    shape: (
      <div className="space-y-3">
        <div className={GROUP}>
          <p className={CAP}>{T("Shape", "रूप")}<Help label={T("About the shape", "रूप के बारे में")}>{T("Photo band: the photo behind the name. Photo card: a framed photo beside the name. Big / centred letters: words only.", "Photo की पट्टी: नाम के पीछे photo। Photo card: नाम के बगल में frame वाली photo। बड़े / बीच के अक्षर: सिर्फ़ शब्द।")}</Help></p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button type="button" className={chip(!h.kind)} onClick={() => put({ kind: undefined })}>{T("As the design", "Design जैसा")} — {KIND_NAME[p.autoKind]}</button>
            {(Object.keys(KIND_NAME) as HeadKind[]).map((k) => <button key={k} type="button" className={chip(h.kind === k)} onClick={() => put({ kind: k })}>{KIND_NAME[k]}</button>)}
          </div>
          {(h.kind === "ink" || h.kind === "split") && h.noPhoto && <p className={`${WARN} mt-2`}>{T("This shape needs a photo, and this page is set to “No photo” (step 2) — it is drawn as letters until you allow a photo.", "इस रूप को photo चाहिए, और इस page पर “कोई photo नहीं” चुना है (चरण 2) — photo चुनने तक अक्षरों में दिखेगा।")}</p>}
        </div>
        <div className={GROUP}>
          <p className={CAP}>{T("Height", "ऊँचाई")}<Help label={T("About height", "ऊँचाई के बारे में")}>{T("Small trims the empty space so the page's content comes sooner. Full screen fills the first screen.", "छोटा रखने पर ख़ाली जगह घटती है और page की चीज़ें जल्दी दिखती हैं। पूरी screen पर पहली screen भर जाती है।")}</Help></p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {([[undefined, T("As the design", "Design जैसा")], ["s", T("Small", "छोटा")], ["m", T("Medium", "मध्यम")], ["l", T("Full screen", "पूरी screen")]] as const).map(([k, l]) => <button key={l} type="button" className={chip(h.height === k)} onClick={() => put({ height: k })}>{l}</button>)}
          </div>
        </div>
        {back(["kind", "height"])}
      </div>
    ),
    words: (
      <div className="space-y-3">
        <div className={GROUP}>
          <p className={CAP}>{T("Where the words sit", "शब्द कहाँ दिखें")}</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button type="button" className={chip(!h.side || (split && h.side === "center"))} onClick={() => put({ side: undefined })}>{T("As the design", "Design जैसा")}</button>
            {sides.map((k) => <button key={k} type="button" className={chip(h.side === k)} onClick={() => put({ side: k })}><Spot x={k} y="middle" />{k === "left" ? T("Left", "बाएँ") : k === "right" ? T("Right", "दाएँ") : T("Centre", "बीच में")}</button>)}
          </div>
          {split && <p className="mt-1.5 text-[12px] text-muted">{T("With a photo card, “Right” puts the words on the right and the photo on the left (on a computer).", "Photo card के साथ “दाएँ” चुनने पर शब्द दाईं ओर और photo बाईं ओर आती है (computer पर)।")}</p>}
        </div>
        <div className={GROUP}>
          <p className={CAP}>{T("Size of the name", "नाम का size")}</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {([["s", T("Small", "छोटा"), "text-[12px]"], [undefined, T("Normal", "सामान्य"), "text-[15px]"], ["l", T("Large", "बड़ा"), "text-[18px]"]] as const).map(([k, l, c]) => <button key={l} type="button" className={chip(h.size === k)} onClick={() => put({ size: k })}><span aria-hidden="true" className={`font-bold leading-none ${c}`}>A</span>{l}</button>)}
          </div>
        </div>
        {back(["side", "size"])}
      </div>
    ),
    button: (
      <div className="space-y-2">
        <label className={`block ${GROUP}`}><span className={CAP}>{T("What the button does", "बटन क्या करे")}</span>
          <select className={FIELD} value={v.kind ?? ""} onChange={(e) => pickBtn(e.target.value)}>
            <option value="">{T("Automatic — “Enquire” on the products page, none on others", "अपने-आप — products page पर “पूछें”, बाकी पर कोई नहीं")}</option>
            <option value="none">{T("No button", "कोई बटन नहीं")}</option>
            {(Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => <option key={k} value={k} disabled={!KIND[k][1]}>{KIND[k][0]}{KIND[k][1] ? "" : T(" — not ready", " — अभी नहीं")}</option>)}
          </select>
        </label>
        {(!p.hasWa || !p.hasPhone || !p.hasMap) && <p className="text-[11.5px] text-muted">{T("A greyed choice needs a number or an address first. ", "धुँधला विकल्प पहले नंबर या पता माँगता है। ")}<button type="button" className="font-semibold text-brand-ink hover:underline" onClick={p.onNumbers}>{T("Add them →", "यहाँ जोड़ें →")}</button></p>}
        {blocked && <p className={WARN}>{KIND[bk!][2]} {T("Until then no button is drawn.", "तब तक बटन नहीं दिखेगा।")}</p>}
        {bk === "page" && p.pages.length > 0 && (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("Which page", "कौन-सा page")}</span>
            <select className={FIELD} value={gonePage ? "" : v.page ?? ""} onChange={(e) => put({ btn: { ...v, page: e.target.value } })}>
              {gonePage && <option value="">{T("Choose a page", "Page चुनें")}</option>}
              {p.pages.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
            {gonePage && <span className={`${WARN} mt-1 block`}>{T("The page this button opened is gone — choose another. Until then no button is drawn.", "यह बटन जिस page को खोलता था वह अब नहीं है — दूसरा चुनें। तब तक बटन नहीं दिखेगा।")}</span>}
          </label>
        )}
        {bk === "link" && (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("The link", "Link")}</span>
            <input className={FIELD} inputMode="url" placeholder="https://" maxLength={BANNER_LIMITS.url} value={v.url ?? ""} onChange={(e) => put({ btn: { ...v, url: e.target.value.trim() } })} />
            {badLink && <span className={`${WARN} mt-1 block`}>{T("Paste the full link, starting with https:// — until then no button is drawn.", "पूरा link डालें, https:// से शुरू — तब तक बटन नहीं दिखेगा।")}</span>}
          </label>
        )}
        {bk && (
          <label className={`block ${GROUP}`}><span className={CAP}>{T("Words on the button", "बटन पर लिखा")}<Help label={T("About the words", "शब्दों के बारे में")}>{T("Leave it empty and the website writes the words itself. 2–3 words read best.", "ख़ाली छोड़ें तो website खुद लिखती है। 2–3 शब्द सबसे अच्छे लगते हैं।")}</Help></span>
            <input className={FIELD} maxLength={BANNER_LIMITS.label} value={v.label ?? ""} placeholder={KIND[bk][0]} onChange={(e) => put({ btn: { ...v, label: e.target.value } })} />
          </label>
        )}
        {back(["btn"])}
      </div>
    ),
    all: (
      <div className="space-y-2">
        <p className="text-[12.5px] leading-snug text-ink">{T("Every other page takes this page's shape, where the words sit, their size and the height. Each page keeps its own name, line, photo and button.", "बाकी हर page इस page का रूप, शब्दों की जगह, size और ऊँचाई ले लेता है। हर page का अपना नाम, line, photo और बटन वैसा ही रहता है।")}</p>
        {p.others < 1
          ? <p className={NOTE}>{T("Your website has no other page yet.", "आपकी website पर अभी दूसरा page नहीं है।")}</p>
          : p.differs
          ? <button type="button" className="inline-flex w-full items-center justify-center rounded-lg grad-brand px-4 py-2.5 text-[13px] font-semibold text-white" onClick={p.onAll}>{T(`Use this look on all ${p.others + 1} pages`, `यही रूप सभी ${p.others + 1} pages पर लगाएँ`)}</button>
          : <p className={NOTE}>{T("All your pages already have this look.", "आपके सभी pages पर पहले से यही रूप है।")}</p>}
        <p className="text-[11.5px] text-muted">{T("A new page you add later starts with the design's own look — come back here and press this again.", "बाद में जोड़ा नया page design के अपने रूप से शुरू होता है — तब यहाँ आकर यह फिर दबा दें।")}</p>
      </div>
    ),
  };
  return (
    <StepShell hi={hi} steps={steps} body={body} guideKey={PAGE_GUIDE_KEY} startGuided={!p.head || !Object.keys(p.head).length} firstOpen="name" pageBar={p.pageBar} onStep={p.onStep}
      phoneView={p.phoneView} onPhoneView={p.onPhoneView} unsaved={p.unsaved}
      title={T(`Banner of the “${p.label || "…"}” page`, `“${p.label || "…"}” page का banner`)}
      intro={T("This is the top of this page: its name, a line, a photo. A few easy steps; every change shows in the preview at once.", "यह इस page का ऊपरी हिस्सा है: नाम, एक line, photo। कुछ आसान चरण; हर बदलाव preview में तुरंत दिखता है।")} />
  );
}
