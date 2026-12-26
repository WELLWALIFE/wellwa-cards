"use client";
// The Home screen's parts (owner, 24 Oct 2026: "home page ko redesign karo — jo zaroori cheez honi chahiye wo add karo, professional
// interface"): the greeting with today's date and the card link, today's work in four numbers (from the CRM's Today), and the
// shortcuts as one tidy grid. Short words, big tap targets, one look with the rest of the app (rounded cards, soft shadow, gradient head).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy, CreditCard, ExternalLink, Eye, Flame, Globe, IdCard, ImagePlus, MessageCircle, PhoneCall, Sparkles, UserPlus, Users, Check, ChevronRight, BellRing } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useShopModules } from "@/components/poster/advanced-features";
import { usePlan } from "@/lib/plan";
import { fetchCardDomain, fetchMyCards } from "@/lib/cloud";
import { SITE_HOST, withView } from "@/lib/site-url";
import { sitePending } from "@/lib/site-ready";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type Counts = { due: number; unread: number; fresh: number; hot: number; calledToday: number; target: number };

function greeting(hi: boolean): string {
  const h = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
  if (h < 12) return hi ? "सुप्रभात" : "Good morning";
  if (h < 17) return hi ? "नमस्ते" : "Good afternoon";
  return hi ? "शुभ संध्या" : "Good evening";
}

/** Visits from the page's own event log (card_events: one "view" row per page a visitor opens; its `target` says "site" or "card" since
 *  27 Dec 2026 — the owner may read their own rows). Today counts from midnight India time. Null when it cannot be read: left out. */
type Seen = { today: number; week: number };
type Visits = { all: Seen; site: Seen; card: Seen; /** the split is younger than a week: "since 27 Dec", not "this week" */ young: boolean };
const SPLIT_FROM = Date.parse("2026-12-26T18:30:00Z");
async function readVisits(username: string): Promise<Visits | null> {
  const sb = getBrowserSupabase();
  if (!sb || !username) return null;
  const ist = new Date(Date.now() + 5.5 * 3600e3);
  const midnight = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 5.5 * 3600e3).toISOString();
  const week = Date.now() - 7 * 86400e3;
  const count = async (since: string, what?: "site" | "card") => {
    const q = sb.from("card_events").select("id", { count: "exact", head: true }).eq("username", username).eq("kind", "view").gte("created_at", since);
    const r = await (what ? q.eq("target", what) : q);
    if (r.error) throw r.error;
    return r.count ?? 0;
  };
  const seen = async (what?: "site" | "card"): Promise<Seen> => { const [t, w] = await Promise.all([count(midnight, what), count(new Date(week).toISOString(), what)]); return { today: t, week: w }; };
  try {
    const [all, site, card] = await Promise.all([seen(), seen("site"), seen("card")]);
    return { all, site, card, young: week < SPLIT_FROM };
  } catch { return null; }
}

