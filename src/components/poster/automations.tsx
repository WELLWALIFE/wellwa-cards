"use client";
// Everything the app does by itself, in ONE list (owner, 6 Dec 2026: "pura pattern faila hua hai, systematic nahi"). Every on/off
// switch for an automation is this component: the Automations page shows all of them, a channel page (Facebook, Instagram, Status,
// Google) shows its own with `only`. The same switch, read the same way, everywhere — no second copy that can disagree.
// Also: `NeedsAttention` (what is broken right now, for Home, Connections and Automations) and `useChannels` (the state behind both).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, LoaderCircle } from "lucide-react";
import { api, currentProfileId, type Profile } from "@/lib/poster-client";
import { invalidateSocialAccounts } from "@/components/poster/social-connect";

export type Acct = { id: string; provider: "facebook" | "instagram" | "whatsapp"; name: string; username?: string; status: string; is_active: boolean; auto_post: boolean; auto_reply: boolean; plan_on?: boolean };
export type PostRow = { id: string; provider: string; status: string; error: string | null; created_at: string };
type Google = { connected: boolean; status: string; title: string; auto_post: boolean; auto_reply: boolean; last_error: string };
/** broken: linked, but customers' messages could not be read for a day (bridge `linkBroken`) — the number must be linked again. */
type Wa = { linked: boolean; aiPlan: boolean; ai: boolean; broken?: boolean; /** a number on the official API is on */ api?: boolean; /** the service answered with an error */ down?: boolean } | null;   // null: the WhatsApp service did not answer
type Prefs = { festival_wishes: boolean; review_ask: boolean };
export type Channels = {
  accounts: Acct[]; plan: string; trial: { free: boolean; active: boolean; until: string | null } | null;
  google: Google; wa: Wa; prefs: Prefs | null; posts: PostRow[];
  /** Which answers came back (an unread one is not "not connected"). */
  read: { social: boolean; google: boolean };
};

/** A linked account that is not "ok" cannot post or reply: it needs to be connected again. One rule for every screen. */
export const needsReconnect = (status?: string | null) => !!status && status !== "ok" && status !== "none";
/** WhatsApp AI is on only when the bot's own setting says so (the bridge replies only when `enabled` is true). */
export const waAiOn = (cfg: { enabled?: boolean } | null | undefined) => cfg?.enabled === true;

const active = (c: Channels, p: Acct["provider"]) => c.accounts.find((a) => a.provider === p && a.is_active) ?? (p === "whatsapp" ? c.accounts.find((a) => a.provider === p) : undefined);

/** Loads what every automation and connection needs. `wa` / `prefs` false: skip those calls (Home only needs what can break). */
export function useChannels(opts: { wa?: boolean; prefs?: boolean; skip?: boolean } = {}) {
  const wantWa = opts.wa !== false, wantPrefs = opts.prefs !== false;
  const [c, setC] = useState<Channels | null>(null);
  const [err, setErr] = useState(false);
  const load = useCallback(async (fresh = false) => {
    try {
      const [acc, g, hist, wa, prefs] = await Promise.all([
        api<{ accounts?: Acct[]; plan?: string; status_trial?: Channels["trial"] }>("/api/social/accounts", { fresh }),
        api<Partial<Google>>("/api/google/status", { fresh }),
        api<{ posts?: PostRow[] }>("/api/social/history", { fresh }),
        wantWa ? (async (): Promise<Wa> => {
          const s = await api<{ state?: string; aiActive?: boolean; linkBroken?: boolean; error?: string }>("/api/wa/status", { fresh }).catch(() => null);
          if (!s) return null;
          const linked = s.ok && s.data.state === "connected";
          // Not linked by QR: the number may be on WhatsApp's official API.
          const official = linked ? null : await api<{ account?: { enabled?: boolean } | null }>("/api/wa-cloud/account", { fresh }).catch(() => null);
          const apiOn = !!official?.ok && official.data.account?.enabled === true;
          if (s.status === 402) return { linked: false, aiPlan: false, ai: false, api: apiOn };
          const cfg = linked ? await api<{ enabled?: boolean }>("/api/wa/config", { fresh }).catch(() => null) : null;
          return { linked, aiPlan: s.data.aiActive !== false, ai: linked && !!cfg?.ok && waAiOn(cfg.data), broken: linked && s.data.linkBroken === true, api: apiOn, down: !s.ok || !!s.data.error };
        })() : Promise.resolve(null),
        wantPrefs ? api<{ prefs?: Prefs }>("/api/crm/customers", { fresh }).catch(() => null) : Promise.resolve(null),
      ]);
      setC({
        accounts: acc.data.accounts ?? [], plan: acc.data.plan ?? "free", trial: acc.data.status_trial ?? null,
        google: { connected: !!g.data.connected, status: g.data.status ?? "none", title: g.data.title ?? "", auto_post: !!g.data.auto_post, auto_reply: !!g.data.auto_reply, last_error: g.data.last_error ?? "" },
        wa, prefs: prefs?.ok ? prefs.data.prefs ?? null : null, posts: hist.data.posts ?? [],
        read: { social: acc.ok, google: g.ok },
      });
      setErr(false);
    } catch { setErr(true); }
  }, [wantWa, wantPrefs]);
  const skip = !!opts.skip;
  useEffect(() => { if (!skip) void load(); }, [load, skip]);
  return { c, err, reload: () => load(true) };
}

