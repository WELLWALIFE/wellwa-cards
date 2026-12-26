"use client";
// The Home screen's top two boxes (owner, 24 Oct 2026: "professional interface"; 26 Dec 2026: everything on Home, and not crowded): the
// greeting with the website / card link, and today's work in four numbers (from the CRM's Today) with the reminders under it.
// The order of the whole screen is in app/poster/page.tsx.
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Copy, Download, ExternalLink, Eye, Flame, Globe, IdCard, MessageCircle, Pencil, PhoneCall, QrCode, UserPlus, Check, ChevronRight, BellRing } from "lucide-react";
import { api } from "@/lib/poster-client";
import { CreditsPill } from "@/components/poster/credits-pill";
import { visitWindow, type VisitSpan } from "@/lib/visit-window";
import { usePlan } from "@/lib/plan";
import { fetchCardDomain, fetchMyCards } from "@/lib/cloud";
import { editHref } from "@/lib/edit-nav";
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
type Visits = { all: Seen; site: Seen; card: Seen; /** how the second number is called (lib/visit-window.ts) */ span: VisitSpan };
async function readVisits(username: string): Promise<Visits | null> {
  const sb = getBrowserSupabase();
  if (!sb || !username) return null;
  const win = visitWindow(Date.now());
  const count = async (since: string, what?: "site" | "card") => {
    const q = sb.from("card_events").select("id", { count: "exact", head: true }).eq("username", username).eq("kind", "view").gte("created_at", since);
    const r = await (what ? q.eq("target", what) : q);
    if (r.error) throw r.error;
    return r.count ?? 0;
  };
  const seen = async (what?: "site" | "card"): Promise<Seen> => { const [t, w] = await Promise.all([count(win.today, what), count(what ? win.split : win.week, what)]); return { today: t, week: w }; };
  try {
    const [all, site, card] = await Promise.all([seen(), seen("site"), seen("card")]);
    return { all, site, card, span: win.span };
  } catch { return null; }
}

