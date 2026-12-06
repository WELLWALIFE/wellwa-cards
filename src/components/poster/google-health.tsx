"use client";
// Social → Google: the weekly Google + website check (lib/google-health.ts). Score and its change since last week, where the business
// comes among nearby ones, whether the website opens and how fast it is, and every fix — runs every Monday, or now on a tap.
import { useEffect, useState } from "react";
import { LoaderCircle, RefreshCw, TrendingUp, TrendingDown, Globe, MapPin, AlertTriangle, CheckCircle2 } from "lucide-react";
import { api } from "@/lib/poster-client";

type Issue = { title: string; hi: string; why: string };
type Health = {
  at: string; score: number; place: string; mapsUrl: string;
  rank: { rank: number | null; total: number; trade: string } | null;
  profile: { label: string; ok: boolean }[];
  website: { url: string; opens: boolean | null; speed: number | null; seo: number | null; https: boolean | null } | null;
  replies: { of: number; answered: number } | null; lastPostDays: number | null; issues: Issue[];
};
type Data = { health: Health | null; hist: { d: string; s: number }[]; error?: string };

/** Where in the app each fix is done, and whether the app does it by itself (owner, 6 Dec 2026: "user ko bhi pata lag jaye kya
 *  karna hai"). Read from the issue's title, so a check stored last Monday gets it too. */
