"use client";
// "Get our app" on a Premium website (owner, 31 Oct 2026: "Premium mein app ka option — site se download kar sake"): the website installed
// on the customer's phone as the business's own app, from the site itself — no Play Store. The page carries the business's manifest
// (app/c/[username]/manifest.webmanifest).
// As close to one tap as each phone allows (owner, 29 Nov 2026: "button dabane par direct app install honi chahiye — Android aur iPhone
// ka alag process hai, koshish karo one tap ho jaye"):
//   • Android Chrome / Edge / Samsung: the browser's own install box. Chrome makes it ready only after a moment on the page; a tap that
//     comes earlier waits for it (up to ~4 s) and then opens it. Never ready: a picture of where the browser keeps "Install app".
//   • Android, opened inside WhatsApp / Instagram / Facebook (they cannot install): one tap opens this page in Chrome itself (an Android
//     intent), where a bar offers the install straight away — two taps in all.
//   • iPhone / iPad: Apple lets no website install itself. Safari: three pictures (Share → Add to Home Screen → Add) and an arrow to the
//     Share button. Inside WhatsApp etc.: "Open in Safari" (x-safari-https, iOS 17+), with copy-the-link as the fallback.
//   • Already installed / running as the app: nothing is shown.
// Every tap and every finished install is counted on the site's clicks (adv-install-…).
import { useEffect, useRef, useState } from "react";
import { ArrowDown, Check, Copy, Download, EllipsisVertical, LoaderCircle, Share, Smartphone, SquarePlus, X } from "lucide-react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global { interface Window { __bip?: BIP | null } }
type Env = "prompt" | "installed" | "ios" | "inapp-android" | "inapp-ios" | "android" | "desktop";

function detect(): Env {
  if (typeof window === "undefined") return "desktop";
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  if (window.__bip) return "prompt";
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && "ontouchend" in document);
  if (/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|; wv\)/i.test(ua)) return ios ? "inapp-ios" : "inapp-android";
  // Chrome on iPhone (CriOS) and the other iPhone browsers use Safari's engine: since iOS 16.4 they have the same "Add to Home Screen".
  if (ios) return "ios";
  return /Android/i.test(ua) ? "android" : "desktop";
}

/** This page, opened by the app: `?view=site` (the website, not the card) and `install=1` (shows the install bar at once). */
/** The words' colour on the band: dark on a light accent (a yellow, a pastel), white on a dark one. `var(--accent)` has its own pair. */
function onColor(accent: string): string {
  if (/var\(--accent\)/.test(accent)) return "var(--on-accent,#fff)";
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(accent.trim());
  if (!m) return "#fff";
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // the colour with more contrast: white gives 1.05/(L+.05), near-black (#111) about (L+.05)/.056
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.056 ? "#fff" : "#111";
}

function pageUrl(install: boolean) {
  const u = new URL(window.location.href);
  u.searchParams.set("view", "site");
  if (install) u.searchParams.set("install", "1"); else u.searchParams.delete("install");
  u.hash = "";
  return u.toString();
}

