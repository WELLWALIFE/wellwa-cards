"use client";
// The voice of the payment sound (migration 0152): while the sound is ON on this phone, the open app asks api/mobile/sound every 20 seconds
// for payments written since the last look, plays a short chime and SAYS each one with the browser's own voice (speechSynthesis) — in
// Hindi or English, the amount spelt in words (lib/payment-sound.ts). Off by default; switched on in /poster/mobile/sound, which is also the
// only place that unlocks the phone's audio (a tap is needed once). Mounted once in the poster layout (<PaySpeaker />) so every screen
// speaks, and used by the sound page itself for its list. Nothing is read here when the sound is off.
import { noLoad, noNet } from "@/lib/say";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { cleanPhoneSound, maySpeak, paySentence, PHONE_SOUND_KEY, type PayEvent, type PhoneSound, type ShopSound } from "@/lib/payment-sound";

export type SoundAnswer = { ready: boolean; today: { paise: number; count: number }; events: (PayEvent & { created_at: string })[]; shop: ShopSound; owner: boolean; day: string; now: string };
export const POLL_MS = 20_000;
const SEEN_KEY = "shubhora.pay-sound.seen";

/* ---------------- what this phone keeps ---------------- */
const subs = new Set<() => void>();
let cur: PhoneSound | null = null;
const deviceId = () => { try { let d = localStorage.getItem("shubhora.device"); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem("shubhora.device", d); } return d; } catch { return "nodev"; } };
const readPhone = (): PhoneSound => { if (!cur) { try { cur = cleanPhoneSound(JSON.parse(localStorage.getItem(PHONE_SOUND_KEY) || "null"), deviceId()); } catch { cur = cleanPhoneSound(null, "nodev"); } } return cur; };
const OFF: PhoneSound = { on: false, volume: 1, lang: "hi", chime: true, device: "" };
export function savePhoneSound(next: Partial<PhoneSound>) {
  cur = { ...readPhone(), ...next };
  try { localStorage.setItem(PHONE_SOUND_KEY, JSON.stringify(cur)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function usePhoneSound(): PhoneSound {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, readPhone, () => OFF);
}

/* ---------------- the sound itself ---------------- */
let ctx: AudioContext | null = null;
/** A short two-note chime; the first call must come from a tap (the browser's rule), which the ON switch is. */
export function chime(volume: number) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    const t0 = ctx.currentTime, g = ctx.createGain(); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5 * volume, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    for (const [f, at] of [[1046.5, 0], [1318.5, 0.16]] as const) { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f; o.connect(g); o.start(t0 + at); o.stop(t0 + 0.7); }
  } catch { /* no audio here */ }
}
/** Says one sentence; Hindi with a Hindi voice where the phone has one. */
export function speak(text: string, lang: "hi" | "en", volume: number) {
  try {
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "hi" ? "hi-IN" : "en-IN"; u.volume = volume; u.rate = 0.95;
    const voices = speechSynthesis.getVoices(), v = voices.find((x) => x.lang.replace("_", "-").toLowerCase() === u.lang.toLowerCase()) ?? voices.find((x) => x.lang.toLowerCase().startsWith(lang === "hi" ? "hi" : "en"));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch { /* no voice here */ }
}
/** Chime, then the sentence. */
export function announce(e: Pick<PayEvent, "amount_paise" | "payer" | "test">, s: PhoneSound) {
  if (s.chime) chime(s.volume);
  const said = paySentence({ paise: e.amount_paise, payer: e.payer, lang: s.lang, test: e.test });
  setTimeout(() => speak(said.speech, s.lang, s.volume), s.chime ? 700 : 0);
}

const seenAt = () => { try { return localStorage.getItem(SEEN_KEY) || ""; } catch { return ""; } };
const markSeen = (iso: string) => { try { localStorage.setItem(SEEN_KEY, iso); } catch { /* private mode */ } };

/** Asks the server every 20 s while the sound is on (or `always`, for the sound page), speaks what is new, and gives the last answer back. */
export function usePaySound(opts: { /** poll with the sound off too (the sound page's list) */ always?: boolean; /** never speak here: the layout's speaker does (one voice, not two) */ quiet?: boolean; as?: string | null } = {}): { answer: SoundAnswer | null; error: string; reload: () => Promise<void> } {
  const phone = usePhoneSound();
  const [answer, setAnswer] = useState<SoundAnswer | null>(null);
  const [error, setError] = useState("");
  const since = useRef<string>(seenAt());
  const live = phone.on || !!opts.always;
  const load = useCallback(async (speakNew: boolean) => {
    try {
      if (!(await isLoggedIn())) return;
      const r = await api<SoundAnswer & { error?: string }>(`/api/mobile/sound?${since.current && !opts.always ? `since=${encodeURIComponent(since.current)}&` : ""}${opts.as ? `as=${opts.as}` : ""}`, { fresh: true });
      if (!r.ok) { setError(r.data?.error || noLoad()); return; }
      setError("");
      const fresh = since.current ? r.data.events.filter((e) => e.created_at > since.current) : [];
      // Nothing said about what came before the sound was switched on, or before this phone first looked.
      if (speakNew && !opts.quiet && fresh.length && readPhone().on && maySpeak(r.data.shop, readPhone().device)) {
        const s = readPhone(), say = fresh.slice().reverse().slice(0, 5);
        say.forEach((e, i) => setTimeout(() => announce(e, s), i * 4000));
      }
      since.current = r.data.now; markSeen(r.data.now);
      setAnswer((was) => (opts.always || !was ? r.data : { ...r.data, events: [...fresh, ...was.events].slice(0, 100) }));
    } catch { setError(noNet()); }
  }, [opts.always, opts.quiet, opts.as]);
  useEffect(() => {
    if (!live) return;
    if (!since.current) since.current = new Date().toISOString();
    void load(false);
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(true); }, POLL_MS);
    const onShow = () => { if (document.visibilityState === "visible") void load(true); };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onShow); };
  }, [live, load]);
  return { answer, error, reload: () => load(false) };
}

/** Mounted once in the poster layout: speaks on every screen while the sound is on; draws nothing. */
export function PaySpeaker() {
  const phone = usePhoneSound();
  return phone.on ? <Speaker /> : null;
}
function Speaker() { usePaySound(); return null; }
