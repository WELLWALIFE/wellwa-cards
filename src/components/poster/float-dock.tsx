"use client";
// ONE floating button for the whole app (launch list of 26 Dec 2026, F2: the AI Manager's round button, the Help / share-screen round
// button and the "Finish setup" bar together covered a third of a phone). Which choices it holds: lib/float-dock.ts.
//   Phone:    one small pill at the bottom right, just above the tab bar, in two halves. "AI" opens the AI Manager's popup at once (owner,
//             27 Dec 2026: "jaise hi dabaya, neeche se popup khul gaya"); "Help" a small sheet: Help, Share my screen, Finish set-up, and
//             "Hide this button". While a talk with the AI Manager waits (its popup
//             made small, manager-dock.tsx) the same place holds the way back to it, with a cross that ends it: never two buttons.
//   Computer: two small round icons (AI Manager, Help), 32px, in the page's empty 40px side margin (globals.css .app-main), so they never lie
//             on the page (owner, 27 Dec 2026: the two pills covered the amounts on the Credits page). The name comes out to the left
//             under the mouse or on Tab, and a small cross above them. "Finish setup" keeps its own bar at the foot there (DesktopOnly
//             below; components/setup-resume.tsx).
// The sheets themselves are where they always were: manager-dock.tsx, help-dock.tsx, share-screen.tsx. This file only opens them.
// The classes: .help-dock = while a reply is being written in the CRM the button steps aside (globals.css); .one-dock / .one-dock-wide =
// it stands above a screen's own bar (.app-bar-up: a Save bar over the tabs), never on it.
// .app-bar-lift, -2, -3 = a Save bar that is part of the page (sticky bottom-20): on a phone the button stands above it, by the bar's height
// (one row, two rows, the design bar of card/build). Nothing on a computer: .app-bar-up would also move the bar itself there (globals.css).
// --next = the Set-up "Next" bar is on the screen too: its empty strip under the page puts the Save bar 80px higher at the end.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, ChevronUp, EyeOff, Headset, ListChecks, ScreenShare, Sparkles, X } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { useJourney } from "@/lib/journey";
import { useIsStaff } from "@/lib/staff-client";
import { floatEntries, floatShows, type FloatFacts } from "@/lib/float-dock";
import { useTellReady } from "@/components/poster/manager-tell";
import { endManager, openManager } from "@/components/poster/manager-dock";
import { MANAGER, useManagerName } from "@/components/poster/manager-name";
import { HELP_OPEN_EVENT } from "@/components/poster/help-dock";
import { SHARE_SCREEN_EVENT } from "@/components/poster/share-screen";

const CSS = `
@media (max-width:1023.98px){.app-col:has(.app-bar-up) .one-dock{bottom:calc(140px + env(safe-area-inset-bottom))!important}}
@media (max-width:1023.98px){.app-col:has(.app-bar-lift,.app-bar-lift-2,.app-bar-lift-3) .one-dock{bottom:calc(var(--lift) + var(--next,0px) + env(safe-area-inset-bottom))!important}
.app-col:has(.app-bar-up){--next:80px}.app-col:has(.app-bar-lift){--lift:172px}.app-col:has(.app-bar-lift-2){--lift:228px}.app-col:has(.app-bar-lift-3){--lift:300px}}
@media (min-width:1024px){.app-col:has(.app-bar-up) .one-dock-wide{bottom:132px!important}}
`;
/** The key the "Finish setup" bar keeps its cross under (components/setup-resume.tsx): closed there = not offered here either. */
const SETUP_HIDDEN = "setup-resume-hidden";
const row = "flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left active:bg-surface2";
const badge = "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink";

