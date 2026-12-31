"use client";
// Google Business Profile: connect (platform client, or the user's own OAuth
// client under "Advanced"), pick a location, business summary + 28-day
// insights, auto-post today's poster, custom updates, AI review auto-reply.
import { ConnectConsent } from "@/components/poster/connect-consent";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, Plus, Send, Check, Trash2, MapPin, Star, RefreshCw, ExternalLink, ChevronDown, Phone, Globe, Navigation, Eye } from "lucide-react";
import { api, currentProfileId, type Profile, type Poster } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Guide } from "@/components/poster/guide";
import { ReviewAsk } from "@/components/poster/review-ask";
import { GoogleHealth } from "@/components/poster/google-health";
import { GoogleProfileEdit } from "@/components/poster/google-profile-edit";
import { GoogleHowItWorks } from "@/components/poster/google-how";
import { AutomationList, needsReconnect, type PostRow } from "@/components/poster/automations";
import { Sec, History } from "@/components/poster/channel-parts";
import { GbpOrderBox } from "@/components/poster/gbp-order-box";

type Loc = { name: string; title: string; address: string; phone: string; maps: string };
type Ins = { days?: number; impressions?: number; website?: number; calls?: number; directions?: number; series?: { day: string; impressions: number }[]; replies?: { of: number; answered: number } };
type Status = { configured: boolean; source: string; own_client: boolean; connected: boolean; title: string; status: string; auto_post: boolean; auto_reply: boolean; address: string; phone: string; maps_url: string; rating: number | null; review_count: number; insights: Ins; last_error: string; locations: Loc[]; location_name: string; redirect_uri: string };
const inputCls = "w-full rounded-xl border border-border bg-surface2/50 px-3 py-2 text-sm outline-none focus:border-brand";

