"use client";
import { NextPosts, FreePosterPreview } from "@/components/poster/next-posts";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePlan } from "@/lib/plan";
import { LoaderCircle, ChevronDown, Sparkles, WifiOff, RotateCw } from "lucide-react";
import { BusinessStrip } from "@/components/poster/business-strip";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { isScreenKey, screenHref } from "@/lib/setup-steps";
import { freshPending } from "@/lib/fresh-start";
import type { OrderState } from "@/lib/site-order";
import { api, isLoggedIn, currentProfileId, setCurrentProfileId, captureRef, type Profile, type Poster, type Quota } from "@/lib/poster-client";
import { PosterCard } from "@/components/poster/poster-card";
import { PremiumCard } from "@/components/poster/premium-lock";
import { PremiumUpgrade } from "@/components/poster/premium-upgrade";
import { PremiumLine } from "@/components/poster/premium-line";
import { CardRenewBanner } from "@/components/poster/card-renew-banner";
import { HomeHeader, TodayWork } from "@/components/poster/home-parts";
import { HomeReminders } from "@/components/poster/home-reminders";
import { HealthRow } from "@/components/poster/health";
import { PlanLine } from "@/components/poster/plan-line";
import { useChannels } from "@/components/poster/automations";
import { HomeSetup } from "@/components/poster/home-connections";
import { HomeShortcuts } from "@/components/poster/home-shortcuts";
import { SetupNow, showsNow } from "@/components/poster/setup-row";
import { NeedPicker } from "@/components/poster/need-picker";
import { useTellReady } from "@/components/poster/manager-tell";
import { HomeEmpty } from "@/components/poster/home-empty";
import { homeMode } from "@/lib/home-mode";
import { useSetup } from "@/lib/use-setup";

import { useT } from "@/lib/poster-i18n";
import type { DayOverrides, PosterWords } from "@/components/poster/poster-editor";

type TodayResp = { poster?: Poster; date?: string; theme?: { hi: string; en: string; greet: string }; quota?: Quota; style?: string; error?: string; message?: string; overrides?: DayOverrides | null; words?: PosterWords | null; why?: string; card_url?: string; join_url?: string };

/** What goes with a shared poster: the day's written caption (about the product / plan), always with the owner's
 *  V-Card link — on WhatsApp and Facebook the link opens with one tap (owner's call, 25 Sep 2026). */
