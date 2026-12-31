"use client";
// Set-up (owner, 30 Dec 2026: "in one place … first what, then what … where it starts and where it finishes … simple, nothing complicated").
// One page, read top to bottom:
//   1 · how far it is, and how long the rest takes
//   2 · "Do this now": the ONE next step, opened, with why and what to keep at hand; simple details are typed right here, or the AI
//       Manager takes the owner through it by talking, step after step
//   3 · every heading in its order; a heading opens to its lines, a line opens to the same step; a heading that is not needed is put aside whole
//   4 · settings that are changed any time (not counted)
// The list, the order and the count are lib/setup-all.ts; the facts are lib/use-setup.ts (Home, the "Next" bar and the AI Manager read the
// same). Nothing here sends anything to a customer or posts by itself: every switch is the owner's own tap on its own screen.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { useSetup } from "@/lib/use-setup";
import { SPEAK_KEYS, setupSay, speakWord, type GroupView, type SetupKey, type SetupLine, type Speak } from "@/lib/setup-all";
import { rememberFrom } from "@/components/poster/setup-next-bar";
import { SetupStep } from "@/components/poster/setup-step";
import { useTellReady } from "@/components/poster/manager-tell";
import { NeedPicker } from "@/components/poster/need-picker";

const TONE = { good: "bg-good/10 text-good", grey: "bg-surface2 text-muted", amber: "bg-amber-soft text-amber" } as const;
const BTN = "inline-flex min-h-10 shrink-0 items-center justify-center gap-1 rounded-xl border border-border bg-surface px-3 text-sm font-semibold";
/** What runs by itself once it is on, said as what it does: the finish. */
const RUNS: Partial<Record<SetupKey, [string, string]>> = {
  who: ["The AI answers customers on WhatsApp", "AI, WhatsApp पर ग्राहकों को जवाब देता है"],
  posts: ["A new post goes out every morning", "हर सुबह नया post जाता है"],
  followups: ["Customers who went quiet are reminded", "चुप हो गए ग्राहकों को याद दिलाया जाता है"],
  repeat: ["Monthly bills are made", "हर महीने के बिल बनते हैं"],
  calls: ["The AI answers your phone", "AI आपका phone उठाता है"],
  manager: ["The AI Manager watches the work and tells you", "AI Manager काम पर नज़र रखता है और आपको बताता है"],
  push: ["This phone rings for a new customer or payment", "नया ग्राहक या payment आते ही यह phone बजता है"],
};