export function FloatDock() {
  const path = usePathname() ?? "/poster";
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const staff = useIsStaff();
  /** Put away with "Hide this button": for this visit only (a refresh, or opening the app again, brings it back), as the two round buttons were. */
  const [gone, setGone] = useState(false);
  /** The sheet is open on which screen: going to another screen closes it by itself. */
  const [menuOn, setMenuOn] = useState("");
  const menu = menuOn === path;
  const [setupHidden, setSetupHidden] = useState(false);
  /** A talk with the AI Manager waits, made small. */
  const [talk, setTalk] = useState(false);
  useEffect(() => { const s = (e: Event) => setTalk((e as CustomEvent<boolean>).detail === true); window.addEventListener("gm-small", s); return () => window.removeEventListener("gm-small", s); }, []);
  const [signedIn, setSignedIn] = useState(false);

  // Checked on every screen and whenever the session changes (owner, 4 Oct 2026: the Help button had vanished): one check at mount
  // could run before the session was there — right after a login, or the demo reset — and then the button never came.
  useEffect(() => {
    let on = true;
    const check = () => { isLoggedIn().then((v) => { if (on) setSignedIn(v); }).catch(() => { if (on) setSignedIn(false); }); };
    check();
    const sb = getBrowserSupabase();
    const { data: sub } = sb?.auth.onAuthStateChange(() => check()) ?? { data: { subscription: null } };
    const t = setTimeout(check, 1500);
    return () => { on = false; clearTimeout(t); sub.subscription?.unsubscribe(); };
  }, [path]);
  const ready = useTellReady(signedIn);
  const mgr = useManagerName(signedIn && !!ready) || MANAGER;

  const facts: FloatFacts = { signedIn, staff, path, managerReady: !!ready, setupLeft: false, setupHidden };
  if (!floatShows(facts, gone && !talk)) return null;
  const has = floatEntries(facts);

  const close = () => setMenuOn("");
  const openMenu = () => {
    let h = false; try { h = sessionStorage.getItem(SETUP_HIDDEN) === "1"; } catch { /* private mode */ }
    setSetupHidden(h); setMenuOn(path);
  };
  const tell = () => { close(); openManager(""); };
  const help = () => { close(); window.dispatchEvent(new Event(HELP_OPEN_EVENT)); };
  const share = () => { close(); window.dispatchEvent(new CustomEvent(SHARE_SCREEN_EVENT, { detail: { kind: "link" } })); };

  return (
    <>
      <style>{CSS}</style>
      {/* Phone: one small pill above the tab bar. */}
      <div className="help-dock one-dock fixed right-3 z-40 lg:hidden" style={{ bottom: "calc(68px + env(safe-area-inset-bottom))" }}>
        {talk ? (
          <div className="flex h-12 items-center rounded-full grad-brand text-white shadow-lg">
            <button type="button" onClick={tell} aria-label={T(`Open the talk with ${mgr}`, `${mgr} से बातचीत खोलें`)} className="flex h-full items-center gap-1.5 pl-4 pr-1 text-sm font-bold"><ChevronUp className="h-5 w-5" /><span className="max-w-[9rem] truncate">{mgr}</span></button>
            <button type="button" onClick={endManager} aria-label={T("End the talk", "बातचीत बंद करें")} className="grid h-full w-11 place-items-center"><X className="h-4 w-4" /></button>
          </div>
        ) :
        <div className="flex h-11 items-stretch overflow-hidden rounded-full border border-brand/50 bg-surface/95 text-xs font-bold text-brand-ink shadow-lg backdrop-blur-sm">
          {has.includes("manager") && <button type="button" onClick={tell} aria-label={hi ? `${mgr} को बोलें` : `Tell ${mgr}`} className="inline-flex items-center gap-1 border-r border-brand/30 pl-3.5 pr-3 active:bg-brand-soft"><Sparkles className="h-4 w-4 text-brand" /> AI</button>}
          <button type="button" onClick={openMenu} aria-haspopup="dialog" aria-expanded={menu} className="inline-flex items-center gap-1.5 pl-3 pr-3.5 active:bg-brand-soft">{!has.includes("manager") && <Headset className="h-4 w-4 text-brand" />} {T("Help", "मदद")}</button>
        </div>}
      </div>

      {/* Computer: two small icons in the side margin; the name is shown under the mouse. */}
      <div className="help-dock one-dock-wide group/dock fixed bottom-5 right-1 z-40 hidden flex-col items-center gap-2 lg:flex">
        <button type="button" onClick={() => setGone(true)} aria-label={T("Hide these buttons", "ये बटन हटाएँ")} title={T("Hide these buttons", "ये बटन हटाएँ")}
          className="grid h-6 w-6 place-items-center rounded-full border border-border bg-surface text-muted opacity-0 shadow-sm transition-opacity hover:text-ink focus-visible:opacity-100 group-hover/dock:opacity-100 [@media(hover:none)]:opacity-100"><X className="h-3 w-3" /></button>
        {has.includes("manager") && <WideIcon label={mgr} say={hi ? `${mgr} को बोलें` : `Tell ${mgr}`} onClick={tell}><Sparkles className="h-4 w-4" />{talk && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-good ring-2 ring-surface" />}</WideIcon>}
        <WideIcon label={T("Help", "मदद")} onClick={help}><Headset className="h-4 w-4" /></WideIcon>
      </div>

      {menu && (
        <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40" onClick={close}>
          <div role="dialog" aria-label={T("Help", "मदद")} className="w-full max-w-md rounded-t-2xl bg-surface px-2 pt-2"
            style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 pl-3">
              <p className="text-base font-bold">{T("What do you need?", "क्या चाहिए?")}</p>
              <button type="button" onClick={close} aria-label={T("Close", "बंद करें")} className="grid h-11 w-11 place-items-center text-muted"><X className="h-5 w-5" /></button>
            </div>
            <button type="button" onClick={help} className={row}>
              <span className={badge}><Headset className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{T("Help", "मदद")}</span>
                <span className="block text-xs text-muted">{T("The Shubhora team sees your screen and guides you.", "Shubhora की team आपकी screen देखकर बताएगी।")}</span></span>
              <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
            </button>
            <button type="button" onClick={share} className={row}>
              <span className={badge}><ScreenShare className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{T("Share my screen", "मेरी screen दिखाएँ")}</span>
                <span className="block text-xs text-muted">{T("Send a link on WhatsApp to someone you trust.", "किसी भरोसे के व्यक्ति को WhatsApp पर link भेजें।")}</span></span>
              <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
            </button>
            <SetupRow facts={facts} hi={hi} onGo={close} />
            <button type="button" onClick={() => { close(); setGone(true); }} className="mt-1 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-muted">
              <EyeOff className="h-4 w-4" /> {T("Hide this button for now", "यह बटन अभी के लिए हटाएँ")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** One small icon of the computer's corner; its name comes out to the left under the mouse or on Tab, and takes no clicks itself. */
function WideIcon({ label, say, onClick, children }: { label: string; say?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={say ?? label}
      className="group/icon relative grid h-8 w-8 place-items-center rounded-full border border-brand/50 bg-surface text-brand shadow-md transition hover:bg-brand-soft">
      {children}
      <span aria-hidden className="pointer-events-none absolute right-full top-1/2 mr-2 max-w-[13rem] -translate-y-1/2 truncate rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-bold text-brand-ink opacity-0 shadow-lg transition-opacity group-hover/icon:opacity-100 group-focus-visible/icon:opacity-100">{label}</span>
    </button>
  );
}

/** "Finish set-up" in the sheet. The set-up is read only when the sheet is opened (on a phone the bar that read it on every screen is gone). */
function SetupRow({ facts, hi, onGo }: { facts: FloatFacts; hi: boolean; onGo: () => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { steps, nextFree, continueTo, continueHref } = useJourney(facts.path);
  // Until the card is made: the sign-up screen that was left. After that: the Set-up page, which has the list and the count.
  const walk = !steps?.some((s) => s.key === "card" && s.done);
  const step = continueTo ?? nextFree;
  if (!step || !floatEntries({ ...facts, setupLeft: !!nextFree }).includes("setup")) return null;
  return (
    <Link href={(walk && continueHref) || "/poster/setup/all"} onClick={onGo} className={row}>
      <span className={badge}><ListChecks className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{T("Finish set-up", "Set-up पूरा करें")}</span>
        <span className="block truncate text-xs text-muted">{walk ? `${T("Next", "अगला")}: ${hi ? step.titleHi : step.title}` : T("Everything in one place, in order", "सब एक जगह, क्रम से")}</span></span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </Link>
  );
}

const WIDE = "(min-width: 1024px)";
const onWide = (f: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
/** Drawn on a computer only (the app's sidebar width, 1024px): on a phone the same thing is a choice in the one floating button. */
export function DesktopOnly({ children }: { children: ReactNode }) {
  const wide = useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);
  return wide ? <>{children}</> : null;
}