/** The owner's website link, how many times it was opened and the week's visits — read once. */
const myLinkStore: { v: { link: string; views: number | null; visits: Visits | null; site: boolean } | null; p: Promise<void> | null } = { v: null, p: null };
function useMyLink() {
  const [s, setS] = useState(myLinkStore.v ?? { link: "", views: null, visits: null, site: false });
  useEffect(() => {
    let live = true;
    myLinkStore.p ??= (async () => {
      // The owner's own domain when it is connected (owner, 24 Oct 2026: "apna domain le rakha hai to Shubhora wala link kyon?"); else the Shubhora link.
      const c = (await fetchMyCards().catch(() => []))[0];
      if (!c) return;
      // The card keeps a copy of its live domain (customDomain, set when the domain goes live): shown at once, then confirmed below.
      const own = (c.customDomain ?? "").trim();
      myLinkStore.v = { link: own ? own.replace(/^https?:\/\//, "").replace(/\/$/, "") : `${SITE_HOST}/c/${c.username}`, views: typeof c.views === "number" ? c.views : null, visits: null, site: !!c.site?.enabled && !sitePending(c.site) };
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
export function HomeHeader({ name, hi, noCard = false, children }: { /** the blue box's last line (a partner's team) */ children?: ReactNode; name: string; hi: boolean; /** nothing is made or ordered yet: the way to make it stands here */ noCard?: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { link, views, visits, site } = useMyLink();
  const { plan, loading: planLoading } = usePlan();
  // The website and the card are two links (owner, 26 Dec 2026: "card share karna ho to?"). Free is the card only.
  const both = site && !planLoading && plan !== "free";
  const [pick, setPick] = useState<"site" | "card">("site");
  const view = both ? pick : "card";
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState("");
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
  const showQr = async () => {
    if (qr) { setQr(""); return; }
    try { setQr(await (await import("qrcode")).default.toDataURL(url, { width: 520, margin: 1 })); } catch { /* the link is there to share or copy */ }
  };
  const act = "inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-1 text-[13px] font-bold";
  return (
    <section className="space-y-3">
      <div className="px-1">
        <div className="flex min-h-10 items-center justify-between gap-2"><p className="min-w-0 text-xs font-semibold text-muted">{date}</p><CreditsPill hi={hi} /></div>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">{greeting(hi)}{first ? `, ${first}` : ""} 👋</h1>
      </div>
      {link && (
        <div className="rounded-3xl grad-brand p-4 text-white shadow-float">
          <div className="flex items-center justify-between gap-2">
            {both ? (
              <div role="group" aria-label={T("Which link", "कौन-सा link")} className="inline-flex rounded-full bg-white/15 p-1 text-sm font-bold">
                {([["site", "Website", Globe], ["card", "Card", IdCard]] as const).map(([k, label, I]) => (
                  <button key={k} type="button" aria-pressed={view === k} onClick={() => { setPick(k); setCopied(false); setQr(""); }}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 ${view === k ? "bg-white text-[#12144a]" : "text-white"}`}><I className="h-4 w-4" /> {label}</button>
                ))}
              </div>
            ) : <p className="flex items-center gap-1.5 text-sm font-bold"><IdCard className="h-4 w-4" /> {T("Your card", "आपका card")}</p>}
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full bg-[#4ade80]" /> {T("Live", "चालू है")}</span>
          </div>
          <a href={url} target="_blank" rel="noreferrer" className="mt-2 flex min-h-10 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-base font-bold">{link}</span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-bold"><ExternalLink className="h-4 w-4" /> {T("Open", "खोलें")}</span>
          </a>
          {views !== null && (
            <Link href="/poster/numbers" className="flex min-h-9 items-center gap-1.5 text-[13px] text-white/90">
              <Eye className="h-4 w-4 shrink-0" />
              {/* With both, each has its own numbers; the all-time count was never split, so it says what it is. */}
              <span className="min-w-0 flex-1 truncate">{both && visits
                ? T(`${num(visits[view].today)} today${visits.span === "day" ? "" : ` · ${num(visits[view].week)} ${visits.span === "young" ? "since 27 Dec" : "this week"}`}`, `आज ${num(visits[view].today)}${visits.span === "day" ? "" : ` · ${visits.span === "young" ? "27 दिसंबर से" : "इस हफ़्ते"} ${num(visits[view].week)}`}`)
                : <>{views > 0 ? T(`Opened ${num(views)} ${views === 1 ? "time" : "times"}`, `${num(views)} बार खुली`) : T("Not opened yet", "अभी किसी ने नहीं खोली")}{visits && visits.all.week > 0 ? T(` · ${num(visits.all.week)} this week · ${num(visits.all.today)} today`, ` · इस हफ़्ते ${num(visits.all.week)} · आज ${num(visits.all.today)}`) : ""}</>}</span>
              {both && visits && views > 0 && <span className="shrink-0">{T(`Both: ${num(views)}`, `दोनों: ${num(views)}`)}</span>}
              <ChevronRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
          <div className="mt-2 grid grid-cols-4 gap-2">
            <a href={share} target="_blank" rel="noreferrer" className={`${act} bg-white text-[#128c4a]`}><MessageCircle className="h-4 w-4 shrink-0" /> {T("Share", "भेजें")}</a>
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is above to copy by hand */ } }}
              className={`${act} bg-white/15`}>
              {copied ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />} {copied ? T("Copied", "हो गया") : "Copy"}
            </button>
            <button type="button" onClick={() => void showQr()} aria-expanded={!!qr} className={`${act} bg-white/15`}><QrCode className="h-4 w-4 shrink-0" /> QR</button>
            <Link href={editHref(view)} className={`${act} bg-white/15`}><Pencil className="h-4 w-4 shrink-0" /> {T("Edit", "बदलें")}</Link>
          </div>
          {qr && (
            <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-3 text-[#12144a]">
              {/* eslint-disable-next-line @next/next/no-img-element -- made on this phone */}
              <img src={qr} alt={T("QR code", "QR code")} className="h-28 w-28 shrink-0" />
              <span className="min-w-0 flex-1 text-[13px]"><span className="block font-bold">{view === "site" ? T("Scan to open your website", "Scan करते ही website खुलेगी") : T("Scan to open your card", "Scan करते ही card खुलेगा")}</span>
                <a href={qr} download={`shubhora-${view === "site" ? "website" : "card"}-qr.png`} className="mt-2 inline-flex min-h-9 items-center gap-1 font-bold text-[#2f5bf5]"><Download className="h-4 w-4" /> {T("Download", "Download करें")}</a></span>
            </div>
          )}
          {children}
        </div>
      )}
      {!link && noCard && (
        <div className="rounded-3xl grad-brand p-4 text-white shadow-float">
          <p className="text-base font-bold">{T("Your website and card are not made yet", "आपकी website और card अभी बने नहीं हैं")}</p>
          <Link href="/poster/card/build?make=1" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-bold text-brand-ink">{T("Make my website and card", "मेरी website और card बनाएँ")}</Link>
          {children}
        </div>
      )}
    </section>
  );
}

/** Today's work from the CRM: follow-ups, new chats, new leads, hot customers — one button to start calling, and under it what must not
 *  be forgotten (`children`: components/poster/home-reminders.tsx). */
export function TodayWork({ hi, children }: { hi: boolean; children?: ReactNode }) {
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
    <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
    <Link href="/poster/crm?s=today" className="flex items-center justify-between gap-3 px-4 py-3.5">
      <span className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#22c55e]/12 text-[#16a34a]"><Check className="h-4.5 w-4.5" /></span>
        <span><span className="block text-sm font-bold">{T("Nothing waiting today", "आज कुछ बाकी नहीं")}</span><span className="block text-xs text-muted">{T("No follow-ups, new messages or new leads", "कोई follow-up, नया message या नया lead नहीं")}</span></span></span>
      <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-brand-ink">CRM <ChevronRight className="h-3.5 w-3.5" /></span>
    </Link>
    {children}
    </section>
  );
  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
      <div className="flex items-center justify-between px-4 pb-1 pt-3.5">
        <h2 className="text-base font-bold">{T("Today's work", "आज का काम")}</h2>
        <Link href="/poster/crm?s=today" className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-ink">{T("Open CRM", "CRM खोलें")} <ChevronRight className="h-3.5 w-3.5" /></Link>
      </div>
      <div className="grid grid-cols-4 gap-1.5 px-3 pb-3 pt-2">
        {tiles.map((x) => (
          <Link key={x.k} href={`/poster/crm?s=today${x.k === "hot" ? "" : `&t=${x.k}`}`} className="flex flex-col items-center gap-1 rounded-2xl bg-surface2/60 px-1 py-2.5 text-center transition active:scale-[.97]">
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
      {children}
    </section>
  );
}

