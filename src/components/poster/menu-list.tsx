"use client";
// Editor → Header → Menu & pages (owner, 22 Dec 2026: "edit itna easy ho ki naya banda bhi kar paaye … simple, khachpach nahi, classic").
// One plain row for each line of the menu: hold ⠿ to move it, tap ⋮ for everything else, each said in words. One "+ Add to menu"
// button makes any kind of line: a new page, a link to another website, a part of the home page. The rules are in lib/site-header.ts
// (menuDraft / menuOps); a new page, a page's own name and a removed page are kept at once by the editor, the rest goes with Save.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { CornerDownRight, ExternalLink, FileText, GripVertical, LayoutList, MoreVertical, Plus } from "lucide-react";
import { HEADER_LIMITS, isTarget, menuOps, menuUrl, type Leaf, type MenuTarget, type NewPageKind, type Sub } from "@/lib/site-header";
import type { PanelPage } from "@/components/poster/header-panel";

export type HomePart = { /** "blk:…", "hk:…" or "sec:…" (lib/site-header.ts MenuTarget). */ id: string; label: string };
type Props = {
  hi: boolean;
  draft: Leaf[];
  onMenu: (m: Leaf[]) => void;
  pages: PanelPage[];
  /** The parts of the home page a line can lead to. */
  homeParts: HomePart[];
  /** A line made on another design: the part that stands for it now ("" = none). */
  partNow?: (sec: string) => string;
  dropdowns: boolean;
  onAddPage: (label: string, under: string, kind: NewPageKind) => Promise<string>;
  onRenamePage: (id: string, label: string) => Promise<string>;
  onDeletePage: (id: string) => Promise<string>;
  onEditPage: (id: string) => void;
  onShowPage: (id: string) => void;
};

