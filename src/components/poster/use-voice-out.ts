"use client";
// The AI Manager says its answer aloud, in the phone's own voice (owner, 27 Dec 2026: "text likha ho aur saath mein voice ki awaaz bhi
// aaye, jaise Gemini ka hota hai"). It is free and needs no server; how good it sounds is the phone's own Hindi / English voice.
// What is said of a text, and by which voice: src/lib/voice-text.ts. A browser speaks only after a tap on the page: `ready()` is called
// from the tap that sends, the answer comes later.
import { useCallback, useEffect, useRef, useState } from "react";
import { bestVoice, inHindi, voiceParts, voiceSex } from "@/lib/voice-text";

const KEY = "gm-aloud";      // "0" = the owner switched the voice off
/** The name of the phone's voice the owner picked on the set-up card (voices differ from phone to phone, so it is kept on this phone). */
export const VOICE_KEY = "gm-voice-name";
export const pickedVoice = (): string => { try { return localStorage.getItem(VOICE_KEY) ?? ""; } catch { return ""; } };
export const keepVoice = (name: string) => { try { if (name) localStorage.setItem(VOICE_KEY, name); else localStorage.removeItem(VOICE_KEY); } catch { /* private mode */ } };
export type Sex = "she" | "he";
/** The Hindi voices this phone has, for the set-up card to choose from. */
export const hindiVoices = (): { name: string; sex: Sex | "" }[] => (synth()?.getVoices() ?? []).filter((v) => /^hi[-_]/i.test(v.lang)).map((v) => ({ name: v.name, sex: voiceSex(v) }));
/** Says one line in a voice, so the owner can hear it before choosing. */
export function sampleVoice(text: string, name: string, sex: Sex) {
  const s = synth(); if (!s) return;
  s.cancel();
  const voice = bestVoice(s.getVoices(), true, { name, sex }), u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.lang.replace("_", "-") ?? "hi-IN"; if (voice) u.voice = voice;
  s.speak(u);
}
const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined" ? window.speechSynthesis : null);

export type VoiceOut = {
  /** This browser can speak at all. */ can: boolean;
  /** The owner wants the answers spoken. */ on: boolean;
  /** Which answer is being said now ("" = silent). */ saying: string;
  /** There is no Hindi voice on this device: the answer stays written only. */ noHindi: boolean;
  ready: () => void; /** `sex`: a woman's or a man's voice is preferred (the manager's own setting) */ say: (text: string, key: string, asked?: boolean, sex?: Sex) => void; stop: () => void; turn: (on: boolean) => void;
};

export function useVoiceOut(): VoiceOut {
  const [can, setCan] = useState(false);
  const [on, setOn] = useState(true);
  const [saying, setSaying] = useState("");
  const [noHindi, setNoHindi] = useState(false);
  const want = useRef(true);
  /** Counts what was started: pieces of an answer that was stopped say nothing any more. */
  const run = useRef(0);
  /** Chrome forgets a piece it no longer sees, and then never says that it has ended. */
  const kept = useRef<SpeechSynthesisUtterance[]>([]);
  const woken = useRef(false);

  const stop = useCallback(() => { run.current += 1; kept.current = []; synth()?.cancel(); setSaying(""); }, []);
  useEffect(() => {
    const s = synth();
    const t = setTimeout(() => { setCan(!!s); try { if (localStorage.getItem(KEY) === "0") { want.current = false; setOn(false); } } catch { /* private mode */ } }, 0);
    s?.getVoices();                         // the list comes a moment after it is first asked for
    // Leaving the screen, or putting the app away, ends the voice.
    const away = () => { if (document.visibilityState === "hidden") stop(); };
    document.addEventListener("visibilitychange", away);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", away); run.current += 1; s?.cancel(); };
  }, [stop]);

  const ready = useCallback(() => {
    const s = synth();
    if (!s || woken.current || !want.current) return;
    woken.current = true;
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; s.speak(u); } catch { /* it stays silent */ }
  }, []);

  const say = useCallback((text: string, key: string, asked = false, sex: Sex = "she") => {
    const s = synth();
    if (!s || (!want.current && !asked)) return;
    const parts = voiceParts(text);
    run.current += 1; kept.current = []; s.cancel();
    if (!parts.length) { setSaying(""); return; }
    const mine = run.current, hindi = inHindi(text), voices = s.getVoices(), voice = bestVoice(voices, hindi, { sex, name: hindi ? pickedVoice() : "" });
    // A device with voices but none for Hindi reads Hindi letters as nothing or as noise: it stays written.
    if (hindi && voices.length && !voice) { setNoHindi(true); setSaying(""); return; }
    setNoHindi(false);
    setSaying(key);
    const over = () => { if (run.current === mine) { kept.current = []; setSaying(""); } };
    let begun = false;
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = voice?.lang.replace("_", "-") ?? (hindi ? "hi-IN" : "en-IN"); if (voice) u.voice = voice;
      u.onstart = () => { begun = true; };
      u.onerror = over;
      if (i === parts.length - 1) u.onend = over;
      kept.current.push(u);
      s.speak(u);
    });
    // Nothing came out (no voice installed, or the browser wants a tap first): the screen does not go on saying "speaking".
    setTimeout(() => { if (!begun && run.current === mine) { s.cancel(); over(); } }, 5000);
  }, []);

  const turn = useCallback((v: boolean) => {
    want.current = v; setOn(v);
    try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* private mode */ }
    if (!v) stop();
  }, [stop]);

  return { can, on, saying, noHindi, ready, say, stop, turn };
}
