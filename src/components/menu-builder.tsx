"use client";

// The numbered menu's editor, shared by AI Training → "मेरा मेनू" (a partner's own layer) and Super Admin → Shubhora AI → Menu
// (Shubhora's layer for every partner). Owner, 29 Nov 2026: "koi 3 menu bhejna chahta hai, koi ek aur add karna chahta hai, koi
// menu ka naam change karna chahta hai — links bhi editable: naam change, hatana". Every change is saved at once as a small
// layer over the one below (bridge/shubhora-menu.mjs): what is not changed here keeps following the layer below.
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, EyeOff, ImagePlus, Link2, LoaderCircle, Plus, RotateCcw, Send, Trash2, X } from "lucide-react";
import {
  MAX_MENU_ITEMS, addItem, addLink, editItemHidden, editItemText, editLink, editWelcome, editWelcomeImage, moveItem, removeLink, visibleItems,
} from "../../bridge/shubhora-menu.mjs";

type Lang = "hi" | "en";
type Src = "built-in" | "shubhora" | "own";
export type MenuLayer = Record<string, unknown>;
type Item = { id: string; custom: boolean; origin: Src; partner: boolean; call: boolean; hidden: boolean; hiddenSrc: Src; chip: Record<Lang, string>; title: Record<Lang, string>; reply: Record<Lang, string>; src: { title: Record<Lang, Src>; reply: Record<Lang, Src> } };
type LinkRow = { key: string; custom: boolean; origin: Src; partner: boolean; name: string; nameSrc: Src; url: string; urlSrc: Src; off: boolean; offSrc: Src };
type Menu = { items: Item[]; links: Record<string, string>; linkSrc: Record<string, string>; linkList: LinkRow[]; welcome: Record<Lang, string>; welcomeSrc: Record<string, Src>; welcomeImage: string; welcomeImageSrc: Src };

type Props = {
  /** This layer as stored (the partner's botMenu, or Super Admin's shubhora_menu). */
  layer: MenuLayer;
  /** The menu with this layer on top, and without it (what "back to Shubhora's" returns to). */
  resolve: (layer: MenuLayer) => Menu;
  below: Menu;
  /** Which layer this editor writes: "own" (a partner) or "shubhora" (Super Admin). */
  mine: "own" | "shubhora";
  /** The language of the texts being edited; `hi` = the editor's own words in Hindi. */
  lang: Lang;
  hi: boolean;
  /** false: the Direct Selling Plan option and its two links are left out (the partner switched the programme off). */
  partner: boolean;
  /** Save the next layer; returns an error to show, or null. */
  onSave: (next: MenuLayer) => Promise<string | null>;
  /** The option opened (for a preview beside the editor). */
  onOpen?: (id: string) => void;
  /** Which half to draw: the welcome line and the options, the links, or both (default). */
  show?: "options" | "links" | "all";
  /** Upload a photo and return its https URL (absent: no photo buttons). */
  onUpload?: (f: File) => Promise<string | null>;
  /** The owner's own files and links (AI Training → files), offered as "+ name" chips beside the menu's links. */
  extraInsert?: { name: string; url: string; file?: boolean }[];
  /** Send the menu as it stands to the owner's own WhatsApp; returns the line to show. */
  onTest?: () => Promise<{ text: string; bad?: boolean }>;
  /** What "talk to a person" answers when its box is left empty (shown as the placeholder). */
  callDefault?: string;
};