export default function SetupAllPage() {
  const router = useRouter();
  const { lang, setLang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [signedIn, setSignedIn] = useState(false);
  const s = useSetup({ skip: !signedIn, fresh: true, watch: true });
  const { staff, server, setServer, failed, ready, view, load, putAside, pickNeed } = s;
  /** "What do you need?": null = as the page decides (open until the owner has answered once); true / false = the owner's own tap. */
  const [needOpen, setNeedOpen] = useState<boolean | null>(null);
  /** Previous / Next in the box on top (owner, 31 Dec 2026: "the Set-up page needs a Previous"): the step looked at; "" = the one that is due. */
  const [at, setAt] = useState<SetupKey | "">("");
  const tell = useTellReady(signedIn) === true && !staff;
  /** Which headings are open and which line in them; null = as the page decides (the heading of the next step). */
  const [open, setOpen] = useState<string | null>(null);
  const [line, setLine] = useState<SetupKey | "">("");
  const [busy, setBusy] = useState(false);
  const [speakErr, setSpeakErr] = useState(false);
  const [err, setErr] = useState(false);
  // replace, not push: Back from the login screen must not land here and bounce straight back to it.
  useEffect(() => { (async () => { if (await isLoggedIn()) setSignedIn(true); else router.replace("/login?next=/poster/setup/all"); })(); }, [router]);
  // ?go=hours: came from "Find anything" for one line: its heading opens, and the line in it.
  useEffect(() => {
    if (!ready) return;
    const k = new URLSearchParams(window.location.search).get("go") ?? "";
    const t = setTimeout(() => { const l = view.lines.find((x) => x.key === k); if (l) { setOpen(l.group); setLine(l.key); setTimeout(() => document.getElementById(`set-${k}`)?.scrollIntoView({ block: "center" }), 60); } }, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the list is there
  }, [ready]);
  async function saveSpeak(speak: Speak) {
    if (busy || !server?.manager || server.manager.speak === speak) return;
    setBusy(true); setSpeakErr(false);
    const r = await api("/api/manager/partner", { method: "POST", json: { action: "speak", speak } }).catch(() => null);
    if (r?.ok) setServer((x) => (x?.manager ? { ...x, manager: { ...x.manager, speak } } : x)); else setSpeakErr(true);
    setBusy(false);
  }
  async function asideAll(g: GroupView, on: boolean) {
    setErr(false);
    const keys = g.lines.filter((l) => (on ? l.open : l.skipped)).map((l) => l.key);
    if (keys.length && !(await putAside(keys, on))) setErr(true);
  }

  const pill = (l: SetupLine) => (l.pill ? <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${TONE[l.pill.tone]}`}>{T(l.pill.en, l.pill.hi)}</span> : null);
  const speak = server?.manager && (
    <div className="mb-3">
      <p className="text-xs font-semibold text-muted">{T("How much shall it speak to you?", "वह आपसे कितना बोले?")}</p>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        {SPEAK_KEYS.map((k) => <button key={k} type="button" aria-pressed={server.manager?.speak === k} disabled={busy} onClick={() => void saveSpeak(k)} className={`min-h-10 rounded-xl border px-1 text-sm font-bold ${server.manager?.speak === k ? "border-brand bg-brand text-white" : "border-border bg-surface2"}`}>{speakWord(k, hi)}</button>)}
      </div>
      {speakErr && <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">{T("Could not save. Please try again.", "Save नहीं हुआ। दोबारा कोशिश करें।")}</p>}
    </div>
  );
  /** A setting at the end: one line, one button; the language is chosen right here. */
  const setting = (l: SetupLine) => (
    <li key={l.key} id={`set-${l.key}`} className={`flex scroll-mt-24 items-center gap-3 p-3.5 ${line === l.key ? "bg-brand-soft/60" : ""}`}>
      <span className="text-xl" aria-hidden>{l.emoji}</span>
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{T(l.en, l.hi)}</p><p className="text-xs text-muted">{T(l.subEn, l.subHi)}</p></div>
      {l.key === "language" ? (
        <div className="inline-flex shrink-0 rounded-xl border border-border bg-surface p-0.5" role="group" aria-label={T("Language", "भाषा")}>
          {(["hi", "en"] as const).map((k) => <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)} className={`min-h-10 rounded-[10px] px-3 text-sm font-semibold ${lang === k ? "grad-brand text-white" : "text-muted"}`}>{k === "hi" ? "हिंदी" : "English"}</button>)}
        </div>
      ) : <Link href={l.href} onClick={() => rememberFrom(l.key)} className={BTN}>{T(l.button.en, l.button.hi)} <ChevronRight className="h-4 w-4 text-muted" /></Link>}
    </li>
  );
  /** A line of the set-up: its name and where it stands; a tap opens the step itself. */
  const row = (l: SetupLine) => {
    const on = line === l.key;
    return (
      <li key={l.key} id={`set-${l.key}`} className={`scroll-mt-24 ${on ? "bg-brand-soft/30" : ""}`}>
        <button type="button" aria-expanded={on} onClick={() => setLine(on ? "" : l.key)} className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left">
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-base ${l.done ? "bg-good text-white" : ""}`} aria-hidden>{l.done ? <Check className="h-4 w-4" strokeWidth={3} /> : l.emoji}</span>
          <span className="min-w-0 flex-1">
            <span className={`block text-sm font-semibold ${l.done || l.skipped ? "text-muted" : ""}`}>{T(l.en, l.hi)}</span>
            <span className="block text-xs text-muted">{l.field && l.value ? <span className="line-clamp-1">{l.value}</span> : T(l.subEn, l.subHi)}</span>
          </span>
          {ready && !l.done && (l.opt && l.open ? <span className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-xs font-bold text-muted">{T("Optional", "चाहें तो")}</span> : pill(l))}
          <ChevronDown className={`h-4 w-4 shrink-0 text-faint transition ${on ? "rotate-180" : ""}`} />
        </button>
        {on && <div className="px-3.5 pb-4 pl-[3.35rem]">{l.key === "manager" && speak}<SetupStep key={`${l.key}:${l.value}`} l={l} s={s} hi={hi} tell={tell} /></div>}
      </li>
    );
  };

  if (staff) return (
    <div className="space-y-4 py-2">
      <div><h1 className="text-lg font-bold">Set-up</h1><p className="text-sm text-muted">{T("What is yours on this phone.", "इस phone पर जो आपका है।")}</p></div>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">{view.lines.map((l) => (l.key === "language" ? setting(l) : row(l)))}</ul>
    </div>
  );

  const next = view.next, group = next ? view.groups.find((g) => g.key === next.group) : undefined, steps = view.groups.filter((g) => g.no > 0), rest = view.groups.find((g) => g.no === 0);
  // Every step in its order that is not put aside: the one that is due is among them; a finished one can be opened again to change it.
  const walkList = view.lines.filter((l) => l.counted && !l.skipped), cur = (at && walkList.find((l) => l.key === at)) || next, ci = cur ? walkList.findIndex((l) => l.key === cur.key) : -1;
  const before = ci > 0 ? walkList[ci - 1] : null, after = ci >= 0 && ci < walkList.length - 1 ? walkList[ci + 1] : null;
  const shown = open ?? "", over = view.done + view.skipped, runs = view.lines.flatMap((l) => (RUNS[l.key] && l.state === "on" ? [{ key: l.key, say: RUNS[l.key]! }] : []));
  return (
    <div className="space-y-4 py-2">
      <div>
        <h1 className="text-lg font-bold">Set-up</h1>
        <p className="text-sm text-muted">{T("Do the steps in order. When all are done, everything works by itself.", "क्रम से करते जाएँ। सब हो जाने पर सब कुछ अपने-आप चलेगा।")}</p>
      </div>

      {ready && (
        <button type="button" onClick={() => setNeedOpen(true)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-brand/50 bg-brand-soft/40 px-3.5 py-2 text-left">
          <span className="text-xl" aria-hidden>✅</span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{T("What do you need?", "आपको क्या-क्या चाहिए?")}</span><span className="block text-xs text-muted">{server?.need ? T(`${server.need.length + 1} parts picked. Tap to change.`, `${server.need.length + 1} हिस्से चुने हैं। बदलने के लिए दबाएँ।`) : T("Pick what you want to use; only that is set up.", "जो इस्तेमाल करना है वह चुनें; सिर्फ़ वही set-up होगा।")}</span></span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
        </button>
      )}
      {ready && (needOpen ?? (server?.need === null && server.skip !== null && !view.allDone)) && <NeedPicker hi={hi} had={server?.need ?? null} show={view.groups.map((g) => g.key)} save={pickNeed} onClose={() => setNeedOpen(false)} />}

      <section className="rounded-2xl grad-brand p-4 text-white" aria-live="polite">
        {!ready ? (
          <p className="flex items-center gap-2 text-sm font-semibold"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Checking your set-up…", "आपका set-up देखा जा रहा है…")}</p>
        ) : (
          <>
            <p className="text-2xl font-bold">{view.allDone && "🎉 "}{setupSay(view, hi)}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${view.total ? Math.round((over / view.total) * 100) : 0}%` }} /></div>
            <p className="mt-2 text-sm font-semibold opacity-90">
              {next && group ? T(`Part ${group.no} of ${steps.length}: ${group.en}`, `हिस्सा ${group.no} / ${steps.length}: ${group.hi}`)
                : view.allDone ? T("Nothing is left to do.", "अब कुछ करना बाक़ी नहीं है।")
                : T("Some lines could not be checked. Try again in a little while.", "कुछ lines देखी नहीं जा सकीं। थोड़ी देर में दोबारा देखें।")}
            </p>
          </>
        )}
      </section>
      {failed && ready && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2">
          <p role="alert" className="text-xs font-semibold text-danger">{T("Could not read everything. Check your internet.", "सब कुछ नहीं पढ़ा जा सका। Internet देखें।")}</p>
          <button type="button" onClick={() => void load()} className={BTN}>{T("Try again", "फिर से")}</button>
        </div>
      )}

      {ready && cur && (
        <section aria-label={T("Do this now", "अभी यह करें")} className="rounded-2xl border-2 border-brand bg-surface p-4 shadow-card">
          <p className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-brand-ink">
            <span>{cur.key === next?.key ? T("Do this now", "अभी यह करें") : cur.done ? T("Done. Change it if you like.", "हो चुका। चाहें तो बदलें।") : T("A step ahead", "आगे का कदम")}</span>
            <span className="text-muted">{T(`Step ${ci + 1} of ${walkList.length}`, `कदम ${ci + 1} / ${walkList.length}`)}</span>
          </p>
          <h2 className="mb-2 mt-1 flex items-center gap-2 text-lg font-bold leading-snug"><span aria-hidden>{cur.emoji}</span> {T(cur.en, cur.hi)}</h2>
          <SetupStep key={`${cur.key}:${cur.value}`} l={cur} s={s} hi={hi} tell={tell} walk={cur.key === next?.key} />
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
            <button type="button" disabled={!before} onClick={() => before && setAt(before.key)} className={`${BTN} disabled:opacity-40`}><ChevronLeft className="h-4 w-4" /> {T("Previous", "पिछला")}</button>
            {at && next && cur.key !== next.key && <button type="button" onClick={() => setAt("")} className="min-h-10 text-xs font-semibold text-brand-ink underline underline-offset-2">{T("Back to what is due", "जो बाक़ी है उस पर")}</button>}
            <button type="button" disabled={!after} onClick={() => after && setAt(after.key)} className={`${BTN} disabled:opacity-40`}>{T("Next", "अगला")} <ChevronRight className="h-4 w-4" /></button>
          </div>
        </section>
      )}
      {ready && view.allDone && runs.length > 0 && (
        <section className="rounded-2xl border border-good/40 bg-good/5 p-4">
          <p className="text-sm font-bold">{T("Running by itself now", "अब अपने-आप चल रहा है")}</p>
          <ul className="mt-2 space-y-1.5">{runs.map((l) => <li key={l.key} className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 shrink-0 text-good" strokeWidth={3} /> {T(l.say[0], l.say[1])}</li>)}</ul>
        </section>
      )}
      <div className="space-y-2">
        <h2 className="px-1 text-sm font-bold">{T("All parts, in order", "सारे हिस्से, क्रम से")}</h2>
        {err && <p role="alert" className="px-1 text-xs font-semibold text-danger">{T("This was not kept. Check your internet.", "यह save नहीं हुआ। Internet देखें।")}</p>}
        {steps.map((g) => {
          const on = shown === g.key, full = ready && g.total > 0 && g.done === g.total, over2 = ready && !full && g.total > 0 && g.done + g.skipped === g.total;
          return (
            <section key={g.key} className={`overflow-hidden rounded-2xl border bg-surface ${on ? "border-brand/50" : "border-border"}`}>
              <button type="button" aria-expanded={on} onClick={() => { setOpen(on ? "" : g.key); setLine(""); }} className="flex min-h-16 w-full items-center gap-3 px-3.5 py-2.5 text-left">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold ${full ? "bg-good text-white" : next?.group === g.key ? "grad-brand text-white" : "bg-surface2 text-muted"}`}>{full ? <Check className="h-5 w-5" strokeWidth={3} /> : g.no}</span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold leading-tight">{g.emoji} {T(g.en, g.hi)}</span><span className="block text-xs text-muted">{T(g.subEn, g.subHi)}</span></span>
                {ready && g.total > 0 && <span className={`shrink-0 text-xs font-bold ${full ? "text-good" : "text-muted"}`}>{over2 && !g.done ? T("Not now", "अभी नहीं") : `${g.done}/${g.total}`}</span>}
                <ChevronDown className={`h-5 w-5 shrink-0 text-faint transition ${on ? "rotate-180" : ""}`} />
              </button>
              {on && (
                <>
                  <ul className="divide-y divide-border border-t border-border">{g.lines.map(row)}</ul>
                  {ready && (g.open > 0 || g.skipped > 0) && (
                    <button type="button" onClick={() => void asideAll(g, g.open > 0)} className="min-h-12 w-full border-t border-border px-4 text-sm font-semibold text-muted">
                      {g.open > 0 ? T("I do not need this part now", "मुझे यह हिस्सा अभी नहीं चाहिए") : T("Take this part up again", "यह हिस्सा फिर से शुरू करें")}
                    </button>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>

      {rest && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-bold">{T(rest.en, rest.hi)}</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">{rest.lines.map(setting)}</ul>
        </section>
      )}
    </div>
  );
}
