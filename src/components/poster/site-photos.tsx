"use client";
// "Photos & more" in a focused edit: every photograph that is on the website, one by one — the banner on top, the picture
// beside the About text, the gallery — each with Replace, Make by AI and Remove, the size it wants written under it, and
// "+ Add" for more (owner, 14 Oct 2026). An owner's own picture is fitted to the size of its place before it is sent, and
// compressed, so the page stays light. Every tap changes the live website at once (/api/card/photos).
// The gallery is albums — a program, an event, a project — each with its place, state and date (owner, 21 Dec 2026: "program wise,
// state wise… search"), which visitors search and filter by on every website (components/gallery-browser.tsx). `part` shows only the
// gallery ("gallery", its own entry in the editors) or only the banners and the About picture ("banners").
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { Camera, FolderPlus, Images, LoaderCircle, MapPin, Pencil, Play, Plus, Sparkles, Star, Tag, Trash2, Video } from "lucide-react";
import { api, uploadImage } from "@/lib/poster-client";
import { UnlockDialog } from "@/lib/ai-access";
import { ALBUM_NAME_MAX, ALBUM_NOTE_MAX, ALBUM_PLACE_MAX, INDIAN_STATES, dateText, sameAlbum, stateName } from "@/lib/gallery-programs";
import type { GalleryAlbum } from "@/lib/types";
import { siteBannerRatio } from "@/lib/site-banner";

type Slot = { id: string; kind: "banner" | "about" | "gallery"; url: string; label: string; group?: string; size: string; ours: boolean; stock: boolean; video?: string };
type Got = { slots?: Slot[]; albums?: GalleryAlbum[]; oldFirst?: boolean; max?: number; maxVideos?: number; error?: string; needCredits?: number; ideas?: string[] };
type Form = { name: string; place: string; state: string; date: string; note: string };
const EMPTY_FORM: Form = { name: "", place: "", state: "", date: "", note: "" };

/** The slot's width ÷ height, and the width the picture is cut to. */
const FIT = { banner: { r: 16 / 9, w: 1600 }, about: { r: 4 / 3, w: 1200 }, gallery: { r: 4 / 3, w: 1200 } } as const;

/** A website banner keeps its own shape between 16:9 and 21:9 (lib/site-banner.ts siteBannerRatio); the phone card keeps 16:9. */
const isSiteBanner = (slot: string) => slot === "sitebanner" || slot.startsWith("slide:");
/** The photo cut to the place's shape from its centre and brought down to the place's width: JPEG, about 200 KB. `site`: a website
 *  banner, which keeps its own shape (above) in place of the fixed 16:9. */
async function fitTo(file: File, kind: Slot["kind"], site = false): Promise<File> {
  const { r: r0, w } = FIT[kind];
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("not an image")); i.src = url; });
    const r = site && kind === "banner" ? siteBannerRatio(img.naturalWidth, img.naturalHeight) : r0;
    let sw = img.naturalWidth, sh = img.naturalHeight;
    if (sw / sh > r) sw = Math.round(sh * r); else sh = Math.round(sw / r);
    const sx = Math.round((img.naturalWidth - sw) / 2), sy = Math.round((img.naturalHeight - sh) / 2);
    const tw = Math.min(w, sw), th = Math.round(tw / r);
    const c = document.createElement("canvas"); c.width = tw; c.height = th;
    const g = c.getContext("2d"); if (g) { g.fillStyle = "#ffffff"; g.fillRect(0, 0, tw, th); g.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th); } // white: a see-through PNG would turn black in the JPEG
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } finally { URL.revokeObjectURL(url); }
}

