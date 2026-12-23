"use client";
// The Home screen's parts (owner, 24 Oct 2026: "home page ko redesign karo — jo zaroori cheez honi chahiye wo add karo, professional
// interface"): the greeting with today's date and the card link, today's work in four numbers (from the CRM's Today), and the
// shortcuts as one tidy grid. Short words, big tap targets, one look with the rest of the app (rounded cards, soft shadow, gradient head).
import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutGrid, ReceiptText, CalendarDays, Clapperboard, Copy, CreditCard, ExternalLink, Eye, Flame, Globe, ImagePlus, Link2, MessageCircle, PhoneCall, Share2, Sparkles, UserPlus, Users, Check, ChevronRight, BellRing, Scissors, Zap, BrainCircuit } from "lucide-react";
import { TOOL_COUNT } from "@/lib/tool-catalog";
import { api } from "@/lib/poster-client";
import { useOrdersOn, useShopModules } from "@/components/poster/advanced-features";
import { usePlan } from "@/lib/plan";
import { fetchCardDomain, fetchMyCards } from "@/lib/cloud";
import { SITE_HOST } from "@/lib/site-url";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type Counts = { due: number; unread: number; fresh: number; hot: number; calledToday: number; target: number };

function greeting(hi: boolean): string {
  const h = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
  if (h < 12) return hi ? "सुप्रभात" : "Good morning";
  if (h < 17) return hi ? "नमस्ते" : "Good afternoon";
  return hi ? "शुभ संध्या" : "Good evening";
}

/** Visits from the page's own event log (card_events: one "view" row per page a visitor opens, one "click" per button they tap — the
 *  owner may read their own rows). Today counts from midnight India time. Null when it cannot be read: the line is then left out. */
type Visits = { today: number; week: number; taps: number };
async function readVisits(username: string): Promise<Visits | null> {
  const sb = getBrowserSupabase();
  if (!sb || !username) return null;
  const ist = new Date(Date.now() + 5.5 * 3600e3);
  const midnight = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 5.5 * 3600e3).toISOString();
  const weekAgo = new Date(Date.now() - 7 * 86400e3).toISOString();
  const count = async (kind: string, since: string) => {
    const r = await sb.from("card_events").select("id", { count: "exact", head: true }).eq("username", username).eq("kind", kind).gte("created_at", since);
    if (r.error) throw r.error;
    return r.count ?? 0;
  };
  try {
    const [today, week, taps] = await Promise.all([count("view", midnight), count("view", weekAgo), count("click", weekAgo)]);
    return { today, week, taps };
  } catch { return null; }
}