export function GooglePanel({ onReviews }: { onReviews?: () => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState("");
  // A message belongs to ONE control (E1): `at` says which one, and it is shown right under it.
  //   top = the result of coming back from Google, connect / connect-own / reconnect = under that button, head = refresh / disconnect /
  //   location, toggles = the two switches, post = the Post / Write row, custom = the Post to Google button of the update form.
  const [note, setNote] = useState<{ at: string; text: string } | null>(null);
  const setMsg = (text: string, at = "top") => setNote(text ? { at, text } : null);
  const T = (en: string, h: string) => (hi ? h : en);
  const here = (at: string) => (note?.at === at ? <p role="alert" className={`rounded-lg px-3 py-2 text-xs font-semibold ${note.text.startsWith("✅") ? "bg-good/10 text-good" : "border border-danger/40 bg-danger/10 text-danger"}`}>{note.text}</p> : null);
  const [adv, setAdv] = useState(false);
  const [own, setOwn] = useState({ client_id: "", client_secret: "" });
  const [custom, setCustom] = useState({ open: false, text: "", image_url: "", cta: "CALL" as "CALL" | "LEARN_MORE" | "BOOK", url: "" });
  const [posted, setPosted] = useState(false);   // a post went up from this screen: the check's "no post" issue is done
  const [posts, setPosts] = useState<PostRow[]>([]);

  const load = useCallback(async () => {
    const [r, h] = await Promise.all([api<Status>("/api/google/status"), api<{ posts?: PostRow[] }>("/api/social/history").catch(() => null)]);
    if (r.ok) setS(r.data);
    if (h?.ok) setPosts(h.data.posts ?? []);
  }, []);
  useEffect(() => {
    load();
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get("google") === "ok") setNote({ at: "top", text: q.get("pick") ? T("✅ Connected — pick your location below.", "✅ जुड़ गया — नीचे अपनी location चुनें।") : T("✅ Google Business connected.", "✅ Google Business जुड़ गया।") });
      if (q.get("google") === "error") setNote({ at: "top", text: T("⚠️ Could not connect: ", "⚠️ जुड़ नहीं पाया: ") + (q.get("reason") ?? "") });
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, hi]);

  async function connect(withOwn = false, at = "connect") {
    setBusy("connect"); setMsg("");
    const r = await api<{ url?: string; error?: string }>("/api/google/connect", { method: "POST", json: { return_to: "/poster/social?tab=google", ...(withOwn ? own : {}) } });
    setBusy("");
    if (!r.ok || !r.data.url) { setMsg(r.data.error ?? T("Could not connect. Please try again.", "Connect नहीं हुआ। दोबारा try करें।"), at); return; }
    window.location.href = r.data.url;
  }
  async function patch(p: Record<string, unknown>, at = "head") {
    setBusy("patch"); setMsg("");
    const r = await api<{ error?: string }>("/api/google/status", { method: "PATCH", json: p });
    if (!r.ok) setMsg(r.data?.error ?? T("Could not save that. Please try again.", "सेव नहीं हुआ। दोबारा try करें।"), at);
    await load(); setBusy("");
  }
  async function disconnect() {
    if (!(await confirmSheet({ title: T("Disconnect Google Business?", "Google Business हटाएँ?"), body: T("Posting to Google and seeing reviews here will stop. Your shop on Google stays as it is. You can connect it again any time.", "यहाँ से Google पर post और reviews देखना बंद होगा। Google पर आपकी दुकान वैसी ही रहेगी। आप इसे कभी भी फिर से जोड़ सकते हैं।"), ok: T("Disconnect", "हटाएँ"), danger: true, hi }))) return;
    setMsg("");
    const r = await api<{ error?: string }>("/api/google/status", { method: "DELETE" });
    if (!r.ok) { setMsg(r.data?.error ?? T("Could not disconnect. Please try again.", "Disconnect नहीं हुआ। दोबारा try करें।"), "head"); return; }
    load();
  }
  async function postNow() {
    setBusy("post"); setMsg("");
    const pr = await api<{ profiles: Profile[] }>("/api/poster/profiles");
    if (!pr.ok) { setMsg(T("Failed", "नहीं हुआ"), "post"); setBusy(""); return; }
    const list = pr.data.profiles ?? []; const p = list.find((x) => x.id === currentProfileId()) ?? list.find((x) => x.is_default) ?? list[0];
    if (!p) { setMsg(T("Create a profile first.", "पहले profile बनाएँ।"), "post"); setBusy(""); return; }
    const td = await api<{ poster?: Poster; message?: string }>(`/api/poster/today?profile=${p.id}`);
    if (!td.data.poster) { setMsg(td.data.message ?? T("Today's poster is not ready yet.", "आज का poster अभी तैयार नहीं।"), "post"); setBusy(""); return; }
    const r = await api<{ ok?: boolean; error?: string }>("/api/google/post", { method: "POST", json: { poster_id: td.data.poster.id } });
    setMsg(r.ok ? T("✅ Posted to Google.", "✅ Google पर post हो गया।") : (r.data.error ?? T("Failed", "नहीं हुआ")), "post"); setBusy("");
    if (r.ok) { setPosted(true); void load(); }
  }
  async function postCustom() {
    setBusy("custom"); setMsg("");
    const r = await api<{ ok?: boolean; error?: string }>("/api/google/post", { method: "POST", json: { text: custom.text, image_url: custom.image_url || undefined, cta: custom.cta, url: custom.url || undefined } });
    setMsg(r.ok ? T("✅ Update is live on Google.", "✅ Update Google पर लग गया।") : (r.data.error ?? T("Failed", "नहीं हुआ")), r.ok ? "post" : "custom"); setBusy("");
    if (r.ok) { setCustom({ open: false, text: "", image_url: "", cta: "CALL", url: "" }); setPosted(true); void load(); }
  }

  if (!s) return <div className="py-12 grid place-items-center"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></div>;
  const ins = s.insights ?? {};
  const maxImp = Math.max(1, ...((ins.series ?? []).map((x) => x.impressions)));
  return (
    <div className="space-y-3">
      <Guide hi="Google Business Profile = Google Search और Maps पर आपकी दुकान। जुड़ने के बाद: रोज़ का poster Google update बनकर जाता है, AI आपके Google reviews का जवाब देता है, और views / calls / directions यहीं दिखते हैं।" en="Google Business Profile = your shop on Google Search and Maps. Once connected: the daily poster goes up as a Google update, the AI answers your Google reviews, and views / calls / directions show right here." />
      {here("top")}

      {!s.connected ? (
        <section className="rounded-xl border border-border p-4 space-y-3">
          <div className="text-center space-y-2">
            <span className="mx-auto h-12 w-12 rounded-full bg-white border border-border grid place-items-center text-xl font-black text-[#4285F4]">G</span>
            <p className="text-sm text-muted">{T("Google Business is not connected", "Google Business अभी जुड़ा नहीं है")}</p>
            <ConnectConsent kind="google" />
            <button type="button" onClick={() => connect(false)} disabled={busy === "connect" || !s.configured} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#4285F4] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {busy === "connect" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {T("Connect Google Business", "Google Business जोड़ें")}
            </button>
            {here("connect")}
            <p className="text-[11px] text-faint">{T("Log in with the Google account that owns your Business Profile. One click, no API keys.", "उसी Google account से login करें जिसकी Business Profile है। एक click, कोई key नहीं।")}</p>
            {/* Until Google finishes verifying the app (applied, Nov 2026) its sign-in shows a warning first: say what to tap. */}
            <p className="rounded-lg bg-surface2 px-3 py-2 text-left text-[11px] text-muted">{T("If Google shows “Google hasn't verified this app”, tap Advanced → Go to Shubhora. It is Shubhora's own app; Google's check of it is in progress.", "अगर Google “Google hasn't verified this app” दिखाए, तो Advanced → Go to Shubhora दबाएँ। ये Shubhora का अपना app है; Google की जाँच चल रही है।")}</p>
            {!s.configured && <p className="rounded-lg bg-lead/10 px-3 py-2 text-[11px] text-lead">{"The platform's Google setup is pending (admin adds the Google Cloud client). Until then you can use your own client under Advanced."}</p>}
            <a href="/poster/google/new" className="block rounded-xl border border-brand/40 bg-brand-soft/20 p-3 text-left text-sm"><b className="block">{T("No Google profile yet? Make it here", "Google profile नहीं है? यहीं बना लें")}</b><span className="text-xs text-muted">{T("Free. The form comes filled in from your account.", "Free। Form आपके account से भरा हुआ आता है।")}</span></a>
            <GbpOrderBox hi={hi} />
            <a href="/google-check" target="_blank" rel="noreferrer" className="block text-xs text-brand-ink">{T("See how your shop looks on Google now (free check)", "देखें Google पर आपकी दुकान अभी कैसी दिखती है (free जाँच)")} ↗</a>
          </div>
          <details open={adv} onToggle={(e) => setAdv((e.target as HTMLDetailsElement).open)} className="rounded-lg border border-dashed border-border px-3 py-2 text-xs">
            <summary className="cursor-pointer font-semibold text-muted">{"Advanced: use your own Google Cloud OAuth client"}</summary>
            <div className="mt-2 space-y-2">
              <p className="text-muted">{hi ? "Google Cloud → APIs & Services → Credentials → OAuth client (Web). Redirect URI:" : "Google Cloud → APIs & Services → Credentials → OAuth client (Web). Redirect URI:"} <code className="text-ink">{s.redirect_uri}</code>. {"Enable the Business Profile APIs and get access approval too."}</p>
              <input value={own.client_id} onChange={(e) => setOwn({ ...own, client_id: e.target.value })} placeholder="Client ID (….apps.googleusercontent.com)" className={inputCls + " mono text-xs"} />
              <input value={own.client_secret} onChange={(e) => setOwn({ ...own, client_secret: e.target.value })} placeholder="Client secret" type="password" className={inputCls + " mono text-xs"} />
              <button type="button" disabled={busy === "connect" || !own.client_id || !own.client_secret} onClick={() => connect(true, "connect-own")} className="w-full rounded-xl border border-border py-2 text-xs font-semibold text-ink disabled:opacity-50">{"Connect with my client"}</button>
              {here("connect-own")}
            </div>
          </details>
        </section>
      ) : (
        <>
          <Sec title={T("Connection", "Connection")}>
            <div className="flex items-start gap-2.5">
              <span className="h-10 w-10 shrink-0 rounded-full bg-white border border-border grid place-items-center text-lg font-black text-[#4285F4]">G</span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate flex items-center gap-1.5">{s.title || "Google Business"} {!needsReconnect(s.status) && <Check className="h-4 w-4 text-good" />}</p>
                {s.address && <p className="text-[11px] text-muted flex items-center gap-1"><MapPin className="h-3 w-3" />{s.address}</p>}
                <p className="text-[11px] text-muted flex flex-wrap items-center gap-2">
                  {s.rating !== null && <span className="inline-flex items-center gap-0.5 text-ink font-semibold"><Star className="h-3 w-3 fill-lead text-lead" />{Number(s.rating).toFixed(1)} <span className="font-normal text-muted">({s.review_count} reviews)</span></span>}
                  {s.maps_url && <a href={s.maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-brand-ink">Maps <ExternalLink className="h-3 w-3" /></a>}
                </p>
              </div>
              <button type="button" onClick={() => patch({ refresh: true })} className="p-1 text-muted" aria-label={T("Refresh", "ताज़ा करें")}><RefreshCw className={`h-4 w-4 ${busy === "patch" ? "animate-spin" : ""}`} /></button>
              <button type="button" onClick={disconnect} className="p-1 text-muted" aria-label={T("Disconnect", "हटाएँ")}><Trash2 className="h-4 w-4" /></button>
            </div>
            {s.locations.length > 1 && (
              <label className="flex items-center gap-2 text-xs text-muted"><span>Location</span>
                <span className="relative flex-1"><select value={s.location_name} onChange={(e) => patch({ location_name: e.target.value })} className="w-full appearance-none rounded-lg border border-border bg-surface px-2 py-1.5 pr-7 text-xs text-ink">{s.locations.map((l) => <option key={l.name} value={l.name}>{l.title}{l.address ? ` — ${l.address}` : ""}</option>)}</select><ChevronDown className="pointer-events-none absolute right-2 top-2 h-3.5 w-3.5" /></span>
              </label>
            )}
            {here("head")}
            {needsReconnect(s.status) && <button type="button" onClick={() => connect(false, "reconnect")} className="w-full rounded-xl border border-danger/50 bg-danger/10 px-3 py-2.5 text-sm font-semibold text-danger">{T("Login expired — reconnect", "Login ख़त्म — दोबारा जोड़ें")}</button>}
            {here("reconnect")}
            {s.last_error && <p className="rounded-lg bg-danger/10 px-2 py-1 text-[11px] text-danger">{s.last_error}</p>}
          </Sec>

          {/* insights */}
          <section className="rounded-xl border border-border p-3">
            <div className="mb-2 flex items-center justify-between text-xs"><span className="font-semibold text-ink">{T("Last 28 days on Google", "पिछले 28 दिन Google पर")}</span>{ins.impressions === undefined && <span className="text-faint">{T("not available yet", "अभी उपलब्ध नहीं")}</span>}</div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[{ l: "Views", v: ins.impressions, I: Eye }, { l: "Website", v: ins.website, I: Globe }, { l: "Calls", v: ins.calls, I: Phone }, { l: "Directions", v: ins.directions, I: Navigation }].map((k) => (
                <div key={k.l} className="rounded-lg bg-surface2/60 py-2"><k.I className="mx-auto h-3.5 w-3.5 text-muted" /><div className="text-base font-bold text-ink">{k.v ?? "—"}</div><div className="text-[10px] text-muted">{k.l}</div></div>
              ))}
            </div>
            {(ins.series?.length ?? 0) > 0 && <div className="mt-2 flex h-10 items-end gap-px">{ins.series!.map((d) => <div key={d.day} title={`${d.day}: ${d.impressions}`} className="flex-1 rounded-t-sm bg-[#4285F4]/60" style={{ height: `${(d.impressions / maxImp) * 100}%` }} />)}</div>}
          </section>

          {/* reviews answered: counted from the newest reviews Google gives us */}
          {ins.replies && ins.replies.of > 0 && (() => { const left = ins.replies.of - ins.replies.answered; return (
            <section className="rounded-xl border border-border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-ink">{T("Reviews answered", "Reviews के जवाब")}</div>
                  <div className="text-base font-bold text-ink">{ins.replies.answered} / {ins.replies.of}{ins.replies.of >= 50 && <span className="ml-1 text-[11px] font-normal text-muted">{T("(of the newest 50)", "(नए 50 में से)")}</span>}</div>
                  <div className="text-[11px] text-muted">{left > 0 ? T(`${left} ${left === 1 ? "review has" : "reviews have"} no answer yet. Answering builds trust on Google.`, `${left} review बिना जवाब के हैं। जवाब देने से Google पर भरोसा बढ़ता है।`) : T("Every review is answered.", "सब reviews का जवाब दिया हुआ है।")}</div>
                </div>
                {left > 0 && <button type="button" onClick={onReviews} className="shrink-0 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white">{T("Answer now", "जवाब दें")}</button>}
              </div>
            </section>
          ); })()}

          <Sec title={T("Automatic", "अपने-आप")} right={<a href="/poster/automations" className="text-[11px] font-semibold text-brand-ink">{T("All automations →", "सारे automations →")}</a>}>
            <AutomationList hi={hi} only={["google_post", "google_reply", "review_ask"]} onChanged={() => void load()} />
          </Sec>

          <History posts={posts} provider="google" hi={hi} title={T("Recent posts", "हाल के posts")} empty={T("No posts yet.", "अभी कोई post नहीं।")} />

          <Sec title={T("Tools", "Tools")}>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={postNow} disabled={busy === "post" || s.status !== "ok"} className="inline-flex items-center justify-center gap-2 rounded-xl grad-brand px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy === "post" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {T("Post today's poster", "आज का poster डालें")}</button>
              <button type="button" onClick={() => setCustom({ ...custom, open: !custom.open })} disabled={s.status !== "ok"} className="rounded-xl border border-border px-3 py-2.5 text-sm font-semibold text-ink disabled:opacity-60">{T("Write an update", "अपना update लिखें")}</button>
            </div>
            {s.status !== "ok" && <p className="text-[11px] text-muted">{T("Posting is paused until Google is reconnected — tap Reconnect above.", "Google फिर से जोड़ने तक posting बंद है — ऊपर दोबारा जोड़ें दबाएँ।")}</p>}
            {here("post")}
            {custom.open && (
              <div className="space-y-2 rounded-lg border border-dashed border-border p-2.5">
                <textarea value={custom.text} onChange={(e) => setCustom({ ...custom, text: e.target.value })} rows={3} placeholder={T("Offer, new product, holiday notice…", "Offer, नया product, छुट्टी की सूचना…")} className={inputCls} />
                <input value={custom.image_url} onChange={(e) => setCustom({ ...custom, image_url: e.target.value })} placeholder={T("Image URL (https, optional)", "Photo का link (https, ज़रूरी नहीं)")} className={inputCls} />
                <div className="flex gap-2"><select value={custom.cta} onChange={(e) => setCustom({ ...custom, cta: e.target.value as typeof custom.cta })} className="rounded-xl border border-border bg-surface px-2 text-xs"><option value="CALL">{T("Call button", "Call button")}</option><option value="LEARN_MORE">{T("Learn more (link)", "और जानें (link)")}</option><option value="BOOK">{T("Book (link)", "Book (link)")}</option></select>{custom.cta !== "CALL" && <input value={custom.url} onChange={(e) => setCustom({ ...custom, url: e.target.value })} placeholder="https://…" className={inputCls} />}</div>
                <button type="button" disabled={busy === "custom" || !custom.text.trim()} onClick={postCustom} className="w-full rounded-xl grad-brand py-2 text-sm font-semibold text-white disabled:opacity-60">{busy === "custom" ? "…" : T("Post to Google", "Google पर डालें")}</button>
                {here("custom")}
              </div>
            )}
            <button type="button" onClick={onReviews} className="block w-full text-left text-sm text-brand-ink">{T("See & answer Google reviews →", "Google reviews देखें और जवाब दें →")}</button>
            {s.own_client && <button type="button" onClick={async () => { if (await confirmSheet({ title: "Forget your own OAuth client?", body: "The platform client will be used.", ok: "Forget", hi: false })) patch({ forget_client: true }, "forget"); }} className="text-[11px] text-faint">{"Forget my own OAuth client"}</button>}
            {here("forget")}
          </Sec>

          <ReviewAsk hi={hi} />
          {s.status === "ok" && <GoogleProfileEdit hi={hi} />}
          {s.status === "ok" && <GoogleHealth hi={hi} autoPost={s.auto_post} posted={posted} />}
          <GoogleHowItWorks hi={hi} autoPost={s.auto_post} autoReply={s.auto_reply} />
        </>
      )}
    </div>
  );
}
