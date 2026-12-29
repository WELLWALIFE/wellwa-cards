"use client";
// The Install button of /pc (29 Dec 2026, "Shubhora on the PC"). Chrome / Edge on a computer: one click opens the browser's own install
// box (beforeinstallprompt, kept by the root layout as window.__bip; components/install-app.tsx useInstall). Anywhere else the button
// scrolls to the exact steps for the browser this page sees (Chrome, Edge, Safari on a Mac, Firefox has no install). Already installed,
// or running inside the Electron shell: it says so. A phone is sent to /app, the phone page.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Download, Monitor, Smartphone } from "lucide-react";
import { useInstall } from "@/components/install-app";
import { browserOf, isDesktopShell, platformOf, type Browser, type Platform } from "@/lib/pc";

export function PcInstallButton() {
  const { env, install } = useInstall();
  const [pf, setPf] = useState<Platform>("other");
  const [br, setBr] = useState<Browser>("other");
  const [shell, setShell] = useState(false);
  useEffect(() => { setPf(platformOf(navigator.userAgent, "ontouchend" in document)); setBr(browserOf(navigator.userAgent)); setShell(isDesktopShell()); }, []);
  const phone = pf === "android" || pf === "ios";
  async function click() {
    if (env === "prompt") { await install(); return; }
    document.getElementById("steps")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (shell) return <p className="inline-flex items-center gap-2 rounded-xl border border-good/40 bg-good/10 px-5 py-4 text-base font-semibold text-good"><Check className="h-5 w-5" /> You are in Shubhora Desktop — it is installed.</p>;
  if (phone) return (
    <div className="flex flex-col gap-2">
      <Link href="/app" className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-4 text-lg font-semibold text-white hover:opacity-90"><Smartphone className="h-5 w-5" /> Install on this phone instead</Link>
      <p className="text-xs text-muted">This page is for a Windows or Mac computer. Open <b>shubhora.com/pc</b> there.</p>
    </div>
  );
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => void click()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-4 text-lg font-semibold text-white hover:opacity-90">
        {env === "installed" ? <Check className="h-5 w-5" /> : <Download className="h-5 w-5" />}
        {env === "installed" ? "Installed — open it from the Start menu / Launchpad" : env === "prompt" ? `Install Shubhora on this ${pf === "mac" ? "Mac" : "PC"}` : "Install Shubhora — see the steps"}
      </button>
      <p className="text-xs text-muted">
        <Monitor className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
        {env === "prompt" ? "One click. Chrome / Edge open their install box; the app gets its own window and icon." : br === "firefox" ? "Firefox cannot install sites as apps. Open this page in Chrome or Edge." : "No install box in this browser? The steps below take one minute."}
        {" "}Free · about 1 MB · updates itself.
      </p>
    </div>
  );
}

/** The exact steps for the browser this page sees, Chrome and Edge first; the other two are folded under them. */
export function PcSteps() {
  const [br, setBr] = useState<Browser>("other");
  const [pf, setPf] = useState<Platform>("other");
  useEffect(() => { setBr(browserOf(navigator.userAgent)); setPf(platformOf(navigator.userAgent)); }, []);
  const n = (i: number) => <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{i}</span>;
  const ring = (which: Browser) => (br === which ? "border-brand ring-2 ring-brand/30" : "border-border");
  return (
    <div id="steps" className="grid gap-4 md:grid-cols-2">
      <div className={`rounded-3xl border bg-surface p-6 ${ring("chrome")}`}>
        <p className="text-sm font-semibold">Google Chrome {br === "chrome" && <span className="ml-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] text-brand-ink">your browser</span>}</p>
        <ol className="mt-3 space-y-3 text-sm text-muted">
          <li className="flex gap-3">{n(1)}<span>Open <b className="text-ink">shubhora.com</b> in Chrome and log in.</span></li>
          <li className="flex gap-3">{n(2)}<span>Click the <b className="text-ink">install icon</b> at the right end of the address bar (a screen with an arrow), <i>or</i> the <b className="text-ink">⋮</b> menu → <b className="text-ink">Cast, save and share</b> → <b className="text-ink">Install page as app…</b></span></li>
          <li className="flex gap-3">{n(3)}<span>Click <b className="text-ink">Install</b>. Shubhora opens in its own window and sits in the Start menu{pf === "mac" ? " / Launchpad" : " and on the taskbar"}.</span></li>
        </ol>
        <p className="mt-3 text-xs text-muted">Right-click the icon on the taskbar: <b>New bill · Today&apos;s poster · CRM · WhatsApp</b> open straight away.</p>
      </div>
      <div className={`rounded-3xl border bg-surface p-6 ${ring("edge")}`}>
        <p className="text-sm font-semibold">Microsoft Edge {br === "edge" && <span className="ml-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] text-brand-ink">your browser</span>}</p>
        <ol className="mt-3 space-y-3 text-sm text-muted">
          <li className="flex gap-3">{n(1)}<span>Open <b className="text-ink">shubhora.com</b> in Edge and log in.</span></li>
          <li className="flex gap-3">{n(2)}<span>Click the <b className="text-ink">app icon</b> at the right end of the address bar (a window with a plus), <i>or</i> <b className="text-ink">…</b> → <b className="text-ink">Apps</b> → <b className="text-ink">Install this site as an app</b>.</span></li>
          <li className="flex gap-3">{n(3)}<span>Click <b className="text-ink">Install</b>, then tick <b className="text-ink">Pin to taskbar</b> and <b className="text-ink">Create Desktop shortcut</b> if you like.</span></li>
        </ol>
        <p className="mt-3 text-xs text-muted">Edge installs it like a Windows programme: it appears in Settings → Apps and can be uninstalled from there.</p>
      </div>
      <div className={`rounded-3xl border bg-surface p-6 ${ring("safari")}`}>
        <p className="text-sm font-semibold">Safari on a Mac (macOS 14 Sonoma or newer)</p>
        <ol className="mt-3 space-y-3 text-sm text-muted">
          <li className="flex gap-3">{n(1)}<span>Open <b className="text-ink">shubhora.com</b> in Safari and log in.</span></li>
          <li className="flex gap-3">{n(2)}<span>Menu <b className="text-ink">File</b> → <b className="text-ink">Add to Dock…</b> → <b className="text-ink">Add</b>.</span></li>
        </ol>
        <p className="mt-3 text-xs text-muted">Safari&apos;s app has no shortcuts on the icon and no painted title bar; billing, printing and offline bills work the same.</p>
      </div>
      <div className={`rounded-3xl border bg-surface p-6 ${ring("firefox")}`}>
        <p className="text-sm font-semibold">Firefox, Brave, Opera, others</p>
        <p className="mt-3 text-sm text-muted">Brave and Opera install like Chrome (same menu). Firefox cannot install a site as an app: use Chrome or Edge for the install, or simply keep <b className="text-ink">shubhora.com/poster</b> as a bookmark — everything on this page except the own window works in a tab too.</p>
      </div>
    </div>
  );
}