/** The owner's website link, how many times it was opened, the week's visits and its cover photo — read once, shared by the header and the tiles. */
const myLinkStore: { v: { link: string; views: number | null; visits: Visits | null; cover: string } | null; p: Promise<void> | null } = { v: null, p: null };
function useMyLink() {
  const [s, setS] = useState(myLinkStore.v ?? { link: "", views: null, visits: null, cover: "" });
  useEffect(() => {
    let live = true;
    myLinkStore.p ??= (async () => {
      // The owner's own domain when it is connected (owner, 24 Oct 2026: "apna domain le rakha hai to Shubhora wala link kyon?"); else the Shubhora link.
      const c = (await fetchMyCards().catch(() => []))[0];
      if (!c) return;
      // The card keeps a copy of its live domain (customDomain, set when the domain goes live): shown at once, then confirmed below.
      const own = (c.customDomain ?? "").trim();
      const cover = c.site?.hero?.imageUrl || c.coverUrl || "";
      myLinkStore.v = { link: own ? own.replace(/^https?:\/\//, "").replace(/\/$/, "") : `${SITE_HOST}/c/${c.username}`, views: typeof c.views === "number" ? c.views : null, visits: null, cover };
      const [d, visits] = await Promise.all([fetchCardDomain(c.id).catch(() => null), readVisits(c.username)]);
      myLinkStore.v = { ...myLinkStore.v, visits, ...(d?.verified && d.domain ? { link: d.domain.replace(/^https?:\/\//, "").replace(/\/$/, "") } : {}) };
    })().catch(() => undefined);
    // The first answer (link, all-time count) is shown at once; the week's numbers follow.
    const tick = setInterval(() => { if (live && myLinkStore.v) setS(myLinkStore.v); }, 300);
    myLinkStore.p.finally(() => { if (live && myLinkStore.v) setS(myLinkStore.v); clearInterval(tick); });
    return () => { live = false; clearInterval(tick); };
  }, []);
  return s;
}

/** Home, top (redesigned 1 Dec 2026 — owner: "ye link kiska hai, sath me view diya hai lekin ye zero hi rahta hai … home ko redesign
 *  karo", after looking at a competitor's home: one clear question and a few big doors). A quiet greeting, then the owner's website as
 *  a named card: what the link is, that it is live, how many people opened it (the real count), and the three things done with a link. */
export function HomeHeader({ name, hi }: { name: string; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { link, views, visits } = useMyLink();
  const [copied, setCopied] = useState(false);
  // The person is greeted by their own name; the profile's name is the business's ("Test Dairy Agency" read "Good evening, Test" —
  // seen live, 11 Nov 2026) and is only the fallback.
  const [person, setPerson] = useState("");
  useEffect(() => {
    getBrowserSupabase()?.auth.getUser().then(({ data }) => {
      const m = (data.user?.user_metadata ?? {}) as { display_name?: string; full_name?: string };
      setPerson((m.display_name || m.full_name || "").trim());
    }).catch(() => undefined);
  }, []);
  const first = (person || name || "").trim().split(/\s+/)[0] || "";
  const date = new Date().toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  const share = `https://wa.me/?text=${encodeURIComponent(`${T("Have a look at us:", "हमें यहाँ देखें:")} https://${link}`)}`;
  return (
    <section className="space-y-3">
      <div className="px-1">
        <p className="text-xs font-semibold text-muted">{date}</p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">{greeting(hi)}{first ? `, ${first}` : ""} 👋</h1>
      </div>
      {link && (
        <div className="relative overflow-hidden rounded-3xl grad-brand p-4 text-white shadow-float">
          <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/10" />
          <div className="relative">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-white/85"><Globe className="h-3.5 w-3.5" /> {T("Your website & card", "आपकी website और card")}</p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold"><span className="h-2 w-2 rounded-full bg-[#4ade80]" /> {T("Live", "चालू है")}</span>
            </div>
            <a href={`https://${link}`} target="_blank" rel="noreferrer" className="mt-1.5 block truncate text-lg font-extrabold underline decoration-white/40 underline-offset-4">{link}</a>
            {views !== null && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-white/90"><Eye className="h-4 w-4 shrink-0" />
                {views > 0 ? T(`Opened ${views.toLocaleString("en-IN")} ${views === 1 ? "time" : "times"} so far`, `अब तक ${views.toLocaleString("en-IN")} बार खोली गई`) : T("Not opened yet — share the link to get your first visitors", "अभी किसी ने नहीं खोली — link भेजें, पहले ग्राहक आएँगे")}
              </p>
            )}
            {/* The week in three numbers (Scalio shows none; review 1 Dec 2026): visitors today, this week, and the buttons they tapped. */}
            {visits && (visits.week > 0 || visits.taps > 0) && (
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                {[
                  { n: visits.today, t: T("visits today", "आज visits") },
                  { n: visits.week, t: T("this week", "इस हफ़्ते") },
                  { n: visits.taps, t: T("button taps", "बटन tap") },
                ].map((x) => (
                  <div key={x.t} className="rounded-xl bg-white/12 px-1 py-1.5">
                    <p className="text-lg font-extrabold leading-none">{x.n.toLocaleString("en-IN")}</p>
                    <p className="mt-1 text-[11px] font-semibold leading-tight text-white/85">{x.t}</p>
                  </div>
                ))}
              </div>
            )}
            <Link href="/poster/numbers" className="mt-1 inline-flex min-h-11 items-center text-[15px] font-bold text-white underline decoration-white/40 underline-offset-4">{T("See all numbers →", "सारे नंबर देखें →")}</Link>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <a href={share} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-sm font-bold text-[#128c4a]"><MessageCircle className="h-4 w-4" /> {T("Share", "भेजें")}</a>
              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(`https://${link}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is above to copy by hand */ } }}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-2 text-sm font-bold ring-1 ring-white/40">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? T("Copied", "हो गया") : T("Copy", "Copy")}
              </button>
              <a href={`https://${link}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-2 text-sm font-bold ring-1 ring-white/40"><ExternalLink className="h-4 w-4" /> {T("Open", "खोलें")}</a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** "What do you want to do today?" — four big doors, each saying what is waiting behind it (the competitor's home has four picture
 *  tiles; ours carry the day's real numbers). */
export function HomeActions({ hi, onPoster, posterUrl }: { hi: boolean; onPoster?: () => void; /** Today's poster: the poster door shows it. */ posterUrl?: string }) {
  const T = (en: string, h: string) => (hi ? h : en);
  // The owner's own pictures on the doors (Scalio's doors carry stock pictures; ours show the owner's poster and website photo).
  const { cover } = useMyLink();
  const [c, setC] = useState<Counts | null>(null);
  useEffect(() => { api<{ counts?: Counts }>("/api/crm/today").then((r) => { if (r.ok && r.data.counts) setC(r.data.counts); }).catch(() => undefined); }, []);
  const waiting = c ? c.unread + c.fresh + c.due : null;
  const tiles: { key: string; href?: string; onClick?: () => void; t: string; sub: string; I: typeof Globe; cls: string; hot?: boolean; pic?: string }[] = [
    { key: "poster", pic: posterUrl, onClick: onPoster, href: onPoster ? undefined : "/poster/calendar", t: T("Share today's poster", "आज का poster भेजें"), sub: T("Ready with your name — one tap to WhatsApp", "आपके नाम के साथ तैयार — एक tap में WhatsApp"), I: ImagePlus, cls: "from-[#f97316] to-[#ec4899]" },
    { key: "crm", href: "/poster/crm?s=today", t: T("Answer customers", "ग्राहकों को जवाब दें"), sub: waiting === null ? T("Leads, messages and follow-ups", "Leads, messages और follow-ups") : waiting > 0 ? T(`${waiting} waiting for you today`, `आज ${waiting} आपका इंतज़ार कर रहे हैं`) : T("No one is waiting — all clear", "कोई इंतज़ार में नहीं — सब साफ़"), I: Users, cls: "from-[#16a34a] to-[#22c55e]", hot: !!waiting },
    { key: "site", pic: cover, href: "/poster/website/edit", t: T("Change my website", "अपनी website बदलें"), sub: T("Words, photos, products, design", "शब्द, फ़ोटो, products, design"), I: CreditCard, cls: "from-[#2f5bf5] to-[#5b7cff]" },
    { key: "create", href: "/poster/create", t: T("Make something new", "कुछ नया बनाएँ"), sub: T("Post, reel, video or product photo", "Post, reel, video या product फ़ोटो"), I: Sparkles, cls: "from-[#8b3dff] to-[#c04ee8]" },
  ];
  return (
    <section>
      <h2 className="px-1 text-lg font-extrabold tracking-tight">{T("What do you want to do today?", "आज क्या करना है?")}</h2>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        {tiles.map((x) => {
          const body = (<>
            {/* The owner's picture as a small whole thumbnail beside the icon (seen live 5 Dec 2026: a full-width band cut a text poster
                in half and the icon sat on its words). */}
            <span className="flex items-start justify-between gap-2">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-sm ${x.cls}`}><x.I className="h-5 w-5" /></span>
              {x.pic && (
                // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo / today's poster, any host
                <img src={x.pic} alt="" loading="lazy" className={`${x.key === "poster" ? "h-[68px] w-[54px]" : "h-[54px] w-[84px]"} shrink-0 rounded-xl border border-border object-cover shadow-sm`} />
              )}
            </span>
            <span className="mt-2.5 block text-[15px] font-bold leading-snug">{x.t}</span>
            <span className={`mt-0.5 block text-xs leading-snug ${x.hot ? "font-semibold text-[#16a34a]" : "text-muted"}`}>{x.sub}</span>
          </>);
          const cls = "block min-h-[132px] overflow-hidden rounded-3xl border border-border bg-surface p-3.5 text-left shadow-card transition active:scale-[.98]";
          return x.href ? <Link key={x.key} href={x.href} className={cls}>{body}</Link> : <button key={x.key} type="button" onClick={x.onClick} className={cls}>{body}</button>;
        })}
      </div>
    </section>
  );
}

/** Today's work from the CRM: follow-ups, new chats, new leads, hot customers — and one button to start calling. */
export function TodayWork({ hi }: { hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [c, setC] = useState<Counts | null>(null);
  useEffect(() => { api<{ counts?: Counts }>("/api/crm/today").then((r) => { if (r.ok && r.data.counts) setC(r.data.counts); }).catch(() => undefined); }, []);
  const tiles = [
    { k: "due", n: c?.due, t: T("Follow-ups", "Follow-ups"), I: BellRing, cls: "bg-[#f59e0b]/12 text-[#d97706]" },
    { k: "unread", n: c?.unread, t: T("New messages", "नए messages"), I: MessageCircle, cls: "bg-[#22c55e]/12 text-[#16a34a]" },
    { k: "fresh", n: c?.fresh, t: T("New leads", "नए leads"), I: UserPlus, cls: "bg-[#2f5bf5]/12 text-[#2f5bf5]" },
    { k: "hot", n: c?.hot, t: T("Hot customers", "Hot ग्राहक"), I: Flame, cls: "bg-[#ef4444]/12 text-[#dc2626]" },
  ];
  // Nothing waiting: one calm line instead of four zeros (owner, 1 Dec 2026: the home felt like a wall of empty numbers).
  if (c && c.due + c.unread + c.fresh + c.hot === 0) return (
    <Link href="/poster/crm?s=today" className="flex items-center justify-between gap-3 rounded-3xl border border-border bg-surface px-4 py-3.5 shadow-card">
      <span className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#22c55e]/12 text-[#16a34a]"><Check className="h-4.5 w-4.5" /></span>
        <span><span className="block text-sm font-bold">{T("Nothing waiting today", "आज कुछ बाकी नहीं")}</span><span className="block text-xs text-muted">{T("No follow-ups, new messages or new leads", "कोई follow-up, नया message या नया lead नहीं")}</span></span></span>
      <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-brand-ink">{T("Customers", "ग्राहक")} <ChevronRight className="h-3.5 w-3.5" /></span>
    </Link>
  );
  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
      <div className="flex items-center justify-between px-4 pb-1 pt-3.5">
        <h2 className="text-base font-bold">{T("Today's work", "आज का काम")}</h2>
        <Link href="/poster/crm?s=today" className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-ink">{T("Open Customers", "ग्राहक खोलें")} <ChevronRight className="h-3.5 w-3.5" /></Link>
      </div>
      <div className="grid grid-cols-4 gap-1.5 px-3 pb-3 pt-2">
        {tiles.map((x) => (
          <Link key={x.k} href="/poster/crm?s=today" className="flex flex-col items-center gap-1 rounded-2xl bg-surface2/60 px-1 py-2.5 text-center transition active:scale-[.97]">
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${x.cls}`}><x.I className="h-4.5 w-4.5" /></span>
            <span className="text-lg font-extrabold leading-none">{x.n ?? "–"}</span>
            <span className="text-[10px] font-semibold leading-tight text-muted">{x.t}</span>
          </Link>
        ))}
      </div>
      {!!c?.due && (
        <Link href="/poster/crm?s=today" className="mx-3 mb-3 flex items-center justify-center gap-2 rounded-2xl grad-brand py-3 text-sm font-bold text-white">
          <PhoneCall className="h-4 w-4" /> {T(`Start the call list · ${c.due}`, `Call list शुरू करें · ${c.due}`)}
        </Link>
      )}
    </section>
  );
}

/** The main doors of the app, right under the day's four actions, each with a few words on what it does, and the count of all
 *  tools on top (owner, 23 Dec 2026: "jab customer ko saari facility dikhegi tabhi uska man karega" — step 2 of the UI roadmap). */
export function QuickGrid({ hi }: { hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const ordersOn = useOrdersOn();
  const items = [
    ...(ordersOn ? [{ href: "/poster/orders", n: T("Stitching orders and karigars", "सिलाई के order और कारीगर"), t: T("Orders · Silai", "Orders · सिलाई"), I: Scissors, cls: "from-[#be185d] to-[#f43f5e]" }] : []),
    { href: "/poster/site", n: T("Your business on one link", "आपका कारोबार एक लिंक पर"), t: T("Card & Website", "Card & Website"), I: CreditCard, cls: "from-[#2f5bf5] to-[#5b7cff]" },
    { href: "/poster/crm", n: T("Every enquiry, with follow-ups", "हर पूछताछ, follow-up के साथ"), t: T("Customers", "ग्राहक"), I: Users, cls: "from-[#16a34a] to-[#22c55e]" },
    // Bills, estimates, udhaar, stock, purchase, expenses — for every trade (owner, 23 Dec 2026: "ek super app")
    { href: "/poster/mobile", n: T("Bills, udhaar, stock, GST", "बिल, उधार, stock, GST"), t: T("Bills & accounts", "बिल और हिसाब"), I: ReceiptText, cls: "from-[#b45309] to-[#f59e0b]" },
    // Complaints, events, courses, salary slips, tasks… (lib/biz.ts; owner, 23 Dec 2026)
    { href: "/poster/biz", n: T("Complaints, events, staff, salary…", "शिकायत, event, staff, salary…"), t: T("More tools", "और tools"), I: LayoutGrid, cls: "from-[#0f766e] to-[#14b8a6]" },
    { href: "/poster/calendar", n: T("The month's posts, written ahead", "महीने के posts पहले से तैयार"), t: T("Calendar", "Calendar"), I: CalendarDays, cls: "from-[#f59e0b] to-[#fbbf24]" },
    { href: "/poster/create", n: T("Posters, videos, ads", "Poster, video, ad"), t: T("Create post", "Post बनाएँ"), I: ImagePlus, cls: "from-[#ec4899] to-[#f472b6]" },
    { href: "/poster/video", n: T("A video from one product photo", "एक product photo से video"), t: T("AI video", "AI video"), I: Clapperboard, cls: "from-[#8b3dff] to-[#c04ee8]" },
    { href: "/poster/share", n: T("Your links and QR, one tap", "आपके लिंक और QR, एक tap में"), t: T("Share links", "Share links"), I: Share2, cls: "from-[#0ea5e9] to-[#38bdf8]" },
    { href: "/poster/connect", n: T("WhatsApp, Facebook, Google", "WhatsApp, Facebook, Google"), t: T("Connect apps", "Apps जोड़ें"), I: Link2, cls: "from-[#64748b] to-[#94a3b8]" },
    { href: "/poster/automations", n: T("Follow-ups and wishes by themselves", "Follow-up और बधाई अपने-आप"), t: T("Automations", "अपने-आप काम"), I: Zap, cls: "from-[#0f766e] to-[#14b8a6]" },
    { href: "/poster/manager", n: T("Gives work to staff and checks it", "Staff को काम देता और जाँचता है"), t: T("AI Manager", "AI Manager"), I: BrainCircuit, cls: "from-[#7c3aed] to-[#a78bfa]" },
    { href: "/poster/plan", n: T("Your plan and what it gives", "आपका plan और उसमें क्या है"), t: T("My plan", "मेरा plan"), I: Sparkles, cls: "from-[#12144a] to-[#3b3f8f]" },
  ];
  return (
    <section className="rounded-3xl border border-border bg-surface p-3 shadow-card">
      <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
        <h2 className="text-sm font-bold"><span className="text-brand-ink">{TOOL_COUNT} tools</span> <span className="text-muted">{T("in your app", "आपके app में")}</span></h2>
        <Link href="/poster/tools" className="shrink-0 rounded-full grad-brand px-3 py-1.5 text-[11px] font-bold text-white">{T("See all →", "सब देखें →")}</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        {items.map((x) => (
          <Link key={x.href} href={x.href} className="flex items-center gap-2.5 rounded-2xl border border-border bg-bg p-2 transition active:scale-[.98]">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm ${x.cls}`}><x.I className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block text-[13px] font-bold leading-tight">{x.t}</span>
              <span className="mt-0.5 line-clamp-2 block text-[11px] leading-tight text-muted">{x.n}</span>
            </span>
          </Link>
        ))}
        <Link href="/poster/tools" className="flex items-center justify-center rounded-2xl border border-dashed border-brand/40 bg-brand-soft p-2 text-center text-[12px] font-bold text-brand-ink">{T(`+ ${Math.max(0, TOOL_COUNT - items.length)} more tools →`, `+ ${Math.max(0, TOOL_COUNT - items.length)} और tools →`)}</Link>
      </div>
    </section>
  );
}

/** Home, for an account with Bills & accounts open: udhaar still to come in and items running low, one tap from their screens
 *  (owner, 23 Dec 2026 review: Home showed nothing of the shop). Shows nothing while there is nothing to say. */
/** Dates the owner must not miss, from the dated small tools: a document running out, a machine's service or insurance, a rental
 *  due back, a task, a complaint, an event, an interview. Nothing to show → nothing on the screen. */
export function DatesSoon({ hi }: { hi: boolean }) {
  const [rows, setRows] = useState<{ kind: string; id: string; title: string; day: string; en: string; hi: string; late: boolean }[]>([]);
  useEffect(() => { void api<{ soon?: typeof rows }>("/api/biz?soon=1").then((r) => { if (r.ok) setRows(r.data.soon ?? []); }).catch(() => {}); }, []);
  if (!rows.length) return null;
  const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <section className="rounded-2xl border border-border bg-surface p-3 shadow-card">
      <p className="text-[12px] font-semibold text-muted">🗓️ {hi ? "ये तारीख़ें पास हैं" : "Dates coming up"}</p>
      <ul className="mt-1.5 space-y-1">
        {rows.map((r) => <li key={`${r.id}${r.en}`}><Link href={`/poster/biz/${r.kind}`} className="flex items-baseline justify-between gap-2 text-sm"><span className="min-w-0 truncate"><b>{r.title}</b> <span className="text-muted">— {hi ? r.hi : r.en}</span></span><span className={`shrink-0 text-[12px] font-bold ${r.late ? "text-red-700" : "text-ink"}`}>{nice(r.day)}{r.late ? (hi ? " · निकल गई" : " · passed") : ""}</span></Link></li>)}
      </ul>
    </section>
  );
}
export function ShopToday({ hi }: { hi: boolean }) {
  const plan = usePlan(); const shop = useShopModules();
  const on = shop.mobile || (!plan.loading && plan.plan !== "free");
  const [d, setD] = useState<{ due?: { count: number; paise: number }; low?: unknown[] } | null>(null);
  useEffect(() => { if (!on) return; void api<{ due?: { count: number; paise: number }; low?: unknown[] }>("/api/mobile").then((r) => { if (r.ok) setD(r.data); }).catch(() => {}); }, [on]);
  const due = d?.due?.paise ?? 0, low = d?.low?.length ?? 0;
  if (!on || !d || (!due && !low)) return null;
  const T = (en: string, h: string) => (hi ? h : en);
  return (
    <section className="grid grid-cols-2 gap-2">
      {due > 0 && <Link href="/poster/mobile/bills" className="rounded-2xl border border-border bg-surface p-3 shadow-card"><p className="text-[12px] font-semibold text-muted">💰 {T("Udhaar to collect", "उधार लेना बाक़ी")}</p><p className="text-lg font-extrabold text-ink">₹{Math.round(due / 100).toLocaleString("en-IN")}</p><p className="text-[11px] text-muted">{d.due!.count} {T("bills · remind in one tap", "बिल · एक tap में याद दिलाएँ")}</p></Link>}
      {low > 0 && <Link href="/poster/mobile/items" className="rounded-2xl border border-border bg-surface p-3 shadow-card"><p className="text-[12px] font-semibold text-muted">📦 {T("Running low", "माल कम है")}</p><p className="text-lg font-extrabold text-ink">{low}{low >= 50 ? "+" : ""}</p><p className="text-[11px] text-muted">{T("items to order again", "items दोबारा मँगाने हैं")}</p></Link>}
    </section>
  );
}
