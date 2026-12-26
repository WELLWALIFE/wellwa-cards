"use client";
// The AI Manager on every screen (owner, 24 Dec 2026: "app ke andar jo kuch karna ho, karana ho — sirf manager ko bol ke kara
// paaye"): the sheet with the same box as AI Manager → Today (components/poster/manager-tell.tsx). It is opened from the one floating
// button (components/poster/float-dock.tsx; 26 Dec 2026: the round button of its own at the bottom left is gone) or by openManager()
// from a screen. The owner's own login only; nothing shows until the database step (migration 0129) has run.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ManagerTell, useTellReady } from "@/components/poster/manager-tell";
import { isOwnName, useManagerName } from "@/components/poster/manager-name";

/** How much of the screen's foot the phone keyboard covers: the sheet stands on top of it, so the box is never typed in blind. */
function useKeyboard(on: boolean): number {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!on || !vv) return;
    const read = () => { const gap = Math.round(window.innerHeight - vv.height - vv.offsetTop); setKb(gap > 80 ? gap : 0); };
    const t = setTimeout(read, 0);
    vv.addEventListener("resize", read); vv.addEventListener("scroll", read);
    return () => { clearTimeout(t); vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); };
  }, [on]);
  return on ? kb : 0;
}

/** Opens the box from another part of a screen, with the start of a sentence in it (the seven steps, first-steps.tsx). */
export const openManager = (text: string) => window.dispatchEvent(new CustomEvent("gm-tell-open", { detail: text }));

export function ManagerDock() {
  const path = usePathname() ?? "/poster";
  const { lang } = useT();
  const hi = lang !== "en";
  /** Open on which screen: going to another screen (a link in an answer, the menu) closes it by itself. */
  const [openOn, setOpenOn] = useState("");
  /** Opened once: the sheet then stays in the page, hidden, so what was said and what is still being done is not lost. */
  const [used, setUsed] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const open = openOn === path;

  // Checked on every screen and whenever the session changes, as the Help button does.
  useEffect(() => {
    let on = true;
    const check = () => { isLoggedIn().then((v) => { if (on) setSignedIn(v); }).catch(() => { if (on) setSignedIn(false); }); };
    check();
    const sb = getBrowserSupabase();
    const { data: sub } = sb?.auth.onAuthStateChange(() => check()) ?? { data: { subscription: null } };
    return () => { on = false; sub.subscription?.unsubscribe(); };
  }, [path]);
  const ready = useTellReady(signedIn);
  // The name the owner gave it ("" until known, then "AI Manager" or their own): on the panel and its title. The partner's card says when it changes.
  const name = useManagerName(signedIn && !!ready);
  const mgr = name || "AI Manager";
  const kb = useKeyboard(open);
  useEffect(() => {
    const show = (e: Event) => {
      const t = (e as CustomEvent<string>).detail;
      setUsed(true); setOpenOn(path);
      // The box is drawn first; then the sentence comes into it, as from the business file (manager-file.tsx).
      if (typeof t === "string" && t) setTimeout(() => window.dispatchEvent(new CustomEvent("gm-tell-fill", { detail: t })), 80);
    };
    window.addEventListener("gm-tell-open", show);
    return () => window.removeEventListener("gm-tell-open", show);
  }, [path]);
  // Closed: the screen under it may show something the box has just made.
  const close = () => { setOpenOn(""); window.dispatchEvent(new Event("gm-tell-closed")); };

  // AI Manager's own screen has the box on it already.
  if (!signedIn || !ready || path.startsWith("/poster/manager")) return null;

  return (
    <>
      {used && (
        <div className={`fixed inset-0 z-[55] items-end justify-center bg-black/40 ${open ? "flex" : "hidden"}`} style={{ paddingBottom: kb }} onClick={close}>
          <div role="dialog" aria-label={mgr} className="flex max-h-[90%] min-h-[55%] w-full max-w-md flex-col rounded-t-2xl bg-surface" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-4">
              <p className="flex items-center gap-2 text-lg font-bold"><Sparkles className="h-5 w-5 text-brand" /> {hi ? `${mgr} को बोलें` : isOwnName(name) ? `Tell ${mgr}` : "Tell your AI Manager"}</p>
              <button type="button" onClick={close} aria-label={hi ? "बंद करें" : "Close"} className="text-muted"><X className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-1">
              <ManagerTell bare focus={open} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
