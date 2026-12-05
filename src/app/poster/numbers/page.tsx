"use client";
// My numbers (round 6 of docs/website-framework.md — owner: "kahan se visitors aaye (Google / WhatsApp / Instagram / ads), kaun se
// button dabaye, kitni booking"). Phone first: a period switch (Today / 7 days / 30 days), four numbers each with one plain line, the
// visits per day as plain bars, where visitors came from and which buttons they tapped (raw names turned into plain ones by
// src/lib/owner-numbers.ts), and an empty state that says what to do: share the link. Numbers come from /api/poster/numbers (the
// owner's own card only).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, ChevronLeft, LoaderCircle, MessageCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { Guide } from "@/components/poster/guide";
import { SITE_HOST } from "@/lib/site-url";
import { BUTTON_LABEL, SOURCE_LABEL, type ButtonKey, type Numbers, type Period, type SourceKey } from "@/lib/owner-numbers";

type Answer = {
  period: Period; days?: string[];
  card: { id: string; username: string; name: string; allTime: number | null } | null;
  cards: { id: string; username: string; name: string }[];
  numbers?: Numbers; bookings?: number | null; leads?: number | null; sampled?: boolean;
};

const fmt = (n: number) => n.toLocaleString("en-IN");

export default function NumbersPage() {
  const router = useRouter();
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [period, setPeriod] = useState<Period>("7d");
  const [cardId, setCardId] = useState("");
  const [d, setD] = useState<Answer | null>(null);
  const [err, setErr] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let on = true;
    (async () => {
      if (!(await isLoggedIn())) { router.replace("/login?next=/poster/numbers"); return; }
      setD(null); setErr("");
      try {
        const r = await api<Answer & { error?: string }>(`/api/poster/numbers?period=${period}${cardId ? `&card=${encodeURIComponent(cardId)}` : ""}`, { fresh: tick > 0 });
        if (!on) return;
        if (r.ok) setD(r.data);
        else setErr(r.status === 429 ? T("Too many refreshes. Please try in a few minutes.", "बहुत बार खोला। कुछ मिनट बाद फिर देखें।") : T("Could not open your numbers. Please try again.", "Numbers नहीं खुले। फिर से कोशिश करें।"));
      } catch { if (on) setErr(T("No internet right now. Check your connection and try again.", "अभी internet नहीं है। Connection देखकर फिर कोशिश करें।")); }
    })();
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, period, cardId, tick]);

  const n = d?.numbers;
  const link = d?.card ? `${SITE_HOST}/c/${d.card.username}` : "";
  const share = `https://wa.me/?text=${encodeURIComponent(`${T("Have a look at us:", "हमें यहाँ देखें:")} https://${link}`)}`;
  const when = period === "today" ? T("today", "आज") : period === "7d" ? T("in the last 7 days", "पिछले 7 दिन में") : T("in the last 30 days", "पिछले 30 दिन में");

  const tile = (v: number | null | undefined, label: string, line: string) => (
    <div className="rounded-2xl border border-border bg-surface p-3 shadow-card">
      <p className="text-2xl font-extrabold leading-none">{typeof v === "number" ? fmt(v) : "—"}</p>
      <p className="mt-1 text-[15px] font-bold">{label}</p>
      <p className="mt-0.5 text-[15px] leading-snug text-muted">{line}</p>
    </div>
  );

  const bars = <K extends string>(rows: { key: K; n: number }[], label: (k: K) => string, why?: (k: K) => string) => {
    const total = rows.reduce((s, r) => s + r.n, 0) || 1;
    return (
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-2 text-[15px]"><span className="font-semibold">{label(r.key)}</span><span className="font-bold">{fmt(r.n)} <span className="font-normal text-muted">· {Math.round((r.n / total) * 100)}%</span></span></div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-surface2"><div className="h-full rounded-full grad-brand" style={{ width: `${Math.max(3, (r.n / total) * 100)}%` }} /></div>
            {why && <p className="mt-0.5 text-[15px] leading-snug text-muted">{why(r.key)}</p>}
          </li>
        ))}
      </ul>
    );
  };

  const peak = n ? Math.max(1, ...n.perDay.map((x) => x.views)) : 1;
  const dayLabel = (iso: string) => new Date(`${iso}T12:00:00+05:30`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

  return (
    <div className="space-y-4 overflow-x-hidden">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster")} className="grid h-11 w-11 place-items-center text-muted" aria-label={T("Back", "पीछे")}><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex flex-1 items-center gap-1.5 text-lg font-bold"><BarChart3 className="h-5 w-5 text-brand" /> {T("My numbers", "मेरे नंबर")}</h1>
      </div>
      <Guide en="Who opened your website, where they came from, which buttons they tapped, and the bookings and enquiries it brought." hi="आपकी website किसने खोली, कहाँ से आए, कौन से बटन दबाए, और कितनी booking व पूछताछ आई।" />

      <div className="grid grid-cols-3 gap-2" role="group" aria-label={T("Period", "समय")}>
        {([["today", T("Today", "आज")], ["7d", T("7 days", "7 दिन")], ["30d", T("30 days", "30 दिन")]] as [Period, string][]).map(([p, l]) => (
          <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} className={`min-h-11 rounded-full border px-3 text-[15px] ${period === p ? "border-brand bg-brand-soft font-bold text-brand-ink" : "border-border"}`}>{l}</button>
        ))}
      </div>

      {d && d.cards.length > 1 && (
        <label className="block text-[15px]">
          <span className="font-semibold">{T("Which card", "कौन सा card")}</span>
          <select value={d.card?.id ?? ""} onChange={(e) => setCardId(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-[15px]">
            {d.cards.map((c) => <option key={c.id} value={c.id}>{c.name} · /c/{c.username}</option>)}
          </select>
        </label>
      )}

      {!d ? (err
        ? <div className="space-y-3 py-12 text-center"><p className="text-[15px] text-danger">{err}</p><button type="button" onClick={() => setTick((x) => x + 1)} className="min-h-11 rounded-xl grad-brand px-5 text-[15px] font-semibold text-white">{T("Try again", "फिर से कोशिश करें")}</button></div>
        : <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>)
      : !d.card || !n ? (
        <div className="space-y-3 rounded-2xl border border-border p-4 text-center">
          <p className="text-[15px]">{T("You do not have a website yet. Make one, and its numbers will show here.", "अभी आपकी website नहीं है। बनाइए, उसके numbers यहाँ दिखेंगे।")}</p>
          <button type="button" onClick={() => router.push("/poster/site")} className="min-h-11 rounded-xl grad-brand px-5 text-[15px] font-semibold text-white">{T("Make my website", "Website बनाएँ")}</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {tile(n.views, T("Visits", "Visits"), T(`Times a page of your website was opened ${when}.`, `${when} आपकी website के page इतनी बार खुले।`))}
            {tile(n.taps, T("Button taps", "बटन tap"), T("Times someone tapped WhatsApp, Call, Map or another button.", "WhatsApp, Call, Map या दूसरा बटन इतनी बार दबाया।"))}
            {tile(d.bookings, T("Bookings", "Booking"), d.bookings === null || d.bookings === undefined ? T("Bookings are not set up for you yet.", "Booking अभी चालू नहीं है।") : T(`Bookings made ${when} (cancelled left out).`, `${when} बनी booking (cancel वाली छोड़कर)।`))}
            {tile(d.leads, T("New leads", "नई leads"), d.leads === null || d.leads === undefined ? T("Could not read your leads right now.", "Leads अभी नहीं पढ़ पाए।") : T(`New enquiries in your CRM ${when}.`, `${when} CRM में आई नई पूछताछ।`))}
          </div>
          {d.card.allTime !== null && <p className="px-1 text-[15px] text-muted">{T(`Opened ${fmt(d.card.allTime)} times since your website started.`, `Website शुरू होने से अब तक ${fmt(d.card.allTime)} बार खुली।`)}</p>}

          {n.views === 0 ? (
            <div className="space-y-3 rounded-2xl border border-brand/30 bg-brand-soft p-4">
              <p className="text-[15px] font-bold text-brand-ink">{T(`No visits ${when} yet.`, `${when} अभी कोई visit नहीं।`)}</p>
              <p className="text-[15px] leading-snug">{T("Share your link on your WhatsApp status, in your groups and in your Instagram bio — the visits will show here the same day.", "अपना link WhatsApp status, groups और Instagram bio में डालें — visits यहाँ उसी दिन दिखेंगी।")}</p>
              <a href={share} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-[15px] font-semibold text-white"><MessageCircle className="h-4 w-4" /> {T("Share my link on WhatsApp", "WhatsApp पर link भेजें")}</a>
            </div>
          ) : (
            <>
              {n.perDay.length > 1 && (
                <section className="rounded-2xl border border-border bg-surface p-3 shadow-card">
                  <h2 className="text-[15px] font-bold">{T("Visits per day", "हर दिन की visits")}</h2>
                  <p className="text-[15px] text-muted">{T("Each bar is one day; the tallest day had", "हर पट्टी एक दिन है; सबसे ज़्यादा")} {fmt(peak)} {T("visits.", "visits एक दिन में।")}</p>
                  <div className="mt-3 flex h-28 items-end gap-[2px]" role="img" aria-label={n.perDay.map((x) => `${dayLabel(x.day)}: ${x.views}`).join(", ")}>
                    {n.perDay.map((x) => (
                      <div key={x.day} title={`${dayLabel(x.day)}: ${x.views}`} className="flex h-full min-w-0 flex-1 items-end">
                        <div className={`w-full rounded-t ${x.views ? "grad-brand" : "bg-surface2"}`} style={{ height: `${x.views ? Math.max(4, (x.views / peak) * 100) : 3}%` }} />
                      </div>
                    ))}
                  </div>
                  <div className="mt-1 flex justify-between text-[15px] text-muted"><span>{dayLabel(n.perDay[0].day)}</span><span>{T("Today", "आज")}</span></div>
                </section>
              )}
              <section className="rounded-2xl border border-border bg-surface p-3 shadow-card">
                <h2 className="text-[15px] font-bold">{T("Where visitors came from", "Visitors कहाँ से आए")}</h2>
                <p className="mb-2 text-[15px] text-muted">{T("Read from the link they opened. Share links from the app carry their place.", "जो link खोला उससे पता चलता है। App से भेजे link में जगह जुड़ी रहती है।")}</p>
                {bars<SourceKey>(n.sources, (k) => T(SOURCE_LABEL[k].en, SOURCE_LABEL[k].hi), (k) => T(SOURCE_LABEL[k].why.en, SOURCE_LABEL[k].why.hi))}
              </section>
              <section className="rounded-2xl border border-border bg-surface p-3 shadow-card">
                <h2 className="text-[15px] font-bold">{T("Buttons tapped", "कौन से बटन दबाए")}</h2>
                {n.buttons.length ? (
                  <>
                    <p className="mb-2 text-[15px] text-muted">{T("WhatsApp and Call are people ready to talk to you.", "WhatsApp और Call वाले लोग आपसे बात करने को तैयार हैं।")}</p>
                    {bars<ButtonKey>(n.buttons, (k) => T(BUTTON_LABEL[k].en, BUTTON_LABEL[k].hi))}
                  </>
                ) : <p className="text-[15px] text-muted">{T("People looked but did not tap a button yet. A clear offer on the first screen helps — open the editor and add one.", "लोगों ने देखा पर अभी बटन नहीं दबाया। पहली screen पर साफ़ offer मदद करता है — editor खोलकर जोड़ें।")}</p>}
              </section>
              {d.sampled && <p className="px-1 text-[15px] text-muted">{T("A busy period: the totals and days are exact; the split by place and button is from the latest visits.", "बहुत visits: कुल और हर दिन की गिनती सही है; जगह और बटन का बँटवारा हाल की visits से है।")}</p>}
            </>
          )}
        </>
      )}
    </div>
  );
}
