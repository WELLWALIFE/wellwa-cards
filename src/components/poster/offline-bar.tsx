"use client";
// "No internet" for the whole app (final review, 26 Dec 2026: with no network about thirty screens only spun). A slim bar under the
// top menu, shown when the phone says it is offline or a request never reached the server (lib/poster-client.ts api() sends
// "shubhora:offline"), and "Back online" with a Reload button for a few seconds once the server answers again. Rules: lib/net-status.ts.
//   · It never covers the top menu or the tab bar: it sits under the menu, and follows the page to the top edge when the page scrolls.
//     While it shows, the page moves down by its height (--help-banner, which the shell and every sticky bar already read).
//   · A failed request is checked once before anything is said (a request cut off by leaving a page is not "no internet").
//   · Hidden inside another screen (data-chrome) and on the two billing screens that have their own strip.
// The same bar says that the login was ended on another phone, with the way back in (28 Dec 2026, lib/login-check.ts).
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LogIn, RotateCw, Wifi, WifiOff } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { isEmbedded } from "@/components/poster/embed-mode";
import { LOGGED_OUT_EVENT } from "@/lib/login-check";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { BACK_ONLINE_MS, OFFLINE_EVENT, nextNet, ownOfflineStrip, probeDelay, type NetEvent, type NetState } from "@/lib/net-status";

/** Does the server answer? A tiny file, never from a cache, never through the service worker (it leaves HEAD alone). */
async function reachable(): Promise<boolean> {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 6_000);
  try { await fetch("/favicon.ico", { method: "HEAD", cache: "no-store", signal: c.signal }); return true; }
  catch { return false; }
  finally { clearTimeout(t); }
}

const CSS = `
.net-bar-in{margin-top:calc(max(.6rem, env(safe-area-inset-top)) + 2.9rem);top:calc(env(safe-area-inset-top) + .4rem)}
html[data-edit-focus] .net-bar-in{margin-top:max(.4rem, env(safe-area-inset-top))}
@media (max-width:1023.98px){html[data-staff]:not([data-edit-focus]) .net-bar-in{margin-top:calc(max(.6rem, env(safe-area-inset-top)) + 3.9rem)}}
`;

export function OfflineNotice() {
  const { lang } = useT(); const hi = lang !== "en";
  const path = usePathname() || "";
  const [net, setNet] = useState<NetState>("ok");
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (isEmbedded()) return;
    const ended = () => setOut(true);
    window.addEventListener(LOGGED_OUT_EVENT, ended);
    const { data } = getBrowserSupabase()?.auth.onAuthStateChange((_e, s) => { if (s) setOut(false); }) ?? { data: null };   // logged in again in another tab
    return () => { window.removeEventListener(LOGGED_OUT_EVENT, ended); data?.subscription.unsubscribe(); };
  }, []);
  const state = useRef<NetState>("ok");
  const box = useRef<HTMLDivElement>(null);
  const go = useCallback((ev: NetEvent) => { state.current = nextNet(state.current, ev); setNet(state.current); }, []);

  useEffect(() => {
    if (isEmbedded()) return;   // the screen outside shows the bar
    let alive = true, checking = false, tries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const later = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void check(), probeDelay(tries)); };
    // One check at a time. While the bar shows and the phone itself does not say "offline", ask again every few seconds: a weak
    // network never fires the browser's own "online", and the bar must not stay up after the network is back.
    async function check() {
      if (!alive || checking) return;
      if (navigator.onLine === false) { go("unreachable"); return; }   // the browser's "online" will call again
      checking = true; const ok = await reachable(); checking = false;
      if (!alive) return;
      if (ok) { tries = 0; go("reached"); return; }
      tries += 1; go("unreachable"); later();
    }
    const failed = () => void check();
    const off = () => go("unreachable");
    const on = () => { tries = 0; void check(); };
    const seen = () => { if (document.visibilityState === "visible" && state.current === "down") void check(); };
    window.addEventListener(OFFLINE_EVENT, failed);
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    document.addEventListener("visibilitychange", seen);
    const first = setTimeout(() => { if (navigator.onLine === false) go("unreachable"); }, 0);
    return () => { alive = false; clearTimeout(first); if (timer) clearTimeout(timer); window.removeEventListener(OFFLINE_EVENT, failed); window.removeEventListener("offline", off); window.removeEventListener("online", on); document.removeEventListener("visibilitychange", seen); };
  }, [go]);

  // "Back online" stays for four seconds that the person can see (a phone in the pocket does not use them up).
  useEffect(() => {
    if (net !== "back") return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const run = () => { if (t) clearTimeout(t); t = document.visibilityState === "visible" ? setTimeout(() => go("shown"), BACK_ONLINE_MS) : null; };
    run();
    document.addEventListener("visibilitychange", run);
    return () => { if (t) clearTimeout(t); document.removeEventListener("visibilitychange", run); };
  }, [net, go]);

  const show = out || (net !== "ok" && !ownOfflineStrip(path));
  // The page steps down by the bar's height, so the bar covers nothing (the shell's padding and every sticky bar read --help-banner).
  useEffect(() => {
    const el = box.current;
    if (!show || !el) return;
    const col = (el.closest(".app-col") as HTMLElement | null) ?? document.documentElement;
    const set = () => { const h = el.offsetHeight; if (h) col.style.setProperty("--help-banner", `${h + 10}px`); else col.style.removeProperty("--help-banner"); };
    set();
    const ro = "ResizeObserver" in window ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => { ro?.disconnect(); col.style.removeProperty("--help-banner"); };
  }, [show]);

  if (!show) return null;
  const down = out || net === "down";
  return (
    <div data-chrome className="pointer-events-none absolute inset-0 z-30 print:hidden">
      <style>{CSS}</style>
      <div className="net-bar-in sticky px-3">
        <div ref={box} role="status" aria-live="polite"
          className={`pointer-events-auto mx-auto flex w-full max-w-md items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold leading-snug shadow-float ${down ? "bg-[#12144a] text-white" : "bg-good text-white"}`}>
          {out ? <LogIn className="h-4 w-4 shrink-0 text-[#ffd54a]" /> : down ? <WifiOff className="h-4 w-4 shrink-0 text-[#ffd54a]" /> : <Wifi className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 flex-1">
            {out ? (hi ? "आप logout हो गए हैं। फिर से login करें।" : "You have been logged out. Please log in again.")
              : down
              ? (hi ? "Internet नहीं है। आपने जो लिखा है वो सुरक्षित है; network आने पर फिर से कोशिश करें।" : "No internet. What you typed is safe; try again when the network is back.")
              : (hi ? "Internet वापस आ गया।" : "Back online.")}
          </span>
          {out && <button type="button" onClick={() => window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)} className="inline-flex shrink-0 items-center rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-ink">{hi ? "Login करें" : "Log in"}</button>}
          {!down && <button type="button" onClick={() => window.location.reload()} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-ink"><RotateCw className="h-3.5 w-3.5" /> {hi ? "Reload करें" : "Reload"}</button>}
        </div>
      </div>
    </div>
  );
}