function howTo(title: string, autoPost: boolean, hi: boolean): { by: "app" | "you" | "both"; text: string } | null {
  const T = (en: string, h: string) => (hi ? h : en);
  if (/^No Google post/i.test(title)) return autoPost
    ? { by: "app", text: T("Auto-post is on: today's poster goes up by itself at 4 AM.", "Auto-post चालू है: आज का poster सुबह 4 बजे अपने-आप जाएगा।") }
    : { by: "you", text: T("Turn on the daily Google update under Automatic, once.", "'अपने-आप' में Google पर रोज़ update एक बार चालू करें।") };
  if (/not answered/i.test(title)) return { by: "app", text: T("With AI auto-reply on, the app answers by itself every 30 min.", "AI auto-reply चालू हो तो app हर 30 मिनट में अपने-आप जवाब देता है।") };
  if (/service options/i.test(title)) return { by: "you", text: T("Edit Google profile above → Service options → Save to Google.", "ऊपर Edit Google profile → Service options → Save to Google।") };
  if (/categor|description|hours/i.test(title)) return { by: "you", text: T("Edit Google profile above → Save to Google.", "ऊपर Edit Google profile → Save to Google।") };
  if (/photos/i.test(title)) return { by: "you", text: T("Edit Google profile above → Photos on Google.", "ऊपर Edit Google profile → Photos on Google।") };
  if (/review|rating/i.test(title)) return { by: "you", text: T("Send your review link (Ask a customer for a review, above) to every happy customer. After a sale the app also asks by itself when 'Ask for a Google review after a sale' is on.", "अपना review link (ऊपर 'Ask a customer for a review') हर खुश ग्राहक को भेजें। 'बिक्री के बाद Google review माँगें' चालू हो तो बिक्री के बाद app भी अपने-आप पूछता है।") };
  if (/website|seo|slow/i.test(title)) return { by: "you", text: T("Put your Shubhora website link on the profile (Edit Google profile → Website).", "Profile में अपनी Shubhora website का link डालें (Edit Google profile → Website)।") };
  if (/^#\d|not in the/i.test(title)) return { by: "both", text: T("No single button: rank rises over weeks as posts, reviews and the profile above are done.", "एक बटन से नहीं: posts, reviews और ऊपर की profile पूरी होने पर rank हफ्तों में ऊपर आती है।") };
  return null;
}

export function GoogleHealth({ hi, autoPost = false, posted = false }: { hi: boolean; autoPost?: boolean; posted?: boolean }) {
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [all, setAll] = useState(false);
  const T = (en: string, h: string) => (hi ? h : en);
  useEffect(() => { api<Data>("/api/google/health").then((r) => setD(r.ok ? r.data : { health: null, hist: [] })); }, []);
  async function run() {
    setBusy(true); setErr("");
    const r = await api<Data>("/api/google/health", { method: "POST" });
    setBusy(false);
    if (!r.ok) { setErr(r.data?.error ?? T("Could not finish the check.", "जाँच पूरी नहीं हुई।")); return; }
    setD(r.data);
  }
  if (!d) return null;
  const h = d.health;
  const prev = d.hist.length > 1 ? d.hist[d.hist.length - 2].s : null;
  const delta = h && prev !== null ? h.score - prev : 0;
  const when = h ? new Date(h.at).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" }) : "";
  const tone = !h ? "" : h.score >= 80 ? "text-good" : h.score >= 60 ? "text-[#b7791f]" : "text-danger";
  // A post made from this screen since the check: the "no post" issue is done.
  const issues = h ? h.issues.filter((x) => !(posted && /^No Google post/i.test(x.title))) : [];
  const shown = all ? issues : issues.slice(0, 4);
  const tag = { app: T("App does it", "App करेगा"), you: T("You do it", "आपको करना है"), both: T("Over time", "समय के साथ") };

  return (
    <section className="rounded-xl border border-border p-3 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-ink">{T("Google & website check", "Google और website की जाँच")}</div>
          <div className="text-[11px] text-muted">{h ? T(`Every Monday · last ${when}`, `हर सोमवार · पिछली ${when}`) : T("Runs every Monday by itself. Nothing is changed — it only lists what to fix.", "हर सोमवार अपने-आप चलती है। कुछ बदलती नहीं — सिर्फ बताती है कि क्या ठीक करना है।")}</div>
        </div>
        <button type="button" onClick={run} disabled={busy} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-ink disabled:opacity-60">
          {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}{busy ? T("Checking… (up to a minute)", "जाँच हो रही है… (1 मिनट तक)") : T("Check now", "अभी जाँचें")}
        </button>
      </div>
      {err && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-semibold text-danger">{err}</p>}
      {h && (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-surface2/60 py-2">
              <div className={`text-xl font-bold ${tone}`}>{h.score}<span className="text-xs font-normal text-muted">/100</span></div>
              <div className="flex items-center justify-center gap-0.5 text-[10px] text-muted">{delta > 0 ? <><TrendingUp className="h-3 w-3 text-good" />+{delta}</> : delta < 0 ? <><TrendingDown className="h-3 w-3 text-danger" />{delta}</> : T("Score", "Score")}</div>
            </div>
            <div className="rounded-lg bg-surface2/60 py-2">
              <div className="text-xl font-bold text-ink">{h.rank ? (h.rank.rank ? `#${h.rank.rank}` : `${h.rank.total}+`) : "—"}</div>
              <div className="flex items-center justify-center gap-0.5 text-[10px] text-muted"><MapPin className="h-3 w-3" />{h.rank ? (h.rank.rank ? T(`of ${h.rank.total} nearby`, `${h.rank.total} में से`) : T("not in top list", "ऊपर की list में नहीं")) : T("Nearby rank", "आस-पास rank")}</div>
            </div>
            <div className="rounded-lg bg-surface2/60 py-2">
              <div className={`text-xl font-bold ${h.website?.opens === false ? "text-danger" : "text-ink"}`}>{!h.website ? "—" : h.website.opens === false ? "✕" : h.website.speed ?? "…"}</div>
              <div className="flex items-center justify-center gap-0.5 text-[10px] text-muted"><Globe className="h-3 w-3" />{!h.website ? T("No website", "Website नहीं") : h.website.opens === false ? T("Not opening", "नहीं खुल रही") : T("Site speed", "Site speed")}</div>
            </div>
          </div>
          {h.rank && <p className="text-[11px] text-muted">{T(`Nearby rank: Google's own list for “${h.rank.trade}” around you, from one search — an estimate.`, `आस-पास rank: आपके आस-पास “${h.rank.trade}” की Google list, एक search से — अंदाज़ा।`)}</p>}
          {issues.length === 0 ? (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-good"><CheckCircle2 className="h-4 w-4" />{T("Nothing to fix this week.", "इस हफ्ते कुछ ठीक करने को नहीं।")}</p>
          ) : (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-ink">{T(`${issues.length} thing${issues.length > 1 ? "s" : ""} to fix`, `${issues.length} चीज़ें ठीक करनी हैं`)}</div>
              {shown.map((x) => { const how = howTo(x.title, autoPost, hi); return (
                <div key={x.title} className="flex gap-2 rounded-lg bg-surface2/60 px-3 py-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b7791f]" />
                  <div>
                    <div className="text-sm font-medium text-ink">{hi ? x.hi : x.title}</div>
                    <div className="text-[11px] text-muted">{x.why}</div>
                    {how && <div className="mt-1 text-[11px] text-ink"><span className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${how.by === "app" ? "bg-good/10 text-good" : how.by === "you" ? "bg-brand-soft text-brand-ink" : "bg-surface2 text-muted"}`}>{tag[how.by]}</span>{how.text}</div>}
                  </div>
                </div>
              ); })}
              {issues.length > 4 && <button type="button" onClick={() => setAll(!all)} className="text-xs font-semibold text-brand-ink">{all ? T("Show less", "कम दिखाएँ") : T(`Show all ${issues.length}`, `सभी ${issues.length} देखें`)}</button>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
