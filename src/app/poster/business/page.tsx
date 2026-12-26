"use client";
// Business — the partner side of the one Shubhora account, inside the app. The numbers come from the partner service;
// every detail page (team tree, wallet, income, KYC…) is a screen of the app itself (/poster/business/<page>), with this same login.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Pic } from "@/components/pic";
import { useSearchParams } from "next/navigation";
import {
  Award, BadgeIndianRupee, BookOpen, CalendarClock, Check, Copy, Download, FileCheck2, Handshake, Headphones, LoaderCircle, Network, Share2, UserRound, Wallet,
} from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { useAccountKind, showsPartnerUi } from "@/lib/use-account-kind";
import { ClaimUsername } from "@/components/poster/claim-username";
import { INCOME_KIND as KIND, dayShort as day, rupee } from "@/components/business/kit";

type Team = { left: number; right: number; leftGreen: number; rightGreen: number; directs: number; directsGreen: number };
type Partner = {
  code: string; username: string | null; status: "red" | "green"; blocked: boolean; subValidUntil: string | null; sponsor: string | null;
  team: Team; walletPaise: number | null; pendingWithdrawPaise: number | null; // null = this member's balance is hidden (Admin switch)
  income: { totalPaise: number; lastPaise: number; lastClosing: string | null };
  subscription: { state: "none" | "active" | "due soon" | "lapsed"; validTill: string | null; daysLeft: number | null };
  kyc: string | null; rank: { current: string | null; next: string | null }; renewalsDue: number;
  recentTeam: { handle: string; status: string; side: string; joined: string }[];
  recentIncome: { kind: string; paise: number; day: string }[];
  menu: Record<"team" | "income" | "wallet" | "rank" | "subscription" | "kyc" | "downloads" | "support" | "grow", boolean>;
};
type Res = { username: string | null; cardSlug: string | null; link: string | null; cardLink: string | null; partner: Partner | null; linked: boolean; error?: string };

const money = (paise: number | null) => (paise === null ? "••••" : rupee(paise));
/** Every Business page is a screen of the app itself now (owner, 14 Oct 2026: nothing framed). */
const PAGE = (name: string) => `/poster/business/${name}`;