/* ---------------- the automations ---------------- */

export type AutoKey = "fb_post" | "ig_post" | "status_post" | "google_post" | "wa_ai" | "fb_reply" | "ig_reply" | "google_reply" | "review_ask" | "festival";
type Avail = { ok: true } | { ok: false; why: "connect" | "reconnect" | "plan" | "link"; href: string };
type Def = {
  key: AutoKey; group: "post" | "reply" | "customer";
  label: [string, string]; hint: [string, string];
  /** where the channel lives (the "connect" link and the history) */
  provider?: "facebook" | "instagram" | "whatsapp" | "google";
  read: (c: Channels) => { on: boolean; avail: Avail };
  write: (c: Channels, on: boolean) => Promise<{ ok: boolean; status: number; data: { error?: string } }>;
};


const socialRead = (p: "facebook" | "instagram", field: "auto_post" | "auto_reply", needsPlan: boolean) => (c: Channels) => {
  const a = active(c, p);
  if (!a) return { on: false, avail: { ok: false as const, why: "connect" as const, href: `/poster/social?tab=${p}` } };
  if (needsReconnect(a.status)) return { on: !!a[field], avail: { ok: false as const, why: "reconnect" as const, href: `/poster/social?tab=${p}` } };
  if (needsPlan && c.plan === "free") return { on: !!a[field], avail: { ok: false as const, why: "plan" as const, href: "/poster/plan" } };
  return { on: !!a[field], avail: { ok: true as const } };
};
async function defaultProfile(): Promise<string | undefined> {
  const pr = await api<{ profiles?: Profile[] }>("/api/poster/profiles");
  const list = pr.data.profiles ?? [];
  return (list.find((x) => x.id === currentProfileId()) ?? list.find((x) => x.is_default) ?? list[0])?.id;
}
const googleRead = (field: "auto_post" | "auto_reply") => (c: Channels) => {
  if (!c.google.connected) return { on: false, avail: { ok: false as const, why: "connect" as const, href: "/poster/social?tab=google" } };
  if (needsReconnect(c.google.status)) return { on: c.google[field], avail: { ok: false as const, why: "reconnect" as const, href: "/poster/social?tab=google" } };
  return { on: c.google[field], avail: { ok: true as const } };
};