const IMG_LINE = /^\[MEDIA\]\s+(https:\/\/\S+)$/i;
const isPdf = (u: string) => /\.pdf(\?|#|$)/i.test(u);
const isPic = (u: string) => /\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(u);

export function MenuBuilder({ layer, resolve, below, mine, lang, hi, partner, onSave, onOpen, show = "all", onUpload, extraInsert = [], onTest, callDefault = "" }: Props) {
  const T = (en: string, h: string) => (hi ? h : en);
  const menu = resolve(layer);
  const [open, setOpenRaw] = useState("");
  const [draft, setDraft] = useState<{ title: string; reply: string }>({ title: "", reply: "" });
  const [linkDraft, setLinkDraft] = useState<Record<string, { name: string; url: string }>>({});
  const [adding, setAdding] = useState<"" | "item" | "link">("");
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [hello, setHello] = useState<string | null>(null);
  const [tested, setTested] = useState<{ text: string; bad?: boolean } | null>(null);

  const all = menu.items.filter((i) => partner || !i.partner);
  const shown = visibleItems(menu, partner) as Item[];
  const hidden = all.filter((i) => i.hidden);
  const ids = menu.items.map((i) => i.id);
  const theirs = mine === "own" ? T("From Shubhora", "Shubhora से") : T("Built-in", "Built-in");
  const yours = mine === "own" ? T("Yours", "आपका") : T("Edited", "बदला हुआ");
  const linksShown = menu.linkList.filter((l) => partner || !l.partner);

  const setOpen = (id: string) => {
    const it = menu.items.find((i) => i.id === id);
    setOpenRaw(id); onOpen?.(id); setNote(null);
    if (it) setDraft({ title: it.title[lang], reply: it.reply[lang] });
  };
  async function save(next: MenuLayer, ok: string, key: string) {
    setBusy(key); setNote(null);
    const err = await onSave(next);
    setBusy("");
    setNote(err ? { text: err, bad: true } : { text: ok });
    return !err;
  }
  const saved = T("✅ Saved. WhatsApp within 5 minutes.", "✅ Save हो गया। WhatsApp पर 5 मिनट में।");
  const belowItem = (id: string) => below.items.find((i) => i.id === id);
  const belowLink = (key: string) => below.linkList.find((l) => l.key === key);
  const edited = (it: Item) => it.src.title[lang] === mine || it.src.reply[lang] === mine || it.hiddenSrc === mine;
  const tag = (own: boolean) => own
    ? <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand-ink">{yours}</span>
    : <span className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-[10px] text-muted">{theirs}</span>;
  const iconBtn = "grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface2 disabled:opacity-30";

  function saveItem(it: Item) {
    const b = belowItem(it.id);
    let next = editItemText(layer, it.id, "title", lang, draft.title, b?.title[lang] ?? "");
    next = editItemText(next, it.id, "reply", lang, draft.reply, b?.reply[lang] ?? "");
    void save(next, saved, it.id);
  }
  const addLine = (line: string) => setDraft((d) => ({ ...d, reply: `${d.reply.replace(/\s+$/, "")}${d.reply.trim() ? "\n" : ""}${line}` }));
  // A PDF or a photo goes as a file ([MEDIA]); anything else as the link itself.
  const insert = (key: string, url: string) => addLine(isPdf(url) || isPic(url) ? `[MEDIA] {${key}}` : `{${key}}`);
  const insertUrl = (url: string, file?: boolean) => addLine(file || isPdf(url) || isPic(url) ? `[MEDIA] ${url}` : url);
  async function upload(f: File | undefined, key: string): Promise<string | null> {
    if (!f || !onUpload) return null;
    setBusy(key); setNote(null);
    const url = await onUpload(f).catch(() => null);
    setBusy("");
    if (!url) setNote({ text: T("The photo did not upload — try again.", "Photo upload नहीं हुई — दोबारा try करें।"), bad: true });
    return url;
  }
  // The photos in the open answer: the "[MEDIA] https://…" lines that are not a PDF, shown as small pictures.
  const pics = draft.reply.split("\n").map((l) => IMG_LINE.exec(l.trim())?.[1] ?? "").filter((u) => u && !isPdf(u));
  const dropPic = (u: string) => setDraft((d) => ({ ...d, reply: d.reply.split("\n").filter((l) => IMG_LINE.exec(l.trim())?.[1] !== u).join("\n") }));
  const helloNow = hello ?? menu.welcome[lang];
  const helloMine = menu.welcomeSrc[lang] === mine || menu.welcomeImageSrc === mine;

  const row = (it: Item, n: number | null) => {
    const isOpen = open === it.id;
    const at = shown.findIndex((x) => x.id === it.id);
    const ownCustom = it.custom && it.origin === mine;
    return (
      <li key={it.id} className={`rounded-xl border border-border ${it.hidden ? "bg-surface2/60" : "bg-bg"}`}>
        <div className="flex items-center gap-1.5 px-2.5 py-2">
          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${it.hidden ? "bg-surface2 text-faint" : "bg-ai/10 text-ai"}`}>{n ?? "–"}</span>
          <button type="button" onClick={() => setOpen(isOpen ? "" : it.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <span className={`min-w-0 flex-1 truncate text-sm font-medium ${it.hidden ? "text-muted line-through" : ""}`}>{it.title[lang]}</span>
            {tag(edited(it) || ownCustom)}
            <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition ${isOpen ? "rotate-180" : ""}`} />
          </button>
          {!it.hidden && <>
            <button type="button" className={iconBtn} disabled={!!busy || at <= 0} aria-label={T("Move up", "ऊपर")}
              onClick={() => void save(moveItem(layer, ids, it.id, -1 * (menu.items.findIndex((x) => x.id === it.id) - menu.items.findIndex((x) => x.id === shown[at - 1]?.id))), T("✅ Order saved.", "✅ क्रम save हो गया।"), "order")}><ArrowUp className="h-4 w-4" /></button>
            <button type="button" className={iconBtn} disabled={!!busy || at < 0 || at >= shown.length - 1} aria-label={T("Move down", "नीचे")}
              onClick={() => void save(moveItem(layer, ids, it.id, menu.items.findIndex((x) => x.id === shown[at + 1]?.id) - menu.items.findIndex((x) => x.id === it.id)), T("✅ Order saved.", "✅ क्रम save हो गया।"), "order")}><ArrowDown className="h-4 w-4" /></button>
          </>}
          {it.hidden && (
            <button type="button" disabled={!!busy || shown.length >= MAX_MENU_ITEMS} onClick={() => void save(editItemHidden(layer, it.id, belowItem(it.id)?.hidden ? false : null), T("✅ Back in the menu.", "✅ मेनू में वापस आ गया।"), it.id)}
              className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40">{T("Bring back", "वापस लाएँ")}</button>
          )}
        </div>
        {isOpen && (
          <div className="space-y-2 border-t border-border p-2.5">
            <label className="block text-[11px] font-semibold text-muted">{T("Name in the menu", "मेनू में नाम")}
              <input value={draft.title} maxLength={60} onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-normal text-ink outline-none focus:border-brand" />
            </label>
            {it.call ? (<>
              <label className="block text-[11px] font-semibold text-muted">{T("What the customer gets", "Customer को क्या जाए")}
                <textarea value={draft.reply} onChange={(e) => setDraft({ ...draft, reply: e.target.value })} rows={3} maxLength={600} placeholder={callDefault}
                  className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-normal leading-snug text-ink outline-none focus:border-brand" />
              </label>
              <p className="text-[11px] text-muted">{T("This number also sends you an alert on WhatsApp. Leave the box empty for the usual line (shown in grey).", "इस नंबर पर आपको WhatsApp पर alert भी जाता है। खाली छोड़ें तो ऊपर grey में दिख रही line जाएगी।")}</p>
            </>) : (<>
              <label className="block text-[11px] font-semibold text-muted">{T("Answer to this number", "इस नंबर का जवाब")}
                <textarea value={draft.reply} onChange={(e) => setDraft({ ...draft, reply: e.target.value })} rows={9} maxLength={1500}
                  className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-normal leading-snug text-ink outline-none focus:border-brand" />
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted">{T("Add a link:", "Link जोड़ें:")}</span>
                <button type="button" onClick={() => setDraft((d) => ({ ...d, reply: `${d.reply.replace(/\s+$/, "")}\n{join}` }))} className="rounded-full border border-border px-2 py-0.5 text-[11px]">+ {T("Joining link", "Joining link")}</button>
                {linksShown.filter((l) => !l.off).map((l) => (
                  <button key={l.key} type="button" onClick={() => insert(l.key, l.url)} className="rounded-full border border-border px-2 py-0.5 text-[11px]">+ {l.name}</button>
                ))}
                {extraInsert.map((f) => (
                  <button key={f.url} type="button" onClick={() => insertUrl(f.url, f.file)} className="rounded-full border border-border px-2 py-0.5 text-[11px]">+ {f.name}</button>
                ))}
              </div>
              {(onUpload || pics.length > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {pics.map((u) => (
                    <span key={u} className="inline-flex items-center gap-1 rounded-xl border border-border p-1 pr-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="h-10 w-10 rounded-lg object-cover" />
                      <button type="button" onClick={() => dropPic(u)} className="text-muted" aria-label={T("Remove the photo", "Photo हटाएँ")}><X className="h-4 w-4" /></button>
                    </span>
                  ))}
                  {onUpload && pics.length < 3 && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold">
                      {busy === `pic-${it.id}` ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />} {T("Add a photo", "Photo लगाएँ")}
                      <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; const u = await upload(f, `pic-${it.id}`); if (u) insertUrl(u, true); }} />
                    </label>
                  )}
                </div>
              )}
              <p className="text-[11px] text-muted">{T("{join} = your joining link. A PDF goes as a file ([MEDIA]). A line whose link is switched off is left out by itself.", "{join} = आपका joining link। PDF फ़ाइल बनकर जाती है ([MEDIA])। जिस link को बंद किया है, उसकी लाइन अपने-आप हट जाती है।")}</p>
            </>)}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={!!busy || !draft.title.trim() || (draft.title.trim() === it.title[lang].trim() && draft.reply.trim() === it.reply[lang].trim())}
                onClick={() => saveItem(it)} className="inline-flex items-center gap-1.5 rounded-lg grad-brand px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50">
                {busy === it.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {T("Save", "सेव करें")}
              </button>
              {!it.hidden && (
                <button type="button" disabled={!!busy || shown.length <= 1} onClick={() => { void save(editItemHidden(layer, it.id, true), ownCustom ? T("✅ Deleted.", "✅ हटा दिया।") : T("✅ Taken out of the menu.", "✅ मेनू से हटा दिया।"), it.id); setOpenRaw(""); }}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-danger disabled:opacity-40">
                  {ownCustom ? <Trash2 className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} {T("Remove from the menu", "मेनू से हटाएँ")}
                </button>
              )}
              {!it.custom || it.origin !== mine ? (it.src.title[lang] === mine || it.src.reply[lang] === mine) && (
                <button type="button" disabled={!!busy} onClick={() => {
                  const b = belowItem(it.id);
                  void save(editItemText(editItemText(layer, it.id, "title", lang, null), it.id, "reply", lang, null), mine === "own" ? T("✅ Shubhora's text is back.", "✅ Shubhora वाला text वापस लग गया।") : T("✅ Built-in text is back.", "✅ Built-in text वापस।"), it.id);
                  if (b) setDraft({ title: b.title[lang], reply: b.reply[lang] });
                }} className="inline-flex items-center gap-1 text-xs font-semibold text-muted underline"><RotateCcw className="h-3.5 w-3.5" /> {mine === "own" ? T("Shubhora's text", "Shubhora वाला वापस") : T("Built-in text", "Built-in वापस")}</button>
              ) : null}
            </div>
          </div>
        )}
      </li>
    );
  };

  const optionsOn = show !== "links", linksOn = show !== "options";
  return (
    <div className="space-y-3">
      {optionsOn && (<>
      {/* The welcome: the first line of the menu, and a photo that goes with it on a new chat. */}
      <div className="space-y-2 rounded-xl border border-border bg-bg p-2.5">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-sm font-semibold">{T("Welcome line", "Welcome की लाइन")}</p>
          {tag(helloMine)}
        </div>
        <textarea value={helloNow} onChange={(e) => setHello(e.target.value)} rows={2} maxLength={400}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13px] leading-snug outline-none focus:border-brand" />
        <p className="text-[11px] text-muted">{T("{seller} = your first name. The question “what would you like to know?” and the options below follow it by themselves.", "{seller} = आपका नाम। इसके नीचे “आप किस बारे में जानना चाहते हैं?” और नीचे वाले options अपने-आप लगते हैं।")}</p>
        <div className="flex flex-wrap items-center gap-2">
          {menu.welcomeImage ? (
            <span className="inline-flex items-center gap-1 rounded-xl border border-border p-1 pr-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={menu.welcomeImage} alt="" className="h-10 w-10 rounded-lg object-cover" />
              <button type="button" disabled={!!busy} onClick={() => void save(editWelcomeImage(layer, below.welcomeImage ? "" : null), T("✅ Photo removed.", "✅ Photo हटा दी।"), "hello-pic")} className="text-muted" aria-label={T("Remove the photo", "Photo हटाएँ")}><X className="h-4 w-4" /></button>
            </span>
          ) : onUpload ? (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold">
              {busy === "hello-pic" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />} {T("Add a welcome photo", "Welcome photo लगाएँ")}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; const u = await upload(f, "hello-pic"); if (u) void save(editWelcomeImage(layer, u), T("✅ Photo saved — it goes with the menu on a new chat.", "✅ Photo save हो गई — नई chat में मेनू के साथ जाएगी।"), "hello-pic"); }} />
            </label>
          ) : null}
          {hello !== null && hello.trim() && hello.trim() !== menu.welcome[lang].trim() && (
            <button type="button" disabled={!!busy} onClick={async () => { if (await save(editWelcome(layer, lang, hello, below.welcome[lang]), saved, "hello")) setHello(null); }}
              className="inline-flex items-center gap-1.5 rounded-lg grad-brand px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50">
              {busy === "hello" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {T("Save", "सेव करें")}
            </button>
          )}
          {menu.welcomeSrc[lang] === mine && (
            <button type="button" disabled={!!busy} onClick={async () => { if (await save(editWelcome(layer, lang, null), mine === "own" ? T("✅ Shubhora's line is back.", "✅ Shubhora वाली लाइन वापस।") : T("✅ Built-in line is back.", "✅ Built-in लाइन वापस।"), "hello")) setHello(null); }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted underline"><RotateCcw className="h-3.5 w-3.5" /> {mine === "own" ? T("Shubhora's line", "Shubhora वाली वापस") : T("Built-in line", "Built-in वापस")}</button>
          )}
          {onTest && (
            <button type="button" disabled={!!busy} onClick={async () => { setBusy("test"); setTested(null); const r = await onTest().catch(() => ({ text: T("Could not send — try again.", "नहीं भेज पाया — दोबारा try करें।"), bad: true })); setBusy(""); setTested(r); }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50">
              {busy === "test" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} {T("Test on my WhatsApp", "मेरे WhatsApp पर test करें")}
            </button>
          )}
        </div>
        {tested && <p className={`whitespace-pre-line rounded-xl px-3 py-2 text-xs ${tested.bad ? "bg-danger/10 text-danger" : "bg-good/10 text-ink"}`}>{tested.text}</p>}
      </div>

      <p className="text-[11px] font-semibold text-muted">{T("Options — tap one to change its name and answer", "Options — नाम और जवाब बदलने के लिए किसी पर टैप करें")}</p>
      <ul className="space-y-1.5">{shown.map((it, n) => row(it, n + 1))}</ul>

      {adding === "item" ? (
        <div className="flex gap-1.5 rounded-xl border border-dashed border-brand/50 bg-brand-soft/30 p-2">
          <input autoFocus value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} placeholder={T("Name of the new option", "नए option का नाम")}
            className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand" />
          <button type="button" disabled={!!busy || !newName.trim()} onClick={async () => {
            const both = (v: string) => (lang === "hi" ? { hi: v, en: "" } : { hi: "", en: v });
            const r = addItem(layer, both(newName.trim()), both(""), ids);
            if (await save(r.layer, T("✅ Added — now write its answer.", "✅ जुड़ गया — अब इसका जवाब लिखें।"), "add")) {
              setAdding(""); setNewName(""); setOpenRaw(r.id); onOpen?.(r.id); setDraft({ title: newName.trim(), reply: "" });
            }
          }} className="rounded-lg grad-brand px-3 text-xs font-semibold text-white disabled:opacity-50">{busy === "add" ? "…" : T("Add", "जोड़ें")}</button>
          <button type="button" onClick={() => { setAdding(""); setNewName(""); }} className="px-1 text-xs text-muted">{T("Cancel", "रद्द")}</button>
        </div>
      ) : (
        <button type="button" disabled={shown.length >= MAX_MENU_ITEMS} onClick={() => { setAdding("item"); setNote(null); }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2 text-xs font-semibold disabled:opacity-40">
          <Plus className="h-3.5 w-3.5" /> {shown.length >= MAX_MENU_ITEMS ? T("9 options at most", "ज़्यादा से ज़्यादा 9 option") : T("Add an option", "नया option जोड़ें")}
        </button>
      )}

      {hidden.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-muted">{T("Taken out of the menu", "मेनू से हटाए गए")}</p>
          <ul className="space-y-1.5">{hidden.map((it) => row(it, null))}</ul>
        </div>
      )}

      </>)}

      {linksOn && (
      <div className={`space-y-1.5 ${optionsOn ? "border-t border-border pt-3" : ""}`}>
        <p className="flex items-center gap-1.5 text-xs font-semibold"><Link2 className="h-3.5 w-3.5 text-brand" /> {mine === "own" ? T("From Shubhora — its PDF and videos", "Shubhora से लगे हुए — PDF और video") : T("PDF and videos the AI sends", "AI जो PDF और video भेजता है")}</p>
        {linksShown.map((l) => {
          const d = linkDraft[l.key];
          const name = d?.name ?? l.name, url = d?.url ?? l.url;
          const dirty = !!d && (name.trim() !== l.name || url.trim() !== l.url);
          const ownLink = l.custom && l.origin === mine;
          const changed = l.nameSrc === mine || l.urlSrc === mine || l.offSrc === mine;
          const b = belowLink(l.key);
          return (
            <div key={l.key} className={`rounded-xl border border-border p-2 ${l.off ? "bg-surface2/60" : "bg-bg"}`}>
              <div className="flex items-center gap-2">
                <input value={name} maxLength={60} onChange={(e) => setLinkDraft({ ...linkDraft, [l.key]: { name: e.target.value, url } })}
                  className={`min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[12px] font-semibold outline-none hover:border-border focus:border-brand ${l.off ? "text-muted line-through" : ""}`} aria-label={T("Name", "नाम")} />
                {tag(changed || ownLink)}
                <button type="button" disabled={!!busy} onClick={() => void save(editLink(layer, l.key, "off", !l.off, b?.off ?? false), l.off ? T("✅ The link is sent again.", "✅ Link फिर से जाएगा।") : T("✅ The link is off — its lines are left out.", "✅ Link बंद — उसकी लाइनें नहीं जाएँगी।"), l.key)}
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${l.off ? "border border-border text-muted" : "bg-good/15 text-good"}`}>{l.off ? T("Off", "बंद") : T("On", "चालू")}</button>
              </div>
              <div className="mt-1 flex gap-1.5">
                <input value={url} onChange={(e) => setLinkDraft({ ...linkDraft, [l.key]: { name, url: e.target.value } })} inputMode="url" autoCapitalize="none" spellCheck={false}
                  className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-brand" />
                {dirty && (
                  <button type="button" disabled={!!busy || !name.trim() || !/^https?:\/\/\S+$/i.test(url.trim())}
                    onClick={async () => {
                      let next = layer;
                      if (name.trim() !== l.name) next = editLink(next, l.key, "name", name.trim(), b?.name);
                      if (url.trim() !== l.url) next = editLink(next, l.key, "url", url.trim(), b?.url);
                      if (await save(next, T("✅ Link saved.", "✅ Link save हो गया।"), l.key)) setLinkDraft((x) => { const n = { ...x }; delete n[l.key]; return n; });
                    }} className="shrink-0 rounded-lg grad-brand px-3 text-xs font-semibold text-white disabled:opacity-50">{busy === l.key ? "…" : T("Save", "सेव")}</button>
                )}
                {!dirty && ownLink && (
                  <button type="button" disabled={!!busy} onClick={() => void save(removeLink(layer, l.key), T("✅ Link deleted.", "✅ Link हटा दिया।"), l.key)}
                    className="shrink-0 px-1.5 text-danger" aria-label={T("Delete", "हटाएँ")}><Trash2 className="h-4 w-4" /></button>
                )}
                {!dirty && !ownLink && changed && (
                  <button type="button" disabled={!!busy} onClick={() => {
                    let next = editLink(layer, l.key, "url", null, undefined);
                    next = editLink(next, l.key, "name", null, undefined);
                    next = editLink(next, l.key, "off", null, undefined);
                    void save(next, mine === "own" ? T("✅ Shubhora's link is back.", "✅ Shubhora वाला link वापस।") : T("✅ Built-in link is back.", "✅ Built-in link वापस।"), l.key);
                  }} className="shrink-0 px-1.5 text-muted" aria-label={mine === "own" ? T("Shubhora's link", "Shubhora वाला link") : T("Built-in link", "Built-in link")}><RotateCcw className="h-4 w-4" /></button>
                )}
              </div>
            </div>
          );
        })}
        {adding === "link" ? (
          <div className="space-y-1.5 rounded-xl border border-dashed border-brand/50 bg-brand-soft/30 p-2">
            <input autoFocus value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} placeholder={T("Name (e.g. Price list PDF)", "नाम (जैसे Price list PDF)")}
              className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand" />
            <div className="flex gap-1.5">
              <input value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://…" inputMode="url" autoCapitalize="none" spellCheck={false}
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-brand" />
              <button type="button" disabled={!!busy || !newName.trim() || !/^https?:\/\/\S+$/i.test(newUrl.trim())} onClick={async () => {
                const r = addLink(layer, newName.trim(), newUrl.trim(), menu.linkList.map((x) => x.key));
                if (await save(r.layer, T("✅ Link added — put it in an answer with “+ its name”.", "✅ Link जुड़ गया — किसी जवाब में “+ उसका नाम” दबाकर लगाएँ।"), "addlink")) { setAdding(""); setNewName(""); setNewUrl(""); }
              }} className="rounded-lg grad-brand px-3 text-xs font-semibold text-white disabled:opacity-50">{busy === "addlink" ? "…" : T("Add", "जोड़ें")}</button>
              <button type="button" onClick={() => { setAdding(""); setNewName(""); setNewUrl(""); }} className="px-1 text-xs text-muted">{T("Cancel", "रद्द")}</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => { setAdding("link"); setNewName(""); setNewUrl(""); setNote(null); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2 text-xs font-semibold">
            <Plus className="h-3.5 w-3.5" /> {T("Add a link / PDF", "नया link / PDF जोड़ें")}
          </button>
        )}
      </div>
      )}
      {note && <p className={`text-xs font-semibold ${note.bad ? "text-danger" : "text-good"}`}>{note.text}</p>}
    </div>
  );
}
