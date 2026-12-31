"use client";
// One line of the Set-up, opened (owner, 30 Dec 2026: "what it is for, why to fill it, short and simple … easy to understand, nothing
// complicated"): why, what to keep at hand, how long, and ONE thing to do. A plain detail (address, hours, UPI …) is typed right here; what
// lives on a screen of its own opens there. Next to it: the AI Manager, who can be told instead, and "Not now".
import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Clock, LoaderCircle, Sparkles } from "lucide-react";
import { openManager } from "@/components/poster/manager-dock";
import { SETUP_SAY } from "@/lib/gm-guide";
import { rememberFrom } from "@/components/poster/setup-next-bar";
import type { SetupLine } from "@/lib/setup-all";
import type { SetupData } from "@/lib/use-setup";

const MAIN = "inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl grad-brand px-4 text-base font-bold text-white disabled:opacity-60";
const SIDE = "inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-semibold";
const LONG = ["address", "about", "hours"];
const LIKE: Partial<Record<string, [string, string]>> = {
  hours: ["Mon to Sat 10 am to 8 pm, Sunday closed", "सोम से शनि सुबह 10 से रात 8, रविवार बंद"], address: ["Shop number, street, area", "दुकान नंबर, गली, इलाक़ा"], upi: ["name@okhdfcbank", "name@okhdfcbank"],
  map: ["https://maps.app.goo.gl/…", "https://maps.app.goo.gl/…"], about: ["What you do, for whom, and what is special", "क्या करते हैं, किसके लिए, और ख़ास बात क्या है"],
};