export const AUTOS: Def[] = [
  { key: "fb_post", group: "post", provider: "facebook", label: ["Facebook Page", "Facebook Page"], hint: ["Today's poster, story and reel go up by themselves.", "आज का poster, story और reel अपने-आप जाते हैं।"],
    read: socialRead("facebook", "auto_post", true),
    write: async (c, on) => api("/api/social/accounts", { method: "PATCH", json: { id: active(c, "facebook")!.id, action: "auto_post", value: on, profile_id: await defaultProfile() } }) },
  { key: "ig_post", group: "post", provider: "instagram", label: ["Instagram", "Instagram"], hint: ["Today's poster, story and reel go up by themselves.", "आज का poster, story और reel अपने-आप जाते हैं।"],
    read: socialRead("instagram", "auto_post", true),
    write: async (c, on) => api("/api/social/accounts", { method: "PATCH", json: { id: active(c, "instagram")!.id, action: "auto_post", value: on, profile_id: await defaultProfile() } }) },
  { key: "status_post", group: "post", provider: "whatsapp", label: ["WhatsApp Status", "WhatsApp Status"], hint: ["A poster and a video with voice on your Status.", "आपके Status पर poster और आवाज़ वाला video।"],
    read: (c) => {
      const on = !!active(c, "whatsapp")?.auto_post;
      if (c.wa && !c.wa.linked) return { on, avail: { ok: false, why: "link", href: "/poster/leads?tab=wa" } };
      if (c.trial?.free && !c.trial.active && c.trial.until) return { on, avail: { ok: false, why: "plan", href: "/poster/plan" } };
      return { on, avail: { ok: true } };
    },
    write: async (_c, on) => api("/api/social/accounts", { method: "PATCH", json: { action: "wa_enable", value: on } }) },
  { key: "google_post", group: "post", provider: "google", label: ["Google Business Profile", "Google Business Profile"], hint: ["Today's poster goes up as a Google update.", "आज का poster Google update बनकर जाता है।"],
    read: googleRead("auto_post"),
    write: async (_c, on) => api("/api/google/status", { method: "PATCH", json: { auto_post: on } }) },

  { key: "wa_ai", group: "reply", provider: "whatsapp", label: ["WhatsApp chats", "WhatsApp chats"], hint: ["The AI answers customers from your number, day and night. Everyone who chats is saved as a customer.", "AI आपके number से customers को दिन-रात जवाब देता है। हर chat करने वाला customer में जुड़ता है।"],
    read: (c) => {
      if (!c.wa) return { on: false, avail: { ok: false, why: "link", href: "/poster/leads?tab=wa" } };
      if (!c.wa.linked) return { on: false, avail: { ok: false, why: "link", href: "/poster/leads?tab=wa" } };
      if (!c.wa.aiPlan) return { on: false, avail: { ok: false, why: "plan", href: "/poster/plan" } };
      return { on: c.wa.ai, avail: { ok: true } };
    },
    write: async (_c, on) => api("/api/wa/config", { method: "POST", json: { enabled: on } }) },
  { key: "fb_reply", group: "reply", provider: "facebook", label: ["Facebook comments", "Facebook comments"], hint: ["The AI answers new comments on your Page (every 30 min).", "AI आपके Page के नए comments का जवाब देता है (हर 30 मिनट)।"],
    read: socialRead("facebook", "auto_reply", false),
    write: async (c, on) => api("/api/social/accounts", { method: "PATCH", json: { id: active(c, "facebook")!.id, action: "auto_reply", value: on } }) },
  { key: "ig_reply", group: "reply", provider: "instagram", label: ["Instagram comments", "Instagram comments"], hint: ["The AI answers new comments on your posts (every 30 min).", "AI आपकी posts के नए comments का जवाब देता है (हर 30 मिनट)।"],
    read: socialRead("instagram", "auto_reply", false),
    write: async (c, on) => api("/api/social/accounts", { method: "PATCH", json: { id: active(c, "instagram")!.id, action: "auto_reply", value: on } }) },
  { key: "google_reply", group: "reply", provider: "google", label: ["Google reviews", "Google reviews"], hint: ["The AI answers new reviews (every 30 min). For 1–3★ it says sorry and invites them to WhatsApp.", "AI नए reviews का जवाब देता है (हर 30 मिनट)। 1–3★ पर माफ़ी माँगकर WhatsApp पर बुलाता है।"],
    read: googleRead("auto_reply"),
    write: async (_c, on) => api("/api/google/status", { method: "PATCH", json: { auto_reply: on } }) },

  { key: "review_ask", group: "customer", label: ["Ask for a Google review after a sale", "बिक्री के बाद Google review माँगें"], hint: ["When a booking is done, a lead is won, a job is delivered or a bill is made: a thank-you with your review link — from your WhatsApp if it is linked, otherwise ready for you to send in one tap.", "Booking पूरी, lead won, job delivered या bill बनते ही: धन्यवाद + review link — WhatsApp जुड़ा हो तो अपने-आप, नहीं तो आपको एक टैप में भेजने के लिए तैयार।"],
    read: (c) => ({ on: !!c.prefs?.review_ask, avail: { ok: true } }),
    write: async (_c, on) => api("/api/crm/customers", { method: "PATCH", json: { review_ask: on } }) },
  { key: "festival", group: "customer", label: ["Festival wishes to customers", "ग्राहकों को त्योहार की शुभकामनाएँ"], hint: ["On a festival morning, a wish in your name goes to your customers from your WhatsApp.", "त्योहार की सुबह आपके WhatsApp से आपके नाम की शुभकामना आपके ग्राहकों को जाती है।"],
    read: (c) => ({ on: !!c.prefs?.festival_wishes, avail: c.wa && !c.wa.linked ? { ok: false, why: "link", href: "/poster/leads?tab=wa" } : { ok: true } }),
    write: async (_c, on) => api("/api/crm/customers", { method: "PATCH", json: { festival_wishes: on } }) },
];

