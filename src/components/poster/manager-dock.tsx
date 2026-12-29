"use client";
// The AI Manager on every screen (owner, 24 Dec 2026: "app ke andar jo kuch karna ho, karana ho — sirf manager ko bol ke kara paaye"):
// a big popup that comes up from below (owner, 27 Dec 2026: "neeche se popup, poori screen se thoda hi chhota, upar se screen dikhe,
// usko minimise kar paaye"). The screen the owner was on stays as it is behind it, seen in a strip at the top.
//   · Every way in opens it: the floating button (float-dock.tsx), openManager() from a screen, and any link to /poster/manager.
//   · What the manager cannot do itself opens behind it ("website edit karo" → the website editor), and the owner makes the popup small to
//     work there. A screen the owner has typed something on is never taken away like that: it is only offered.
//   · Small (its arrow, a tap on the strip, a pull down, the phone's own Back) the floating button is the way back to the same talk; its
//     cross ends it. With nothing said yet, small simply means closed.
// On a computer it stands at the right edge of the foot and the page beside it can be used meanwhile. The owner's own login only; nothing
// shows until the database step (migration 0129) has run. The talk itself: manager-tell.tsx.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { MGR_DESK, MGR_TALK, managerPlace, needsCount } from "@/lib/manager-place";
import { ManagerTalk, useTellReady, type Under } from "@/components/poster/manager-tell";

/** Opens it from another part of a screen, with the start of a sentence in it (the Set-up page, the business file) or empty. `send`: it is a
 *  whole question, sent by the same tap. */
export const openManager = (text: string, send = false) => window.dispatchEvent(new CustomEvent("gm-tell-open", { detail: send ? { text, send } : text }));
/** Ends the talk that was made small (the floating button's cross). */
export const endManager = () => window.dispatchEvent(new Event("gm-tell-end"));
/** The history entry that stands for "it is open": Back leaves it, and nothing else. */
const isOpenEntry = (state: unknown) => !!(state as { gmTalk?: boolean } | null)?.gmTalk;
/** Made only once the person has touched the page: a browser's Back jumps over the screens before an entry that no touch asked for
 *  (opened from a notification or a bookmark), and would then leave the app. The first touch inside the popup makes it. */
const openEntry = () => { if (!isOpenEntry(window.history.state) && navigator.userActivation?.hasBeenActive !== false) window.history.pushState({ gmTalk: true }, ""); };
type Ring = { id: string; head_hi: string; head_en: string };
type Mode = "" | "open" | "small";

const CSS = `
@keyframes gm-up{from{transform:translateY(100%)}to{transform:none}}
.gm-sheet{animation:gm-up .24s cubic-bezier(.2,.8,.2,1)}
@media (prefers-reduced-motion:reduce){.gm-sheet{animation:none}}
`;

