"use client";
// Me / Settings — the account in one screen: who you are (name, username, your card link), the set-up, plan and credits, your business,
// sharing and earning, your work, help, login. Everything is a thin line in a box (owner, 27 Dec 2026), never a card of its own.
import { useAccountKind, showsPartnerUi } from "@/lib/use-account-kind";
import { initials } from "@/lib/initials";
import { SITE_URL, SITE_HOST } from "@/lib/site-url";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { InstallAppButton } from "@/components/install-app";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Coins, Copy, CreditCard, FolderOpen, Handshake, HelpCircle, Image as ImageIcon, KeyRound, Languages, LifeBuoy, Link2, LoaderCircle, LogOut, Megaphone, MessageCircle, Monitor, Package, Pencil, Share2, UserRound, Zap, type LucideIcon } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { api, authHeaders, isLoggedIn, type Profile } from "@/lib/poster-client";
import { SetupRow } from "@/components/poster/setup-row";
import { useSetup } from "@/lib/use-setup";
import { readSitePackage } from "@/lib/site-package";
import { useT, LangToggle } from "@/lib/poster-i18n";
import { endPartnerSession } from "@/lib/logout";
import { SAAS_PLANS, type SaasTier } from "@/lib/billing";
import { usernameOk, INTRODUCER_KEY, INTRODUCER_LEG_KEY } from "@/lib/username";
import { ClaimUsername } from "@/components/poster/claim-username";
import { AdvancedFeatures } from "@/components/poster/advanced-features";

type Partner = { code: string; username: string | null; status: "red" | "green"; subValidUntil: string | null; team: number; teamGreen: number; directs: number; walletPaise: number | null; renewalsDue: number };
type Account = { username: string | null; referralCode: string | null; cardSlug?: string | null; partner: Partner | null };
type PlanRes = {
  given?: { plan: string; expires_at: string | null } | null; tier: SaasTier | null; state: "none" | "active" | "grace" | "expired"; expires_at: string | null; credits?: { total: number };
  card?: { state: "included" | "active" | "grace" | "paused"; until: string | null; pause_on: string | null; renewed: boolean } | null;
};