const FIELD = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand";
const BTN = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-semibold text-ink hover:bg-brand-soft/40 disabled:opacity-40";
const GO = "inline-flex items-center justify-center rounded-lg grad-brand px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-60";
const ACT = "flex w-full items-center rounded-lg px-3 py-2 text-left text-[13px] font-medium text-ink hover:bg-brand-soft/50 disabled:opacity-40";
const squeeze = (s: string) => s.replace(/\s+/g, " ").trim();
const lineId = () => `x-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function MenuList(p: Props) {
  const { hi, draft, pages } = p;
  const T = (en: string, hin: string) => (hi ? hin : en);
  const pageOf = (id: string) => pages.find((x) => x.id === id);
  const partOf = (sec: string) => { const now = (sec && p.partNow?.(sec)) || sec; return p.homeParts.find((x) => x.id === now); };
  /** A part's words as a menu name: "What customers say · Reviews" (its heading · its kind) gives the heading, short enough for the menu. */
  const partName = (sec: string) => Array.from((partOf(sec)?.label ?? "").split(" · ")[0]).slice(0, HEADER_LIMITS.label).join("").trim();
  const nameOf = (l: Sub) => l.label || pageOf(l.page)?.label || l.page;
  /** Whose ⋮ is open, and what it shows: its list of actions, the names, or "put under". */
  const [open, setOpen] = useState<{ id: string; view: "acts" | "name" | "under" } | null>(null);
  const [f, setF] = useState({ name: "", short: "", url: "", sec: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const close = () => { setOpen(null); setErr(""); };
  const show = (l: Sub, view: "acts" | "name" | "under") => {
    setErr(""); setOpen({ id: l.page, view });
    if (view === "name") setF({ name: isTarget(l) ? l.label ?? "" : pageOf(l.page)?.label ?? "", short: l.label ?? "", url: l.url ?? "", sec: l.sec ?? "" });
  };
  const taken = (label: string, but = "") => pages.some((x) => x.id !== but && x.label.toLowerCase() === label.toLowerCase());
  const badUrl = T("This address does not look right. Example: www.mysite.com", "यह address ठीक नहीं लगता। जैसे: www.mysite.com");

  /* ---------------- moving: hold ⠿ and drag; the arrow keys do the same ---------------- */
  const listRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ parent: string; from: number; to: number } | null>(null);
  const rowsOf = (parent: string) => Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-line-of]") ?? []).filter((el) => el.dataset.lineOf === parent);
  const placeAt = (parent: string, y: number) => {
    const rows = rowsOf(parent);
    const n = rows.findIndex((el) => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return n < 0 ? rows.length : n;   // the gap the line would drop into (0 … rows.length)
  };
  const grip = (l: Sub, parent: string, at: number, count: number) => (
    <button type="button" disabled={count < 2} aria-label={T(`Move “${nameOf(l)}”: hold and drag, or use the up and down keys`, `“${nameOf(l)}” का क्रम बदलें: पकड़कर खींचें, या ऊपर-नीचे key दबाएँ`)} title={T("Hold and drag to move", "क्रम बदलने के लिए पकड़कर खींचें")}
      className="grid h-10 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-brand-soft/50 hover:text-brand-ink active:cursor-grabbing disabled:cursor-default disabled:opacity-30"
      onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); close(); setDrag({ parent, from: at, to: at }); }}
      onPointerMove={(e) => { if (drag) { const to = placeAt(drag.parent, e.clientY); if (to !== drag.to) setDrag({ ...drag, to }); } }}
      onPointerUp={() => { if (!drag) return; const to = drag.to > drag.from ? drag.to - 1 : drag.to; setDrag(null); if (to !== drag.from) p.onMenu(menuOps.drag(draft, drag.parent, drag.from, to)); }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => { const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (d) { e.preventDefault(); p.onMenu(menuOps.drag(draft, parent, at, at + d)); } }}>
      <GripVertical className="h-4 w-4" />
    </button>
  );
  /** The line that shows where a dragged row will land. */
  const gap = (parent: string, n: number) => (drag && drag.parent === parent && drag.to === n && n !== drag.from && n !== drag.from + 1 ? <div aria-hidden="true" className="mx-2 h-[3px] rounded-full bg-brand" /> : null);

  /* ---------------- what ⋮ does ---------------- */
  const saveName = async (l: Sub) => {
    const name = squeeze(f.name), short = squeeze(f.short), pg = pageOf(l.page);
    if (isTarget(l)) {
      if (!name) return setErr(T("Write its name.", "इसका नाम लिखें।"));
      const url = l.url ? menuUrl(f.url) : "";
      if (l.url && !url) return setErr(badUrl);
      p.onMenu(menuOps.retarget(draft, l.page, name, l.url ? { url } : { sec: f.sec })); return close();
    }
    if (pg?.own && name && name !== pg.label) {
      if (taken(name, l.page)) return setErr(T("A page with this name is already there.", "इस नाम का page पहले से है।"));
      setBusy(true); setErr("");
      const bad = await p.onRenamePage(l.page, name).catch(() => T("Could not rename. Try again.", "नाम नहीं बदला। दोबारा कोशिश करें।"));
      setBusy(false);
      if (bad) return setErr(bad);
    }
    if (short !== (l.label ?? "")) p.onMenu(menuOps.label(draft, l.page, short));
    close();
  };
  const remove = async (l: Sub) => {
    if (isTarget(l)) { p.onMenu(menuOps.drop(draft, l.page)); return close(); }
    if (!(await confirmSheet({ title: T(`Remove the page “${pageOf(l.page)?.label ?? ""}” from your website?`, `“${pageOf(l.page)?.label ?? ""}” page website से हटा दें?`), body: T("Its words and photos go with it.", "उसके शब्द और photos भी हट जाएँगे।"), ok: T("Remove", "हटाएँ"), danger: true, hi }))) return;
    setBusy(true); setErr("");
    const bad = await p.onDeletePage(l.page).catch(() => T("Could not remove. Try again.", "नहीं हटा। दोबारा कोशिश करें।"));
    setBusy(false);
    if (bad) setErr(bad); else close();
  };
  const partSelect = (value: string, on: (v: string) => void) => (
    <label className="block text-[12px] font-semibold text-muted">{T("Which part of the home page", "Home page का कौन सा हिस्सा")}
      <select className={`${FIELD} mt-1`} value={partOf(value)?.id ?? value} onChange={(e) => on(e.target.value)}>
        {!partOf(value) && <option value={value}>{T("— choose —", "— चुनें —")}</option>}
        {p.homeParts.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
      </select>
    </label>
  );
  const errLine = err && <p role="alert" className="text-[12px] font-semibold text-danger">{err}</p>;

  const panel = (l: Leaf, parent: string, at: number, count: number) => {
    if (open?.id !== l.page) return null;
    const pg = pageOf(l.page), own = isTarget(l), kids = l.items?.length ?? 0;
    const box = (body: ReactNode) => <div className="space-y-2 border-t border-border bg-surface2/60 p-2.5">{body}</div>;
    if (open.view === "name") return box(<>
      <label className="block text-[12px] font-semibold text-muted">{own ? T("Name in the menu", "Menu में नाम") : pg?.own ? T("Page name", "Page का नाम") : T("Name in the menu (empty = the page's own name)", "Menu में नाम (खाली = page का अपना नाम)")}
        <input autoFocus className={`${FIELD} mt-1`} maxLength={own || !pg?.own ? HEADER_LIMITS.label : 40} value={own || pg?.own ? f.name : f.short} placeholder={own || pg?.own ? "" : pg?.label}
          onChange={(e) => { setErr(""); setF(own || pg?.own ? { ...f, name: e.target.value } : { ...f, short: e.target.value }); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void saveName(l); } if (e.key === "Escape") close(); }} /></label>
      {pg?.own && !own && <label className="block text-[12px] font-semibold text-muted">{T("Shorter name for the menu only (optional)", "सिर्फ़ menu के लिए छोटा नाम (ज़रूरी नहीं)")}
        <input className={`${FIELD} mt-1`} maxLength={HEADER_LIMITS.label} value={f.short} onChange={(e) => setF({ ...f, short: e.target.value })} /></label>}
      {l.url && <label className="block text-[12px] font-semibold text-muted">{T("Website address", "Website का address")}
        <input className={`${FIELD} mt-1`} inputMode="url" value={f.url} onChange={(e) => { setErr(""); setF({ ...f, url: e.target.value }); }} /></label>}
      {l.sec && partSelect(f.sec, (v) => setF({ ...f, sec: v }))}
      {errLine}
      <div className="flex gap-2"><button type="button" disabled={busy} className={GO} onClick={() => void saveName(l)}>{busy ? T("Saving…", "बदल रहा है…") : T("Done", "हो गया")}</button><button type="button" disabled={busy} className={BTN} onClick={close}>{T("Cancel", "रहने दें")}</button></div>
    </>);
    if (open.view === "under") {
      const hosts = draft.filter((it) => it.page !== l.page && !isTarget(it) && !it.off && (it.items?.length ?? 0) < HEADER_LIMITS.children && it.page !== parent);
      return box(<>
        <p className="text-[12.5px] font-semibold">{T(`Open “${nameOf(l)}” from the list under which page?`, `“${nameOf(l)}” किस page के नीचे खुले?`)}</p>
        <div className="grid gap-1">{hosts.map((it) => <button key={it.page} type="button" className={`${ACT} border border-border bg-surface`} onClick={() => { p.onMenu(menuOps.under(draft, l.page, it.page)); close(); }}>{nameOf(it)}</button>)}</div>
        <button type="button" className={BTN} onClick={() => show(l, "acts")}>{T("← Back", "← पीछे")}</button>
      </>);
    }
    return (
      <div className="border-t border-border bg-surface2/60 p-1.5">
        {!own && <button type="button" className={ACT} onClick={() => p.onEditPage(l.page)}>{T("Change its text and photos", "इसका text और photo बदलें")}</button>}
        <button type="button" className={ACT} onClick={() => show(l, "name")}>{l.url ? T("Change name or address", "नाम या address बदलें") : l.sec ? T("Change name or part", "नाम या हिस्सा बदलें") : T("Change name", "नाम बदलें")}</button>
        {!parent && <button type="button" className={ACT} onClick={() => { p.onMenu(menuOps.off(draft, l.page, !l.off)); close(); }}>{l.off ? T("Show in the menu", "Menu में दिखाएँ") : own ? T("Hide from the menu", "Menu से छुपाएँ") : T("Hide from the menu (the page stays)", "Menu से छुपाएँ (page बना रहेगा)")}</button>}
        <button type="button" className={ACT} disabled={at === 0} onClick={() => p.onMenu(menuOps.drag(draft, parent, at, at - 1))}>{T("Move up", "ऊपर करें")}</button>
        <button type="button" className={ACT} disabled={at === count - 1} onClick={() => p.onMenu(menuOps.drag(draft, parent, at, at + 1))}>{T("Move down", "नीचे करें")}</button>
        {parent
          ? <button type="button" className={ACT} onClick={() => { p.onMenu(menuOps.under(draft, l.page, "")); close(); }}>{T(`Take out from under “${nameOf(draft.find((x) => x.page === parent) ?? { page: parent })}”`, `“${nameOf(draft.find((x) => x.page === parent) ?? { page: parent })}” के नीचे से बाहर निकालें`)}</button>
          : p.dropdowns && !kids && draft.length > 1 && <button type="button" className={ACT} onClick={() => show(l, "under")}>{T("Put under another page", "किसी और page के नीचे रखें")}</button>}
        {!parent && p.dropdowns && !own && !l.off && kids < HEADER_LIMITS.children && <button type="button" className={ACT} onClick={() => openAdd(l.page)}>{T("Add something under this", "इसके नीचे कुछ जोड़ें")}</button>}
        {(own || pg?.own) && <button type="button" disabled={busy} className={`${ACT} !text-danger`} onClick={() => void remove(l)}>{busy ? T("Removing…", "हट रहा है…") : own ? T("Remove from the menu", "Menu से हटाएँ") : T("Delete the page", "Page हटाएँ")}</button>}
        {errLine}
      </div>
    );
  };

  /** What a line says about itself when the website does not show it as it stands. */
  const note = (l: Leaf) => {
    const st = pageOf(l.page)?.state;
    const words = l.sec && !partOf(l.sec) ? T("This part is not on the home page now, so the line is not shown.", "यह हिस्सा अभी home page पर नहीं है, इसलिए यह लाइन नहीं दिखती।")
      : st === "hidden" ? T("This page is switched off.", "यह page बंद है।") : st === "empty" ? T("This page is empty, so it is not shown yet.", "यह page खाली है, इसलिए अभी नहीं दिखता।")
      : st === "updates" ? T("Shows by itself once you make a daily poster.", "रोज़ का poster बनते ही अपने-आप दिखेगा।") : "";
    if (!words) return null;
    return <p className="px-3 pb-2 text-[11.5px] leading-snug text-[#8a5a00]">{words}{" "}
      {st === "hidden" && <button type="button" className="font-semibold text-brand-ink underline" onClick={() => p.onShowPage(l.page)}>{T("Switch it on", "चालू करें")}</button>}
      {st === "empty" && <button type="button" className="font-semibold text-brand-ink underline" onClick={() => p.onEditPage(l.page)}>{T("Write on it", "इस पर लिखें")}</button>}</p>;
  };
  const row = (l: Leaf, parent: string, at: number, count: number) => {
    const on = open?.id === l.page, sub = l.url ? l.url.replace(/^https?:\/\/(www\.)?/i, "") : l.sec ? T("Part of the home page", "Home page का हिस्सा") : l.label && pageOf(l.page) && l.label !== pageOf(l.page)!.label ? T(`Page: ${pageOf(l.page)!.label}`, `Page: ${pageOf(l.page)!.label}`) : "";
    return (
      <>
        <div className="flex items-center gap-1 py-0.5 pl-1 pr-1.5">
          {grip(l, parent, at, count)}
          {parent && <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />}
          <button type="button" aria-expanded={on} onClick={() => (on ? close() : show(l, "acts"))} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left">
            <span className="min-w-0 flex-1"><span className={`block truncate text-[14px] font-semibold ${l.off ? "text-muted" : "text-ink"}`}>{nameOf(l)}</span>{sub && <span className="block truncate text-[11.5px] text-muted">{sub}</span>}</span>
            {l.off && <span className="shrink-0 rounded bg-ink/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-muted">{T("hidden", "छुपा है")}</span>}
            {l.url && <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />}
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink hover:bg-brand-soft/50"><MoreVertical className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{T("Options", "विकल्प")}</span></span>
          </button>
        </div>
        {note(l)}
        {panel(l, parent, at, count)}
      </>
    );
  };

  /* ---------------- the one Add button ---------------- */
  type What = "" | "page" | "link" | "part";
  // `at`: the line the box was opened from ("" = the Add button under the list). The box is drawn right there (owner, 22 Dec 2026:
  // "Add something under this — ye link work nahi kar raha": it opened under the whole list, out of sight, so nothing seemed to happen).
  const [add, setAdd] = useState<{ what: What; under: string; at: string } | null>(null);
  const addRef = useRef<HTMLDivElement>(null);
  const addAt = add ? add.at : null;
  useEffect(() => { if (addAt !== null) addRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [addAt]);
  const [n, setN] = useState({ name: "", url: "", sec: "", kind: "text" as NewPageKind });
  const [added, setAdded] = useState<{ name: string; page: boolean } | null>(null);
  const openAdd = (under: string) => { close(); setAdded(null); setN({ name: "", url: "", sec: "", kind: "text" }); setAdd({ what: "", under, at: under }); };
  const doAdd = async () => {
    if (!add) return;
    const name = squeeze(n.name);
    if (add.what === "part" && !partOf(n.sec)) return setErr(T("Choose a part first.", "पहले हिस्सा चुनें।"));
    if (!name) return setErr(T("Write a name.", "नाम लिखें।"));
    if (add.what === "page") {
      if (taken(name)) return setErr(T("A page with this name is already there.", "इस नाम का page पहले से है।"));
      setBusy(true); setErr("");
      const bad = await p.onAddPage(name, add.under, n.kind).catch(() => T("Could not add the page. Try again.", "Page नहीं जुड़ा। दोबारा कोशिश करें।"));
      setBusy(false);
      if (bad) return setErr(bad);
    } else {
      const to: MenuTarget = add.what === "link" ? { url: menuUrl(n.url) } : { sec: n.sec };
      if (add.what === "link" && !to.url) return setErr(badUrl);
      p.onMenu(menuOps.add(draft, { page: lineId(), label: Array.from(name).slice(0, HEADER_LIMITS.label).join(""), ...to }, add.under));
    }
    setErr(""); setAdded({ name, page: add.what === "page" }); setAdd(null);
  };
  const newPage = added?.page ? pages.find((x) => x.label === added.name) : undefined;
  const hosts = p.dropdowns ? draft.filter((it) => !isTarget(it) && !it.off && (it.items?.length ?? 0) < HEADER_LIMITS.children) : [];
  const full = pages.length >= 29;
  const CHOICES: [What, typeof FileText, string, string, boolean][] = [
    ["page", FileText, T("New page", "नया page"), full ? T("Your website already has its 30 pages", "Website पर 30 pages हो चुके हैं") : T("Text, photos or products", "Text, photos या products"), !full],
    ["link", ExternalLink, T("Link to another website", "दूसरी website का link"), T("Booking, YouTube, online store…", "Booking, YouTube, online store…"), true],
    ["part", LayoutList, T("A part of the home page", "Home page का कोई हिस्सा"), p.homeParts.length ? T("A tap goes straight to it", "दबाते ही सीधे वहीं पहुँचे") : T("The home page has no parts yet", "Home page पर अभी कोई हिस्सा नहीं है"), p.homeParts.length > 0],
  ];
  /** The line the box hangs under, when it was opened from one that is still in the menu. */
  const addHost = add && add.at ? draft.find((x) => x.page === add.at) : undefined;
  const addBox = add && (
    <div ref={addRef} className="scroll-mt-24 space-y-2.5 rounded-xl border border-brand bg-brand-soft/20 p-3">
      <p className="text-[13.5px] font-semibold text-ink">{add.what ? CHOICES.find((c) => c[0] === add.what)![2] : addHost ? T(`What do you want to add under “${nameOf(addHost)}”?`, `“${nameOf(addHost)}” के नीचे क्या जोड़ना है?`) : T("What do you want to add?", "क्या जोड़ना है?")}</p>
      {!add.what ? (
        <div className="grid gap-1.5">{CHOICES.map(([k, Icon, name, sub, ok]) => (
          <button key={k} type="button" disabled={!ok} onClick={() => { setErr(""); setAdd({ ...add, what: k }); }} className="flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left hover:border-brand disabled:opacity-50">
            <Icon className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" /><span><span className="block text-[13.5px] font-semibold text-ink">{name}</span><span className="block text-[11.5px] text-muted">{sub}</span></span>
          </button>))}</div>
      ) : (<>
        {add.what === "part" && partSelect(n.sec, (v) => { setErr(""); setN({ ...n, sec: v, name: !n.name || n.name === partName(n.sec) ? partName(v) : n.name }); })}
        <label className="block text-[12px] font-semibold text-muted">{T("Name in the menu", "Menu में नाम")}
          <input autoFocus={add.what !== "part"} className={`${FIELD} mt-1`} value={n.name} maxLength={add.what === "page" ? 40 : HEADER_LIMITS.label} placeholder={add.what === "page" ? T("e.g. Price list", "जैसे Price list") : add.what === "link" ? T("e.g. Book now", "जैसे Book now") : ""} onChange={(e) => { setErr(""); setN({ ...n, name: e.target.value }); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void doAdd(); } }} /></label>
        {add.what === "link" && <label className="block text-[12px] font-semibold text-muted">{T("Website address", "Website का address")}
          <input className={`${FIELD} mt-1`} inputMode="url" value={n.url} placeholder="www.example.com" onChange={(e) => { setErr(""); setN({ ...n, url: e.target.value }); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void doAdd(); } }} /></label>}
        {add.what === "page" && <div role="radiogroup" aria-label={T("What goes on it", "इस पर क्या होगा")} className="flex flex-wrap items-center gap-1.5"><span className="text-[12px] font-semibold text-muted">{T("What goes on it", "इस पर क्या होगा")}</span>
          {([["text", "Text"], ["photos", "Photos"], ["products", "Products"]] as [NewPageKind, string][]).map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={n.kind === k} onClick={() => setN({ ...n, kind: k })} className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${n.kind === k ? "border-brand bg-brand text-white" : "border-border bg-surface text-ink"}`}>{name}</button>)}</div>}
        {hosts.length > 0 && <label className="block text-[12px] font-semibold text-muted">{T("Where", "कहाँ दिखे")}
          <select className={`${FIELD} mt-1`} value={add.under} onChange={(e) => setAdd({ ...add, under: e.target.value })}>
            <option value="">{T("In the menu itself", "सीधे menu में")}</option>
            {hosts.map((it) => <option key={it.page} value={it.page}>{T(`In a list under “${nameOf(it)}”`, `“${nameOf(it)}” के नीचे की list में`)}</option>)}
          </select></label>}
      </>)}
      {errLine}
      <div className="flex gap-2">
        {add.what && <button type="button" disabled={busy} className={GO} onClick={() => void doAdd()}>{busy ? T("Adding…", "जुड़ रहा है…") : T("Add", "जोड़ें")}</button>}
        {add.what && <button type="button" disabled={busy} className={BTN} onClick={() => { setErr(""); setAdd({ ...add, what: "" }); }}>{T("← Back", "← पीछे")}</button>}
        <button type="button" disabled={busy} className={BTN} onClick={() => { setErr(""); setAdd(null); }}>{T("Cancel", "रहने दें")}</button>
      </div>
    </div>
  );

  return (
    <div className="space-y-2.5">
      <p className="text-[12.5px] text-muted">{T("Hold ⠿ and drag to change the order. Tap a name for everything else.", "क्रम बदलने के लिए ⠿ पकड़कर खींचें। बाकी सब के लिए नाम दबाएँ।")}</p>
      <div ref={listRef} className={`overflow-hidden rounded-xl border border-border bg-surface ${drag ? "select-none" : ""}`}>
        <p className="px-3 py-2.5 text-[14px] font-semibold text-muted">Home <span className="font-normal">· {T("always first", "हमेशा पहले")}</span></p>
        {draft.map((it, i) => (
          <div key={it.page}>
            {gap("", i)}
            <div data-line-of="" className={`border-t border-border ${drag && !drag.parent && drag.from === i ? "bg-brand-soft/60 opacity-60" : ""}`}>
              {row(it, "", i, draft.length)}
              {(it.items ?? []).map((c, k) => (
                <div key={c.page} className="ml-7">
                  {gap(it.page, k)}
                  <div data-line-of={it.page} className={`border-l-2 border-t border-border ${drag?.parent === it.page && drag.from === k ? "bg-brand-soft/60 opacity-60" : ""}`}>{row(c, it.page, k, it.items!.length)}</div>
                  {k === it.items!.length - 1 && gap(it.page, k + 1)}
                </div>
              ))}
              {addHost?.page === it.page && <div className="border-t border-border p-2">{addBox}</div>}
            </div>
            {i === draft.length - 1 && gap("", i + 1)}
          </div>
        ))}
      </div>
      {addHost ? null : addBox || <button type="button" className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand/60 px-3 py-2.5 text-[14px] font-semibold text-brand-ink hover:bg-brand-soft/40" onClick={() => openAdd("")}><Plus className="h-4 w-4" />{T("Add to menu", "Menu में जोड़ें")}</button>}
      {added && <p role="status" className="rounded-lg border border-good/40 bg-good/10 px-3 py-2 text-[12.5px] text-ink">{T(`“${added.name}” is in your menu.`, `“${added.name}” menu में आ गया।`)}{" "}
        {newPage && <button type="button" className="font-semibold text-brand-ink underline" onClick={() => p.onEditPage(newPage.id)}>{T("Write its text and add photos →", "इसका text और photo डालें →")}</button>}</p>}
    </div>
  );
}