function BusinessSuspense() {
  return <Suspense fallback={<div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><BusinessInner /></Suspense>;
}

function BusinessInner() {
  const params = useSearchParams();
  const { lang } = useT();
  const en = lang === "en";
  const [res, setRes] = useState<Res | null>(null);
  const [state, setState] = useState<"loading" | "out" | "ready" | "error">("loading");
  const [copied, setCopied] = useState(false);
  const [copyErr, setCopyErr] = useState(false); // the phone refused the copy: say so under the Copy / Share buttons, not nothing

  const load = useCallback(async () => {
    const r = await api<Res>("/api/partner/dashboard");
    if (r.ok) { setRes(r.data); setState("ready"); } else setState("error");
  }, []);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { setState("out"); return; } load(); })(); }, [load]);

  async function copy() { if (!res?.link) return; setCopyErr(false); try { await navigator.clipboard.writeText(res.link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopyErr(true); } }
  async function share() {
    if (!res?.link) return;
    setCopyErr(false);
    const text = en ? `Get your own Shubhora — digital card, website, daily posters, WhatsApp AI. Start here: ${res.link}` : `अपना Shubhora लें — digital card, website, रोज़ के poster, WhatsApp AI. यहाँ से शुरू करें: ${res.link}`;
    try { if (navigator.share) { await navigator.share({ text, url: res.link }); return; } } catch { /* cancelled */ }
    copy();
  }

  if (state === "loading") return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  if (state === "out") return (
    <div className="py-10 text-center space-y-3">
      <Handshake className="mx-auto h-10 w-10 text-brand" />
      <h1 className="text-lg font-bold">{en ? "Earn" : "कमाई"}</h1>
      <p className="text-sm text-muted">{en ? "Your partner ID, team and earnings live here. Log in to see them." : "आपकी partner ID, team और कमाई यहाँ है। देखने के लिए login करें।"}</p>
      <Link href="/login?next=/poster/business" className="inline-block rounded-xl grad-brand px-5 py-2.5 text-sm font-semibold text-white">{en ? "Log in" : "Login करें"}</Link>
    </div>
  );

  const p = res?.partner ?? null;
  const green = p?.status === "green";
  const unavailable = params.get("panel") === "unavailable" || state === "error" || (!p && res?.username);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">{en ? "Earn" : "कमाई"}</h1>
        {p && <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${green ? "bg-good/15 text-good" : "bg-danger/10 text-danger"}`}>{green ? "Green ID" : "Red ID"}</span>}
      </div>

      {/* No username yet (a Google sign-up that skipped it, or a very old account): the partner ID needs one. */}
      {res && !res.username && (
        <section className="rounded-2xl border border-border bg-surface p-4 space-y-2">
          <p className="text-sm font-semibold">{en ? "Choose your username to switch on your Business account" : "Business account चालू करने के लिए अपना username चुनें"}</p>
          <ClaimUsername onDone={load} />
        </section>
      )}

      {/* The ID card */}
      <section className="rounded-2xl bg-[#12144a] p-4 text-white">
        <div className="flex items-center gap-2">
          <Handshake className="h-4 w-4 opacity-80" />
          <span className="flex-1 text-base font-bold">{res?.username ?? (en ? "Business account" : "Business account")}</span>
        </div>
        {p ? (
          <>
            <p className="mt-1 text-xs text-white/70">{p.sponsor ? `${en ? "Introduced by" : "Introducer"} ${p.sponsor}` : en ? "Your Business account" : "आपका Business account"}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[[String(p.team.left + p.team.right), en ? "Team" : "Team", `L ${p.team.left} · R ${p.team.right}`], [money(p.walletPaise), "Wallet", p.walletPaise === null ? (en ? "hidden" : "छिपा है") : p.pendingWithdrawPaise ? `${rupee(p.pendingWithdrawPaise)} ${en ? "on the way" : "आ रहा"}` : en ? "available" : "उपलब्ध"], [rupee(p.income.totalPaise), en ? "Income" : "कमाई", p.income.lastClosing ? `${en ? "last" : "पिछली"} ${rupee(p.income.lastPaise)}` : en ? "total" : "कुल"]].map(([v, l, h]) => (
                <div key={l} className="rounded-xl bg-white/10 p-2.5"><p className="text-lg font-bold leading-tight">{v}</p><p className="text-[11px] text-white/70">{l}</p><p className="text-[10px] text-white/50">{h}</p></div>
              ))}
            </div>
            {/* An ended subscription says so with the way to renew (final test, 21 Dec 2026: a Green ID read "Active · till 23 Oct" while
                the Subscription page said "Ended 59 days ago"; Green is the ID, the subscription is its own thing). */}
            {green && p.subscription.state === "lapsed"
              ? <p className="mt-3 text-xs text-white/75"><span className="font-semibold text-amber-200">{en ? "Subscription ended" : "Subscription ख़त्म"}{p.subscription.validTill ? ` · ${day(p.subscription.validTill)}` : ""}</span> · <Link href="/poster/business/subscription" className="font-semibold text-white underline">{en ? "Renew" : "Renew करें"}</Link>{p.renewalsDue ? ` · ${p.renewalsDue} ${en ? "team renewals due this week" : "team renewals इस हफ़्ते"}` : ""}</p>
              : green
              ? <p className="mt-3 text-xs text-white/75">{en ? "Active" : "Active"}{p.subscription.validTill ? ` · ${en ? "till" : "तक"} ${day(p.subscription.validTill)}` : ""}{p.subscription.state === "due soon" ? ` · ${en ? "renew soon" : "जल्द renew करें"}` : ""}{p.renewalsDue ? ` · ${p.renewalsDue} ${en ? "team renewals due this week" : "team renewals इस हफ़्ते"}` : ""}</p>
              : (() => { const n = p.team.left + p.team.right; return (
                <div className="mt-3 rounded-xl bg-white/10 p-3 text-xs text-white/85">
                  <p className="font-semibold text-white">{n > 0
                    ? (en ? `${n} ${n === 1 ? "person is" : "people are"} in your team — your income is ₹0 because your ID is Red.` : `आपकी team में ${n} ${n === 1 ? "व्यक्ति" : "लोग"} — कमाई ₹0, क्योंकि आपकी ID Red है।`)
                    : (en ? "Your ID is Red — earnings are open only when it is Green." : "आपकी ID Red है — कमाई तभी चालू होती है जब ID Green हो।")}</p>
                  <p className="mt-1">{en ? "Green = a Growth Plan subscription (₹2,999 a month). Every joining under you then counts, from the first one." : "Green = Growth Plan subscription (₹2,999 / महीना)। फिर आपके नीचे की हर joining गिनी जाएगी, पहली से ही।"}</p>
                  <Link href="/poster/plan" className="mt-2 inline-block rounded-lg bg-white px-3 py-1.5 font-semibold text-[#12144a]">{en ? "Turn Green" : "Green करें"}</Link>
                </div>); })()}
            
          </>
        ) : (
          <p className="mt-2 text-xs text-white/75">
            {!res?.username ? (en ? "Choose your username above — your partner ID is made the moment you do." : "ऊपर username चुनें — उसी पल आपकी partner ID बन जाएगी।")
              : unavailable ? (en ? "The Business section is not reachable right now. Please try again in a minute." : "Business section अभी नहीं खुल रहा। एक मिनट बाद फिर try करें।")
              : (en ? "Setting up your partner ID…" : "आपकी partner ID तैयार हो रही है…")}
          </p>
        )}
      </section>

      {p && res?.cardLink && (
        <section className="grid overflow-hidden rounded-2xl border border-border bg-surface sm:grid-cols-[1fr_12rem]">
          <div className="p-4">
            <h2 className="font-semibold">{en ? "Preview your partner website" : "अपनी पार्टनर वेबसाइट देखें"}</h2>
            <p className="mt-1 text-sm text-muted">{en ? "See the page a customer opens from your link." : "आपके लिंक से ग्राहक को जो पेज दिखता है, उसे देखें।"}</p>
            <a href={res.cardLink} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white">{en ? "Open website" : "वेबसाइट खोलें"}</a>
          </div>
          <div className="relative aspect-[3/1] min-w-0 overflow-hidden bg-surface2 sm:aspect-auto">
            <Pic src="/art/shubhora/brand-v3/portal.webp" alt="" sizes="(min-width: 640px) 192px, 100vw" className="absolute inset-0 h-full w-full object-cover" />
          </div>
        </section>
      )}

      {/* My link */}
      {res?.link && (
        <section className="rounded-2xl border border-border bg-surface p-4 space-y-3">
          <p className="text-sm font-semibold">{en ? "My referral link" : "मेरा referral link"}</p>
          <p className="truncate rounded-lg bg-surface2 px-3 py-2 text-sm font-medium">{res.link.replace(/^https?:\/\//, "")}</p>
          <div className="flex gap-2">
            <button type="button" onClick={copy} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border py-2.5 text-sm font-semibold">{copied ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />} {copied ? (en ? "Copied" : "Copy हो गया") : "Copy"}</button>
            <button type="button" onClick={share} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl grad-brand py-2.5 text-sm font-semibold text-white"><Share2 className="h-4 w-4" /> {en ? "Share" : "Share करें"}</button>
          </div>
          {copyErr && <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger" role="status">{en ? "Could not copy. Press and hold the link above to copy it." : "Copy नहीं हो पाया। ऊपर का link दबाकर रखें और खुद copy करें।"}</p>}
          <p className="text-[11px] text-muted">{en ? `Whoever creates a Shubhora account from this link joins your team — placed automatically on the side with fewer IDs. Sponsor is always you, shown as ${res.username ?? "your username"}. Your digital card carries the same button at the bottom.` : `इस link से जो Shubhora account बनाएगा, वो आपकी team में आएगा — कम ID वाली side में अपने-आप। Sponsor हमेशा आप, नाम की जगह ${res.username ?? "आपका username"}। आपके digital card के नीचे भी यही button है।`}</p>
          {res.cardLink && <p className="text-[11px] text-faint">{en ? "Your card" : "आपका card"}: {res.cardLink.replace(/^https?:\/\//, "")} — <Link href="/poster/card" className="font-semibold text-brand-ink">{en ? "open" : "खोलें"}</Link></p>}
        </section>
      )}

      {/* Every other page is a screen of the app (same login) */}
      {p && (
        <section className="space-y-2">
          <p className="text-sm font-semibold">{en ? "Business menu" : "Business menu"}</p>
          <div className="grid grid-cols-3 gap-2">
            {([
              ["team", "Team", Network, p.menu.team],
              ["income", en ? "Income" : "कमाई", BadgeIndianRupee, p.menu.income],
              ["wallet", "Wallet", Wallet, p.menu.wallet],
              ["rank", "Rank", Award, p.menu.rank],
              ["subscription", "Subscription", CalendarClock, p.menu.subscription],
              ["plan", "Plan", BookOpen, true],
              ["grow", en ? "Grow" : "बढ़ाएँ", Share2, p.menu.grow],
              ["kyc", `KYC${p.kyc ? ` · ${p.kyc}` : ""}`, FileCheck2, p.menu.kyc],
              ["downloads", "Downloads", Download, p.menu.downloads],
              ["support", "Support", Headphones, p.menu.support],
              ["profile", en ? "My profile" : "मेरी profile", UserRound, true],
            ] as const).filter((x) => x[3]).map(([href, label, Icon]) => (
              <Link key={href} href={PAGE(href)} className="flex flex-col items-center gap-1.5 rounded-xl border border-border bg-surface p-3 text-center text-xs font-semibold"><Icon className="h-5 w-5 text-brand" />{label}</Link>
            ))}
          </div>
          <p className="text-[11px] text-faint">{en ? "These pages are part of the app — same login, Back brings you here." : "ये pages यहीं app में खुलते हैं — same login, Back से वापस।"}</p>
        </section>
      )}

      {/* Latest */}
      {p && (p.recentTeam.length > 0 || p.recentIncome.length > 0) && (
        <section className="grid gap-3">
          {p.recentTeam.length > 0 && (
            <div className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-sm font-semibold">{en ? "Latest in your team" : "Team में नए"}</p>
              <ul className="mt-2 divide-y divide-border text-sm">
                {p.recentTeam.map((t) => (
                  <li key={`${t.handle}-${t.joined}`} className="flex items-center justify-between py-1.5"><span className="font-semibold">{t.handle}</span><span className="text-xs text-muted">{t.side === "L" ? "Left side" : "Right side"} · {t.status === "green" ? "Green" : "Red"} · {day(t.joined)}</span></li>
                ))}
              </ul>
            </div>
          )}
          {p.recentIncome.length > 0 && (
            <div className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-sm font-semibold">{en ? "Latest income" : "ताज़ा कमाई"}</p>
              <ul className="mt-2 divide-y divide-border text-sm">
                {p.recentIncome.map((i, k) => (
                  <li key={k} className="flex items-center justify-between py-1.5"><span>{KIND[i.kind] ? KIND[i.kind][en ? 0 : 1] : i.kind}</span><span className="font-semibold">{rupee(i.paise)} <span className="text-xs font-normal text-muted">· {day(i.day)}</span></span></li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** The Business section is the partner side. A consumer (or an account waiting for the admin) has no partner ID, so it sees a short note instead. */
export default function BusinessPage() {
  const kind = useAccountKind();
  const { lang } = useT(); const en = lang === "en";
  if (kind === "loading" || showsPartnerUi(kind)) return <BusinessSuspense />;
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-xl font-bold">{en ? "This account is for your own business" : "यह account आपके अपने business के लिए है"}</h1>
      <p className="text-sm text-muted">{en ? "Your card, website, posters and customers are on the Home and Create tabs." : "आपका card, website, posters और customers Home और Create tab में हैं।"}</p>
      <Link href="/poster" className="inline-block rounded-xl grad-brand px-5 py-2.5 text-sm font-semibold text-white">{en ? "Go to Home" : "Home पर जाएँ"}</Link>
    </div>
  );
}