/** The last automatic run of a posting automation, from the post history (ok or failed). */
function lastRun(c: Channels, d: Def): PostRow | null {
  if (d.group !== "post" || !d.provider) return null;
  return c.posts.find((p) => p.provider === d.provider) ?? null;
}
const when = (iso: string, hi: boolean) => new Date(iso).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function Toggle({ on, busy, disabled, onClick, label }: { on: boolean; busy?: boolean; disabled?: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled || busy} onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${on ? "grad-brand" : "bg-surface2 border border-border"}`}>
      <span className={`absolute top-0.5 grid h-5 w-5 place-items-center rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`}>{busy && <LoaderCircle className="h-3 w-3 animate-spin text-muted" />}</span>
    </button>
  );
}

const GROUPS: Record<Def["group"], [string, string, string, string]> = {
  post: ["Daily post, every morning at 4 AM", "रोज़ का post, हर सुबह 4 बजे", "Today's poster goes to each place that is on.", "जो चालू है, वहाँ आज का poster अपने-आप जाता है।"],
  reply: ["AI replies", "AI जवाब", "The AI answers for you. You can still answer by hand in Reviews and Customers.", "AI आपकी तरफ़ से जवाब देता है। Reviews और ग्राहक में आप ख़ुद भी जवाब दे सकते हैं।"],
  customer: ["Messages to your customers", "ग्राहकों को message", "Sent in your name.", "आपके नाम से जाते हैं।"],
};

/** The automation switches. `only`: just these (a channel page); otherwise all of them, grouped (the Automations page). */
export function AutomationList({ hi, only, channels, onChanged, showLast = true }: { hi: boolean; only?: AutoKey[]; channels?: ReturnType<typeof useChannels>; onChanged?: () => void; showLast?: boolean }) {
  const own = useChannels({ skip: !!channels, wa: !only || only.some((k) => k === "wa_ai" || k === "status_post" || k === "festival"), prefs: !only || only.some((k) => k === "review_ask" || k === "festival") });
  const ch = channels ?? own;
  const T = (en: string, h: string) => (hi ? h : en);
  const [busy, setBusy] = useState<AutoKey | "">("");
  const [err, setErr] = useState<{ k: AutoKey; msg: string } | null>(null);
  const [over, setOver] = useState<Partial<Record<AutoKey, boolean>>>({});   // the switch moves at once; the reload confirms it
  const c = ch.c;
  if (!c) return ch.err
    ? <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{T("Could not load — no internet? Pull down to try again.", "Load नहीं हुआ — internet देखकर फिर खोलें।")}</p>
    : <div className="grid place-items-center py-8"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></div>;

  async function flip(d: Def, on: boolean) {
    if (!c) return;
    setBusy(d.key); setErr(null); setOver((o) => ({ ...o, [d.key]: on }));
    try {
      const r = await d.write(c, on);
      if (r.status === 402) { setErr({ k: d.key, msg: T("This comes with a plan — see My plan.", "यह plan के साथ आता है — मेरा plan देखें।") }); setOver((o) => ({ ...o, [d.key]: !on })); return; }
      if (!r.ok) { setErr({ k: d.key, msg: r.data?.error || T("Could not save — try again.", "Save नहीं हुआ — फिर कोशिश करें।") }); setOver((o) => ({ ...o, [d.key]: !on })); return; }
      invalidateSocialAccounts();
      await ch.reload(); setOver((o) => { const n = { ...o }; delete n[d.key]; return n; });
      onChanged?.();
    } catch { setErr({ k: d.key, msg: T("No internet — try again.", "Internet नहीं है — फिर कोशिश करें।") }); setOver((o) => ({ ...o, [d.key]: !on })); }
    finally { setBusy(""); }
  }

  const why = (a: Extract<Avail, { ok: false }>) => ({
    connect: T("Not connected — connect it", "जुड़ा नहीं — जोड़ें"),
    reconnect: T("Login expired — reconnect", "Login ख़त्म — दोबारा जोड़ें"),
    plan: T("Comes with a plan — see plans", "Plan के साथ — plans देखें"),
    link: T("Link WhatsApp first", "पहले WhatsApp जोड़ें"),
  })[a.why];

  const row = (d: Def) => {
    const { on: real, avail } = d.read(c);
    const on = over[d.key] ?? real;
    const last = showLast ? lastRun(c, d) : null;
    const gErr = d.key === "google_post" && c.google.last_error ? c.google.last_error : "";
    return (
      <div key={d.key} className="py-2.5">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-tight">{hi ? d.label[1] : d.label[0]}</p>
            <p className="text-[11px] text-muted">{hi ? d.hint[1] : d.hint[0]}</p>
          </div>
          {avail.ok || avail.why === "plan" || avail.why === "reconnect"
            ? <Toggle on={on} busy={busy === d.key} disabled={!avail.ok && !on} onClick={() => void flip(d, !on)} label={hi ? d.label[1] : d.label[0]} />
            : null}
        </div>
        {!avail.ok && <Link href={avail.href} className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${avail.why === "reconnect" ? "text-danger" : "text-brand-ink"}`}>{avail.why === "reconnect" && <AlertTriangle className="h-3 w-3" />}{why(avail)} <ChevronRight className="h-3 w-3" /></Link>}
        {avail.ok && on && (last || gErr) && (
          <p className={`mt-1 text-[11px] ${gErr || last?.status !== "ok" ? "text-danger" : "text-good"}`}>
            {gErr ? `✕ ${T("Last try failed", "पिछली बार नहीं गया")}: ${gErr}` : last!.status === "ok" ? `✓ ${T("Last posted", "पिछला post")}: ${when(last!.created_at, hi)}` : `✕ ${T("Failed", "नहीं गया")} ${when(last!.created_at, hi)}${last!.error ? ` — ${last!.error.slice(0, 120)}` : ""}`}
          </p>
        )}
        {err?.k === d.key && <p role="alert" className="mt-1 text-xs font-medium text-danger">{err.msg}</p>}
      </div>
    );
  };

  if (only) {
    const defs = only.map((k) => AUTOS.find((d) => d.key === k)!).filter(Boolean);
    return <div className="divide-y divide-border">{defs.map(row)}</div>;
  }
  return (
    <div className="space-y-3">
      {(["post", "reply", "customer"] as const).map((g) => (
        <section key={g} className="rounded-2xl border border-border bg-surface px-3 pt-3 pb-1">
          <h2 className="text-sm font-bold">{hi ? GROUPS[g][1] : GROUPS[g][0]}</h2>
          <p className="text-[11px] text-muted">{hi ? GROUPS[g][3] : GROUPS[g][2]}</p>
          <div className="mt-1 divide-y divide-border">{AUTOS.filter((d) => d.group === g).map(row)}</div>
        </section>
      ))}
    </div>
  );
}