function shareCaption(today: TodayResp | null, profile: Profile | null): string {
  const url = today?.card_url ?? "";
  const pen = profile?.lang === "en";
  const linkLine = url ? `👉 ${pen ? "Everything about us, in one place" : profile?.lang === "hinglish" ? "Hamari poori jaankari, ek jagah" : "हमारी पूरी जानकारी, एक जगह"}: ${url}` : "";
  const written = today?.poster?.caption?.trim();
  let out: string;
  if (written) {
    const base = url.split("?")[0]; // a caption written before 25 Sep 2026 carries the plain link (a website on a computer)
    out = !url || written.includes(url) ? written : written.includes(base) ? written.split(base).join(url) : `${written}\n\n${linkLine}`;
  } else {
    out = [
      `${(pen ? today?.theme?.en : today?.theme?.hi) ?? ""} — ${profile?.name ?? ""}`,
      profile?.phone ? `📞 Call/WhatsApp: ${profile.phone}` : "",
      linkLine,
    ].filter(Boolean).join("\n");
  }
  // Shared from the app = WhatsApp: no hashtags, and the owner's joining link under the card link
  // (owner's call, 29 Sep 2026: "mera card" + "make your free card" on every status).
  out = out.replace(/(^|\s)#[\p{L}\p{M}\p{N}_]+/gu, "$1").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const join = today?.join_url ?? "";
  if (join && !out.includes("/signup?by=")) out += `${/(^|\n)(📞|👉)[^\n]*$/.test(out) ? "\n" : "\n\n"}✨ ${pen ? "Make your own website + digital card" : profile?.lang === "hinglish" ? "Apni website + digital card banwayein" : "अपनी website + digital card बनवाएँ"}: ${join}`;
  return out;
}


type Kind = "loading" | "free" | "standard" | "premium";
/** What the signed-in person has: nothing paid (free), a running Standard plan, or Premium. A visitor who is not signed in is "free". */
function usePlanKind(): Kind {
  const { plan, loading } = usePlan();
  const [r, setR] = useState<{ premium?: boolean; state?: string } | null>(null);
  useEffect(() => { api<{ premium?: boolean; state?: string }>("/api/poster/plan").then((x) => setR(x.ok ? x.data : {})).catch(() => setR({})); }, []);
  if (loading || r === null) return "loading";
  if (r.premium) return "premium";
  return plan !== "free" || r.state === "active" || r.state === "grace" ? "standard" : "free";
}

/** The first screen for someone who has not made anything yet: what they are about to make depends on what they have. */
function firstRun(kind: Kind, en: boolean): { title: string; sub: string; bullets: string[]; button: string; note: string } {
  if (kind === "standard" || kind === "premium") {
    const premium = kind === "premium";
    return {
      title: en ? "Make your website and digital card\nin 5 minutes." : "अपनी website और digital card\n5 मिनट में बनाएँ।",
      sub: en ? "Answer a few simple questions. We make your website and your card for you, together, on one link." : "कुछ आसान सवालों के जवाब दें। आपकी website और card हम साथ में, एक ही link पर बना देंगे।",
      bullets: premium
        ? (en ? ["Your website and digital card on one link", "Then your Premium website: many pages, made for your business, with Google SEO", "A new poster every day, ready to share"] : ["आपकी website और digital card — एक ही link पर", "फिर आपकी Premium website: कई pages, आपके business के लिए, Google SEO के साथ", "रोज़ नया poster, share करने के लिए तैयार"])
        : (en ? ["Your website (up to 5 pages) and digital card on one link", "A new poster every day, ready to share", "Add products and photos afterwards, whenever you like"] : ["आपकी website (5 pages तक) और digital card — एक ही link पर", "रोज़ नया poster, share करने के लिए तैयार", "products और photos बाद में, जब चाहें जोड़ें"]),
      button: en ? "Make my website & card" : "मेरी website और card बनाएँ",
      note: premium ? (en ? "Your Premium website is one tap away once the first one is made." : "पहली website बनते ही आपकी Premium website बस एक tap दूर है।") : "",
    };
  }
  // Free, or not signed in yet (owner, 2 Nov 2026: "ye plan wala page starting me nahi — make my website ke baad aaye"): no plans or
  // prices at the start. The set-up makes the free card first; the website's plan is asked after "Make my website" (WebsitePlanSheet).
  return {
    title: en ? "Make your website and digital card\nin 5 minutes." : "अपनी website और digital card\n5 मिनट में बनाएँ।",
    sub: en ? "Answer a few simple questions, choose your website plan and pay. Our team makes your website and digital card within 24 to 48 hours." : "कुछ आसान सवालों के जवाब दें, website का plan चुनें और payment करें। हमारी team 24 से 48 घंटे में आपकी website और digital card बनाती है।",
    bullets: en
      ? ["Website + digital card on one link", "Website Standard ₹2,999 or Premium ₹5,999 a year", "Ready within 24 to 48 hours of the payment"]
      : ["एक link पर website + digital card", "Website Standard ₹2,999 या Premium ₹5,999 / साल", "Payment के 24 से 48 घंटे में तैयार"],
    button: en ? "Make my website & card" : "मेरी website और card बनाएँ",
    note: "",
  };
}

export default function TodayPage() {
  const router = useRouter();
  const kind = usePlanKind();
  const [phase, setPhase] = useState<"loading" | "welcome" | "noprofile" | "ready" | "offline">("loading");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [today, setToday] = useState<TodayResp | null>(null);
  // What the website order said (null = not read, or it could not be): with the plan and the poster it tells an account that has made
  // nothing yet from every other (lib/home-mode.ts).
  const [order, setOrder] = useState<{ hasCard: boolean; stage: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const { t, lang } = useT();

  const [style, setStyle] = useState<string>("");
  const [restyling, setRestyling] = useState(false);
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const [tomorrow] = useState(() => new Date(Date.now() + 5.5 * 3600e3 + 86400e3).toISOString().slice(0, 10));
  const [todayDate] = useState(() => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10));
  // Only the latest request may fill the screen: tapping Today → Tomorrow (or another profile) while the first poster is
  // still being made used to let the slower, older answer land last and show the wrong day's poster.
  const loadSeq = useRef(0);
  // keep: name / phone / language changed in the editor — the poster is drawn again on its own AI picture (free, no new picture)
  const loadPoster = useCallback(async (p: Profile, force = false, st?: string, which: "today" | "tomorrow" = day, keep = false) => {
    const seq = ++loadSeq.current;
    if (st) setRestyling(true); else setBusy(true);
    setErr("");
    let r: { ok: boolean; status: number; data: TodayResp };
    try {
      r = await api<TodayResp>(`/api/poster/today?profile=${p.id}${which === "tomorrow" ? `&date=${tomorrow}` : ""}${force ? "&force=1" : ""}${keep ? "&keep=1" : ""}${st ? `&style=${st}` : ""}`);
      if (seq !== loadSeq.current) return;
    } catch {
      if (seq !== loadSeq.current) return;
      // The connection dropped (phone switching Wi-Fi / mobile data): say so, with a retry — never an endless spinner.
      setBusy(false); setRestyling(false);
      setErr(lang === "en" ? "No internet right now. Check your connection and tap Try again." : "अभी internet नहीं है। Connection देखकर Try again दबाएँ।");
      return;
    }
    setBusy(false); setRestyling(false);
    if (r.ok && r.data.style) setStyle(r.data.style);
    // A day the owner skipped in the calendar is their own choice, not a fault: a calm line with the way to change it (27 Dec 2026).
    if (r.status === 402 || r.data?.error === "skipped") { setToday(r.data); return; }
    if (!r.ok) { setErr(r.data.message || r.data.error || t.error); return; }
    setToday(r.data);
  }, [t, day, tomorrow, lang]);

  const boot = useCallback(async () => {
    setPhase("loading");
    try {
      if (!(await isLoggedIn())) { setPhase("welcome"); return; }
      // The order check goes out with the profiles, not after them (19 Dec 2026: one round trip less on every Home open).
      const orderP = api<OrderState>("/api/site/order").catch(() => null);
      const r = await api<{ profiles: Profile[] }>("/api/poster/profiles");
      if (r.status === 401) { setPhase("welcome"); return; }
      if (!r.ok) { setPhase("offline"); return; }
      const list = r.data.profiles ?? [];
      setProfiles(list);
      // Signed in, nothing made yet: the Congratulations screen (owner, 11 Nov 2026: "site nahi bani tab tak congratulation wala page hi
      // aana chahiye") — the "Make your website in 5 minutes" screen below is only for a visitor who is not signed in.
      if (!list.length) { router.replace("/poster/welcome"); return; }
      // The website order (lib/site-order.ts, owner 13 Nov 2026). Paid and being made: the thank-you page opens first, once per visit.
      // A website ordered but not paid: its order page opens — the payment is the next step.
      try {
        const o = await orderP;
        if (o?.ok) {
          const st = o.data.stage;
          setOrder({ hasCard: !!o.data.hasCard, stage: st });
          let seen = false;
          try { seen = sessionStorage.getItem("shubhora.order-seen") === "1"; } catch { /* */ }
          // Delivered, and no design picked yet: "select any one from 6" opens until one is — once per visit after "go to the app".
          let chose = false; try { chose = sessionStorage.getItem("shubhora.choose-seen") === "1"; } catch { /* */ }
          if (o.data.chooseDesign && !chose) { router.replace("/poster/site/choose"); return; }
          // Ordered and not paid: the order page (thank you + Pay), once per visit, so its "Go to the app" stays (26 Dec 2026: it opened every time).
          if (st === "pay" && !o.data.hasCard && !seen) { router.replace("/poster/site/order"); return; }
          // A free preview (Part 5): its link and the Pay buttons are on the order page — opened once per visit, so "Go to the app" stays.
          if (st === "preview" && !o.data.hasCard && !seen) { router.replace("/poster/site/order"); return; }
          // Super Admin's Fresh start, not walked yet (lib/fresh-start.ts): the set-up walk opens, every answer filled in — once per visit,
          // so Back still reaches the home screen; nothing can build until the walk is done.
          if (!o.data.hasCard) {
            let freshSeen = false; try { freshSeen = sessionStorage.getItem("shubhora.fresh-seen") === "1"; } catch { /* */ }
            const fmd = freshSeen ? null : ((await getBrowserSupabase()?.auth.getUser().catch(() => null))?.data.user?.user_metadata ?? null) as Record<string, unknown> | null;
            if (fmd && freshPending(fmd)) { try { sessionStorage.setItem("shubhora.fresh-seen", "1"); } catch { /* */ } router.replace("/poster/card/build?make=1"); return; }
          }
          // Paid, after a Fresh start: the review / Make screen, never the order page (it would only send them on there).
          if ((o.data.review || o.data.fresh) && !seen) { try { sessionStorage.setItem("shubhora.order-seen", "1"); } catch { /* */ } router.replace("/poster/card/build?make=1"); return; }
          if ((st === "queued" || st === "building" || st === "waiting") && !seen) { router.replace("/poster/site/order"); return; }
          // Nothing ordered and no card yet: the set-up was left half way — it opens on the screen it was left on (the account remembers
          // it as setup_pos), once per visit, so "Later" or Back still reaches the home screen (owner, 14 Nov 2026: "beech me ruk jaye
          // to agli baar wahin se shuru ho").
          if (st === "none" && !o.data.hasCard) {
            let resumed = false; try { resumed = sessionStorage.getItem("shubhora.resume-seen") === "1"; } catch { /* */ }
            const md = ((await getBrowserSupabase()?.auth.getUser().catch(() => null))?.data.user?.user_metadata ?? {}) as { setup_pos?: unknown };
            if (!resumed && isScreenKey(md.setup_pos)) { try { sessionStorage.setItem("shubhora.resume-seen", "1"); } catch { /* */ } router.replace(screenHref(md.setup_pos)); return; }
          }
        }
      } catch { /* the home screen opens as usual */ }
      const want = currentProfileId();
      const p = list.find((x) => x.id === want) ?? list.find((x) => x.is_default) ?? list[0];
      setProfile(p); setCurrentProfileId(p.id); setPhase("ready");
      loadPoster(p);
    } catch { setPhase("offline"); }
  }, [loadPoster, router]);
  const booted = useRef(false);
  useEffect(() => {
    // Once per visit: loadPoster changes with the Today/Tomorrow tab, and running this again asked for the same poster twice.
    if (booted.current) return;
    booted.current = true;
    captureRef();
    boot();
  }, [boot]);

  // Nothing made, nothing ordered, no plan, no poster (launch list of 26 Dec 2026, F1): one card and the steps, not the whole Home.
  // Every other account, and one whose order could not be read, gets the whole Home at the end of this file.
  const mode = homeMode({ plan: kind, order, poster: today?.poster ? true : busy || (!today && !err) ? null : false });
  // Read once here, drawn in two boxes each: the reminders and the set-up box say the same thing about a connection.
  const full = phase === "ready" && mode === "full";
  const ch = useChannels({ prefs: false, skip: !full }), tell = useTellReady(full) === true;
  // The set-up count is the last thing Home needs: read after the poster and the lists have asked for theirs.
  const setup = useSetup({ skip: !full, later: 1200, watch: true });
  // After payment (owner, 31 Dec 2026): "What do you need?" comes in front by itself, once, until it is answered; "Later" closes it for this visit.
  const [needLater, setNeedLater] = useState(false);
  const askNeed = full && !needLater && kind !== "free" && kind !== "loading" && setup.ready && !setup.staff && !!setup.server && setup.server.skip !== null && setup.server.need === null && !setup.view.allDone;

  if (phase === "loading" || ((phase === "noprofile" || phase === "welcome") && kind === "loading")) return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  if (phase === "offline") return (
    <div className="py-20 text-center space-y-3">
      <WifiOff className="h-8 w-8 text-muted mx-auto" />
      <p className="font-semibold">{lang === "en" ? "Could not load your posters" : "आपके posters load नहीं हुए"}</p>
      <p className="text-sm text-muted">{lang === "en" ? "Check your internet connection and try again." : "Internet connection देखकर फिर से कोशिश करें।"}</p>
      <button type="button" onClick={() => boot()} className="inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white"><RotateCw className="h-4 w-4" /> {lang === "en" ? "Try again" : "फिर से कोशिश करें"}</button>
    </div>
  );

  if (phase === "welcome" || phase === "noprofile") {
    const fr = firstRun(kind, lang === "en");
    return (
      <div className="py-8 space-y-6">
        <div className="rounded-3xl overflow-hidden grad-brand p-6 text-white">
          <p className="text-xs font-semibold tracking-widest opacity-80">SHUBHORA</p>
          <h1 className="text-3xl font-bold mt-2 leading-tight whitespace-pre-line">{fr?.title ?? t.heroTitle}</h1>
          <p className="mt-3 text-sm opacity-90">{fr?.sub ?? t.heroSub}</p>
        </div>
        <ul className="space-y-2 text-sm">
          {(fr?.bullets ?? [t.f1, t.f2, t.f3]).map((b) => <li key={b} className="flex gap-2"><span>✅</span><span>{b}</span></li>)}
        </ul>
        {/* Someone not signed in has no account yet: Sign up first (it opens the Welcome screen and the set-up). Log in is the line below. */}
        <Link href={phase === "welcome" ? "/signup" : "/poster/onboard"} className="block w-full text-center rounded-xl grad-brand px-4 py-3.5 text-base font-semibold text-white">
          {phase === "welcome" ? t.startFree : fr?.button ?? t.makeProfile}
        </Link>
        {fr?.note && <p className="text-center text-xs text-muted">{fr.note}</p>}
        {phase === "welcome" && (
          <p className="text-center text-xs text-muted">{t.haveAccount} <Link href="/login?next=/poster" className="text-brand-ink font-medium">{t.login}</Link></p>
        )}
      </div>
    );
  }

  const quota = today?.quota;
  const hi = lang !== "en";
  if (mode === "wait") return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  if (mode === "empty") return <HomeEmpty name={profile?.name ?? ""} hi={hi} />;
  // The final Home (owner, 26 Dec 2026: "sab kuch home par ho bhi aur bheed bhi na lage — top me kya, uske baad kya"). Six boxes, one
  // job each, nothing said twice: 1 the website / card link · 2 today's work with the reminders · 3 today's poster · 4 shortcuts ·
  // 5 the next posts · 6 the set-up (every setting, connections, website %); without a plan, the plan. A partner's team is box 1's last line.
  //   Phone: one column in that order (order-N; both columns are display:contents). Computer: poster and next posts on the right.
  // A box that has nothing to say draws nothing; its empty wrapper is hidden, so no gap is left.
  const at = "min-w-0 empty:hidden";
  return (
    <div className="flex flex-col gap-4 pb-2 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-x-8 lg:pb-16">
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
        {/* The V-Card's year: shows only in its last 30 days, the 7-day grace and while paused. */}
        <div className={`order-1 ${at}`}><CardRenewBanner /></div>
        {askNeed && <NeedPicker hi={hi} had={null} show={setup.view.groups.map((g) => g.key)} save={setup.pickNeed} onClose={(done) => { setNeedLater(true); if (done) router.push("/poster/setup/all"); }} />}
        <div className={`order-2 ${at}`}><HomeHeader name={profile?.name ?? ""} hi={hi} noCard={!!order && !order.hasCard && order.stage === "none"}><BusinessStrip /></HomeHeader></div>
        {/* Today's work right under the website and card (owner, 26 Dec 2026), with what is broken or due under it. */}
        <div className={`order-3 ${at}`}><TodayWork hi={hi}><HealthRow hi={hi} /><PlanLine hi={hi} /><HomeReminders hi={hi} ch={ch} logo={profile ? profile.logo_url : undefined} inSetup={!setup.ready || showsNow(setup)} /></TodayWork></div>
        {/* A new account sees the next step of its set-up here (owner, 30 Dec 2026: one list); everyone else has the line in the set-up box. */}
        <div className={`order-4 ${at}`}><SetupNow hi={hi} s={setup} tell={tell} /></div>
        <div className={`order-6 ${at}`}><HomeShortcuts hi={hi} /></div>
        <div className={`order-8 ${at}`}><HomeSetup hi={hi} ch={ch} setup={setup} /></div>
        {/* Premium, visible from the first day (owner's call, 3 Oct 2026: "subscription ka button kahin nahi tha"). */}
        <div className={`order-9 ${at}`}>{quota?.plan === "free" && <PremiumCard compact />}</div>
        <div className={`order-10 ${at}`}><PremiumUpgrade /></div>
      </div>
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
      <section id="home-poster" className="order-5 min-w-0 scroll-mt-4 space-y-3">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{day === "tomorrow" ? (hi ? "कल का poster" : "Tomorrow's poster") : (hi ? "आज का poster" : "Today's poster")}</p>
            <h2 className="truncate text-lg font-bold leading-tight">{(hi ? today?.theme?.hi : today?.theme?.en) ?? (day === "tomorrow" ? (hi ? "कल का पोस्टर" : "Tomorrow's poster") : t.todayPoster)}</h2>
          </div>
          <div className="inline-flex shrink-0 rounded-full border border-border bg-surface p-0.5 text-xs font-semibold">
            {(["today", "tomorrow"] as const).map((k) => (
              <button key={k} type="button" onClick={() => { if (day === k || !profile) return; setDay(k); setToday(null); setStyle(""); loadPoster(profile, false, undefined, k); }} className={`min-h-10 rounded-full px-4 py-1.5 ${day === k ? "grad-brand text-white" : "text-muted"}`}>{k === "today" ? (hi ? "आज" : "Today") : (hi ? "कल" : "Tomorrow")}</button>
            ))}
          </div>
        </div>
        {profiles.length > 1 && (
          <div className="relative">
            <select value={profile?.id} onChange={(e) => { const p = profiles.find((x) => x.id === e.target.value)!; setProfile(p); setCurrentProfileId(p.id); setToday(null); loadPoster(p, false, undefined, day); }}
              className="w-full appearance-none rounded-xl border border-border bg-surface py-2 pl-3 pr-8 text-sm font-medium">
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-muted" />
          </div>
        )}
        {day === "tomorrow" && <p className="text-[11px] text-muted">{hi ? "सुबह 4 बजे अपने-आप post होगा। बदलना हो तो poster पर “Edit” दबाएँ।" : "Posts by itself at 4 AM. Tap Edit on the poster to change it."}</p>}

        {busy && !today?.poster && (
          <div className="grid aspect-[4/5] place-items-center rounded-3xl border border-border bg-surface2">
            <div className="text-center">
              <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-brand" />
              <p className="mt-3 text-sm text-muted">{t.making}</p>
            </div>
          </div>
        )}

        {today?.poster && (
          <PosterCard compact poster={today.poster} date={today.date ?? ""} caption={shareCaption(today, profile)}
            profile={profile} style={style || profile?.style || "classic"} restyling={restyling} plan={quota?.plan} dayOverrides={today.overrides ?? null} words={today.words ?? null} why={today.why ?? ""}
           onEdited={async (design, kept) => { if (!profile) return; if (kept) { await loadPoster(profile, false, undefined, day); return; } const r = await api<{ profiles: Profile[] }>("/api/poster/profiles").catch(() => null); const np = (r?.data?.profiles ?? []).find((x) => x.id === profile.id) ?? profile; setProfile(np); await loadPoster(np, false, design, day, true); }} />
        )}

        {/* A free account sees the day's real poster with the Shubhora mark (owner, 2 Nov 2026), not a note about plans. */}
        {today?.error === "plan" && profile && <FreePosterPreview profileId={profile.id} date={day === "tomorrow" ? tomorrow : todayDate} hi={hi} />}
        {today?.error === "quota" && (
          <div className="rounded-3xl border border-border bg-brand-soft p-4 shadow-card">
            <p className="flex items-center gap-1.5 font-semibold text-brand-ink"><Sparkles className="h-4 w-4" /> {t.quotaTitle}</p>
            <p className="mt-1 text-sm text-ink">{t.quotaSub}</p>
            <Link href="/poster/plan" className="mt-3 inline-block rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white">{t.seePlans}</Link>
          </div>
        )}
        {today?.error === "skipped" && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-card">
            <p className="text-sm text-muted">{day === "tomorrow" ? (hi ? "कल poster नहीं बनेगा। आपने calendar में यह दिन छोड़ा है।" : "No poster tomorrow. You skipped this day in the calendar.") : (hi ? "आज poster नहीं बना। आपने calendar में यह दिन छोड़ा है।" : "No poster today. You skipped this day in the calendar.")}</p>
            <Link href="/poster/calendar" className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-border px-3 text-[13px] font-semibold">{hi ? "बदलें" : "Change"}</Link>
          </div>
        )}
        {err && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger/5 px-3 py-2.5">
            <p className="text-sm text-danger">{err}</p>
            {profile && <button type="button" onClick={() => loadPoster(profile, false, undefined, day)} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold"><RotateCw className="h-3.5 w-3.5" /> {hi ? "फिर से" : "Try again"}</button>}
          </div>
        )}
        {today?.poster && <PremiumLine plan={quota?.plan} used={quota?.used} limit={quota?.limit ?? null} />}
        {/* What was made before (owner, 27 Dec 2026: these two stood on the Me page, which is only about the person). */}
        <div className="grid grid-cols-2 gap-2">
          <Link href="/poster/videos/mine" className="flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-2 text-center text-[13px] font-semibold">{hi ? "मेरी videos" : "My videos"}</Link>
          <Link href="/poster/library" className="flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-2 text-center text-[13px] font-semibold">{hi ? "मेरा सारा काम" : "All my work"}</Link>
        </div>
      </section>
        {/* The month plan's next posts — free to see and change (better than ideas behind credits). */}
        <div className={`order-7 ${at}`}><NextPosts profileId={profile?.id} name={profile?.name} hi={hi} /></div>
      </div>
    </div>
  );
}
