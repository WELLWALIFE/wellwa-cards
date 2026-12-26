"use client";
// "AI writer" (Create, 27 Dec 2026): pick what to write, say in a line what it is about, copy it or send it on WhatsApp. Free.
// What can be written and the order given to the AI: lib/write-text.ts. ?about= (from Create) fills the line; ?kind= picks the kind.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, Copy, ImagePlus, LoaderCircle, RefreshCw, Send, Sparkles } from "lucide-react";
import { api, currentProfileId, isLoggedIn, type Profile } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { makeHref } from "@/lib/create-list";
import { WRITE_KINDS, WRITE_LANGS, kindOf, type WriteKind } from "@/lib/write-text";

const MAX = 1200;

export default function WritePage() {
  const router = useRouter();
  const { lang: ui } = useT(); const hi = ui !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState("");
  const [kind, setKind] = useState<WriteKind>("caption");
  const [about, setAbout] = useState("");
  const [lang, setLang] = useState<string>("hi");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => { void (async () => {
    if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(`/poster/write${window.location.search}`)}`); return; }
    const q = new URLSearchParams(window.location.search);
    setAbout((q.get("about") ?? "").slice(0, MAX)); if (q.get("kind")) setKind(kindOf(q.get("kind")).k);
    const list = (await api<{ profiles?: Profile[] }>("/api/poster/profiles").catch(() => null))?.data.profiles ?? [];
    const p = list.find((x) => x.id === currentProfileId()) ?? list.find((x) => x.is_default) ?? list[0];
    if (p) { setProfile(p.id); if (WRITE_LANGS.some((x) => x.k === p.lang)) setLang(p.lang); }
    setReady(true);
  })(); }, [router]);

  const k = kindOf(kind);
  async function write(again: boolean) {
    if (about.trim().length < 3) { setErr(T("Write in a few words what it is about.", "कुछ शब्दों में लिखें कि किस बारे में है।")); return; }
    setBusy(true); setErr(""); setCopied(false);
    const r = await api<{ text?: string; error?: string }>("/api/poster/write", { method: "POST", json: { kind, about, lang, profile, before: again ? text : "" } }).catch(() => null);
    setBusy(false);
    if (!r?.ok || !r.data.text) {
      setErr(r?.status === 429 ? T("That is enough for now. Please try again in an hour.", "अभी के लिए काफ़ी हो गया। एक घंटे बाद फिर कोशिश करें।")
        : T("It could not be written right now. Please try again.", "अभी नहीं लिख पाया। फिर से कोशिश करें।"));
      return;
    }
    setText(r.data.text);
  }
  async function copy() { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setErr(T("Could not copy. Press and hold the text to copy it.", "Copy नहीं हुआ। Text को दबाकर रखें और copy करें।")); } }

  if (!ready) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const chip = (on: boolean) => `min-h-10 rounded-full border px-3 text-[13px] font-semibold ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface"}`;
  const act = "inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/create")} aria-label={T("Back", "पीछे")} className="-ml-2 grid h-10 w-10 place-items-center text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex-1 text-lg font-bold">{T("AI writer", "AI से लिखवाएँ")}</h1>
        <span className="rounded-full bg-good/15 px-2.5 py-1 text-xs font-bold text-good">free</span>
      </div>

      <div className="space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
        <p className="text-sm font-bold">{T("What should it write?", "क्या लिखवाना है?")}</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={T("What should it write?", "क्या लिखवाना है?")}>
          {WRITE_KINDS.map((x) => <button key={x.k} type="button" role="radio" aria-checked={x.k === kind} onClick={() => { setKind(x.k); setErr(""); }} className={chip(x.k === kind)}><span aria-hidden>{x.emoji}</span> {hi ? x.hi : x.en}</button>)}
        </div>
        <textarea value={about} onChange={(e) => { setAbout(e.target.value); setErr(""); }} maxLength={MAX} rows={3} aria-label={T("What is it about?", "किस बारे में है?")} placeholder={hi ? k.holdHi : k.holdEn}
          className="w-full rounded-2xl border border-border bg-surface px-3.5 py-3 text-base outline-none focus:border-brand" />
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={T("Language", "भाषा")}>
          {WRITE_LANGS.map((x) => <button key={x.k} type="button" role="radio" aria-checked={x.k === lang} onClick={() => setLang(x.k)} className={chip(x.k === lang)}>{x.label}</button>)}
        </div>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <button type="button" onClick={() => void write(false)} disabled={busy} className={`${act} w-full grad-brand text-white disabled:opacity-60`}>
          {busy ? <><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Writing…", "लिख रहा है…")}</> : <><Sparkles className="h-4 w-4" /> {T("Write it", "लिखो")}</>}
        </button>
      </div>

      {text && (
        <div className="space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={Math.min(16, Math.max(6, text.split("\n").length + Math.ceil(text.length / 60)))} aria-label={T("The text, change anything", "लिखा हुआ text, कुछ भी बदलें")}
            className="w-full rounded-2xl border border-border bg-surface2/60 px-3.5 py-3 text-base leading-relaxed outline-none focus:border-brand" />
          <p className="text-xs text-muted">{T("Read it once and change anything. ____ is for you to fill. It is not saved, so copy or send it.", "एक बार पढ़ लें, कुछ भी बदल सकते हैं। ____ की जगह आप भरें। यह save नहीं होता, इसलिए copy कर लें या भेज दें।")}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void copy()} className={`${act} grad-brand text-white`}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? T("Copied", "Copy हो गया") : "Copy"}</button>
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={`${act} bg-[#25d366] text-white`}><Send className="h-4 w-4" /> WhatsApp</a>
            <button type="button" onClick={() => void write(true)} disabled={busy} className={`${act} border border-border disabled:opacity-60`}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {T("Another one", "दूसरा लिखो")}</button>
            {kind !== "reply" && <Link href={makeHref("poster", about)} className={`${act} border border-border`}><ImagePlus className="h-4 w-4" /> {T("Make its poster", "इसका poster")}</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
