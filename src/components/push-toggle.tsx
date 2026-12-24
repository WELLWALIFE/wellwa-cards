"use client";

// Browser notifications for the signed-in user: a one-time invite on the dashboard and an on/off switch in Settings.
// Works in Chrome/Edge/Firefox on Android and computers; on iPhone only after "Add to Home Screen" (iOS 16.4+).
import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, LoaderCircle, X } from "lucide-react";

type State = "loading" | "unsupported" | "ios-install" | "blocked" | "off" | "on";

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

function isIos() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }
function isStandalone() { return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true; }

export function usePush() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (typeof window === "undefined") return;
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!supported) { setState(isIos() && !isStandalone() ? "ios-install" : "unsupported"); return; }
    if (Notification.permission === "denied") { setState("blocked"); return; }
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    setState(sub && Notification.permission === "granted" ? "on" : "off");
  }, []);

  useEffect(() => { refresh().catch(() => setState("unsupported")); }, [refresh]);

  const enable = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const { key } = await fetch("/api/push/key").then((r) => r.json());
      if (!key) throw new Error("Notifications are not available yet. Please try later.");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "blocked" : "off");
        setError(perm === "denied" ? "Notifications are blocked for this site. Allow them in your browser's site settings, then try again." : "You did not allow notifications, so they are still off. Tap again and choose Allow.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
      const r = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Could not turn on notifications.");
      setState("on");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not turn on notifications."); }
    finally { setBusy(false); }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("off");
    } catch { setError("Could not turn off notifications."); }
    finally { setBusy(false); }
  }, []);

  return { state, busy, error, enable, disable };
}

const DISMISS_KEY = "shubhora-push-invite-dismissed";

/** Dashboard invite: shown once per browser until turned on or dismissed. */
export function PushInvite() {
  const { state, busy, error, enable } = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(localStorage.getItem(DISMISS_KEY) === "1"); } catch { setHidden(false); } }, []);
  if (hidden || (state !== "off" && state !== "ios-install" && !(state === "blocked" && error))) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ } };
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3">
      <Bell className="h-5 w-5 text-brand-ink shrink-0" />
      <p className="flex-1 min-w-[220px] text-sm text-ink">
        {state === "ios-install"
          ? <>To get alerts on iPhone, tap <b>Share → Add to Home Screen</b>, open Shubhora from there and turn on notifications.</>
          : <>Get an alert the moment a new lead comes in, plus follow-up reminders and a morning summary.</>}
        {error && <span role="alert" className="block text-danger text-xs mt-1">{error}</span>}
      </p>
      {state === "off" && (
        <button onClick={enable} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />} Turn on notifications
        </button>
      )}
      <button onClick={dismiss} aria-label="Dismiss" className="text-muted hover:text-ink"><X className="h-4 w-4" /></button>
    </div>
  );
}

const HOME_KEY = "shubhora-push-home-later";
/** The app's Home (24 Dec 2026): only two phones had notifications on, because the app itself never asked. "Later" waits 7 days. */
export function PushHome({ hi }: { hi: boolean }) {
  const { state, busy, error, enable } = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(Number(localStorage.getItem(HOME_KEY) || 0) > Date.now()); } catch { setHidden(false); } }, []);
  if (hidden || (state !== "off" && state !== "ios-install" && !(state === "blocked" && error))) return null;
  const later = () => { setHidden(true); try { localStorage.setItem(HOME_KEY, String(Date.now() + 7 * 86_400_000)); } catch { /* private mode */ } };
  const T = (en: string, h: string) => (hi ? h : en);
  return (
    <div data-push-home className="flex items-start gap-3 rounded-2xl border border-brand/40 bg-brand-soft/50 p-3">
      <Bell className="mt-0.5 h-5 w-5 shrink-0 text-brand-ink" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{T("Turn on notifications on this phone", "इस फ़ोन पर notification चालू करें")}</p>
        <p className="text-[12px] text-muted">{state === "ios-install" ? T("On iPhone: Share → Add to Home Screen, then open Shubhora from there.", "iPhone पर: Share → Add to Home Screen करें, फिर Shubhora वहीं से खोलें।") : T("New customers, bookings and your plan's end date reach you at once.", "नया ग्राहक, booking और plan ख़त्म होने की खबर तुरंत मिलेगी।")}</p>
        {error && <p role="alert" className="mt-1 text-xs text-danger">{state === "blocked" ? T("Notifications are blocked. Allow them in the phone's settings for this app.", "Notification बंद किए हुए हैं। फ़ोन की settings में इस app के लिए चालू करें।") : error}</p>}
        {state === "off" && <button type="button" onClick={enable} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-lg grad-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}{T("Turn on", "चालू करें")}</button>}
      </div>
      <button type="button" onClick={later} className="shrink-0 rounded p-1 text-muted" aria-label={T("Later", "बाद में")}><X className="h-4 w-4" /></button>
    </div>
  );
}

/** Settings row: this browser's notification switch. */
export function PushSetting() {
  const { state, busy, error, enable, disable } = usePush();
  const on = state === "on";
  const text: Record<State, string> = {
    loading: "Checking…",
    unsupported: "This browser cannot show notifications. Use Chrome on Android or a computer.",
    "ios-install": "On iPhone, add Shubhora to your Home Screen first (Share → Add to Home Screen), then open it from there.",
    blocked: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back.",
    off: "Off on this device. Turn on to get new leads, follow-ups and your morning summary.",
    on: "On for this device.",
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4">
      {on ? <Bell className="h-5 w-5 text-brand" /> : <BellOff className="h-5 w-5 text-muted" />}
      <div className="flex-1 min-w-[200px]">
        <p className="text-sm font-semibold">Notifications on this device</p>
        <p className="text-xs text-muted mt-0.5">{text[state]}</p>
        {error && !(state === "blocked") && <p role="alert" className="text-xs text-danger mt-1">{error}</p>}
      </div>
      {(state === "on" || state === "off") && (
        <button role="switch" aria-checked={on} onClick={on ? disable : enable} disabled={busy}
          className={`relative h-6 w-11 rounded-full transition-colors disabled:opacity-60 ${on ? "bg-brand" : "bg-border-strong"}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
          <span className="sr-only">{on ? "Turn off notifications" : "Turn on notifications"}</span>
        </button>
      )}
    </div>
  );
}