/** The owner's website link, how many times it was opened, the week's visits and its cover photo — read once, shared by the header and the tiles. */
const myLinkStore: { v: { link: string; views: number | null; visits: Visits | null; cover: string; site: boolean } | null; p: Promise<void> | null } = { v: null, p: null };
function useMyLink() {
  const [s, setS] = useState(myLinkStore.v ?? { link: "", views: null, visits: null, cover: "", site: false });
  useEffect(() => {
    let live = true;
    myLinkStore.p ??= (async () => {
      // The owner's own domain when it is connected (owner, 24 Oct 2026: "apna domain le rakha hai to Shubhora wala link kyon?"); else the Shubhora link.
      const c = (await fetchMyCards().catch(() => []))[0];
      if (!c) return;
      // The card keeps a copy of its live domain (customDomain, set when the domain goes live): shown at once, then confirmed below.
      const own = (c.customDomain ?? "").trim();
      const cover = c.site?.hero?.imageUrl || c.coverUrl || "";
      myLinkStore.v = { link: own ? own.replace(/^https?:\/\//, "").replace(/\/$/, "") : `${SITE_HOST}/c/${c.username}`, views: typeof c.views === "number" ? c.views : null, visits: null, cover, site: !!c.site?.enabled && !sitePending(c.site) };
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
  const { link, views, visits, site } = useMyLink();
  const { plan, loading: planLoading } = usePlan();
  // The website and the card are two links (owner, 26 Dec 2026: "card share karna ho to?"). Free is the card only.
  const both = site && !planLoading && plan !== "free";
  const [pick, setPick] = useState<"site" | "card">("site");
  const view = both ? pick : "card";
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
  // The own domain is the website by itself; the Shubhora link needs ?view=site to open it on a phone too (as in share-links.tsx).
  const url = view === "site" && !link.includes("/c/") ? `https://${link}` : withView(`https://${link}`, view);
  const words = view === "site" ? T("Visit our website:", "हमारी website देखें:") : T("Here is my digital visiting card:", "ये मेरा digital visiting card है:");
  const share = `https://wa.me/?text=${encodeURIComponent(`${words} ${url}`)}`;
  const num = (n: number) => n.toLocaleString("en-IN");
  return (
    <section className="space-y-3">
      <div className="px-1">
        <p className="text-xs font-semibold text-muted">{date}</p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">{greeting(hi)}{first ? `, ${first}` : ""} 👋</h1>
      </div>
      {link && (
        <div className="rounded-3xl grad-brand p-4 text-white shadow-float">
          <div className="flex items-center justify-between gap-2">
            {both ? (
              <div role="group" aria-label={T("Which link", "कौन-सा link")} className="inline-flex rounded-full bg-white/15 p-1 text-sm font-bold">
                {([["site", "Website", Globe], ["card", "Card", IdCard]] as const).map(([k, label, I]) => (
                  <button key={k} type="button" aria-pressed={view === k} onClick={() => { setPick(k); setCopied(false); }}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 ${view === k ? "bg-white text-[#12144a]" : "text-white"}`}><I className="h-4 w-4" /> {label}</button>
                ))}
              </div>
            ) : <p className="flex items-center gap-1.5 text-sm font-bold"><IdCard className="h-4 w-4" /> {T("Your card", "आपका card")}</p>}
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full bg-[#4ade80]" /> {T("Live", "चालू है")}</span>
          </div>
          <a href={url} target="_blank" rel="noreferrer" className="mt-3 block truncate text-base font-bold">{link}</a>
          {views !== null && (
            <Link href="/poster/numbers" className="flex min-h-9 items-center gap-1.5 text-[13px] text-white/90">
              <Eye className="h-4 w-4 shrink-0" />
              {/* With both, each has its own numbers; the all-time count was never split, so it says what it is. */}
              <span className="min-w-0 flex-1 truncate">{both && visits
                ? T(`${num(visits[view].today)} today · ${num(visits[view].week)} ${visits.young ? "since 27 Dec" : "this week"}`, `आज ${num(visits[view].today)} · ${visits.young ? "27 दिसंबर से" : "इस हफ़्ते"} ${num(visits[view].week)}`)
                : <>{views > 0 ? T(`Opened ${num(views)} ${views === 1 ? "time" : "times"}`, `${num(views)} बार खुली`) : T("Not opened yet", "अभी किसी ने नहीं खोली")}{visits && visits.all.week > 0 ? T(` · ${num(visits.all.week)} this week · ${num(visits.all.today)} today`, ` · इस हफ़्ते ${num(visits.all.week)} · आज ${num(visits.all.today)}`) : ""}</>}</span>
              {both && visits && views > 0 && <span className="shrink-0">{T(`Both: ${num(views)}`, `दोनों: ${num(views)}`)}</span>}
              <ChevronRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
          <div className="mt-2 grid grid-cols-3 gap-2">
            <a href={share} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-sm font-bold text-[#128c4a]"><MessageCircle className="h-4 w-4" /> {T("Share", "भेजें")}</a>
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is above to copy by hand */ } }}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-2 text-sm font-bold">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? T("Copied", "हो गया") : T("Copy", "Copy")}
            </button>
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-2 text-sm font-bold"><ExternalLink className="h-4 w-4" /> {T("Open", "खोलें")}</a>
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