export function ManagerDock() {
  const path = usePathname() ?? "/poster";
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const [mode, setMode] = useState<Mode>("");
  /** Opened once: it then stays in the page, hidden, so what was said and what is still being done is not lost. */
  const [used, setUsed] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [needs, setNeeds] = useState(0);
  const [ring, setRing] = useState<Ring | null>(null);
  const open = mode === "open";
  /** talked: there is something to come back to. stay: the screen the popup itself is bringing under it (it may take a while to come). typed: the owner has typed on the
   *  screen under it. looked: when what waits for the owner was last read. */
  const m = useRef({ talked: false, stay: "", typed: false, looked: 0 });
  const sheet = useRef<HTMLDivElement | null>(null);

  // Checked on every screen and whenever the session changes, as the Help button does.
  useEffect(() => {
    let on = true;
    const check = () => { isLoggedIn().then((v) => { if (on) setSignedIn(v); }).catch(() => { if (on) setSignedIn(false); }); };
    check();
    const sb = getBrowserSupabase();
    const { data: sub } = sb?.auth.onAuthStateChange(() => check()) ?? { data: { subscription: null } };
    return () => { on = false; sub.subscription?.unsubscribe(); };
  }, [path]);
  const ready = useTellReady(signedIn), can = signedIn && !!ready;

  const small = useCallback(() => setMode((x) => (x === "open" ? (m.current.talked ? "small" : "") : x)), []);
  const shrink = useCallback(() => { if (isOpenEntry(window.history.state)) window.history.back(); else small(); }, [small]);
  useEffect(() => {
    const show = (e: Event) => {
      const d = (e as CustomEvent<string | { text: string; send: boolean } | null>).detail, t = typeof d === "string" ? d : d?.text;
      openEntry(); setUsed(true); setMode("open");
      // It is drawn first; then the sentence comes into its box.
      if (typeof t === "string" && t) setTimeout(() => window.dispatchEvent(new CustomEvent(typeof d === "string" ? "gm-tell-fill" : "gm-tell-say", { detail: t })), 80);
    };
    const end = () => { m.current.talked = false; setMode(""); setUsed(false); };
    const moved = (e: PopStateEvent) => { if (isOpenEntry(e.state) && m.current.talked) setMode("open"); else small(); };
    window.addEventListener("gm-tell-open", show); window.addEventListener("gm-tell-end", end); window.addEventListener("popstate", moved);
    return () => { window.removeEventListener("gm-tell-open", show); window.removeEventListener("gm-tell-end", end); window.removeEventListener("popstate", moved); };
  }, [small]);
  // Another screen has come. By the popup itself: it stays, with a Back entry of its own again. By a link the owner tapped in it: it
  // makes way for that screen.
  useEffect(() => {
    m.current.typed = false;
    if (path === MGR_TALK) return;                              // its own address is only a way in (below)
    const t = setTimeout(() => {
      if (m.current.stay) { if (m.current.stay === path) m.current.stay = ""; openEntry(); return; }
      if (!isOpenEntry(window.history.state)) small();
    }, 0);
    return () => clearTimeout(t);
  }, [path, small]);
  // Has the owner typed on the screen under it? (Its own box is not that screen.)
  useEffect(() => {
    const typed = (e: Event) => { const el = e.target as Element | null; if (el?.closest?.(".app-main")) m.current.typed = true; };
    document.addEventListener("input", typed, true);
    return () => document.removeEventListener("input", typed, true);
  }, []);
  const under = useCallback((href: string): Under => {
    if (window.location.pathname + window.location.search === href) return "same";
    if (m.current.typed) return "kept";
    const to = new URL(href, window.location.origin).pathname;
    // It comes in place of the popup's own Back entry, which is made again when it is there (above). When only the part behind "?" changes,
    // no new screen is told of, so it is made again here.
    if (to === window.location.pathname) setTimeout(openEntry, 1500);
    else { m.current.stay = to; setTimeout(() => { if (m.current.stay === to) m.current.stay = ""; }, 15_000); }
    router.replace(href);
    return "opened";
  }, [router]);

  // Any link to the AI Manager opens the popup over the screen it is on. What the link does besides (closing a menu) still happens.
  useEffect(() => {
    if (!can) return;
    const tap = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || a.getAttribute("href") !== MGR_TALK || a.getAttribute("target") === "_blank") return;
      e.preventDefault();
      setTimeout(() => openManager(""), 0);
    };
    window.addEventListener("click", tap, true);
    return () => window.removeEventListener("click", tap, true);
  }, [can]);
  // Its own address, opened straight (a bookmark, a notification of before): Home, with the popup over it. The older addresses of the one
  // long page ("?tab=work", a reminder's "?ring=…") go to the page that has that part now, as the server page sends them.
  useEffect(() => {
    if (!can || path !== MGR_TALK) return;
    const t = setTimeout(() => {
      const old = managerPlace(Object.fromEntries(new URLSearchParams(window.location.search)));
      if (old) { router.replace(old); return; }
      m.current.stay = "/poster"; setUsed(true); setMode("open"); router.replace("/poster");
    }, 0);
    return () => clearTimeout(t);
  }, [can, path, router]);

  // Small or closed: the screen under it may show something it has just made. The floating button shows that a talk waits.
  useEffect(() => { if (open) return () => { window.dispatchEvent(new Event("gm-tell-closed")); }; }, [open]);
  useEffect(() => { window.dispatchEvent(new CustomEvent("gm-small", { detail: mode === "small" })); }, [mode]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") shrink(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, shrink]);
  // What waits for the owner's own answer, and a reminder that is ringing now: read when it opens, not more than once a minute.
  useEffect(() => {
    if (!open || !can || Date.now() - m.current.looked < 60_000) return;
    m.current.looked = Date.now();
    void api<{ ringing?: Ring[] }>("/api/manager/partner", { fresh: true }).then((r) => { if (r.ok) setRing(r.data.ringing?.[0] ?? null); }).catch(() => undefined);
    void api<Parameters<typeof needsCount>[0]>("/api/manager", { fresh: true }).then((r) => { if (r.ok) setNeeds(needsCount(r.data)); }).catch(() => undefined);
  }, [open, can]);

  // Pulled down by its handle: it follows the finger, and lets go when pulled far enough.
  const pull = useRef<number | null>(null);
  const move = (y: number) => { if (sheet.current) { sheet.current.style.transition = "none"; sheet.current.style.transform = y > 0 ? `translateY(${y}px)` : ""; } };
  const letGo = (y: number) => { pull.current = null; if (sheet.current) { sheet.current.style.transition = ""; sheet.current.style.transform = ""; } if (y > 90) shrink(); };

  if (!can || !used) return null;
  return (
    <div className={`fixed inset-0 z-[55] lg:pointer-events-none ${open ? "" : "hidden"}`}>
      <style>{CSS}</style>
      <button type="button" tabIndex={-1} onClick={shrink} aria-label={hi ? "छोटा करें" : "Make it small"} className="absolute inset-0 bg-black/35 lg:hidden" />
      <div ref={sheet} role="dialog" aria-label={hi ? "AI Manager से बात करें" : "Talk to the AI Manager"} onClickCapture={(e) => { openEntry(); if ((e.target as Element).closest?.("a[href]")) m.current.stay = ""; }}
        className="gm-sheet absolute inset-x-0 bottom-0 flex h-[calc(100dvh-3.5rem-env(safe-area-inset-top))] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-2xl sm:mx-auto sm:max-w-2xl lg:pointer-events-auto lg:inset-x-auto lg:right-14 lg:mx-0 lg:h-[min(780px,calc(100dvh-4.5rem))] lg:w-[440px] lg:border lg:border-b-0 lg:border-border">
        <div className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center lg:hidden"
          onPointerDown={(e) => { pull.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (pull.current !== null) move(e.clientY - pull.current); }}
          onPointerUp={(e) => { if (pull.current !== null) letGo(e.clientY - pull.current); }} onPointerCancel={() => letGo(0)}>
          <span className="h-1.5 w-12 rounded-full bg-border" />
        </div>
        <ManagerTalk active={open} onShrink={shrink} onOpen={under} onTalk={() => { m.current.talked = true; }} needs={needs} top={ring && (
          <Link href={`${MGR_DESK}?ring=${encodeURIComponent(ring.id)}`} className="flex min-h-12 items-center gap-2 rounded-2xl border border-brand/40 bg-brand-soft/60 px-3.5 py-2.5 text-sm font-semibold">
            <span className="min-w-0 flex-1">{hi ? ring.head_hi : ring.head_en}</span><span className="shrink-0 text-xs text-brand-ink">{hi ? "जवाब दें" : "Answer"}</span><ChevronRight className="h-4 w-4 shrink-0 text-brand-ink" />
          </Link>
        )} />
      </div>
    </div>
  );
}
