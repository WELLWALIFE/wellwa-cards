"use client";
// The app's navigation. On a phone: the bottom tab bar (unchanged). On a computer (lg, ≥1024px — owner, 31 Oct 2026: "desktop par
// website ki tarah khule, mobile par app ki tarah"): a fixed left sidebar with the logo, the same five sections and the screens people
// open most, and the page beside it at full width (the shell, app/poster/layout.tsx + globals.css `.app-shell`).
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LayoutGrid, Home, PlusCircle, Users, Handshake, UserCircle, CreditCard, Settings, Share2, LogOut, Languages, Link2, ChevronsUpDown, HelpCircle, Store, Zap, BrainCircuit, ListChecks } from "lucide-react";
import { TOOL_COUNT, TOOL_GROUPS, toolAt } from "@/lib/tool-catalog";
import { FindButton } from "@/components/poster/find-anything";
import { useAccountKind, showsPartnerUi } from "@/lib/use-account-kind";
import { useT, LangToggle } from "@/lib/poster-i18n";
import { usePlan } from "@/lib/plan";
import { LogoMark } from "@/components/logo";
import { initials } from "@/lib/initials";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { readSitePackage } from "@/lib/site-package";
import { endPartnerSession } from "@/lib/logout";
import { ShareSheet } from "@/components/poster/share-links";
import { useShopModules } from "@/components/poster/advanced-features";
import { SideHide, SideShow } from "@/components/poster/side-toggle";

type Tab = { href: string; label: string; icon: typeof Home; /** a small plain word beside it, sidebar only */ note?: string };

const DUKAAN = "/poster/dukaan";

function isActive(href: string, p: string): boolean {
  if (href === DUKAAN) return /^\/poster\/(dukaan|jewellery|orders|mobile)(\/|$)/.test(p);
  // Home holds the set-up, the connections, past work and help; Me is only the person (owner, 27 Dec 2026).
  if (href === "/poster") return p === "/poster" || /^\/poster\/(history|library|setup|social|report|guide|connect|automations|manager|profiles)(\/|$)/.test(p);
  if (href === "/poster/more") return /^\/poster\/(more|settings|account)(\/|$)/.test(p);
  if (href === "/poster/create") return /^\/poster\/(create|idea|write|video|calendar|brand(?!\/setup)|testimonials|text-video|explainer|reel|photoshoot|ads)/.test(p);
  if (href === "/poster/crm") return /^\/poster\/(crm|leads|learn)/.test(p);
  return p.startsWith(href);
}

/** The computer sidebar's items: the open screen filled (the brand gradient), every other one plain. */
const SIDE = "flex items-center gap-3 rounded-xl px-3 transition outline-none focus-visible:ring-2 focus-visible:ring-brand/50";
const SIDE_ON = "grad-brand font-bold text-white shadow-card";

