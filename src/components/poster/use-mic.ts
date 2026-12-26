"use client";
// Speak instead of type (owner, 25 Dec 2026: "jab tak bole sun ke type karta rahe; chup ho jaye to chalta rahe, type kuch na kare"):
// the mic stays on until it is tapped again, the words show while they are spoken, a silence types nothing, and nothing is sent by a
// silence. The language spoken is the owner's choice, not the screen's (Hindi was heard as English on an English screen).
// Used by the AI Manager's talk screen (components/poster/manager-tell.tsx).
import { useCallback, useEffect, useRef, useState } from "react";

/** The browser's speech recognition, where it exists (Chrome on Android and a computer, Safari). */
type Recognizer = { lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null; start: () => void; stop: () => void };
export type Voice = "hi-IN" | "en-IN";
/** Why the mic is not listening: this browser has none, no permission, no internet, it did not start. */
export type MicTrouble = "none" | "denied" | "offline" | "start";
const joinSaid = (...parts: string[]) => parts.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ").slice(0, 600);
/** With nothing heard for this long the mic lets go by itself, so it is never left open for hours. */
const QUIET = 3 * 60_000;
const clock = () => Date.now();
function speechCtor(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useMic(setText: (t: string) => void, onTrouble: (t: MicTrouble) => void) {
  const [can, setCan] = useState<boolean | null>(null);                // null = not looked yet
  const [listening, setListening] = useState(false);
  const [voice, setVoice] = useState<Voice>("hi-IN");
  const rec = useRef<Recognizer | null>(null);
  /** want: the owner has the mic on. base: the words before this stretch of listening. kept: base + what is final. shown: what is on the
   *  screen. heard: when a word last came. dry: stretches in a row with no word (a phone beeps at each new one). done: who waits for the
   *  last words after the tap that ends it. */
  const mic = useRef<{ want: boolean; base: string; kept: string; shown: string; heard: number; dry: number; done: ((t: string) => void) | null }>({ want: false, base: "", kept: "", shown: "", heard: 0, dry: 0, done: null });
  useEffect(() => {
    const has = !!speechCtor();
    const t = setTimeout(() => { setCan(has); try { if (localStorage.getItem("gm-voice") === "en-IN") setVoice("en-IN"); } catch { /* private mode */ } }, 0);
    const m = mic.current;
    return () => { clearTimeout(t); m.want = false; m.done = null; try { rec.current?.stop(); } catch { /* not started */ } };
  }, []);

  const listen = useCallback((lang: Voice) => {
    const m = mic.current;
    const begin = () => {
      const Ctor = speechCtor();
      if (!Ctor) { m.want = false; setListening(false); onTrouble("none"); return; }
      const r = new Ctor(), phone = /Android/i.test(navigator.userAgent);
      // A phone's Chrome repeats itself when left listening in one go: there each sentence is heard by itself and the mic starts again.
      r.lang = lang; r.continuous = !phone; r.interimResults = true; r.maxAlternatives = 1;
      m.kept = m.base;
      let got = false;
      const show = (t: string) => { m.shown = t; setText(t); };
      r.onresult = (e) => {
        if (rec.current !== r) return;
        let fin = "", mid = "";
        for (let i = 0; i < e.results.length; i += 1) { const x = e.results[i], t = x?.[0]?.transcript ?? ""; if (x?.isFinal) fin += `${t} `; else mid += t; }
        m.heard = clock(); got = true;
        m.kept = joinSaid(m.base, fin);
        show(joinSaid(m.kept, mid));
      };
      r.onerror = (e) => {
        if (rec.current !== r) return;
        const code = e?.error ?? "";
        if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") { m.want = false; onTrouble("denied"); }
        else if (code === "network") { m.want = false; onTrouble("offline"); }
        // "no-speech" and the rest: a silence is not a mistake; onend starts it again.
      };
      r.onend = () => {
        if (rec.current !== r) return;
        if (m.done) { const d = m.done; m.done = null; setListening(false); d(m.shown); return; }
        m.base = m.kept; show(m.kept);
        m.dry = got ? 0 : m.dry + 1;
        if (m.want && clock() - m.heard < QUIET && !(phone && m.dry >= 3)) { setTimeout(() => { if (m.want && rec.current === r) begin(); }, 250); return; }
        m.want = false; setListening(false);
      };
      rec.current = r;
      try { r.start(); } catch { m.want = false; setListening(false); onTrouble("start"); }
    };
    begin();
  }, [setText, onTrouble]);

  /** Starts listening; the new words come after `base` (what already stands in the box). */
  const start = useCallback((base: string) => {
    const m = mic.current;
    m.want = true; m.base = base; m.kept = base; m.shown = base; m.heard = clock(); m.dry = 0; m.done = null;
    setListening(true);
    listen(voice);
  }, [listen, voice]);
  /** Ends it; what was heard stays in the box. */
  const stop = useCallback(() => { const m = mic.current; m.want = false; m.done = null; try { rec.current?.stop(); } catch { /* not started */ } setListening(false); }, []);
  /** Ends it and gives back everything that was said: the last words may still be on their way for a moment. */
  const finish = useCallback((): Promise<string> => new Promise((ok) => {
    const m = mic.current;
    let told = false;
    const tell = (t: string) => { if (!told) { told = true; ok(t); } };
    m.want = false; m.done = tell;
    try { rec.current?.stop(); } catch { /* not started */ }
    setTimeout(() => { if (told) return; m.done = null; rec.current = null; setListening(false); tell(m.shown); }, 1200);
  }), []);
  /** The other language, from the next word on. */
  const pick = useCallback((v: Voice) => {
    setVoice(v);
    try { localStorage.setItem("gm-voice", v); } catch { /* private mode */ }
    const m = mic.current;
    if (!m.want) return;
    const old = rec.current;
    m.base = m.shown; rec.current = null;
    try { old?.stop(); } catch { /* not started */ }
    listen(v);
  }, [listen]);

  return { can, listening, voice, start, stop, finish, pick };
}