/** `scope`: "card" = the phone card's own banner, "site" = the website's own banner (each has its own); every other photo is shared. */
export function SitePhotos({ hi, cardId, scope, part = "all", onChanged }: { hi: boolean; cardId?: string; scope?: "card" | "site"; /** "gallery": only the gallery (its own entry in the editors); "banners": only the banners and the About picture. */ part?: "all" | "gallery" | "banners"; /** After a change is on the card (the live window reads it again): the slot changed, "" for an added photo. */ onChanged?: (slot: string) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [max, setMax] = useState(12);
  const [maxVideos, setMaxVideos] = useState(100);
  // The albums' details (place, state, date, line, cover), and the details form: the album it is for ("" a new one, null closed).
  const [albums, setAlbums] = useState<GalleryAlbum[]>([]);
  // The gallery's order on the website: the newest album and photo first (the default), or the oldest first.
  const [oldFirst, setOldFirst] = useState(false);
  const [formFor, setFormFor] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [busy, setBusy] = useState("");   // "<slot id>:<what>" or "add" / "add-ai"
  // A message belongs to ONE place (E1): `at` is the tile it came from (a slot id), "add" (the two Add buttons of the gallery) or "top" (the page failed to load).
  // It is shown under that tile's buttons, brought into view, and cleared the moment anything is tried again.
  const [err, setErrState] = useState<{ at: string; msg: string } | null>(null);
  const setErr = (msg: string, at = "top") => setErrState(msg ? { at, msg } : null);
  const errRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (err) errRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [err]);
  const [pay, setPay] = useState(false);
  // Album headings ("Opening ceremony", "Seminar"): the ideas for this trade, the heading a new photo goes under, the heading
  // being edited on a photo, and the filter / search over the gallery.
  const [ideas, setIdeas] = useState<string[]>([]);
  const [headFor, setHeadFor] = useState("");
  const [headVal, setHeadVal] = useState("");
  // Albums (owner, 12 Nov 2026: "header me jitni chahe utni photo add kar paaye"): the album a YouTube link is being typed for
  // (null = none open), the link, and how far a many-photo upload has got.
  const [ytFor, setYtFor] = useState<string | null>(null);
  const [ytVal, setYtVal] = useState("");
  const [prog, setProg] = useState("");
  const addGroup = useRef("");               // the album the chosen files go into
  const [addFor, setAddFor] = useState("");   // the same album, for drawing (a ref is not read while drawing)
  const pick = useRef<HTMLInputElement>(null);
  const target = useRef<string>("");       // the slot a chosen file is for ("" = a new gallery photo)
  const lock = useRef(false);               // one change at a time: a second tap in the same moment would be charged and then undo the first

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ ...(cardId ? { cardId } : {}), ...(scope ? { scope } : {}) }).toString();
    const r = await api<Got>(`/api/card/photos${qs ? `?${qs}` : ""}`);
    if (r.ok) { setSlots(r.data.slots ?? []); setAlbums(r.data.albums ?? []); setOldFirst(!!r.data.oldFirst); setMax(r.data.max ?? 12); setMaxVideos(r.data.maxVideos ?? 100); setIdeas(r.data.ideas ?? []); } else { setSlots([]); setErr(r.data.error ?? T("Could not load the photos.", "Photos नहीं खुलीं।")); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(key: string, body: Record<string, unknown>): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    const at = key === "add" || key === "add-ai" ? "add" : key.slice(0, key.lastIndexOf(":"));   // the tile (or the Add buttons) that was tapped
    setBusy(key); setErr("");
    try {
      // `expect` is the picture the owner was looking at: if the numbering moved meanwhile the server says so instead of changing another one.
      const slot = typeof body.slot === "string" ? body.slot : "";
      const r = await api<Got & { ok?: boolean; stale?: boolean }>("/api/card/photos", { method: "POST", json: { ...body, ...(cardId ? { cardId } : {}), ...(scope ? { scope } : {}), ...(slot ? { expect: slots?.find((x) => x.id === slot)?.url } : {}) } });
      if (!r.ok) {
        if (r.status === 402) { setPay(true); return false; }
        setErr(r.data.error ?? T("Something went wrong. Please try again.", "कुछ गड़बड़ हुई। दोबारा try करें।"), at);
        if (r.status === 409) void load();
        return false;
      }
      if (r.data.slots) setSlots(r.data.slots);
      if (r.data.albums) setAlbums(r.data.albums);
      if (typeof r.data.oldFirst === "boolean") setOldFirst(r.data.oldFirst);
      onChanged?.(slot);
      return true;
    } catch {
      setErr(T("No internet — please try again.", "Internet नहीं है — दोबारा try करें।"), at);
      return false;
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  async function chosen(files: File[]) {
    const slot = target.current;
    if (!files.length) return;
    const kind: Slot["kind"] = slot === "banner" || slot === "cardbanner" || slot === "sitebanner" || slot.startsWith("slide:") ? "banner" : slot.startsWith("about:") ? "about" : "gallery";
    const key = slot ? `${slot}:replace` : "add";
    const at = slot || "add";
    if (lock.current) return false;
    setErr("");
    // A place takes one photo; an album takes as many as were picked, one after another (each is on the website as soon as it is up).
    const list = slot ? files.slice(0, 1) : files.slice(0, Math.max(1, max - (slots ?? []).filter((x) => x.kind === "gallery" && !x.video).length));
    let failed = 0;
    for (let n = 0; n < list.length; n++) {
      if (list.length > 1) setProg(`${n + 1} / ${list.length}`);
      let fitted: File;
      try { fitted = await fitTo(list[n], kind, isSiteBanner(slot)); } catch { failed++; continue; }
      setBusy(key);
      let url: string | null = null;
      try { url = await uploadImage(fitted, "wide"); } catch { url = null; }
      if (!url) { failed++; setBusy(""); continue; }
      await run(key, slot ? { action: "replace", slot, url } : { action: "add", url, group: addGroup.current });
    }
    setProg(""); setBusy("");
    if (failed) setErr(list.length > 1 ? T(`${failed} of ${list.length} photos could not be added. Please try those again.`, `${list.length} में से ${failed} photos नहीं जुड़ीं। उन्हें दोबारा try करें।`) : T("The photo could not be uploaded. Please try again.", "Photo upload नहीं हुई। दोबारा try करें।"), at);
    else if (files.length > list.length) setErr(T(`The gallery holds ${max}. The first ${list.length} were added.`, `Gallery में ${max} आती हैं। पहली ${list.length} जुड़ गईं।`), at);
  }
  const choose = (slot: string, group = "") => { target.current = slot; addGroup.current = group; setAddFor(group); if (pick.current) { pick.current.multiple = !slot; pick.current.click(); } };
  async function addVideo(group: string) {
    const link = ytVal.trim();
    if (!link) return;
    await run("add", { action: "video", url: link, group });
    setYtVal(""); setYtFor(null);
  }

  if (!slots) return <div className="flex items-center gap-2 rounded-2xl border border-border p-4 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Loading your photos…", "आपकी photos खुल रही हैं…")}</div>;

  // Premium's sliding banners come as "slide:0..2" (up to three, each its own place); any other website has the one banner.
  const banners = slots.filter((s) => s.kind === "banner");
  const sliding = banners.some((s) => s.id.startsWith("slide:"));
  const nextSlide = sliding && banners.length < 3 ? `slide:${banners.length}` : "";
  const about = slots.filter((s) => s.kind === "about");
  // The list reads as the website does: the newest photo and album first, unless the owner asked for the oldest first.
  const galleryAsAdded = slots.filter((s) => s.kind === "gallery");
  const gallery = oldFirst ? galleryAsAdded : [...galleryAsAdded].reverse();
  // Every album: those with photos in the order they were made, then the ones made with their details and no photo yet.
  const groupsAsAdded = [...new Set(galleryAsAdded.map((x) => (x.group ?? "").trim()).filter(Boolean))];
  for (const a of albums) if (!groupsAsAdded.some((g) => sameAlbum(g, a.name))) groupsAsAdded.push(a.name);
  const groups = oldFirst ? groupsAsAdded : [...groupsAsAdded].reverse();
  const shownGallery = gallery;
  const loose = gallery.filter((x) => !(x.group ?? "").trim());
  // Photos and YouTube videos are counted apart: a video is only a link.
  const photoN = gallery.filter((x) => !x.video).length, videoN = gallery.length - photoN;
  const full = photoN >= max;
  const videoFull = videoN >= maxVideos;
  const metaOf = (g: string) => albums.find((a) => sameAlbum(a.name, g));
  const inAlbum = (g: string) => gallery.filter((x) => sameAlbum((x.group ?? "").trim(), g));
  /** The photo on the album's card on the website: the one chosen, else its first photo. */
  const coverOf = (g: string) => { const c = metaOf(g)?.cover; const items = inAlbum(g); return (c && items.some((x) => x.url === c) ? c : items.find((x) => !x.video)?.url ?? items[0]?.url) ?? ""; };
  const openForm = (g: string) => { const a = g ? metaOf(g) : undefined; setForm({ name: g, place: a?.place ?? "", state: a?.state ?? "", date: a?.date ?? "", note: a?.note ?? "" }); setFormFor(g); setErr(""); };
  async function saveForm() {
    const name = form.name.replace(/\s+/g, " ").trim();
    if (!name) return;
    if (await run("album-form:save", { action: "album", from: formFor || "", album: { ...form, name } })) setFormFor(null);
  }
  const tag = (s: Slot) => s.ours ? T("Made by AI", "AI से बनी") : s.stock ? T("Sample picture", "नमूना picture") : T("Your photo", "आपकी photo");
  const btn = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-xs font-semibold disabled:opacity-50";

  // Where the message is shown: under its tile / the Add buttons; if that tile is not on screen any more (renumbered after a refresh, filtered out), at the top instead — never nowhere.
  const onScreen = (id: string) => id === "album-form" ? formFor !== null : id === "add" ? !full || !videoFull : [...banners.map((x) => x.id), nextSlide, ...about.map((x) => x.id), ...shownGallery.map((x) => x.id)].includes(id);
  const errHere = (id: string) => err && (err.at === id || (err.at !== "top" && id === "top" && !onScreen(err.at))) ? (
    <p ref={errRef} role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{err.msg}</p>
  ) : null;
  const inp = "mt-0.5 w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm font-normal text-ink";
  const cap = "block text-[11px] font-semibold text-muted";
  // The album's details: its full name, place, state, date and a line — what visitors search and filter the gallery by.
  const detailsForm = (
    <div className="space-y-2 rounded-xl border border-brand/30 bg-surface p-2.5">
      <label className={cap}>{T("Album name (program, event or project)", "Album का नाम (program, event या project)")}
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.slice(0, ALBUM_NAME_MAX) })} placeholder={T("e.g. Digital India launch by the PM, New Delhi", "जैसे डिजिटल इंडिया लॉन्च, नई दिल्ली")} className={inp} autoFocus />
      </label>
      {formFor === "" && ideas.length > 0 && <div className="flex flex-wrap gap-1.5">{ideas.filter((g) => !groups.some((x) => sameAlbum(x, g))).slice(0, 8).map((g) => <button key={g} type="button" onClick={() => setForm({ ...form, name: g })} className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${form.name === g ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface"}`}>{g}</button>)}</div>}
      <div className="grid grid-cols-2 gap-2">
        <label className={cap}>{T("Place / city", "जगह / शहर")}<input value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value.slice(0, ALBUM_PLACE_MAX) })} placeholder={T("e.g. Jammu", "जैसे जम्मू")} className={inp} /></label>
        <label className={cap}>{T("State", "State")}
          <select value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className={inp}>
            <option value="">{T("— choose —", "— चुनें —")}</option>
            {INDIAN_STATES.map((s) => <option key={s.en} value={s.en}>{hi ? s.hi : s.en}</option>)}
          </select>
        </label>
        <label className={cap}>{T("Date", "तारीख")}<input type="date" value={form.date.length === 10 ? form.date : ""} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inp} /></label>
      </div>
      <label className={cap}>{T("One line about it (optional)", "इसके बारे में एक line (optional)")}<input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value.slice(0, ALBUM_NOTE_MAX) })} className={inp} /></label>
      <p className="text-[11px] text-muted">{T("Visitors search the gallery by these and pick a state or a year.", "Website पर लोग इन्हीं से gallery में खोजते हैं और State या साल चुनकर देखते हैं।")}</p>
      <div className="flex gap-1.5">
        <button type="button" disabled={!!busy || !form.name.trim()} onClick={() => void saveForm()} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg grad-brand py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "album-form:save" && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />} {formFor ? T("Save details", "Details save करें") : T("Make this album", "ये album बनाएँ")}</button>
        <button type="button" onClick={() => setFormFor(null)} className="rounded-lg border border-border px-3 py-2 text-xs">{T("Cancel", "रहने दें")}</button>
      </div>
      {errHere("album-form")}
    </div>
  );

  const tile = (s: Slot) => {
    const working = busy.startsWith(`${s.id}:`);
    return (
      <div key={s.id} className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
        <div className="relative bg-surface2" style={{ aspectRatio: s.kind === "banner" ? "16 / 9" : "4 / 3" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {s.url ? <img src={s.url} alt={s.label} loading="lazy" className={`absolute inset-0 h-full w-full ${s.kind === "banner" ? "object-contain" : "object-cover"}`} />
            : <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-muted">{T("No banner yet — add one below", "अभी banner नहीं है — नीचे से लगाएँ")}</span>}
          {s.url && <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">{s.video ? "YouTube" : tag(s)}</span>}
          {s.video && <span className="absolute inset-0 grid place-items-center"><span className="grid h-10 w-10 place-items-center rounded-full bg-black/65 text-white"><Play className="h-5 w-5 fill-current" /></span></span>}
          {working && <span className="absolute inset-0 grid place-items-center bg-black/45 text-xs font-semibold text-white"><span className="flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> {busy.endsWith(":ai") ? T("Making… about 30 seconds", "बन रही है… लगभग 30 सेकंड") : T("Please wait…", "रुकिए…")}</span></span>}
        </div>
        <div className="space-y-2 p-2.5">
          {s.kind === "gallery" && (headFor === s.id ? (
            <div className="space-y-1.5 rounded-lg bg-surface2 p-2">
              <input value={headVal} onChange={(e) => setHeadVal(e.target.value.slice(0, ALBUM_NAME_MAX))} placeholder={T("Album name", "Album का नाम")} className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs" autoFocus />
              <div className="flex flex-wrap gap-1">{[...new Set([...groups, ...ideas])].slice(0, 8).map((g) => <button key={g} type="button" onClick={() => setHeadVal(g)} className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px]">{g}</button>)}</div>
              <div className="flex gap-1.5">
                <button type="button" disabled={!!busy} onClick={() => { void run(`${s.id}:group`, { action: "group", slot: s.id, group: headVal }); setHeadFor(""); }} className="flex-1 rounded-lg grad-brand py-1.5 text-xs font-semibold text-white disabled:opacity-50">{T("Put in this album", "इस album में डालें")}</button>
                <button type="button" onClick={() => setHeadFor("")} className="rounded-lg border border-border px-2.5 py-1.5 text-xs">{T("Cancel", "रहने दें")}</button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={!!busy} onClick={() => { setHeadFor(s.id); setHeadVal(s.group ?? ""); }} className="inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-brand-ink disabled:opacity-50"><Tag className="h-3 w-3 shrink-0" /> <span className="truncate">{s.group ? s.group : T("Put in an album", "Album में डालें")}</span></button>
          ))}
          {/* The album's cover on the website: the photo chosen, else its first. */}
          {s.kind === "gallery" && !!(s.group ?? "").trim() && !s.video && (coverOf((s.group ?? "").trim()) === s.url
            ? <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand-ink"><Star className="h-3 w-3 fill-current" /> {T("Album cover", "Album का cover")}</span>
            : <button type="button" disabled={!!busy} onClick={() => void run(`${s.id}:cover`, { action: "cover", slot: s.id })} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-muted disabled:opacity-50"><Star className="h-3 w-3" /> {T("Make it the cover", "Cover बनाएँ")}</button>)}
          <p className="text-sm font-semibold">{s.id === "cardbanner" ? T("Card banner (only on your phone card)", "Card का banner (सिर्फ़ phone card पर)") : s.id === "sitebanner" ? T("Website banner (only on your website)", "Website का banner (सिर्फ़ website पर)") : s.id.startsWith("slide:") ? `${T("Banner", "Banner")} ${Number(s.id.slice(6)) + 1}` : s.kind === "banner" ? T("Top banner", "ऊपर का banner") : s.kind === "about" ? T("About picture", "परिचय की picture") : s.label}</p>
          {/* The size of this place, so a picture can be made to fit it exactly (owner, 13 Nov 2026); any other photo is cut to it from its centre. */}
          {!s.video && <p className="text-[11px] text-muted"><b className="font-semibold text-ink">{T("Size", "Size")}: {s.size}</b><br />{isSiteBanner(s.id)
            ? T("This shape fills a computer screen edge to edge. A 16:9 photo (1600 × 900) works too: a poster is shown whole, with soft sides.", "यह shape computer की screen को किनारे से किनारे तक भरती है। 16:9 photo (1600 × 900) भी चलेगी: poster पूरा दिखेगा, दोनों तरफ़ हल्का धुंधला किनारा रहेगा।")
            : T("Any other photo works too — we fit it.", "कोई और photo भी चलेगी, हम fit कर देंगे।")}</p>}
          <div className={`grid gap-1.5 ${s.video ? "grid-cols-1" : "grid-cols-3"}`}>
            {!s.video && <button type="button" className={btn} disabled={!!busy} onClick={() => choose(s.id)}><Camera className="h-3.5 w-3.5" /> {T("Replace", "बदलें")}</button>}
            {!s.video && <button type="button" className={btn} disabled={!!busy} onClick={() => void run(`${s.id}:ai`, { action: "ai", slot: s.id })}><Sparkles className="h-3.5 w-3.5 text-brand" /> {T("Make by AI", "AI से बनाएँ")}</button>}
            {s.kind === "banner" && !(s.id.startsWith("slide:") && banners.length > 1)
              ? <span />
              : <button type="button" className={`${btn} text-danger`} disabled={!!busy} onClick={() => { void confirmSheet({ title: s.video ? T("Take this video off the website?", "इस video को website से हटाएँ?") : T("Take this photo off the website?", "इस photo को website से हटाएँ?"), body: T("You can put one here again any time.", "आप यहाँ कभी भी फिर से लगा सकते हैं।"), ok: T("Remove", "हटाएँ"), danger: true, hi }).then((yes) => { if (yes) void run(`${s.id}:remove`, { action: "remove", slot: s.id }); }); }}><Trash2 className="h-3.5 w-3.5" /> {T("Remove", "हटाएँ")}</button>}
          </div>
          {errHere(s.id)}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {pay && <UnlockDialog onClose={() => setPay(false)} />}
      <input ref={pick} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; void chosen(f); }} />
      {scope && part !== "gallery" && <p className="rounded-xl bg-brand-soft/50 px-3 py-2 text-xs font-semibold text-ink">{scope === "card"
        ? T("Banner: card only. Other photos: card + website.", "Banner: सिर्फ़ card का। बाकी photos: card + website दोनों।")
        : T("Banner: website only. Other photos: card + website.", "Banner: सिर्फ़ website का। बाकी photos: card + website दोनों।")}</p>}
      <p className="text-xs text-muted">{T("Tap to change. It shows on your website at once. “Make by AI” = 1 credit.", "बदलने के लिए दबाएँ, website पर तुरंत दिखेगा। “AI से बनाएँ” = 1 credit।")}</p>
      {errHere("top")}
      {part !== "gallery" && banners.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold">{sliding ? <>{T("Banners", "Banners")} <span className="font-normal text-muted">({banners.length}/3 · {T("they slide", "बदलते रहते हैं")})</span></> : T("Banner", "Banner")}</h3>
          {banners.map((b) => tile(b))}
          {/* One more sliding banner: the owner's photo, or one made by AI (1 credit). */}
          {nextSlide && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={!!busy} onClick={() => choose(nextSlide)} className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border py-3 text-sm font-semibold disabled:opacity-50">
                  {busy === `${nextSlide}:replace` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {T("Add a banner", "Banner जोड़ें")}
                </button>
                <button type="button" disabled={!!busy} onClick={() => void run(`${nextSlide}:ai`, { action: "ai", slot: nextSlide })} className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-brand/40 py-3 text-sm font-semibold text-brand-ink disabled:opacity-50">
                  {busy === `${nextSlide}:ai` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {T("Banner by AI", "AI से banner")}
                </button>
              </div>
              {errHere(nextSlide)}
            </div>
          )}
        </section>
      )}
      {part !== "gallery" && about.length > 0 && <section className="space-y-2"><h3 className="text-sm font-bold">{T("About", "परिचय")}</h3><div className="grid grid-cols-2 gap-2.5">{about.map((s) => tile(s))}</div></section>}
      {part !== "banners" && <section className="space-y-3">
        <h3 className="text-sm font-bold">{T("Gallery — photos & videos", "Gallery — photos और videos")} <span className="font-normal text-muted">({photoN}/{max} photos · {videoN} {videoN === 1 ? "video" : "videos"})</span></h3>
        <p className="text-xs text-muted">{T("Make one album for each program, event or project — its full name, place, state and date — and put in as many photos as you like and its YouTube videos. On your website visitors search the albums and pick a state or a year.", "हर program, event या project का एक album बनाइए: उसका पूरा नाम, जगह, State और तारीख। उसमें जितनी चाहें photos और उसके YouTube videos डालिए। Website पर लोग albums में खोजते हैं और State या साल चुनकर देखते हैं।")}</p>
        {gallery.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2">
            <span className="text-xs font-semibold">{T("Show first on the website", "Website पर पहले क्या दिखे")}</span>
            <div className="ml-auto inline-flex rounded-lg border border-border p-0.5" role="group" aria-label={T("Gallery order", "Gallery का क्रम")}>
              {([[false, T("Newest first", "नई पहले")], [true, T("Oldest first", "पुरानी पहले")]] as const).map(([v, label]) => (
                <button key={String(v)} type="button" disabled={!!busy} aria-pressed={oldFirst === v} onClick={() => { if (oldFirst !== v) void run("order", { action: "order", oldFirst: v }); }}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${oldFirst === v ? "bg-brand text-white" : "text-muted"}`}>{label}</button>
              ))}
            </div>
            <p className="w-full text-[11px] text-muted">{T("Newest first: a new album or photo takes the first place and the earlier ones move down. An album with a date is placed by its date.", "नई पहले: नया album या photo सबसे ऊपर आएगा, पहले वाले नीचे खिसकेंगे। जिस album में तारीख है वह अपनी तारीख के हिसाब से लगेगा।")}</p>
          </div>
        )}
        {prog && <p className="flex items-center gap-2 rounded-xl bg-brand-soft/60 px-3 py-2 text-xs font-semibold text-brand-ink"><LoaderCircle className="h-4 w-4 animate-spin" /> {T(`Adding photo ${prog}…`, `Photo ${prog} जुड़ रही है…`)}</p>}
        {/* A new album first (owner, 21 Dec 2026: it must not be missed): its details, then its photos and videos in its own box. */}
        {formFor === "" ? detailsForm : (
          <button type="button" disabled={!!busy} onClick={() => openForm("")} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-brand/50 py-3 text-sm font-semibold text-brand-ink disabled:opacity-50"><FolderPlus className="h-4 w-4" /> {T("New album (program / event)", "नया album (program / event)")}</button>
        )}
        {/* One box per album: its details, its photos and videos, and its own Add buttons. Photos in no album sit in "Other photos". */}
        {[...groups, ...(loose.length || !groups.length ? [""] : [])].map((g) => {
          const items = g ? inAlbum(g) : loose;
          const a = g ? metaOf(g) : undefined;
          const where = [a?.place ?? "", a?.state ? stateName(a.state, hi) : ""].filter(Boolean).join(", ");
          const when = dateText(a?.date, hi);
          const pN = items.filter((x) => !x.video).length, vN = items.length - pN;
          return (
            <div key={g || "loose"} className="space-y-2.5 rounded-2xl border border-border bg-surface2/60 p-2.5">
              <div className="flex items-start gap-1.5">
                <Images className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-snug [overflow-wrap:anywhere]">{g || (groups.length ? T("Other photos", "बाकी photos") : T("Photos", "Photos"))} <span className="font-normal text-muted">· {pN}{vN ? ` + ${vN} video` : ""}</span></p>
                  {g && (where || when) && <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11.5px] text-muted">{where && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {where}</span>}{when && <span>{when}</span>}</p>}
                  {g && !where && !when && formFor !== g && <button type="button" disabled={!!busy} onClick={() => openForm(g)} className="mt-0.5 text-[11.5px] font-semibold text-brand-ink underline disabled:opacity-50">{T("Add its place, state and date", "जगह, State और तारीख जोड़ें")}</button>}
                </div>
                {g && formFor !== g && <button type="button" disabled={!!busy} onClick={() => openForm(g)} aria-label={T("Edit album details", "Album की details बदलें")} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-surface disabled:opacity-50"><Pencil className="h-3.5 w-3.5" /></button>}
                {g && formFor !== g && <button type="button" disabled={!!busy} onClick={() => { void confirmSheet({ title: items.length ? T("Remove this album?", "ये album हटाएँ?") : T("Remove this empty album?", "ये खाली album हटाएँ?"), body: items.length ? T("Its photos and videos stay on the website, under “Other photos”.", "इसकी photos और videos website पर रहेंगी, “बाकी photos” में।") : undefined, ok: T("Remove", "हटाएँ"), danger: true, hi }).then((yes) => { if (yes) void run("album-form:remove", { action: "album-remove", from: g }); }); }} aria-label={T("Remove album", "Album हटाएँ")} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-surface text-danger disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button>}
              </div>
              {g && formFor === g && detailsForm}
              {items.length > 0 && <div className="grid grid-cols-2 gap-2.5">{items.map((s2) => tile(s2))}</div>}
              {items.length === 0 && <p className="text-xs text-muted">{T("No photos here yet. Add the first ones below.", "अभी यहाँ कोई photo नहीं है। नीचे से जोड़िए।")}</p>}
              {(!full || !videoFull) && (
                <div className="grid grid-cols-3 gap-1.5">
                  <button type="button" disabled={!!busy || full} onClick={() => choose("", g)} className={`${btn} border-dashed py-2.5`}>{busy === "add" && addFor === g && !ytFor ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} {T("Add photos", "Photos जोड़ें")}</button>
                  <button type="button" disabled={!!busy || videoFull} onClick={() => { setYtFor(ytFor === g ? null : g); setYtVal(""); setErr(""); }} className={`${btn} border-dashed py-2.5`}><Video className="h-3.5 w-3.5 text-danger" /> {T("YouTube video", "YouTube video")}</button>
                  <button type="button" disabled={!!busy || full} onClick={() => { addGroup.current = g; setAddFor(g); void run("add-ai", { action: "ai", group: g }); }} className={`${btn} border-dashed py-2.5 text-brand-ink`}>{busy === "add-ai" && addFor === g ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {T("One by AI", "AI से एक")}</button>
                </div>
              )}
              {ytFor === g && !videoFull && (
                <div className="space-y-1.5 rounded-xl bg-surface p-2">
                  <input value={ytVal} onChange={(e) => setYtVal(e.target.value.slice(0, 200))} onKeyDown={(e) => { if (e.key === "Enter") void addVideo(g); }} placeholder="https://youtu.be/…" inputMode="url" autoFocus className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
                  <p className="text-[11px] text-muted">{T("Paste the video’s YouTube link. Only YouTube links work here, so your website stays light and fast. It plays right on your website.", "Video का YouTube link paste करें। यहाँ सिर्फ़ YouTube link चलता है, ताकि website हल्की और तेज़ रहे। Video आपकी website पर ही चलेगा।")}</p>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={!!busy || !ytVal.trim()} onClick={() => void addVideo(g)} className="flex-1 rounded-lg grad-brand py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "add" ? T("Adding…", "जुड़ रहा है…") : T("Add this video", "ये video जोड़ें")}</button>
                    <button type="button" onClick={() => setYtFor(null)} className="rounded-lg border border-border px-3 py-2 text-xs">{T("Cancel", "रहने दें")}</button>
                  </div>
                </div>
              )}
              {err && err.at === "add" && addFor === g && errHere("add")}
            </div>
          );
        })}
        {err && err.at === "add" && ![...groups, ...(loose.length || !groups.length ? [""] : [])].includes(addFor) && errHere("add")}
        {full && <p className="text-xs text-muted">{T(`The gallery holds ${max} photos. Remove one to add another.`, `Gallery में ${max} photos आती हैं। नई जोड़ने के लिए कोई एक हटाएँ।`)}</p>}
        {videoFull && <p className="text-xs text-muted">{T(`The gallery holds ${maxVideos} videos.`, `Gallery में ${maxVideos} videos आते हैं।`)}</p>}
      </section>}
    </div>
  );
}
