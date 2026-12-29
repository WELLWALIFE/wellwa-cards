"use client";
// Me (owner, 27 Dec 2026: "Me ka matlab my self, mere baare me: mera profile, account detail, KYC, contact number"): only the person and
// their account. 1 my profile and contact details · 2 KYC and bank (partner accounts) · 3 my account: plan, password, language · log out.
// Everything about the business or the app lives elsewhere: the set-up, connections, automations, past work and help on Home, the card
// link in Home's blue box, credits on My plan, the team on Earn. A new line here must be about the person, not about the app.
import { useAccountKind } from "@/lib/use-account-kind";
import { initials } from "@/lib/initials";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Camera, ChevronRight, CreditCard, FileText, KeyRound, Landmark, Languages, LogOut, Mail, MapPin, MessageCircle, Monitor, Pencil, Phone, type LucideIcon } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { api, authHeaders, isLoggedIn, type Profile } from "@/lib/poster-client";
import type { FactsResponse } from "@/lib/card-facts";
import { readSitePackage } from "@/lib/site-package";
import { useT, LangToggle } from "@/lib/poster-i18n";
import { logOutHere } from "@/lib/push-here";
import { SAAS_PLANS, type SaasTier } from "@/lib/billing";
import { usernameOk, INTRODUCER_KEY, INTRODUCER_LEG_KEY } from "@/lib/username";
import { ClaimUsername } from "@/components/poster/claim-username";
import { LineBox } from "@/components/poster/line-box";
import { kycView, mobileText, type KycFacts } from "@/lib/me-page";

type Account = { username: string | null };
type PlanRes = {
  given?: { plan: string; expires_at: string | null } | null; tier: SaasTier | null; state: "none" | "active" | "grace" | "expired"; expires_at: string | null;
  card?: { state: "included" | "active" | "grace" | "paused"; until: string | null; pause_on: string | null; renewed: boolean } | null;
};
type Me = { name: string; photo: string | null; partnerId: string; mobile: string; email: string; login: "mobile" | "google" | "email"; since: string; bizAddress: string };

