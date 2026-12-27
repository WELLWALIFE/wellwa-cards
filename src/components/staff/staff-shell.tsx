"use client";
// The app as a staff login sees it: the business's name on top, only their own screens in the menu, and their own password the first time.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { House, KeyRound, LoaderCircle, LogOut } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { tilesFor } from "@/lib/staff";
import { isStaffHere, markStaff, staffInfo, staffLogout, staffOwnerId, useIsStaff, type StaffInfo } from "@/lib/staff-client";
import { PasswordForm } from "@/components/staff/password-form";
import { SideHide, SideShow } from "@/components/poster/side-toggle";

/** The owner's menus and buttons: not drawn for a staff login (globals.css hides them before the page is awake). */
export function OwnerOnly({ children }: { children: ReactNode }) { return useIsStaff() ? null : <div data-owner-only className="contents">{children}</div>; }

export function StaffChrome() {
  const staff = useIsStaff();
  // The cookie and the session can disagree (another account signed in here, or the cookies were cleaned): the session decides.
  useEffect(() => { void (async () => {
    const { data } = (await getBrowserSupabase()?.auth.getSession()) ?? { data: { session: null } };
    const owner = await staffOwnerId();
    const staff = isStaffHere();   // not the hook's value: on the first pass that is still "no", and the page would open again and again
    if (staff && !data.session) { markStaff(null); window.location.replace("/login?staff=1"); }
    else if (staff && !owner) { markStaff(null); window.location.replace("/poster"); }
    else if (!staff && owner) { markStaff([]); window.location.replace("/poster/work"); }
  })(); }, [staff]);
  return staff ? <Bars /> : null;
}

function Bars() {
  const p = usePathname() || "";
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [me, setMe] = useState<StaffInfo | "off" | null>(null);
  const [menu, setMenu] = useState(false);
  const [pw, setPw] = useState(false);
  const load = useCallback(async (fresh: boolean) => { const v = await staffInfo(fresh); if (v) setMe(v); }, []);
  // Asked on opening and whenever the phone comes back to the app, so a new tick shows without logging in again.
  useEffect(() => { const t = setTimeout(() => void load(true), 0); const f = () => { if (document.visibilityState === "visible") void load(true); }; document.addEventListener("visibilitychange", f); return () => { clearTimeout(t); document.removeEventListener("visibilitychange", f); }; }, [load]);

  if (me === "off") return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-bg p-6"><div className="max-w-xs space-y-3 text-center">
      <p className="text-lg font-bold">{T("This Staff login is off", "ये Staff login बंद है")}</p>
      <p className="text-sm text-muted">{T("Ask the owner of your business to switch it on.", "अपनी कंपनी के मालिक से इसे चालू करवाएँ।")}</p>
      <button type="button" onClick={() => void staffLogout()} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white">{T("Go to login", "Login पर जाएँ")}</button>
    </div></div>
  );
  const tiles = me ? tilesFor(me.tasks) : [];
  const on = (href: string) => (href === "/poster/mobile/bill" ? p === href : p === href || p.startsWith(`${href}/`));
  const tabs = [{ href: "/poster/work", emoji: "", en: "Home", hi: "होम" }, ...tiles.slice(0, 4)];
  const who = me ? [me.name, me.designation].filter(Boolean).join(" · ") : "";
  const account = (
    <>
      <button type="button" onClick={() => { setMenu(false); setPw(true); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-surface2"><KeyRound className="h-4 w-4 text-muted" /> {T("Change password", "Password बदलें")}</button>
      <button type="button" onClick={() => void staffLogout()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-danger hover:bg-surface2"><LogOut className="h-4 w-4" /> {T("Log out", "Log out")}</button>
    </>
  );
  return (
    <>
      {(me?.mustChange || pw) && me && (
        <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/50 p-4"><div className="w-full max-w-sm rounded-2xl bg-surface p-5 shadow-float">
          <h2 className="text-lg font-bold">{me.mustChange ? T(`Welcome, ${me.name}`, `स्वागत है, ${me.name}`) : T("Change password", "Password बदलें")}</h2>
          <p className="mb-3 mt-1 text-sm text-muted">{me.mustChange ? T("Make your own password. Only you will know it.", "अपना नया password बनाएँ। ये सिर्फ़ आपको पता होगा।") : T("Your other phones will be logged out.", "बाकी phones से login हट जाएगा।")}</p>
          <PasswordForm onDone={() => { setPw(false); void load(true); }} onCancel={me.mustChange ? undefined : () => setPw(false)} />
          {me.mustChange && <button type="button" onClick={() => void staffLogout()} className="mt-3 w-full text-center text-xs text-muted underline">{T("Log out", "Log out")}</button>}
        </div></div>
      )}
      <header data-topmenu className="absolute inset-x-3 z-40 flex items-center gap-2 lg:hidden" style={{ top: "max(0.6rem, env(safe-area-inset-top))" }}>
        <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-border bg-surface py-1 pl-1 pr-3 text-left shadow-sm">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink">{(me?.name || "·").trim().charAt(0).toUpperCase()}</span>
          <span className="min-w-0"><span className="block truncate text-sm font-bold text-ink">{me?.business || "…"}</span><span className="block truncate text-[11px] text-muted">{who || "Staff"}</span></span>
          {!me && <LoaderCircle className="ml-auto h-4 w-4 animate-spin text-muted" />}
        </button>
        {menu && <div className="absolute left-0 top-12 w-60 rounded-xl border border-border bg-surface p-1 shadow-float">{account}</div>}
      </header>
      <nav className="app-tabbar fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-border bg-surface/95 backdrop-blur lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((x) => <Link key={x.href} href={x.href} aria-current={on(x.href) ? "page" : undefined} className={`flex min-w-0 flex-col items-center gap-0.5 px-1 py-2.5 text-[11px] font-medium ${on(x.href) ? "text-brand-ink" : "text-muted"}`}>{x.emoji ? <span aria-hidden className="text-lg leading-5">{x.emoji}</span> : <House className="h-5 w-5" />}<span className="max-w-full truncate">{hi ? x.hi : x.en}</span></Link>)}
        </div>
      </nav>
      <SideShow hi={hi} />
      <aside className="app-side fixed inset-y-0 left-0 z-40 hidden w-[260px] flex-col border-r border-border bg-surface lg:flex">
        <div className="relative pb-4 pl-5 pr-14 pt-6"><span className="absolute right-3 top-5"><SideHide hi={hi} /></span><p className="truncate text-base font-extrabold">{me?.business || "…"}</p><p className="truncate text-xs text-muted">{who || "Staff"}</p></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {[{ href: "/poster/work", emoji: "🏠", en: "Home", hi: "होम" }, ...tiles].map((x) => <Link key={x.href} href={x.href} aria-current={on(x.href) ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${on(x.href) ? "grad-brand text-white" : "text-ink hover:bg-surface2"}`}><span aria-hidden>{x.emoji}</span>{hi ? x.hi : x.en}</Link>)}
        </nav>
        <div className="border-t border-border p-3">{account}</div>
      </aside>
    </>
  );
}