export function SetupStep({ l, s, hi, tell, walk = false }: { l: SetupLine; s: SetupData; hi: boolean; /** the AI Manager is there to be asked */ tell: boolean; /** this is the step that is on now: the AI Manager goes on from it, step after step */ walk?: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [text, setText] = useState(l.value);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [good, setGood] = useState(false);
  const { push } = s;
  async function save() {
    if (busy || !l.field) return;
    setBusy(true); setMsg(""); setGood(false);
    const r = await s.fill(l.field, text);
    setBusy(false); setGood(!r.error);
    setMsg(r.error ? (hi ? r.error.hi : r.error.en) : r.site ? T("Saved.", "Save हो गया।") : T("Saved. The website did not take it yet; open the website editor once.", "Save हो गया। Website पर अभी नहीं गया; एक बार website editor खोलें।"));
  }
  async function aside(on: boolean) {
    setMsg(""); setGood(false);
    if (!(await s.putAside([l.key], on))) setMsg(T("This was not kept. Check your internet.", "यह save नहीं हुआ। Internet देखें।"));
  }
  /** The map line: the phone's own place becomes the pin, so nobody has to find and copy a link (owner, 31 Dec 2026). Kept only on Save's own check. */
  const [pinning, setPinning] = useState(false);
  function pinHere() {
    setMsg(""); setGood(false);
    if (typeof navigator === "undefined" || !navigator.geolocation) { setMsg(T("This phone did not give its place. Paste the Google Maps link instead.", "इस phone ने जगह नहीं बताई। Google Maps का link चिपका दें।")); return; }
    setPinning(true);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const pin = `https://maps.google.com/?q=${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`;
        setText(pin);
        const r = await s.fill("map", pin);
        setPinning(false); setGood(!r.error);
        setMsg(r.error ? (hi ? r.error.hi : r.error.en) : T("Pinned where you are standing now. Saved.", "जहाँ आप अभी खड़े हैं वही जगह लग गई। Save हो गया।"));
      },
      (e) => { setPinning(false); setMsg(e.code === 1 ? T("Location is not allowed for this app. Allow it in the phone's settings, or paste the link.", "इस app को location की इजाज़त नहीं है। Phone की settings में चालू करें, या link चिपका दें।") : T("Could not find your place. Go near a window and try again, or paste the link.", "जगह नहीं मिली। खिड़की के पास जाकर दोबारा कोशिश करें, या link चिपका दें।")); },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }
  const place = l.field ? LIKE[l.field]?.[hi ? 1 : 0] : undefined, box = "w-full rounded-xl border border-border bg-bg px-3.5 py-3 text-base";
  return (
    <div className="space-y-3">
      {l.why && <p className="text-sm">{T(l.why.en, l.why.hi)}</p>}
      {(l.have || l.min > 0) && !l.done && (
        <div className="space-y-1 text-xs text-muted">
          {l.have && <p><span className="font-bold text-ink">{T("Keep ready:", "पास रखें:")}</span> {T(l.have.en, l.have.hi)}</p>}
          {l.min > 0 && <p className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {T(`About ${l.min} min`, `क़रीब ${l.min} मिनट`)}</p>}
        </div>
      )}
      {l.note && <p className="rounded-xl bg-amber-soft px-3 py-2 text-xs font-semibold text-amber">{T(l.note.en, l.note.hi)}</p>}

      {l.key === "push" ? (
        push.state === "on" || push.state === "off"
          ? <button type="button" disabled={push.busy} onClick={() => void (push.state === "on" ? push.disable() : push.enable())} className={push.state === "on" ? `${SIDE} w-full` : MAIN}>{push.busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : push.state === "on" ? T("Turn off", "बंद करें") : T("Turn on", "चालू करें")}</button>
          : null
      ) : l.field ? (
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-2">
          {l.field === "map" && (
            <>
              <button type="button" disabled={pinning || busy} onClick={pinHere} className={MAIN}>{pinning ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <>📍 {T("Pin where I am now", "जहाँ मैं अभी हूँ वही जगह लगाएँ")}</>}</button>
              <p className="text-xs text-muted">{T("Stand at your shop or office and tap. Or paste a Google Maps link below.", "अपनी दुकान या दफ़्तर पर खड़े होकर दबाएँ। या नीचे Google Maps का link चिपकाएँ।")}</p>
              {text.trim() && <a href={text.trim()} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-ink underline underline-offset-2">{T("See this place on the map", "यह जगह map पर देखें")}</a>}
            </>
          )}
          {LONG.includes(l.field)
            ? <textarea value={text} onChange={(e) => setText(e.target.value)} rows={l.field === "about" ? 4 : 2} maxLength={l.field === "about" ? 1200 : 240} placeholder={place} aria-label={T(l.en, l.hi)} className={box} />
            : <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={place} aria-label={T(l.en, l.hi)} autoCapitalize="none" autoCorrect="off" className={box} />}
          <button type="submit" disabled={busy || !text.trim() || (l.done && text.trim() === l.value.trim())} className={MAIN}>{busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : T("Save", "Save करें")}</button>
        </form>
      ) : (
        // The screen it opens gets the "Back to Set-up · Next: …" bar (components/poster/setup-next-bar.tsx).
        <Link href={l.href} onClick={() => rememberFrom(l.key)} className={l.done ? `${SIDE} w-full` : MAIN}>{T(l.button.en, l.button.hi)} <ChevronRight className="h-5 w-5" /></Link>
      )}
      {l.key === "push" && push.error && <p role="alert" className="text-xs font-semibold text-danger">{T("Could not change it. Allow notifications for this app in the phone's settings, then try again.", "यह नहीं बदल पाया। Phone की settings में इस app के notification चालू करें, फिर दोबारा कोशिश करें।")}</p>}
      {msg && <p role={good ? "status" : "alert"} className={`text-xs font-semibold ${good ? "text-good" : "text-danger"}`}>{msg}</p>}

      {(tell && (walk || l.ask) || (l.counted && !l.done)) && (
        <div className="flex gap-2">
          {tell && (walk || l.ask) && <button type="button" onClick={() => (walk ? openManager(hi ? SETUP_SAY.go.hi : SETUP_SAY.go.en, true) : openManager(hi ? l.ask!.hi : l.ask!.en, !l.field))} className={`${SIDE} ${walk ? "border-brand/40 bg-brand-soft/50 text-brand-ink" : ""}`}><Sparkles className="h-4 w-4 shrink-0 text-brand" /> {walk ? T("Fill with AI", "AI से भरवाएँ") : l.field ? T("Tell the AI Manager", "AI Manager को बोलें") : T("Ask the AI Manager", "AI Manager से पूछें")}</button>}
          {l.counted && !l.done && <button type="button" onClick={() => void aside(!l.skipped)} className={`${SIDE} ${l.skipped ? "" : "text-muted"}`}>{l.skipped ? T("Do it after all", "अब करना है") : T("Not now", "अभी नहीं")}</button>}
        </div>
      )}
    </div>
  );
}