export function InstallSiteApp({ name, hi, accent, onTrack }: { name: string; hi: boolean; accent: string; onTrack?: (k: string) => void }) {
  const [env, setEnv] = useState<Env>("desktop");
  const [sheet, setSheet] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [copied, setCopied] = useState(false);
  // Came from WhatsApp through "open in Chrome" (?install=1): the install bar shows at once, at the bottom of the screen.
  const [arrived, setArrived] = useState(false);
  const counted = useRef(false);

  useEffect(() => {
    const update = () => setEnv(detect());
    update();
    try { if (new URLSearchParams(window.location.search).get("install") === "1") setArrived(true); } catch { /* old browser */ }
    const onReady = () => setEnv((e) => (e === "installed" ? e : "prompt"));
    const onInstalled = () => {
      window.__bip = null; setEnv("installed"); setSheet(false); setArrived(false);
      if (!counted.current) { counted.current = true; onTrack?.("install-done"); }
    };
    window.addEventListener("bip-ready", onReady);
    window.addEventListener("appinstalled", onInstalled);
    // A service worker makes the site installable on every Chrome (the app's own worker, scope /, covers /c/… too).
    if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration("/").then((r) => { if (!r) navigator.serviceWorker.register("/sw.js").catch(() => undefined); }).catch(() => undefined);
    return () => { window.removeEventListener("bip-ready", onReady); window.removeEventListener("appinstalled", onInstalled); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (env === "installed") return null;
  const T = (en: string, h: string) => (hi ? h : en);

  async function prompt(e: BIP) {
    try {
      await e.prompt();
      const r = await e.userChoice.catch(() => ({ outcome: "dismissed" as const }));
      window.__bip = null;
      if (r.outcome === "accepted") { setEnv("installed"); setArrived(false); if (!counted.current) { counted.current = true; onTrack?.("install-done"); } return true; }
      setEnv(detect());
      return true;
    } catch { return false; }
  }
  /** Chrome gives its install box a moment after the page opens; a tap before that waits for it (the tap still counts as the
   *  customer's own for a few seconds). */
  function waitForBox(ms: number): Promise<BIP | null> {
    if (window.__bip) return Promise.resolve(window.__bip);
    return new Promise((res) => {
      const done = () => { window.removeEventListener("bip-ready", on); clearTimeout(t); res(window.__bip ?? null); };
      const on = () => done();
      const t = setTimeout(done, ms);
      window.addEventListener("bip-ready", on);
    });
  }
  async function tap() {
    const now = detect();
    setEnv(now);
    onTrack?.(`install-tap-${now === "prompt" ? "android" : now}`);
    if (now === "prompt" && window.__bip && await prompt(window.__bip)) return;
    if (now === "inapp-android") {
      // Chrome opens this very page; if Chrome is missing, the phone's own browser does (browser_fallback_url).
      const u = new URL(pageUrl(true));
      const back = encodeURIComponent(u.toString());
      onTrack?.("install-open-chrome");
      window.location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${back};end`;
      return;
    }
    if (now === "android" || now === "desktop") {
      setWaiting(true);
      const e = await waitForBox(4000);
      setWaiting(false);
      if (e && await prompt(e)) return;
    }
    setSheet(true);
  }
  async function copy() { try { await navigator.clipboard.writeText(pageUrl(false)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } }

  const btn = (
    <button type="button" onClick={() => void tap()} disabled={waiting} className="adv-app-btn">
      {waiting ? <LoaderCircle size={16} className="adv-app-spin" /> : <Download size={16} />}
      {waiting ? T("Getting it ready…", "तैयार हो रहा है…") : env === "inapp-android" ? T("Install app (opens Chrome)", "App install करें (Chrome में खुलेगा)") : T("Install app", "App install करें")}
    </button>
  );
  const pic = (icon: React.ReactNode, label: string) => (
    <li className="adv-app-step"><span className="adv-app-pic">{icon}</span><span>{label}</span></li>
  );

  return (
    <>
      <div className="adv-app" style={{ ["--app-accent" as string]: accent, ["--app-on" as string]: onColor(accent) }}>
        <div className="adv-app-in">
          <span className="adv-app-ic" aria-hidden="true"><Smartphone size={20} /></span>
          <span className="adv-app-txt">
            <b>{T(`Get the ${name} app`, `${name} का app लें`)}</b>
            <small>{env === "ios" || env === "inapp-ios"
              ? T("On iPhone: three taps, shown with pictures. No App Store. Opens from your home screen.", "iPhone पर: तीन tap, तस्वीर के साथ बताएँगे। App Store नहीं चाहिए। home screen से खुलेगा।")
              : T("Install from here — no Play Store. Opens from your home screen.", "यहीं से install करें — Play Store नहीं चाहिए। home screen से खुलेगा।")}</small>
          </span>
          {btn}
        </div>
      </div>

      {/* Arrived from WhatsApp in Chrome: the install, right at hand. */}
      {arrived && !sheet && (
        <div className="adv-app-bar" style={{ ["--app-accent" as string]: accent, ["--app-on" as string]: onColor(accent) }} role="dialog" aria-label={T("Install the app", "App install करें")}>
          <span className="adv-app-txt"><b>{T(`Install the ${name} app`, `${name} का app install करें`)}</b><small>{T("One more tap.", "बस एक tap और।")}</small></span>
          {btn}
          <button type="button" onClick={() => setArrived(false)} className="adv-app-x" aria-label={T("Close", "बंद करें")}><X size={18} /></button>
        </div>
      )}

      {sheet && (
        <div className={`adv-app-help${env === "ios" ? " adv-app-top" : ""}`} onClick={() => setSheet(false)} role="dialog" aria-modal="true">
          <div className="adv-app-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="adv-app-head"><b>{T(`Add ${name} to your home screen`, `${name} को home screen पर लगाएँ`)}</b><button type="button" onClick={() => setSheet(false)} aria-label={T("Close", "बंद करें")}><X size={18} /></button></div>
            {env === "ios" ? (
              <ol className="adv-app-steps">
                {pic(<Share size={22} />, T("Tap Share at the bottom of Safari (on a newer iPhone: first tap ⋯).", "Safari में नीचे Share दबाएँ (नए iPhone में पहले ⋯ दबाएँ)।"))}
                {pic(<SquarePlus size={22} />, T("Scroll and tap “Add to Home Screen”.", "नीचे जाकर “Add to Home Screen” दबाएँ।"))}
                {pic(<b className="adv-app-add">Add</b>, T("Tap Add — the app is on your home screen.", "Add दबाएँ — app home screen पर आ गया।"))}
              </ol>
            ) : env === "inapp-ios" ? (
              <>
                <p>{T("Apps open inside WhatsApp / Instagram cannot be installed. Open this page in Safari, then tap Install app there.", "WhatsApp / Instagram के अंदर से app install नहीं होता। यह page Safari में खोलें, फिर वहाँ Install app दबाएँ।")}</p>
                <a href={`x-safari-${pageUrl(false)}`} onClick={() => onTrack?.("install-open-safari")} className="adv-app-btn">{T("Open in Safari", "Safari में खोलें")}</a>
                <p className="adv-app-or">{T("Did not open? Copy the link and paste it in Safari:", "नहीं खुला? Link copy करके Safari में paste करें:")}</p>
                <button type="button" onClick={() => void copy()} className="adv-app-btn adv-app-btn-light">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? T("Copied", "Copy हो गया") : T("Copy link", "Link copy करें")}</button>
              </>
            ) : env === "desktop" ? (
              <ol className="adv-app-steps">
                {pic(<Download size={22} />, T("Click the install icon at the right end of the address bar.", "Address bar के दाएँ कोने में install वाला icon दबाएँ।"))}
                {pic(<b className="adv-app-add">Install</b>, T("Click Install — the app opens in its own window.", "Install दबाएँ — app अपनी अलग window में खुलेगा।"))}
              </ol>
            ) : (
              <ol className="adv-app-steps">
                {pic(<EllipsisVertical size={22} />, T("Tap the browser menu ⋮ (top right).", "Browser का menu ⋮ दबाएँ (ऊपर दाएँ)।"))}
                {pic(<Download size={22} />, T("Tap “Install app” or “Add to Home screen”.", "“Install app” या “Add to Home screen” दबाएँ।"))}
                {pic(<b className="adv-app-add">Install</b>, T("Tap Install — the app is on your home screen.", "Install दबाएँ — app home screen पर आ गया।"))}
              </ol>
            )}
          </div>
          {/* iPhone Safari keeps Share in the bar at the bottom: point at it. */}
          {env === "ios" && <div className="adv-app-arrow" aria-hidden="true"><span>{T("Share is here", "Share यहाँ है")}</span><ArrowDown size={28} /></div>}
        </div>
      )}
    </>
  );
}

export const INSTALL_APP_CSS = `
.adv-app{padding:14px var(--gutter,20px) 88px;background:var(--app-accent);color:var(--app-on,#fff)}
/* The floating "Ask" button sits at the bottom corner: the band leaves room under it (phone) and beside it (computer), so Install app is never covered. */
@media(min-width:768px){.adv-app{padding:14px var(--gutter,20px)}.adv-app-in{padding-right:13rem}}
/* A wide screen: the chat button stands outside the page's width, so the band's button can sit at its right edge like the footer's. */
@media(min-width:1700px){.adv-app-in{padding-right:0}}
/* The standard Premium shell has the phone's action bar (52px) at the bottom up to 1099px: the band ends just above it — room kept once, no blank of its own. */
@media(max-width:1099px){.site[data-adv]:has(.nv-bar) .adv-app{padding-bottom:calc(52px + env(safe-area-inset-bottom) + 12px)}}
/* the band lines up with the footer above it (the page's own width and edge, theme.ts --gutter) */
.adv-app-in{max-width:calc(1400px - 2 * var(--gutter,20px));margin:0 auto;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.adv-app-ic{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:color-mix(in srgb,var(--app-on,#fff) 18%,transparent);flex:none}
.adv-app-txt{flex:1;min-width:180px;display:flex;flex-direction:column;gap:2px;line-height:1.3}
.adv-app-txt b{font-size:15px;font-weight:700}.adv-app-txt small{font-size:13px;opacity:.92}
.adv-app-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 16px;border-radius:999px;background:#fff;color:#111;font-weight:700;font-size:13px;border:0;cursor:pointer;text-decoration:none}
.adv-app-btn:disabled{opacity:.8;cursor:default}
.adv-app-btn{white-space:nowrap}
.adv-app-bar .adv-app-txt{min-width:0}
.adv-app-spin{animation:advAppSpin 1s linear infinite}
@keyframes advAppSpin{to{transform:rotate(360deg)}}
.adv-app-bar{position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));z-index:79;display:flex;align-items:center;gap:10px;padding:12px 12px 12px 16px;border-radius:18px;background:var(--app-accent);color:var(--app-on,#fff);box-shadow:0 12px 32px rgba(0,0,0,.25);max-width:520px;margin:0 auto}
.adv-app-x{display:grid;place-items:center;min-width:44px;min-height:44px;border:0;background:color-mix(in srgb,var(--app-on,#fff) 18%,transparent);color:inherit;border-radius:10px;padding:6px;cursor:pointer;flex:none}
.adv-app-help{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
@media(min-width:640px){.adv-app-help{align-items:center;padding:16px}}
.adv-app-sheet{width:100%;max-width:440px;background:#fff;color:#111;border-radius:24px 24px 0 0;padding:20px 20px max(20px,env(safe-area-inset-bottom));font-size:14px;line-height:1.5}
@media(min-width:640px){.adv-app-sheet{border-radius:24px}}
/* iPhone: the steps sit at the top, so the arrow to Safari's Share button at the bottom stays in sight. */
@media(max-width:639px){.adv-app-top{align-items:flex-start}.adv-app-top .adv-app-sheet{border-radius:0 0 24px 24px;padding-top:max(20px,env(safe-area-inset-top))}}
.adv-app-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;font-size:16px}
.adv-app-head button{border:0;background:#f1f3f8;border-radius:10px;padding:6px;cursor:pointer;color:#111}
.adv-app-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px;counter-reset:s}
.adv-app-step{display:flex;align-items:center;gap:12px;counter-increment:s}
.adv-app-step:before{content:counter(s);flex:none;width:22px;height:22px;border-radius:999px;background:var(--app-accent,#2f5bf5);color:#fff;font-size:12px;font-weight:700;display:grid;place-items:center}
.adv-app-pic{flex:none;width:44px;height:44px;border-radius:12px;background:#f1f3f8;color:#0a84ff;display:grid;place-items:center}
.adv-app-add{font-size:13px;color:#0a84ff}
.adv-app-sheet p{margin:0 0 10px}
.adv-app-sheet .adv-app-btn{background:var(--app-accent,#2f5bf5);color:#fff;width:100%}
.adv-app-sheet .adv-app-btn-light{background:#f1f3f8;color:#111}
.adv-app-or{margin-top:12px!important;font-size:12px;color:#555}
.adv-app-arrow{position:fixed;left:50%;bottom:max(6px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:81;display:flex;flex-direction:column;align-items:center;color:#fff;font-weight:700;font-size:13px;text-shadow:0 1px 3px rgba(0,0,0,.5);animation:advAppBob 1s ease-in-out infinite;pointer-events:none}
@media(min-width:640px){.adv-app-arrow{display:none}}
@keyframes advAppBob{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,8px)}}
@media(prefers-reduced-motion:reduce){.adv-app-arrow,.adv-app-spin{animation:none}}
`;