const YOU = "/poster/onboard?step=you&back=/poster/more";
const WHERE = "/poster/onboard?step=where&back=/poster/more";
// The year too when it is not this year (final test, 21 Dec 2026: a Pro plan "Active till 6 Dec" read as expired; it runs till 6 Dec 2027).
const day = (s: string | null) => { if (!s) return ""; const d = new Date(s); return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" as const } : {}) }); };
const dayY = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function MePage() {
  const router = useRouter();
  const kind = useAccountKind();
  const { t, lang } = useT();
  const en = lang === "en";
  const T = (e: string, h: string) => (en ? e : h);
  const [me, setMe] = useState<Me | null>(null);
  const [acct, setAcct] = useState<Account | null>(null);
  const [acctErr, setAcctErr] = useState(false);
  /** WhatsApp and the second number, from the card's facts; null = not read (yet). */
  const [nums, setNums] = useState<{ whatsapp: string; phone2: string } | null>(null);
  const [kyc, setKyc] = useState<KycFacts | null | "err">(null);
  const [plan, setPlan] = useState<PlanRes | null>(null);
  const [pkg, setPkg] = useState<{ label: string; until: string } | null>(null);
  // Back from an edit (?saved=…): say it worked, once.
  const [saved, setSaved] = useState<"" | "ok" | "all" | "np">("");
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const v = q.get("saved");
      if (!v) return;
      setSaved(v === "details" ? "all" : v === "details-np" ? "np" : "ok");
      q.delete("saved");
      window.history.replaceState(null, "", window.location.pathname + (q.toString() ? `?${q}` : ""));
    } catch { /* ignore */ }
  }, []);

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
      if (!(await isLoggedIn())) { router.replace("/login?next=/poster/more"); return; }
      const sb = getBrowserSupabase();
      const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
      const u = data.user, md = (u?.user_metadata ?? {}) as Record<string, unknown>;
      // Offline here used to reject the whole start-up, so the account line spun forever with no Try again.
      const profs = await api<{ profiles?: Profile[] }>("/api/poster/profiles").catch(() => null);
      const list = profs?.data?.profiles ?? [];
      const p = list.find((x) => x.is_default) ?? list[0];
      const biz = (md.business ?? {}) as { address?: string; city?: string };
      const made = /@phone\./i.test(u?.email ?? "");   // a mobile sign-up's made-up address is nobody's email
      const by = ((u?.app_metadata ?? {}) as { provider?: string; providers?: string[] });
      setMe({
        name: String(md.display_name ?? md.full_name ?? p?.name ?? "").trim() || (p?.name ?? ""), photo: (md.photo_url as string) || p?.photo_url || null,
        partnerId: typeof md.associate_id === "string" ? md.associate_id : "", mobile: String(md.phone ?? "") || (p?.phone ?? ""),
        email: made ? String(md.contact_email ?? "") : u?.email ?? "", login: made ? "mobile" : (by.providers ?? [by.provider]).includes("google") ? "google" : "email",
        since: u?.created_at ?? "", bizAddress: [biz.address, biz.city].map((x) => (x ?? "").trim()).filter(Boolean).join(", "),
      });
      void api<FactsResponse>("/api/card/facts").then((r) => { const f = r.ok ? r.data.facts : null; setNums({ whatsapp: f?.whatsapp ?? "", phone2: f?.phone2 ?? "" }); }).catch(() => undefined);
      // Both together, so a paid website is never called "Free" while its half is still on the way.
      void Promise.all([api<PlanRes>("/api/poster/plan").catch(() => null), readSitePackage().catch(() => null)]).then(([r, s]) => { setPkg(s); if (r?.ok) setPlan(r.data); });
      const a = await loadAccount();
      // Signed up with Google or confirmed by email: the username chosen at sign-up is claimed on the first visit.
      if (a && !a.username && typeof md.wanted_username === "string" && usernameOk(md.wanted_username)) {
        let ref = typeof md.introduced_by === "string" ? md.introduced_by : "";
        let leg = typeof md.introduced_leg === "string" ? md.introduced_leg : "";
        try { ref = ref || localStorage.getItem(INTRODUCER_KEY) || ""; leg = leg || localStorage.getItem(INTRODUCER_LEG_KEY) || ""; } catch { /* ignore */ }
        const h = await authHeaders();
        const r = await fetch("/api/account", { method: "POST", headers: h, body: JSON.stringify({ username: md.wanted_username, by: ref || undefined, leg: leg === "L" || leg === "R" ? leg : undefined }) }).catch(() => null);
        if (r?.ok) { try { localStorage.removeItem(INTRODUCER_KEY); localStorage.removeItem(INTRODUCER_LEG_KEY); } catch { /* ignore */ } await loadAccount(); }
      }
    })();
  }, [router, loadAccount]);

  // KYC belongs to the partner side; a consumer or a waiting account is never asked for it.
  const partner = kind === "partner" && !!me;
  useEffect(() => {
    if (!partner) return;
    let live = true;
    void api<KycFacts>("/api/business/kyc", { method: "POST", json: {} }).then((r) => { if (live) setKyc(r.ok ? r.data : "err"); }).catch(() => { if (live) setKyc("err"); });
    return () => { live = false; };
  }, [partner]);

  async function logout() {
    // One logout: this phone's notifications, the app session and the Business section's (partner panel) session on this browser.
    await logOutHere();
    // replace: after logging out, Back must not return into the signed-in Me screen.
    router.replace("/login");
  }

  /* ---- the plan, in one line ---- */
  const tier = plan?.tier && plan.state !== "none" && plan.state !== "expired" ? SAAS_PLANS[plan.tier] : null;
  // The V-Card's year on the free plan (a plan includes the card, so nothing to say then).
  const cy = !tier && !plan?.given ? plan?.card ?? null : null;
  const cardLine = !cy || cy.state === "included" ? null
    : cy.state === "paused" ? { cls: "text-danger font-semibold", text: T("V-Card is paused. Tap to renew.", "V-Card रुका हुआ है। Renew करने के लिए दबाएँ।") }
    : cy.state === "grace" ? { cls: "text-amber font-semibold", text: T(`V-Card year is over. Renew by ${day(cy.pause_on)}.`, `V-Card का साल पूरा हो गया। ${day(cy.pause_on)} तक renew करें।`) }
    : cy.until ? { cls: "", text: T(`V-Card ${cy.renewed ? "active" : "free"} till ${dayY(cy.until)}`, `V-Card ${dayY(cy.until)} तक ${cy.renewed ? "चालू" : "free"}`) }
    : null;
  // One set of plan names (26 Dec 2026): the website package and the Growth Plan, whichever runs; a plan Shubhora gave is the Growth Plan.
  const growth = tier ? { name: tier.label, until: plan?.expires_at ?? null, renew: true } : plan?.given ? { name: plan.given.plan === "team" ? "Team plan" : "Growth Plan", until: plan.given.expires_at, renew: false } : null;
  const till = (s: string) => T(`till ${day(s)}`, `${day(s)} तक`);
  const planName = [pkg?.label, growth?.name].filter(Boolean).join(" + ");
  const planLine = !plan ? "" : !pkg && !growth ? T("See the plans and prices", "Plans और दाम देखें")
    : pkg && growth?.until && day(pkg.until) !== day(growth.until) ? `Website ${till(pkg.until)} · Growth ${till(growth.until)}`
    : growth?.until ? T(`Active till ${day(growth.until)}${growth.renew ? ", then renew" : ""}`, `${day(growth.until)} तक चालू${growth.renew ? ", फिर renew करें" : ""}`)
    : pkg ? T(`Active till ${day(pkg.until)}`, `${day(pkg.until)} तक चालू`) : T("Active", "चालू");

  /* ---- my details ---- */
  const mobile = mobileText(me?.mobile ?? "");
  const wa = nums ? mobileText(nums.whatsapp) || mobile : null;
  const k = kyc && kyc !== "err" ? kyc : null;
  const kv = k ? kycView(k) : null;
  const kycAddress = k?.values?.address?.trim() ?? "";
  const address = kycAddress || me?.bizAddress || "";
  const wait = T("Loading…", "आ रहा है…");
  const loginLine = !me ? "" : me.login === "google" ? T("You log in with Google", "आप Google से login करते हैं")
    : T(`Login: ${me.login === "mobile" ? mobile : me.email}${acct?.username ? ` or @${acct.username}` : ""}`, `Login: ${me.login === "mobile" ? mobile : me.email}${acct?.username ? ` या @${acct.username}` : ""}`);

  return (
    <div className="space-y-4 pb-2">
      <h1 className="text-lg font-bold">{T("My profile", "मेरी profile")}</h1>
      {saved && (saved === "np"
        ? <p role="status" className="rounded-xl bg-amber/10 px-3 py-2 text-xs font-semibold text-amber">{T("Your partner ID could not be changed. Please message support on WhatsApp. Your V-Card, posters and login have the new details.", "आपकी partner ID नहीं बदल पाई। कृपया WhatsApp पर support को message करें। V-Card, poster और login में नई जानकारी आ गई है।")}</p>
        : <p role="status" className="rounded-xl bg-good/10 px-3 py-2 text-xs font-semibold text-good">✅ {saved === "all" ? T("Saved. Your V-Card, posters, login and partner ID now show the new details.", "Save हो गया। V-Card, poster, login और partner ID में नई जानकारी आ गई।") : T("Saved.", "Save हो गया।")}</p>)}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">

        {/* 1. Who I am, and how to reach me. One place to change it: Save there updates the card, posters, login and partner ID. */}
        <section aria-label={T("My details", "मेरी जानकारी")} className="min-w-0 overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
          <div className="flex items-center gap-4 bg-gradient-to-br from-brand-soft via-brand-soft/40 to-surface px-4 py-5">
            <Link href={YOU} aria-label={T("Change my photo", "मेरी photo बदलें")} className="relative shrink-0">
              {me?.photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={me.photo} alt="" className="h-[72px] w-[72px] rounded-full border-[3px] border-white object-cover shadow-card" />
                : <span className="grid h-[72px] w-[72px] place-items-center rounded-full border-[3px] border-white bg-brand-soft text-2xl font-bold text-brand-ink shadow-card">{initials(me?.name || me?.email)}</span>}
              <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full grad-brand text-white shadow-card"><Camera className="h-3.5 w-3.5" /></span>
            </Link>
            <div className="min-w-0 flex-1">
              <p className="break-words text-lg font-bold leading-tight">{me ? me.name || T("Your name", "आपका नाम") : wait}</p>
              {acct?.username ? <p className="mt-0.5 break-words text-sm text-muted">@{acct.username}</p>
                : acct === null && !acctErr ? <p className="mt-1.5 h-3.5 w-32 animate-pulse rounded bg-surface2" aria-label="Loading" /> : null}
              {me?.partnerId && <p className="text-sm text-muted">Partner ID {me.partnerId}</p>}
            </div>
            <Link href={YOU} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-semibold"><Pencil className="h-4 w-4 text-muted" /> {T("Edit", "बदलें")}</Link>
          </div>
          {acct && !acct.username && <div className="border-t border-border p-4"><ClaimUsername onDone={loadAccount} /></div>}
          {acctErr && (
            <div className="flex items-center justify-between gap-2 border-t border-border bg-danger/10 px-4 py-2">
              <p role="alert" className="text-xs font-semibold text-danger">{T("Could not load your account. Check your internet.", "आपका account load नहीं हुआ। Internet देखें।")}</p>
              <button type="button" onClick={() => void loadAccount()} className="min-h-10 shrink-0 rounded-lg border border-border bg-surface px-3 text-xs font-semibold">{T("Try again", "फिर से")}</button>
            </div>
          )}
          <div className="divide-y divide-border border-t border-border">
            <Detail href={YOU} icon={Phone} label={T("Mobile number", "Mobile number")} value={me ? mobile : wait} add={T("Add your mobile", "अपना mobile जोड़ें")} />
            <Detail href={YOU} icon={MessageCircle} label="WhatsApp" value={wa === null ? (me ? T("Open to see", "देखने के लिए खोलें") : wait) : wa} add={T("Add your WhatsApp", "अपना WhatsApp जोड़ें")} />
            {nums?.phone2 && <Detail href={YOU} icon={Phone} label={T("Second number", "दूसरा number")} value={mobileText(nums.phone2)} />}
            <Detail href={YOU} icon={Mail} label="Email" value={me ? me.email : wait} add={T("Add your email", "अपना email जोड़ें")} fixed={!!me && me.login !== "mobile"} />
            {/* The address is part of the KYC (owner, 7 Oct 2026); without one, the business's own. */}
            <Detail href={kycAddress ? "/poster/business/kyc" : WHERE} icon={MapPin} label={kycAddress || !address ? T("Address", "पता") : T("Address (business)", "पता (कारोबार का)")} value={me ? address : wait} add={T("Add your address", "अपना पता जोड़ें")} />
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          {/* 2. KYC and bank: only where there is a partner account to pay. */}
          {partner && !k?.disabled && (
            <LineBox title={T("KYC and bank", "KYC और बैंक")}>
              <Row href="/poster/business/kyc" icon={BadgeCheck} label="KYC" sub={kv ? T(kv.subEn, kv.subHi) : kyc === "err" ? T("Open to see it", "देखने के लिए खोलें") : wait}
                value={kv ? <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${kv.tone === "good" ? "bg-good/10 text-good" : kv.tone === "bad" ? "bg-danger/10 text-danger" : "bg-amber/10 text-amber"}`}>{T(kv.en, kv.hi)}</span> : null} />
              <Row href="/poster/business/kyc" icon={Landmark} label={T("Bank account", "बैंक खाता")} sub={k?.accountLast4 ? `${k.values?.bank_name || "Bank"} ···· ${k.accountLast4}` : k ? T("Your earnings come here", "आपकी कमाई यहीं आएगी") : ""} />
              <Row href="/poster/business/profile" icon={FileText} label={T("Partner papers", "Partner के कागज़")} sub={T("Welcome letter, invoices, TDS", "Welcome letter, invoice, TDS")} />
            </LineBox>
          )}

          {/* 3. The account itself. */}
          <LineBox title={T("My account", "मेरा account")}>
            <Row href="/poster/plan" icon={CreditCard} label={!plan ? T("My plan", "मेरा plan") : planName || "Free plan"} sub={planLine} note={cardLine} />
            <Row href="/poster/account/password" icon={KeyRound} label={T("Change password", "Password बदलें")} sub={loginLine} />
            <Row href="/pc" icon={Monitor} label={T("Shubhora on the computer", "Computer पर Shubhora")} sub={T("Windows / Mac install, keyboard, printer, offline bills", "Windows / Mac install, keyboard, printer, बिना internet बिल")} />
            <div className="flex min-h-14 items-center gap-3 px-4 py-2"><Languages className="h-5 w-5 shrink-0 text-brand" /><span className="flex-1 text-sm font-semibold">{t.uiLang}</span><LangToggle /></div>
            <button type="button" onClick={logout} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-sm font-semibold text-danger"><LogOut className="h-5 w-5 shrink-0" />{t.logout}</button>
          </LineBox>
          <p className="text-center text-xs text-muted">
            {me?.since && <span className="block">{T(`With Shubhora since ${dayY(me.since)}`, `Shubhora के साथ ${dayY(me.since)} से`)}</span>}
            <Link href="/privacy" className="inline-block px-2 py-2.5 underline">{t.privacy}</Link> · <Link href="/poster/account/delete" className="inline-block px-2 py-2.5 underline">{T("Delete my account", "मेरा account delete करें")}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

/** One detail of the person: its name small, the value large; empty = one tap to add it. `fixed`: shown, not changed here (a login email). */
function Detail({ href, icon: Icon, label, value, add = "", fixed = false }: { href: string; icon: LucideIcon; label: string; value: string; add?: string; fixed?: boolean }) {
  const inner = (
    <>
      <Icon className="h-5 w-5 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted">{label}</span>
        <span className={`block break-words text-sm font-semibold ${value ? "" : "text-brand-ink"}`}>{value || add}</span>
      </span>
      {!fixed && <ChevronRight className="h-4 w-4 shrink-0 text-faint" />}
    </>
  );
  const cls = "flex min-h-14 items-center gap-3 px-4 py-2";
  return fixed ? <div className={cls}>{inner}</div> : <Link href={href} className={cls}>{inner}</Link>;
}
/** One line: what it is, one short line under it, and on the right a state when there is one. */
function Row({ href, icon: Icon, label, sub, note, value }: { href: string; icon: LucideIcon; label: string; sub?: string; note?: { cls: string; text: string } | null; value?: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-2">
      <Icon className="h-5 w-5 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        {sub && <span className="block break-words text-xs text-muted">{sub}</span>}
        {note && <span className={`block text-xs ${note.cls || "text-muted"}`}>{note.text}</span>}
      </span>
      {value ? <span className="shrink-0">{value}</span> : null}
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </Link>
  );
}
