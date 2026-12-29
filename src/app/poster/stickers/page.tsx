"use client";
// WhatsApp stickers of the shop (free): the AI writes 8–12 short lines from the shop's work, the owner changes any, one tap draws
// them in the shop's colour with its logo → a pack (zip, WhatsApp's own format) to download, each sticker to share, and the
// steps to put the pack into WhatsApp. In a CRM chat the same stickers go to a customer with 🏷️.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle, Download, Share2, Sparkles, Plus, X, Sticker } from "lucide-react";
import { api, shareFile, downloadPoster } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Guide } from "@/components/poster/guide";
import { goBack } from "@/lib/nav-back";

type PackSticker = { url: string; line: string; emojis: string[]; file: string };
type Pack = { stickers: PackSticker[]; tray: string; zip: string; at: string };
type Data = { brand: { name: string; logo_url: string; colour: string; category: string }; lines: string[]; pack: Pack | null; steps: { hi: string; en: string }[]; aiWrote?: boolean; error?: string; code?: string };
const MAX = 30, MIN = 3;

export default function StickersPage() {
  const { lang } = useT(); const hi = lang !== "en";
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "ai" | "make" | "save">("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [noProfile, setNoProfile] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    api<Data>("/api/poster/stickers").then((r) => { if (r.ok) { setD(r.data); setLines(r.data.lines); } else if (r.status === 404 && r.data?.code === "no_profile") setNoProfile(true); else setErr(r.data?.error || (hi ? "अभी नहीं खुल पाया।" : "Could not load right now.")); }).catch(() => setErr(hi ? "अभी नहीं खुल पाया।" : "Could not load right now."));
  }, [hi]);
  // Half-typed lines are kept after a pause of a moment, so a closed tab loses nothing.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { api("/api/poster/stickers", { method: "POST", json: { lines, save: true } }).catch(() => null); setDirty(false); }, 1500);
    return () => clearTimeout(t);
  }, [lines, dirty]);

  const edit = (i: number, v: string) => { setLines((l) => l.map((x, j) => (j === i ? v.slice(0, 32) : x))); setDirty(true); };
  const remove = (i: number) => { setLines((l) => l.filter((_, j) => j !== i)); setDirty(true); };
  const add = () => { if (lines.length < MAX) { setLines((l) => [...l, ""]); setDirty(true); } };
  const good = lines.map((x) => x.trim()).filter(Boolean);

  async function writeAgain() {
    setBusy("ai"); setErr("");
    const r = await api<Data>("/api/poster/stickers?write=1", { fresh: true }).catch(() => null);
    setBusy("");
    if (r?.ok && r.data.aiWrote) { setLines(r.data.lines); setDirty(true); } else setErr(hi ? "AI अभी नहीं लिख पाया — अपनी lines लिखें।" : "The AI could not write now — type your own lines.");
  }
  async function make() {
    if (good.length < MIN) { setErr(hi ? `कम से कम ${MIN} lines लिखें।` : `Write at least ${MIN} lines.`); return; }
    setBusy("make"); setErr(""); setMsg("");
    const r = await api<{ pack: Pack; lines: string[]; error?: string }>("/api/poster/stickers", { method: "POST", json: { lines: good } }).catch(() => null);
    setBusy("");
    if (!r || !r.ok) { setErr(r?.data?.error || (hi ? "नहीं बन पाया। फिर try करें।" : "Could not make it. Please try again.")); return; }
    setD((x) => (x ? { ...x, pack: r.data.pack } : x)); setLines(r.data.lines); setDirty(false);
    setMsg(hi ? `${r.data.pack.stickers.length} stickers तैयार ✅` : `${r.data.pack.stickers.length} stickers ready ✅`);
  }
  // One sticker sent or saved by itself is a PICTURE (PNG, see-through): a .webp file opens in a browser on a computer and
  // many phones show it as a document (owner, 30 Dec 2026). The pack keeps WebP, which is what WhatsApp's sticker tray needs.
  async function asPng(s: PackSticker): Promise<Blob | null> {
    try {
      const bm = await createImageBitmap(await fetch(s.url).then((r) => r.blob()));
      const c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height;
      c.getContext("2d")!.drawImage(bm, 0, 0);
      return await new Promise((done) => c.toBlob((b) => done(b), "image/png"));
    } catch { return null; }
  }
  const pngName = (s: PackSticker) => s.file.replace(/\.webp$/i, ".png");
  async function save(s: PackSticker) {
    const png = await asPng(s);
    if (!png) { const ok = await downloadPoster(s.url, s.file); setMsg(ok ? (hi ? "Save हो गया" : "Saved") : (hi ? "Save नहीं हुआ" : "Could not save")); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(png); a.download = pngName(s); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg(hi ? "Save हो गया" : "Saved");
  }
  async function share(s: PackSticker) {
    const png = await asPng(s);
    const out = png ? await shareFile(s.url, s.line, pngName(s), "image/png", png) : await shareFile(s.url, s.line, s.file, "image/webp");
    setMsg(out === "failed" ? (hi ? "Share नहीं हुआ — Save करें।" : "Not shared — try Save.") : out === "shared" ? (hi ? "भेज दिया" : "Sent") : (hi ? "Phone में save हो गया" : "Saved to your phone"));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/create")} className="text-muted" aria-label={hi ? "पीछे" : "Back"}><ChevronLeft className="h-5 w-5" /></button>
        <div><h1 className="text-lg font-bold">{hi ? "WhatsApp stickers" : "WhatsApp stickers"}</h1><p className="text-xs text-muted">{hi ? "आपके logo और रंग में, आपकी रोज़ की बातें — free" : "Your logo and colour, the lines you send every day — free"}</p></div>
      </div>
      <Guide hi={"हर दुकान WhatsApp पर रोज़ वही बातें भेजती है — Order ready, Thank you, आज का offer। ये lines आपके logo और रंग में sticker बन जाती हैं। Lines बदलें, फिर \"Stickers बनाएँ\" दबाएँ। कोई credit नहीं लगता।"} en={"Every shop sends the same lines on WhatsApp every day — Order ready, Thank you, today's offer. These become stickers in your logo and colour. Change the lines, then tap \"Make stickers\". No credits."} />
      {noProfile && <div className="rounded-2xl border border-border p-4 text-sm"><p>{hi ? "पहले अपना business profile बनाएँ — नाम, logo और रंग वहीं से आते हैं।" : "Make your business profile first — the name, logo and colour come from there."}</p><Link href="/poster/brand/setup" className="mt-2 inline-block rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white">{hi ? "Logo और brand" : "Logo and brand"}</Link></div>}
      {!d && !noProfile && !err && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {d && (
        <>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3">
            <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl text-lg font-bold text-white" style={{ background: d.brand.colour }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {d.brand.logo_url ? <img src={d.brand.logo_url} alt="" className="h-full w-full object-cover" /> : (d.brand.name[0] ?? "S")}
            </div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{d.brand.name}</p><p className="text-xs text-muted">{d.brand.category || (hi ? "आपका कारोबार" : "Your business")} · <Link href="/poster/brand/setup" className="underline">{hi ? "logo / रंग बदलें" : "change logo / colour"}</Link></p></div>
          </div>

          <section className="space-y-2 rounded-2xl border border-border bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{hi ? `Lines (${good.length})` : `Lines (${good.length})`} <span className="text-xs font-normal text-muted">{hi ? "— हर एक, एक sticker" : "— one sticker each"}</span></p>
              <button type="button" disabled={!!busy} onClick={writeAgain} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ai disabled:opacity-50">{busy === "ai" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {hi ? "AI से लिखवाएँ" : "AI writes them"}</button>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {lines.map((l, i) => (
                <div key={i} className="flex items-center gap-1">
                  <input value={l} onChange={(e) => edit(i, e.target.value)} maxLength={32} placeholder={hi ? "जैसे: Order ready ✅" : "e.g. Order ready ✅"} className="min-w-0 flex-1 rounded-xl border border-border bg-surface2/50 px-3 py-2 text-sm outline-none focus:border-brand" />
                  <button type="button" onClick={() => remove(i)} className="rounded-lg p-1.5 text-muted hover:bg-surface2" aria-label={hi ? "हटाएँ" : "Remove"}><X className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
            {lines.length < MAX && <button type="button" onClick={add} className="inline-flex items-center gap-1 text-xs font-semibold text-brand"><Plus className="h-3.5 w-3.5" /> {hi ? "एक line और" : "One more line"}</button>}
            <p className="text-[11px] text-muted">{hi ? "Emoji sticker पर नहीं छपता — WhatsApp उससे sticker ढूँढता है। 28 अक्षर तक रखें।" : "The emoji is not drawn on the sticker — WhatsApp searches by it. Keep each line under 28 letters."}</p>
          </section>

          {err && <p className="text-sm font-semibold text-red-600">{err}</p>}
          <button type="button" disabled={!!busy || good.length < MIN} onClick={make} className="inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy === "make" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sticker className="h-4 w-4" />} {d.pack ? (hi ? "Stickers फिर बनाएँ (free)" : "Make the stickers again (free)") : (hi ? "Stickers बनाएँ (free)" : "Make stickers (free)")}</button>
          {msg && <p className="text-center text-sm font-semibold text-emerald-700">{msg}</p>}

          {d.pack && (
            <section className="space-y-3">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {d.pack.stickers.map((s) => (
                  <div key={s.file} className="space-y-1 rounded-xl border border-border bg-[repeating-conic-gradient(#f3f4f6_0_25%,#fff_0_50%)] bg-[length:16px_16px] p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.url} alt={s.line} className="aspect-square w-full object-contain" />
                    <div className="flex justify-between gap-1 px-0.5">
                      <button type="button" onClick={() => share(s)} className="text-[11px] font-semibold text-brand"><Share2 className="inline h-3 w-3" /> {hi ? "भेजें" : "Share"}</button>
                      <button type="button" onClick={() => save(s)} className="text-[11px] font-semibold text-muted"><Download className="inline h-3 w-3" /> Save</button>
                    </div>
                  </div>
                ))}
              </div>
              <a href={d.pack.zip} download="shubhora-stickers.zip" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-brand px-4 py-3 text-sm font-bold text-brand"><Download className="h-4 w-4" /> {hi ? "पूरा pack download (zip)" : "Download the whole pack (zip)"}</a>
              <div className="rounded-2xl border border-border bg-surface p-3">
                <p className="mb-1.5 text-sm font-semibold">{hi ? "WhatsApp में कैसे डालें" : "How to add to WhatsApp"}</p>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">{d.steps.map((s, i) => <li key={i}>{hi ? s.hi : s.en}</li>)}</ol>
                <p className="mt-2 text-[11px] text-muted">{hi ? "Shubhora का Android app जल्द ही pack को सीधे WhatsApp में डालेगा।" : "The Shubhora Android app will soon hand the pack to WhatsApp by itself."}</p>
              </div>
              <Link href="/poster/crm" className="block text-center text-xs text-brand underline">{hi ? "CRM की chat में 🏷️ से ग्राहक को sticker भेजें" : "Send a sticker to a customer from a CRM chat with 🏷️"}</Link>
            </section>
          )}
        </>
      )}
      {err && !d && <p className="text-sm text-muted">{err}</p>}
    </div>
  );
}
