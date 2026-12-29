"use client";
// The one set-up page (docs/LAUNCH-PLAN.md, D): every set-up of the app on one page, so nobody has to think where a setting lives.
// Each line shows where it stands and has ONE button that opens the place where it is really set — the old places stay, and this
// page reads the same records they save (lib/use-setup.ts; Home and Settings show the same count). On top: "Ready for customers: N of M" and only the next step. The thinking is in
// lib/setup-all.ts; the account's records come from /api/setup/state (it only reads). Nothing here can switch on anything that
// writes to a customer or posts: the only switches on the page itself are the language, this phone's notifications and how much
// the AI Manager speaks to the owner.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, LoaderCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { useSetup } from "@/lib/use-setup";
import { SPEAK_KEYS, speakWord, type SetupLine, type Speak } from "@/lib/setup-all";
import { rememberFrom } from "@/components/poster/setup-next-bar";

const TONE = { good: "bg-good/10 text-good", grey: "bg-surface2 text-muted", amber: "bg-amber-soft text-amber" } as const;
const BTN = "inline-flex min-h-10 shrink-0 items-center justify-center gap-1 rounded-xl border border-border bg-surface px-3 text-sm font-semibold";

export default function SetupAllPage() {
  const router = useRouter();
  const { lang, setLang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [signedIn, setSignedIn] = useState(false);
  const { staff, push, server, setServer, failed, ready, view, load } = useSetup({ skip: !signedIn, fresh: true });
  // ?go=hours: came from "Find anything" for one line — it is scrolled to and coloured.
  const [go, setGo] = useState("");
  useEffect(() => { if (!ready) return; const k = new URLSearchParams(window.location.search).get("go") ?? ""; const t = setTimeout(() => { setGo(k); if (k) document.getElementById(`set-${k}`)?.scrollIntoView({ block: "center" }); }, 50); return () => clearTimeout(t); }, [ready]);
  const [busy, setBusy] = useState(false);
  const [speakErr, setSpeakErr] = useState(false);
  // replace, not push: Back from the login screen must not land here and bounce straight back to it.
  useEffect(() => { (async () => { if (await isLoggedIn()) setSignedIn(true); else router.replace("/login?next=/poster/setup/all"); })(); }, [router]);

  async function saveSpeak(speak: Speak) {
    if (busy || !server?.manager || server.manager.speak === speak) return;
    setBusy(true); setSpeakErr(false);
    const r = await api("/api/manager/partner", { method: "POST", json: { action: "speak", speak } }).catch(() => null);
    if (r?.ok) setServer((s) => (s?.manager ? { ...s, manager: { ...s.manager, speak } } : s)); else setSpeakErr(true);
    setBusy(false);
  }

  const pill = (l: SetupLine) => (l.pill ? <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${TONE[l.pill.tone]}`}>{T(l.pill.en, l.pill.hi)}</span> : null);
  /** The line's one control: its button to the real place; the three that live on this page have their own. */
  function control(l: SetupLine) {
    if (l.key === "language") return (
      <div className="inline-flex shrink-0 rounded-xl border border-border bg-surface p-0.5" role="group" aria-label={T("Language", "भाषा")}>
        {(["hi", "en"] as const).map((k) => <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)} className={`min-h-10 rounded-[10px] px-3 text-sm font-semibold ${lang === k ? "grad-brand text-white" : "text-muted"}`}>{k === "hi" ? "हिंदी" : "English"}</button>)}
      </div>
    );
    if (l.key === "push") {
      if (push.state !== "on" && push.state !== "off") return null;
      return <button type="button" disabled={push.busy} onClick={() => void (push.state === "on" ? push.disable() : push.enable())} className={BTN}>{push.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : push.state === "on" ? T("Turn off", "बंद करें") : T("Turn on", "चालू करें")}</button>;
    }
    // The screen it opens gets the "Back to Set-up · Next: …" bar (components/poster/setup-next-bar.tsx).
    return <Link href={l.href} onClick={() => rememberFrom(l.key)} className={BTN}>{T(l.button.en, l.button.hi)} <ChevronRight className="h-4 w-4 text-muted" /></Link>;
  }
  const row = (l: SetupLine) => (
    <li key={l.key} id={`set-${l.key}`} className={`scroll-mt-24 p-3.5 ${go === l.key ? "bg-brand-soft/60" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="text-xl" aria-hidden>{l.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">{T(l.en, l.hi)} {ready || l.key === "language" || l.key === "push" ? pill(l) : null}</p>
          <p className="text-xs text-muted">{T(l.subEn, l.subHi)}</p>
        </div>
        {control(l)}
      </div>
      {l.note && ready && <p className="mt-1.5 pl-8 text-xs font-medium text-ink">{T(l.note.en, l.note.hi)}</p>}
      {l.key === "push" && push.error && <p role="alert" className="mt-1.5 pl-8 text-xs font-semibold text-danger">{T("Could not change it. Allow notifications for this app in the phone's settings, then try again.", "यह नहीं बदल पाया। Phone की settings में इस app के notification चालू करें, फिर दोबारा कोशिश करें।")}</p>}
      {l.key === "manager" && ready && server?.manager && (
        <div className="mt-2 pl-8">
          <p className="text-xs font-semibold text-muted">{T("How much shall it speak to you?", "वह आपसे कितना बोले?")}</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {SPEAK_KEYS.map((k) => <button key={k} type="button" aria-pressed={server.manager?.speak === k} disabled={busy} onClick={() => void saveSpeak(k)} className={`min-h-10 rounded-xl border px-1 text-sm font-bold ${server.manager?.speak === k ? "border-brand bg-brand text-white" : "border-border bg-surface2"}`}>{speakWord(k, hi)}</button>)}
          </div>
          {speakErr && <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">{T("Could not save. Please try again.", "Save नहीं हुआ। दोबारा कोशिश करें।")}</p>}
        </div>
      )}
    </li>
  );

  return (
    <div className="space-y-4 py-2">
      <div>
        <h1 className="text-lg font-bold">{T("Set-up", "Set-up — सब एक जगह")}</h1>
        <p className="text-sm text-muted">{staff ? T("What is yours on this phone.", "इस phone पर जो आपका है।") : T("Everything you set up in the app, on one page. Each line opens its own place.", "App में जो कुछ set करना है, सब एक page पर। हर line अपनी जगह खोलती है।")}</p>
      </div>

      {!staff && (
        <section className="rounded-2xl grad-brand p-4 text-white" aria-live="polite">
          {!ready ? (
            <p className="flex items-center gap-2 text-sm font-semibold"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Checking your set-up…", "आपका set-up देखा जा रहा है…")}</p>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-widest opacity-80">{T("Ready for customers", "ग्राहकों के लिए तैयार")}</p>
              <p className="mt-0.5 text-2xl font-bold">{T(`${view.done} of ${view.total}`, `${view.total} में से ${view.done}`)}</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${view.total ? Math.round((view.done / view.total) * 100) : 0}%` }} /></div>
              {view.next ? (
                <Link href={view.next.href} onClick={() => view.next && rememberFrom(view.next.key)} className="mt-3 flex min-h-12 items-center gap-3 rounded-xl bg-white px-3.5 py-2.5 text-ink">
                  <span className="text-xl" aria-hidden>{view.next.emoji}</span>
                  <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-muted">{T("Next step", "अगला काम")}</span><span className="block text-sm font-bold">{T(view.next.en, view.next.hi)}</span></span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
                </Link>
              ) : view.allDone ? (
                <p className="mt-3 flex items-center gap-2 text-sm font-semibold"><Check className="h-4 w-4" /> {T("All set. Customers can reach you.", "सब तैयार है। ग्राहक आप तक पहुँच सकते हैं।")}</p>
              ) : (
                <p className="mt-3 text-sm font-semibold">{T("Some lines could not be checked. Try again in a little while.", "कुछ lines देखी नहीं जा सकीं। थोड़ी देर में दोबारा देखें।")}</p>
              )}
            </>
          )}
        </section>
      )}
      {failed && ready && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2">
          <p role="alert" className="text-xs font-semibold text-danger">{T("Could not read everything. Check your internet.", "सब कुछ नहीं पढ़ा जा सका। Internet देखें।")}</p>
          <button type="button" onClick={() => void load()} className={BTN}>{T("Try again", "फिर से")}</button>
        </div>
      )}

      {view.groups.map((g) => (
        <section key={g.key} className="space-y-1.5">
          <h2 className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wide text-muted">{T(g.en, g.hi)}{ready && g.lines.some((l) => l.counted || l.state !== "none") && <span className="font-semibold normal-case tracking-normal">{T(`${g.lines.filter((l) => l.done).length} of ${g.lines.filter((l) => l.state !== "none").length} done`, `${g.lines.filter((l) => l.state !== "none").length} में से ${g.lines.filter((l) => l.done).length} हो गए`)}</span>}</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">{g.lines.map(row)}</ul>
        </section>
      ))}

      {!staff && <p className="px-1 text-xs text-muted">{T("Looking for the first steps of a new account?", "नए account के पहले steps ढूँढ रहे हैं?")} <Link href="/poster/setup" className="font-semibold text-brand-ink underline">{T("Open the step list", "Steps की list खोलें")}</Link></p>}
    </div>
  );
}