export function PosterNav() {
  const p = usePathname();
  const { t, lang } = useT();
  const kind = useAccountKind();
  const hi = lang !== "en";
  // A franchise login that opened the app instead of its panel (owner, 5 Nov 2026: "franchise ko to uske user dikhne chahiye"):
  // one line to the panel. Asked once; a plain customer gets a 401 and nothing shows.
  const [franchiseCode, setFranchiseCode] = useState("");
  /** the sidebar group the user opened by hand: null = follow the open screen, "" = all closed */
  const [openG, setOpenG] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    (async () => {
      try {
        const sb = getBrowserSupabase(); const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
        const tok = data.session?.access_token; if (!tok) return;
        // Asked once per login and tab (final test, 21 Dec 2026: every page asked again, and a plain customer's 401 filled the console).
        const key = `shubhora.franchise:${data.session?.user?.id ?? ""}`;
        let code: string | null = null;
        try { code = sessionStorage.getItem(key); } catch { /* storage off */ }
        if (code === null) {
          const r = await fetch("/api/admin/v2/me", { headers: { Authorization: `Bearer ${tok}` }, cache: "no-store" });
          const j = r.ok ? ((await r.json()) as { me?: { franchise?: { code?: string } | null } }) : null;
          code = j?.me?.franchise?.code ?? "";
          // Only a clear answer is kept (an admin answer or "not an admin"); a server hiccup is asked again on the next page.
          if (r.ok || r.status === 401 || r.status === 403) { try { sessionStorage.setItem(key, code); } catch { /* storage off */ } }
        }
        if (on && code) setFranchiseCode(code);
      } catch { /* not a franchise */ }
    })();
    return () => { on = false; };
  }, []);
  const shop = useShopModules();
  const ordersOn = shop.orders;
  // "Dukaan" (owner, 23 Nov 2026: "ye main rehne wala hai… properly highlight"): the shop's own work — Jewellery, Orders · Silai and
  // the modules to come — in the middle of the bar, drawn bigger. Shown when a module is on, or one suits this business.
  const dukaan = shop.orders || shop.jewellery || shop.mobile || shop.suits.length > 0;
  const base: Tab[] = [
    { href: "/poster", label: t.tabHome, icon: Home },
    { href: "/poster/create", label: t.tabCard, icon: PlusCircle },
    // "CRM" (owner, 27 Dec 2026), the word the screen itself uses; where there is room the plain word stands beside it.
    { href: "/poster/crm", label: t.tabLeads, icon: Users, note: hi ? "ग्राहक" : "Customers" },
    { href: "/poster/business", label: t.tabBusiness, icon: Handshake },
    { href: "/poster/more", label: t.tabMore, icon: UserCircle },
  ].filter((x) => x.href !== "/poster/business" || showsPartnerUi(kind));   // a consumer has no Business tab
  const tabs: Tab[] = dukaan ? [...base.slice(0, 2), { href: DUKAAN, label: hi ? "दुकान" : "My Shop", icon: Store }, ...base.slice(2)] : base;
  // The computer's sidebar also has the two screens people could not find (owner, 26 Dec 2026): AI Manager and Connections.
  const at = tabs.findIndex((x) => x.href === "/poster/crm") + 1;
  const sideTabs: Tab[] = [...tabs.slice(0, at), { href: "/poster/manager", label: "AI Manager", icon: BrainCircuit }, { href: "/poster/connect", label: "Connections", icon: Link2 }, ...tabs.slice(at)];
  // The phone's bar also has "Tools" (owner, 23 Dec 2026: a phone showed four icons where a computer lists every tool): it opens the
  // All tools screen and carries the count. A computer has the same thing in its sidebar. "Me" is not here (owner, 27 Dec 2026): on a phone
  // it is the photo at the top corner of every page (components/poster/top-menu.tsx).
  const phoneTabs: Tab[] = [...tabs.filter((x) => x.href !== "/poster/more"), { href: "/poster/tools", label: "Tools", icon: LayoutGrid }];
  // The screens opened most, one click away on a computer.
  // The sidebar's lower part: "All tools · N", then the same seven groups as the All tools screen, each with its count and
  // opening on a click (owner, 23 Dec 2026 — step 3 of the UI roadmap: one long list said nothing about how much is here).
  // The trade group shows only the shop modules this account has.
  const groups = TOOL_GROUPS.map((g) => (g.key !== "trade" ? g : { ...g, tools: g.tools.filter((x) => (x.href === "/poster/orders" ? ordersOn : x.href === "/poster/jewellery" ? shop.jewellery : true)) })).filter((g) => g.tools.length && !(g.key === "trade" && dukaan));   // My Shop opens these: not said twice
  const cur = toolAt(p);
  // A screen that is one of the main items is lit there only: its group neither opens nor lights up too.
  const main = sideTabs.some((x) => x.href === cur) || cur === "/poster/setup/all";   // Set-up has its own line at the foot
  const curGroup = main ? "" : groups.find((g) => g.tools.some((x) => x.href === cur) || (g.home && (p === g.home || p.startsWith(`${g.home}/`))))?.key ?? "";
  const rest: Tab[] = [
    { href: "/poster/plan", label: hi ? "मेरा plan" : "My plan", icon: CreditCard },
    { href: "/poster/setup/all", label: "Set-up", icon: Settings },
    ...(franchiseCode ? [{ href: "/admin", label: hi ? `Franchise panel · ${franchiseCode}` : `Franchise panel · ${franchiseCode}`, icon: Store }] : []),
  ];
  // The profile steps (You, Company…) stay inside the app, tabs and all (owner's call, 2 Oct 2026); only the very
  // first "start" screen is full-screen.
  if (p.startsWith("/poster/start")) return null;
  return (
    <>
      {/* Phone: the bottom tab bar. z-40: stays above page content (cards, previews, sticky bars). */}
      <nav className="app-tabbar fixed bottom-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-md border-t border-border bg-surface/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid" style={{ gridTemplateColumns: `repeat(${phoneTabs.length}, minmax(0, 1fr))` }}>
          {phoneTabs.map((x) => {
            // A tool's own screen (a bill, a small tool) lights Tools, unless it is one of the bar's own screens.
            const own = phoneTabs.some((q) => q.href !== "/poster" && q.href !== "/poster/tools" && isActive(q.href, p));
            const active = x.href === "/poster/tools" ? isActive(x.href, p) || (!!cur && !own) : isActive(x.href, p) && !(x.href === "/poster" && !!cur && !own);
            const small = phoneTabs.length >= 6 ? "text-[10px]" : "text-[11px]";
            if (x.href === DUKAAN) return (
              <Link key={x.href} href={x.href} className="flex flex-col items-center gap-0.5 pb-2 text-[11px] font-bold text-brand-ink">
                <span className={`-mt-4 grid h-11 w-11 place-items-center rounded-full grad-brand text-white shadow-lg ring-4 ring-surface ${active ? "scale-105" : ""}`}><x.icon className="h-5 w-5" /></span>
                {x.label}
              </Link>
            );
            return (
              <Link key={x.href} href={x.href} className={`flex flex-col items-center gap-0.5 py-2.5 ${small} font-medium ${active ? "text-brand-ink" : "text-muted"}`}>
                <span className="relative"><x.icon className={`h-5 w-5 ${active ? "text-brand" : ""}`} />{x.href === "/poster/tools" && <span className="absolute -right-3.5 -top-1.5 rounded-full grad-brand px-1 text-[9px] font-bold leading-[14px] text-white">{TOOL_COUNT}</span>}</span>
                {x.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Computer: the sidebar; its own button puts it away, the one at the corner brings it back (side-toggle.tsx). */}
      <SideShow hi={hi} />
      <aside className="app-side fixed inset-y-0 left-0 z-40 hidden w-[260px] flex-col border-r border-border bg-surface lg:flex">
        <div className="flex items-center justify-between gap-2 pb-4 pl-5 pr-3 pt-5">
          <Link href="/poster" className="flex min-w-0 items-center gap-2.5">
            <LogoMark className="h-9 w-7" />
            <span className="text-[1.15rem] font-extrabold tracking-tight text-ink">Shubhora</span>
          </Link>
          <SideHide hi={hi} />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          <FindButton look="side" />
          {/* One pattern for every item (owner, 26 Nov 2026: "jis par click karein wo highlight ho — My Shop hamesha highlight lagta hai ki
              wahi khula hai"): only the screen that is open is filled; the rest are plain and light up on hover. A click leaves no outline
              (keyboard focus still shows one). */}
          <ul className="space-y-0.5">
            {sideTabs.map((x) => {
              // One lit item: a tool that is open is lit in its own group below, not here too.
              const active = isActive(x.href, p) && !curGroup && !rest.some((q) => p.startsWith(q.href)) && !p.startsWith("/poster/tools") && !(x.href === "/poster" && sideTabs.some((q) => q.href !== "/poster" && isActive(q.href, p)));
              return (
                <li key={x.href}>
                  <Link href={x.href} aria-current={active ? "page" : undefined} className={`${SIDE} py-2.5 text-sm font-semibold ${active ? SIDE_ON : "text-ink hover:bg-surface2"}`}>
                    <x.icon className={`h-5 w-5 ${active ? "text-white" : "text-muted"}`} /> {x.label}
                    {x.note && <span className={`ml-auto text-xs font-medium ${active ? "text-white/80" : "text-muted"}`}>{x.note}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/poster/tools" aria-current={p.startsWith("/poster/tools") ? "page" : undefined} className={`${SIDE} mt-4 justify-between py-2 text-[13px] font-bold ${p.startsWith("/poster/tools") ? SIDE_ON : "bg-brand-soft text-brand-ink"}`}>
            <span className="flex items-center gap-3"><LayoutGrid className="h-4 w-4" /> {hi ? "सारे tools" : "All tools"}</span><span className="rounded-full bg-white/70 px-2 text-[11px] text-brand-ink">{TOOL_COUNT}</span>
          </Link>
          <ul className="mt-1 space-y-0.5">
            {groups.map((g) => {
              const open = openG === null ? curGroup === g.key : openG === g.key;
              return (
                <li key={g.key}>
                  <button type="button" aria-expanded={open} onClick={() => setOpenG(open ? "" : g.key)} className={`${SIDE} w-full justify-between py-2 text-[13px] font-semibold ${curGroup === g.key ? "text-ink" : "text-muted"} hover:bg-surface2 hover:text-ink`}>
                    <span className="flex min-w-0 items-center gap-3"><span aria-hidden className="w-4 text-center">{g.emoji}</span><span className="truncate">{hi ? g.hi : g.en}</span></span>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-faint">{g.tools.length}<ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} /></span>
                  </button>
                  {open && (
                    <ul className="mb-1 ml-5 space-y-0.5 border-l border-border pl-2">
                      {g.home && <li><Link href={g.home} aria-current={p === g.home ? "page" : undefined} className={`${SIDE} py-1.5 text-[12.5px] font-semibold ${p === g.home ? SIDE_ON : "text-ink hover:bg-surface2"}`}>{hi ? "Dashboard — सब एक जगह" : "Dashboard"}</Link></li>}
                      {g.tools.map((x) => {
                        const on = !main && cur === x.href;
                        return <li key={x.href}><Link href={x.href} aria-current={on ? "page" : undefined} className={`${SIDE} py-1.5 text-[12.5px] font-medium ${on ? SIDE_ON : "text-muted hover:bg-surface2 hover:text-ink"}`}><span className="truncate">{hi ? x.hi : x.en}</span></Link></li>;
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          <ul className="mt-3 space-y-0.5 border-t border-border pt-3">
            {rest.map((x) => {
              const active = p.startsWith(x.href) || (x.href === "/poster/plan" && p.startsWith("/poster/credits"));
              return (
                <li key={x.href}>
                  <Link href={x.href} aria-current={active ? "page" : undefined} className={`${SIDE} py-2 text-[13px] font-medium ${active ? SIDE_ON : "text-muted hover:bg-surface2 hover:text-ink"}`}>
                    <x.icon className={`h-4 w-4 ${active ? "text-white" : ""}`} /> {x.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <SideAccount hi={hi} />
      </aside>
    </>
  );
}

/** The foot of the sidebar: who is logged in, their plan, and the things the round account button holds on a phone
 *  (settings, connections, share links, language, log out). */
function SideAccount({ hi }: { hi: boolean }) {
  const router = useRouter();
  const { plan, loading: planLoading } = usePlan();
  const kind = useAccountKind();
  const [me, setMe] = useState<{ name: string; photo: string | null; partnerId: string } | null>(null);
  const [username, setUsername] = useState("");
  /** "Website Premium" while a website package runs (see below); "" otherwise. */
  const [pkgLabel, setPkgLabel] = useState("");
  // "Free plan" only once both reads are back (final test, 21 Dec 2026: a Website Premium account read "Free plan" while the page loaded).
  const [pkgRead, setPkgRead] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => {
      setLoaded(true);
      const u = data.user; if (!u) { setMe(null); return; }
      const md = (u.user_metadata ?? {}) as Record<string, unknown>;
      setMe({ name: String(md.display_name ?? md.full_name ?? md.name ?? "").trim() || (u.email ?? ""), photo: (md.photo_url as string) || null, partnerId: typeof md.associate_id === "string" ? md.associate_id : "" });
    });
    import("@/lib/poster-client").then(({ api }) => api<{ username: string | null }>("/api/account").then((r) => { if (r.ok && r.data.username) setUsername(r.data.username); })).catch(() => {});
    // The website package (profiles.package / package_until — the same row the order page's "Plan: Website Premium" reads): a paid
    // Website Premium account read "Free plan" here, because the plan below is the Growth plan only (owner's new-user test, 16 Dec 2026).
    readSitePackage().then((p) => setPkgLabel(p?.label ?? "")).catch(() => { /* the plan below shows */ }).finally(() => setPkgRead(true));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => { if (!s) setMe(null); });
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  // Nobody logged in (owner, 16 Nov 2026: "kahin naam, username ya ID nahi dikh raha"): say so, with the way in.
  if (!me) return loaded ? (
    <div className="border-t border-border p-3">
      <p className="px-2 text-[11px] font-semibold text-muted">{hi ? "आप login नहीं हैं" : "You are not logged in"}</p>
      <Link href="/login" className="mt-1.5 block rounded-xl grad-brand px-3 py-2 text-center text-sm font-semibold text-white">{hi ? "Log in" : "Log in"}</Link>
    </div>
  ) : null;
  async function logout() {
    try { await getBrowserSupabase()?.auth.signOut(); } catch { /* already out */ }
    await endPartnerSession();
    router.replace("/login");
  }
  // Only a free account is named as such here (the plan context reads a running Standard / Premium as "pro"); the plan page has the rest.
  const planLabel = pkgLabel || (plan === "free" && !planLoading && pkgRead ? (hi ? "Free plan" : "Free plan") : "");
  const item = "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm hover:bg-surface2";
  return (
    <div ref={box} className="relative border-t border-border p-3">
      {sharing && <ShareSheet onClose={() => setSharing(false)} />}
      {open && (
        <div className="absolute bottom-full left-3 right-3 mb-2 overflow-hidden rounded-2xl border border-border bg-surface shadow-xl">
          <Link href="/poster/more" className={item}><UserCircle className="h-4 w-4 text-muted" /> {hi ? "मेरी profile" : "My profile"}</Link>
          <Link href="/poster/plan" className={item}><CreditCard className="h-4 w-4 text-muted" /> {hi ? "Plan और credits" : "Plan & credits"}</Link>
          {showsPartnerUi(kind) && <Link href="/poster/business" className={item}><Handshake className="h-4 w-4 text-muted" /> {hi ? "कमाई" : "Earn"}</Link>}
          <Link href="/poster/setup/all" className={item}><ListChecks className="h-4 w-4 text-muted" /> {hi ? "Set-up — सब एक जगह" : "Set-up"}</Link>
          <Link href="/poster/connect" className={item}><Link2 className="h-4 w-4 text-muted" /> {hi ? "Connections" : "Connections"}</Link>
          <Link href="/poster/automations" className={item}><Zap className="h-4 w-4 text-muted" /> Automations</Link>
          <Link href="/poster/manager" className={item}><BrainCircuit className="h-4 w-4 text-muted" /> AI Manager</Link>
          <button type="button" onClick={() => { setOpen(false); setSharing(true); }} className={item}><Share2 className="h-4 w-4 text-muted" /> {hi ? "मेरे links share करें" : "Share my links"}</button>
          <Link href="/poster/guide" className={item}><HelpCircle className="h-4 w-4 text-muted" /> {hi ? "मदद" : "Help"}</Link>
          <div className="flex items-center justify-between px-3 py-2.5 text-sm"><span className="inline-flex items-center gap-2.5"><Languages className="h-4 w-4 text-muted" /> {hi ? "भाषा" : "Language"}</span><LangToggle /></div>
          <button type="button" onClick={logout} className={`${item} border-t border-border text-danger`}><LogOut className="h-4 w-4" /> {hi ? "लॉग आउट" : "Log out"}</button>
        </div>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface2" aria-label="Account menu">
        <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-surface">
          {me.photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={me.photo} alt="" className="h-full w-full object-cover" />
            : <span className="text-sm font-bold text-brand-ink">{initials(me.name)}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold leading-tight">{me.name}</span>
          <span className="block truncate text-[11px] text-muted leading-tight">{[username ? `@${username}` : "", me.partnerId, planLabel].filter(Boolean).join(" · ")}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted" />
      </button>
    </div>
  );
}