const rupee = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
// The year too when it is not this year (final test, 21 Dec 2026: a Pro plan "Active till 6 Dec" read as expired; it runs till 6 Dec 2027).
const day = (s: string | null) => { if (!s) return ""; const d = new Date(s); return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" as const } : {}) }); };
const dayY = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function SettingsPage() {
  const router = useRouter();
  const [me, setMe] = useState<{ email?: string; name: string; photo: string | null } | null>(null);
  const [acct, setAcct] = useState<Account | null>(null);
  // The partner ID beside the username (owner, 16 Nov 2026: two accounts with one name — which one is logged in?).
  const [partnerId, setPartnerId] = useState("");
  const kind = useAccountKind();
  // Back from "Edit name / mobile" (About you → Save): say it worked, once.
  const [saved, setSaved] = useState<"" | "all" | "np">("");
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const v = q.get("saved");
      if (v !== "details" && v !== "details-np") return;
      setSaved(v === "details" ? "all" : "np");
      q.delete("saved");
      window.history.replaceState(null, "", window.location.pathname + (q.toString() ? `?${q}` : ""));
    } catch { /* ignore */ }
  }, []);
  const [plan, setPlan] = useState<PlanRes | null>(null);
  const [pkg, setPkg] = useState<{ label: string; until: string } | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const setup = useSetup({ skip: !signedIn });
  const [copied, setCopied] = useState(false);
  // A failed copy / account load says so right where the buttons are (never a silent no-op).
  const [copyErr, setCopyErr] = useState("");
  const [acctErr, setAcctErr] = useState(false);
  const { t, lang } = useT();
  const en = lang === "en";

  const loadAccount = useCallback(async () => {
    setAcctErr(false);
    try {
      const r = await api<Account>("/api/account");
      if (r.ok) { setAcct(r.data); return r.data; }
    } catch { /* offline: say so below */ }
    setAcctErr(true);
    return null;
  }, []);

  useEffect(() => {
    (async () => {
      // replace, not push: Back from the login screen must not land here and bounce straight back to it.
      if (!(await isLoggedIn())) { router.replace("/login?next=/poster/settings"); return; }
      setSignedIn(true);
      const sb = getBrowserSupabase();
      const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
      const md = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
      setPartnerId(typeof md.associate_id === "string" ? md.associate_id : "");
      // Offline here used to reject the whole start-up, so the account line spun forever with no Try again.
      const profs = await api<{ profiles?: Profile[] }>("/api/poster/profiles").catch(() => null);
      const list = profs?.data?.profiles ?? [];
      const p = list.find((x) => x.is_default) ?? list[0];
      setMe({ email: data.user?.email, name: String(md.display_name ?? md.full_name ?? p?.name ?? "").trim() || (p?.name ?? ""), photo: (md.photo_url as string) || p?.photo_url || null });
      // Both together, so a paid website is never called "Free" while its half is still on the way.
      void Promise.all([api<PlanRes>("/api/poster/plan").catch(() => null), readSitePackage().catch(() => null)]).then(([r, p]) => { setPkg(p); if (r?.ok) setPlan(r.data); });
      const a = await loadAccount();
      // Signed up with Google or confirmed by email: the username chosen at sign-up is claimed on the first visit.
      if (a && !a.username && typeof md.wanted_username === "string" && usernameOk(md.wanted_username)) {
        let by = typeof md.introduced_by === "string" ? md.introduced_by : "";
        let leg = typeof md.introduced_leg === "string" ? md.introduced_leg : "";
        try { by = by || localStorage.getItem(INTRODUCER_KEY) || ""; leg = leg || localStorage.getItem(INTRODUCER_LEG_KEY) || ""; } catch { /* ignore */ }
        const h = await authHeaders();
        const r = await fetch("/api/account", { method: "POST", headers: h, body: JSON.stringify({ username: md.wanted_username, by: by || undefined, leg: leg === "L" || leg === "R" ? leg : undefined }) }).catch(() => null);
        if (r?.ok) { try { localStorage.removeItem(INTRODUCER_KEY); localStorage.removeItem(INTRODUCER_LEG_KEY); } catch { /* ignore */ } await loadAccount(); }
      }
    })();
  }, [router, loadAccount]);

  async function logout() {
    // One logout: the app session and the Business section's (partner panel) session on this browser.
    try { await getBrowserSupabase()?.auth.signOut(); } catch { /* already out */ }
    await endPartnerSession();
    // replace: after logging out, Back must not return into the signed-in Me screen.
    router.replace("/login");
  }

  // One link to share. With a card: the card (its last button brings people in under this account).
  // Before the card exists: the short invite link, which opens the sign-up with this username as the introducer.
  // Me shows the card link (the person's own address). The referral links are under "Share my links" and on the Earn tab.
  const hasCard = !!acct?.cardSlug;
  const path = hasCard ? `/c/${acct?.cardSlug}` : "";
  const link = path ? `${SITE_URL}${path}` : "";
  async function copy() {
    setCopyErr("");
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setCopyErr(en ? "Could not copy the link. Please try again." : "Link copy नहीं हो पाया। फिर से कोशिश करें।"); }
  }
  async function share() {
    const text = `${me?.name || "Shubhora"} — ${link}`;
    try { if (navigator.share) { await navigator.share({ text, url: link }); return; } } catch { /* cancelled */ }
    copy();
  }

  const tier = plan?.tier && plan.state !== "none" && plan.state !== "expired" ? SAAS_PLANS[plan.tier] : null;
  // The V-Card's year on the free plan (Standard includes the card, so nothing to say then).
  const cy = !tier && !plan?.given ? plan?.card ?? null : null;
  const cardLine = !cy || cy.state === "included" ? null
    : cy.state === "paused" ? { cls: "text-danger font-semibold", text: en ? "V-Card is paused — tap to renew" : "V-Card रुका हुआ है — renew करने के लिए दबाएँ" }
    : cy.state === "grace" ? { cls: "text-amber font-semibold", text: en ? `V-Card year is over — renew by ${day(cy.pause_on)}` : `V-Card का साल पूरा हो गया — ${day(cy.pause_on)} तक renew करें` }
    : cy.until ? { cls: "", text: en ? `V-Card ${cy.renewed ? "active" : "free"} till ${dayY(cy.until)}` : `V-Card ${dayY(cy.until)} तक ${cy.renewed ? "चालू" : "free"}` }
    : null;
  const partner = acct?.partner ?? null;
  const T = (e: string, h: string) => (en ? e : h);
  // One set of plan names (26 Dec 2026): the website package and the Growth Plan, whichever runs; a plan Shubhora gave is the Growth Plan.
  const growth = tier ? { name: tier.label, until: plan?.expires_at ?? null, renew: true } : plan?.given ? { name: plan.given.plan === "team" ? "Team plan" : "Growth Plan", until: plan.given.expires_at, renew: false } : null;
  const till = (s: string) => T(`till ${day(s)}`, `${day(s)} तक`);
  const planName = [pkg?.label, growth?.name].filter(Boolean).join(" + ");
  const planLine = !plan ? "" : !pkg && !growth ? T("See the plans and prices", "Plans और दाम देखें")
    : pkg && growth?.until && day(pkg.until) !== day(growth.until) ? `Website ${till(pkg.until)} · Growth ${till(growth.until)}`
    : growth?.until ? T(`Active till ${day(growth.until)}${growth.renew ? ", then renew" : ""}`, `${day(growth.until)} तक चालू${growth.renew ? ", फिर renew करें" : ""}`)
    : pkg ? T(`Active till ${day(pkg.until)}`, `${day(pkg.until)} तक चालू`) : T("Active", "चालू");

  // The whole page in order (owner, 27 Dec 2026: "Me ke poore page par proper set-up"), the same boxes and thin lines as Home:
  // 1 you and your card link · 2 set-up, connections, automations · 3 plan and credits · 4 your business · 5 share and earn ·
  // 6 your work · 7 app and help · 8 login. Phone: one column in that order; computer: two columns (order-N as on Home).
  return (
    <div className="space-y-4 pb-2">
      <h1 className="text-lg font-bold">Settings</h1>
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">

      {/* Who you are: name, username, one link. */}
      <section className={`order-1 space-y-3 p-4 ${BOX}`}>
        {saved === "all" && <p className="rounded-xl bg-good/10 px-3 py-2 text-xs font-semibold text-good">✅ {T("Saved. Your V-Card, posters, login and partner ID now show the new details.", "Save हो गया। V-Card, poster, login और partner ID में नई जानकारी आ गई।")}</p>}
        {saved === "np" && <p className="rounded-xl bg-amber/10 px-3 py-2 text-xs font-semibold text-amber">{T("Your partner ID could not be changed. Please message support on WhatsApp. Your V-Card, posters and login have the new details.", "आपकी partner ID नहीं बदल पाई। कृपया WhatsApp पर support को message करें। V-Card, poster और login में नई जानकारी आ गई है।")}</p>}
        <div className="flex items-center gap-3">
          {me?.photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={me.photo} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
            : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-soft text-lg font-bold text-brand-ink">{initials(me?.name || me?.email)}</span>}
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold">{me?.name || T("Your account", "आपका account")}</p>
            {acct?.username
              ? <p className="truncate text-sm text-muted">@{acct.username}{partnerId ? ` · ID ${partnerId}` : ""}</p>
              : acct === null
                ? (acctErr ? null : <p className="mt-1 h-3.5 w-40 animate-pulse rounded bg-surface2" aria-label="Loading" />)
                : <p className="text-sm text-muted">{T("No username yet", "अभी कोई username नहीं है")}</p>}
          </div>
          {/* One place to change the name / mobile / photo — Save there updates the card, posters, login and partner ID. */}
          <Link href="/poster/onboard?step=you&back=/poster/more" aria-label={T("Change name, mobile or photo", "नाम, mobile या photo बदलें")} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"><Pencil className="h-4 w-4 text-muted" /> {T("Change", "बदलें")}</Link>
        </div>
        {acct?.username ? (
          hasCard ? (
            <div className="flex items-center gap-2 rounded-2xl bg-surface2/60 py-1.5 pl-3 pr-1.5">
              <span className="min-w-0 flex-1"><span className="block text-xs text-muted">{T("Your card", "आपका card")}</span><span className="block truncate text-sm font-semibold">{SITE_HOST}{path}</span></span>
              <button type="button" onClick={copy} aria-label={T("Copy link", "Link copy करें")} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface">{copied ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />}</button>
              <button type="button" onClick={share} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl grad-brand px-3 text-sm font-semibold text-white"><Share2 className="h-4 w-4" /> Share</button>
            </div>
          ) : <Link href="/poster/card/build" className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-brand-ink">{T("Create your digital card", "अपना digital card बनाएँ")} <ChevronRight className="h-4 w-4" /></Link>
        ) : acct ? <ClaimUsername onDone={loadAccount} /> : acctErr
          ? <div className="flex items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2"><p role="alert" className="text-xs font-semibold text-danger">{T("Could not load your account. Check your internet.", "आपका account load नहीं हुआ। Internet देखें।")}</p><button type="button" onClick={() => void loadAccount()} className="shrink-0 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold">{T("Try again", "फिर से")}</button></div>
          : <p className="text-xs text-muted inline-flex items-center gap-1.5"><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> …</p>}
        {copyErr && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-semibold text-danger">{copyErr}</p>}
      </section>

      <Group order="order-3" title={T("Plan and credits", "Plan और credits")}>
        <Row href="/poster/plan" icon={CreditCard} label={!plan ? T("My plan", "मेरा plan") : planName || "Free plan"} sub={planLine} note={cardLine} />
        <Row href="/poster/credits" icon={Coins} label="Credits" sub={T("Where they went, and buy more", "कहाँ लगे, और ख़रीदें")} value={plan?.credits ? plan.credits.total.toLocaleString("en-IN") : ""} />
        <Row href="https://wa.me/917665669888?text=Shubhora%20plan%20chahiye" icon={MessageCircle} label={T("Trouble paying?", "Payment में दिक्कत?")} sub={T("WhatsApp us: +91 76656 69888", "WhatsApp करें: +91 76656 69888")} />
      </Group>

      <Group order="order-4" title={T("Your business", "आपका कारोबार")}>
        <Row href="/poster/profiles" icon={UserRound} label={T("Profiles and language", "Profile और भाषा")} sub={T("Name, photo and number on posters", "Poster पर नाम, photo और नंबर")} />
        <Row href="/poster/products" icon={Package} label={T("My products", "मेरे products")} sub={T("What you sell, with price and photo", "आप क्या बेचते हैं, दाम और photo के साथ")} />
        <Row href="/poster/social" icon={Megaphone} label={T("Auto-post", "अपने-आप post")} sub={T("What goes out by itself, and recent posts", "क्या अपने-आप जाता है, और हाल के post")} />
      </Group>

      {/* Modules made for one kind of business; draws nothing for every other account. */}
      <div className="order-4 min-w-0 empty:hidden"><AdvancedFeatures hi={!en} /></div>

      <Group order="order-5" title={showsPartnerUi(kind) ? T("Share and earn", "Share और कमाई") : "Share"}>
        <Row href="/poster/share" icon={Share2} label={T("Share my links", "मेरे links share करें")} sub={showsPartnerUi(kind) ? T("Card and join links, WhatsApp or QR", "Card और join link, WhatsApp या QR") : T("Your card, on WhatsApp or as a QR", "आपका card, WhatsApp या QR से")} />
        {/* The partner side of this same account; the Earn tab has the full picture. */}
        {showsPartnerUi(kind) && <Row href="/poster/business" icon={Handshake} label={T("Earn", "कमाई")}
          sub={!acct ? "" : !partner ? (acct.username ? T("Your partner ID, team and earnings", "आपकी partner ID, team और कमाई") : T("Pick your username above and this turns on", "ऊपर username चुनते ही यह चालू हो जाएगा"))
            : partner.status === "red" ? T("Earnings need the Growth Plan", "कमाई Growth Plan के साथ")
            : [`Team ${partner.team.toLocaleString("en-IN")}`, !partner.walletPaise ? "" : `Wallet ${rupee(partner.walletPaise)}`, partner.renewalsDue ? T(`${partner.renewalsDue} renewals due`, `${partner.renewalsDue} renewal बाक़ी`) : ""].filter(Boolean).join(" · ")}
          value={partner ? <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${partner.status === "green" ? "text-good" : "text-danger"}`}><span className={`h-2 w-2 rounded-full ${partner.status === "green" ? "bg-good" : "bg-danger"}`} />{partner.status === "green" ? "Green" : "Red"}</span> : ""} />}
      </Group>
      </div>

      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
      {/* Set-up: the page with every setting and how far it is, then the two that people look for by name. */}
      <Group order="order-2">
        <SetupRow hi={!en} s={setup} />
        <Row href="/poster/connect" icon={Link2} label="Connections" sub="WhatsApp, Facebook, Instagram, Google" />
        <Row href="/poster/automations" icon={Zap} label="Automations" sub={T("What the app does by itself: on or off", "App अपने-आप क्या करे: चालू या बंद")} />
      </Group>

      <Group order="order-6" title={T("Your work", "आपका काम")}>
        <Row href="/poster/library" icon={FolderOpen} label={T("All my work", "मेरा सारा काम")} sub={T("Posters, photos and videos you made", "आपके बनाए poster, photo और video")} />
        <Row href="/poster/history" icon={ImageIcon} label={t.oldPosters} sub={T("The daily posters, day by day", "रोज़ के poster, दिन के हिसाब से")} />
      </Group>

      <Group order="order-7" title={T("App and help", "App और मदद")}>
        <div className="flex min-h-14 items-center gap-3 px-4 py-2"><Languages className="h-5 w-5 shrink-0 text-brand" /><span className="flex-1 text-sm font-semibold">{t.uiLang}</span><LangToggle /></div>
        <InstallAppButton variant="row" hi={!en} />
        <Row href="/poster/guide" icon={HelpCircle} label={T("How to do it", "कैसे करें")} sub="Facebook, Instagram, WhatsApp" />
        <Row href="https://wa.me/917665669888?text=Shubhora%20help" icon={LifeBuoy} label={T("Talk to support", "Support से बात करें")} sub={T("On WhatsApp", "WhatsApp पर")} />
        {/* The first dashboard, made for a wide screen. */}
        <div className="hidden lg:block"><Row href="/dashboard" icon={Monitor} label={T("Old dashboard", "पुराना dashboard")} sub={T("For a computer", "Computer के लिए")} /></div>
      </Group>

      <Group order="order-8" title="Login">
        <Row href="/poster/account/password" icon={KeyRound} label={T("Change password", "Password बदलें")} />
        <button type="button" onClick={logout} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-sm font-semibold text-danger"><LogOut className="h-5 w-5 shrink-0" /><span className="shrink-0">{t.logout}</span>{me?.email && !me.email.includes("@phone.") ? <span className="min-w-0 flex-1 truncate text-right text-xs font-normal text-muted">{me.email}</span> : null}</button>
      </Group>
      <p className="order-9 text-center text-xs text-muted"><Link href="/privacy" className="inline-block px-2 py-2 underline">{t.privacy}</Link> · <Link href="/poster/account/delete" className="inline-block px-2 py-2 underline">{T("Delete my account", "मेरा account delete करें")}</Link></p>
      </div>
      </div>
    </div>
  );
}

const BOX = "min-w-0 overflow-hidden rounded-3xl border border-border bg-surface shadow-card";
/** One box of thin lines, with a small title over it (the look of the Set-up page). */
function Group({ title, order, children }: { title?: string; order: string; children: React.ReactNode }) {
  return (
    <section className={`${order} min-w-0 space-y-1.5`} aria-label={title ?? "Set-up"}>
      {title && <h2 className="px-1.5 text-xs font-bold uppercase tracking-wide text-muted">{title}</h2>}
      <div className={`divide-y divide-border ${BOX}`}>{children}</div>
    </section>
  );
}
/** One line: what it is, one short line under it, and on the right a number or state when there is one. */
function Row({ href, icon: Icon, label, sub, note, value }: { href: string; icon: LucideIcon; label: string; sub?: string; note?: { cls: string; text: string } | null; value?: React.ReactNode }) {
  const inner = (
    <>
      <Icon className="h-5 w-5 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
        {note && <span className={`block text-xs ${note.cls || "text-muted"}`}>{note.text}</span>}
      </span>
      {value ? <span className="shrink-0 text-sm font-bold">{value}</span> : null}
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </>
  );
  const cls = "flex min-h-14 items-center gap-3 px-4 py-2";
  return href.startsWith("http") ? <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a> : <Link href={href} className={cls}>{inner}</Link>;
}