/* ---------------- needs attention ---------------- */

type Issue = { key: string; text: string; href: string; act: string };
/** What is broken right now: an expired login, a failed post today or yesterday, a switch that cannot run. */
export function issuesOf(c: Channels, hi: boolean): Issue[] {
  const T = (en: string, h: string) => (hi ? h : en);
  const out: Issue[] = [];
  const name = { facebook: "Facebook", instagram: "Instagram", whatsapp: "WhatsApp Status", google: "Google" } as const;
  for (const p of ["facebook", "instagram"] as const) {
    const a = active(c, p);
    if (a && needsReconnect(a.status)) out.push({ key: `re-${p}`, text: T(`${name[p]} login has expired — posts and replies have stopped.`, `${name[p]} का login ख़त्म हो गया — post और जवाब रुके हैं।`), href: `/poster/social?tab=${p}`, act: T("Reconnect", "दोबारा जोड़ें") });
  }
  if (c.google.connected && needsReconnect(c.google.status)) out.push({ key: "re-google", text: T("Google login has expired — posts and review replies have stopped.", "Google का login ख़त्म हो गया — post और review जवाब रुके हैं।"), href: "/poster/social?tab=google", act: T("Reconnect", "दोबारा जोड़ें") });
  else if (c.google.connected && c.google.auto_post && c.google.last_error) out.push({ key: "err-google", text: T(`Today's Google update did not go: ${c.google.last_error}`, `आज का Google update नहीं गया: ${c.google.last_error}`), href: "/poster/social?tab=google", act: T("See", "देखें") });
  const recent = Date.now() - 36 * 3600_000;
  for (const p of ["facebook", "instagram", "whatsapp"] as const) {
    const a = active(c, p);
    if (!a?.auto_post || needsReconnect(a.status)) continue;
    const last = c.posts.find((x) => x.provider === p);
    if (last && last.status !== "ok" && new Date(last.created_at).getTime() > recent) out.push({ key: `fail-${p}`, text: T(`The last ${name[p]} post did not go${last.error ? `: ${last.error.slice(0, 90)}` : "."}`, `पिछला ${name[p]} post नहीं गया${last.error ? `: ${last.error.slice(0, 90)}` : "।"}`), href: `/poster/social?tab=${p}`, act: T("See", "देखें") });
  }
  // Linked, but no customer message could be read for a day (9 Dec 2026: a number showed Connected while the AI saw nothing).
  if (c.wa?.broken) out.push({ key: "wa-broken", text: T("WhatsApp is linked, but customers' messages cannot be read — the AI cannot reply. Unlink and link it again.", "WhatsApp जुड़ा दिखता है, पर customers के message पढ़े नहीं जा रहे — AI जवाब नहीं दे पा रहा। Unlink करके दोबारा जोड़ें।"), href: "/poster/leads?tab=wa", act: T("Link again", "दोबारा जोड़ें") });
  const st = active(c, "whatsapp");
  if (st?.auto_post && c.wa && !c.wa.linked) out.push({ key: "wa-unlinked", text: T("Daily Status is on, but WhatsApp is not linked — nothing can go.", "रोज़ का Status चालू है, पर WhatsApp जुड़ा नहीं — कुछ नहीं जाएगा।"), href: "/poster/leads?tab=wa", act: T("Link", "जोड़ें") });
  return out;
}

/** A red card listing what is broken right now. Nothing at all when everything works. */
export function NeedsAttention({ hi, channels, wa = true }: { hi: boolean; channels?: ReturnType<typeof useChannels>; wa?: boolean }) {
  const own = useChannels({ skip: !!channels, wa, prefs: false });
  const c = (channels ?? own).c;
  if (!c) return null;
  const list = issuesOf(c, hi);
  if (!list.length) return null;
  return (
    <section className="rounded-2xl border border-danger/40 bg-danger/5 p-3">
      <p className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-danger"><AlertTriangle className="h-4 w-4" /> {hi ? "ध्यान दें" : "Needs attention"}</p>
      <ul className="space-y-1.5">
        {list.map((i) => (
          <li key={i.key} className="flex items-center gap-2 text-xs">
            <span className="min-w-0 flex-1 text-ink">{i.text}</span>
            <Link href={i.href} className="shrink-0 rounded-full bg-danger px-2.5 py-1 text-[11px] font-bold text-white">{i.act}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}


