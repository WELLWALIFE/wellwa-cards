"use client";
// Make a Google Business Profile from here (owner, 27 Dec 2026: "गूगल प्रोफाइल बनाना नहीं आता तो AI बना दे"). Three steps: log in to
// Google, look at the form that is already filled in, and Google's own check (a code here, or a video on Google's page).
// The AI Manager opens this page; it also stands on the Google screen. API: /api/google/new.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ExternalLink, LoaderCircle, MapPin } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { STATES, WAY_NAMES, type MakeForm, type VerifyWay } from "@/lib/gbp-make";

type Loc = { name: string; title: string; address: string };
type Data = { ready: boolean; configured: boolean; from: "work" | "linked" | "none"; linked: string; made: { name: string; title: string; code?: string } | null; existing: Loc[]; form: MakeForm; error?: string };
type Same = { title: string; address: string; claim: string };
type Verify = { done: boolean; waiting: boolean; ways: VerifyWay[] };
const box = "w-full rounded-xl border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface2 px-4 py-2.5 text-sm font-semibold disabled:opacity-60";
const chip = (on: boolean) => `min-h-10 rounded-full border px-3 py-2 text-xs font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface2 text-ink"}`;
const GOOGLE_PAGE = "https://business.google.com/locations";
const DAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], DAYS_HI = ["सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि"];

export default function NewGoogleProfile() {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [fail, setFail] = useState(false);
  const [f, setF] = useState<MakeForm | null>(null);
  const [more, setMore] = useState(false);            // one more shop beside the linked one
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ at: string; text: string } | null>(null);
  const [same, setSame] = useState<Same[] | null>(null);   // Google has checked the form: look-alikes, [] = none
  const [cats, setCats] = useState<{ name: string; displayName: string }[] | null>(null);
  const [v, setV] = useState<Verify | null>(null);
  const [pin, setPin] = useState("");
  const [asked, setAsked] = useState(false);          // a code was asked for
  const req = useRef("");                             // one number per form: pressing Make twice makes one profile
  const q = `lang=${hi ? "hi" : "en"}`;

  const load = useCallback(async () => {
    setFail(false);
    const r = await api<Data>(`/api/google/new?${q}`, { fresh: true }).catch(() => null);
    if (!r?.ok) { setFail(true); return; }
    setD(r.data); setF((x) => x ?? r.data.form); setAsked((a) => a || !!r.data.made?.code);
    if (r.data.error) setNote({ at: "top", text: r.data.error });
  }, [q]);
  const askState = useCallback(async () => {
    setBusy("state");
    const r = await api<{ state: Verify | null; error?: string }>(`/api/google/new?verify=1&${q}`, { fresh: true }).catch(() => null);
    setBusy("");
    if (r?.ok) setV(r.data.state); else setNote({ at: "verify", text: r?.data?.error ?? T("Could not ask Google. Try again.", "Google से पूछ नहीं पाया। फिर करें।") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  useEffect(() => { void (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/google/new"); return; }
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("google") === "error") setNote({ at: "login", text: T("Google login did not go through. Try again.", "Google login पूरा नहीं हुआ। फिर करें।") });
    void load();
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, load]);
  const madeName = d?.made?.name ?? "";
  useEffect(() => { if (!madeName) return; const t = setTimeout(() => void askState(), 0); return () => clearTimeout(t); }, [madeName, askState]);

  const search = useCallback(async (words: string, whole = words) => {
    const r = await api<{ categories?: { name: string; displayName: string }[] }>(`/api/google/new?cat=${encodeURIComponent(words)}&whole=${encodeURIComponent(whole)}&${q}`).catch(() => null);
    return r?.ok ? r.data.categories ?? [] : [];
  }, [q]);
  // The kind of business the account knows is looked up once, so that the owner only taps the right one.
  const can = !!d && d.from !== "none" && !d.made, first = useRef(false);
  useEffect(() => {
    if (!can || first.current || !f || f.category) return;
    first.current = true;
    void (async () => { const w = f.categoryName.trim(); for (const t of [w, ...w.split(/[^A-Za-z]+/).filter((x) => x.length > 3)].filter((x) => x.length > 1).slice(0, 4)) { const c = await search(t, w); if (c.length) { setCats(c); return; } } })();
  }, [can, f, search]);
  const typed = useRef<ReturnType<typeof setTimeout> | null>(null);
  function typeCat(t: string) {
    set({ categoryName: t, category: "" });
    if (typed.current) clearTimeout(typed.current);
    typed.current = setTimeout(() => void search(t).then(setCats), 400);
  }
  function set(p: Partial<MakeForm>) { setF((x) => (x ? { ...x, ...p } : x)); setSame(null); setNote(null); }

  async function login() {
    setBusy("login"); setNote(null);
    const r = await api<{ url?: string; error?: string }>("/api/google/connect", { method: "POST", json: { for: "new", return_to: "/poster/google/new" } }).catch(() => null);
    if (r?.ok && r.data.url) { window.location.href = r.data.url; return; }
    setBusy(""); setNote({ at: "login", text: r?.data?.error ?? T("Could not open Google. Try again.", "Google नहीं खुला। फिर करें।") });
  }
  async function post<R>(what: string, json: Record<string, unknown>, at: string): Promise<R | null> {
    setBusy(what); setNote(null);
    const r = await api<R & { error?: string; field?: string }>("/api/google/new", { method: "POST", json: { ...json, lang: hi ? "hi" : "en" } }).catch(() => null);
    setBusy("");
    if (r?.ok) return r.data;
    const field = r?.data?.field ?? "";
    setNote({ at: field || at, text: r?.data?.error ?? T("That did not work. Check your internet and try again.", "नहीं हुआ। Internet देखकर फिर करें।") });
    if (field) document.getElementById(`g-${field}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    return null;
  }
  const check = async () => { const r = await post<{ same: Same[] }>("check", { do: "check", form: f }, "make"); if (r) setSame(r.same ?? []); };
  const make = async () => { req.current ||= crypto.randomUUID(); const r = await post<{ made: Data["made"] }>("make", { do: "make", form: f, request_id: req.current }, "make"); if (r?.made) { setD((x) => (x ? { ...x, made: r.made } : x)); window.scrollTo({ top: 0 }); } };
  const linkThis = async (name: string) => { if (await post("use", { do: "use", name }, "existing")) router.replace("/poster/social?tab=google"); };
  const send = async (w: VerifyWay) => { const r = await post<{ done: boolean }>("send", { do: "send", method: w.method, to: w.to }, "verify"); if (r) { if (r.done) void askState(); else setAsked(true); } };
  const code = async () => { const r = await post<{ done: boolean }>("code", { do: "code", pin }, "code"); if (r) { setPin(""); setAsked(false); void askState(); } };

  const say = (at: string) => (note?.at === at ? <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">{note.text}</p> : null);
  const spin = (k: string) => (busy === k ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null);
  const field = (k: keyof MakeForm, label: string, el: ReactNode, hint = "") => (
    <div id={`g-${k}`}><label className="mb-1 block text-xs font-semibold text-muted">{label}</label>{el}{hint && <p className="mt-1 text-[11px] text-faint">{hint}</p>}{say(k)}</div>
  );
  const line = (k: keyof MakeForm) => `${box} ${note?.at === k ? "border-danger" : "border-border"}`;
  const step = !d || d.from === "none" ? 0 : d.made ? 2 : 1;
  const steps = [T("Google login", "Google login"), T("Your details", "जानकारी"), T("Google's check", "Google की जाँच")];

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/social?tab=google")} aria-label={T("Back", "पीछे")} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex-1 text-lg font-bold">{T("Make a Google profile", "Google profile बनाएँ")}</h1>
      </div>
      {!d ? (fail
        ? <div className="space-y-3 py-16 text-center"><p role="alert" className="text-sm text-danger">{T("This did not open. Check your internet and try again.", "यह नहीं खुला। Internet देखकर फिर करें।")}</p><button type="button" onClick={() => void load()} className={ghost}>{T("Try again", "फिर करें")}</button></div>
        : <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>
      ) : <>
        <ol className="flex gap-2">{steps.map((x, i) => <li key={x} aria-current={i === step ? "step" : undefined} className="min-w-0 flex-1"><span className={`block h-1 rounded-full ${i <= step ? "bg-brand" : "bg-border"}`} /><span className={`mt-1.5 flex items-center gap-1 text-[11px] font-semibold ${i === step ? "text-ink" : "text-faint"}`}>{i < step && <Check className="h-3 w-3 shrink-0 text-good" />}<span className="truncate">{x}</span></span></li>)}</ol>
        {say("top")}

        {d.linked && !d.made && !more ? (
          <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <p className="flex items-start gap-2 text-sm"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" /><span>{T("Your profile is linked already: ", "आपकी profile पहले से जुड़ी है: ")}<b>{d.linked}</b></span></p>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={() => router.push("/poster/social?tab=google")} className={ghost}>{T("Open it", "उसे खोलें")}</button><button type="button" onClick={() => setMore(true)} className={ghost}>{T("Make one for another shop", "दूसरी दुकान की बनाएँ")}</button></div>
          </section>
        ) : d.from === "none" ? (
          <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm">{T("With a profile your shop shows on Google and Google Maps, with its phone number, timings and reviews. It is free, and it stays on your own Google account.", "Profile बनते ही आपकी दुकान Google और Google Maps पर दिखेगी: फ़ोन, समय और reviews के साथ। यह free है और आपके अपने Google account पर रहेगी।")}</p>
            <button type="button" onClick={() => void login()} disabled={!!busy || !d.ready || !d.configured} className={btn}>{spin("login")}{T("Log in with Google", "Google से login करें")}</button>
            {(!d.ready || !d.configured) && <p className="text-xs text-muted">{T("This will be ready in a little while.", "यह कुछ देर में चालू होगा।")}</p>}
            {say("login")}
            <p className="text-[11px] text-faint">{T("Use the Gmail that should own the profile. If Google shows “Google hasn't verified this app”, tap Advanced → Go to Shubhora.", "वही Gmail चुनें जिस पर profile रखनी है। Google “hasn't verified this app” दिखाए तो Advanced → Go to Shubhora दबाएँ।")}</p>
          </section>
        ) : d.made ? (
          <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <p className="flex items-start gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-good" /><span><b>{d.made.title}</b> {T("is made and linked here.", "बन गई है और यहाँ जुड़ गई है।")}</span></p>
            {!v ? (busy === "state" ? <LoaderCircle className="h-5 w-5 animate-spin text-muted" /> : <button type="button" onClick={() => void askState()} className={ghost}>{T("Ask Google again", "Google से फिर पूछें")}</button>)
              : v.done ? <><p className="text-sm font-semibold text-good">{T("Google has approved it. Your shop is on Google now.", "Google ने मंज़ूर कर दिया। आपकी दुकान अब Google पर है।")}</p><button type="button" onClick={() => router.push("/poster/social?tab=google")} className={btn}>{T("Open my Google page", "मेरा Google पेज खोलें")}</button></>
              : <>
                <p className="text-sm">{v.waiting && !asked ? T("Google is looking at it. This can take a few days.", "Google देख रहा है। इसमें कुछ दिन लग सकते हैं।") : T("One thing is left: Google wants to be sure that the shop is yours.", "एक काम बाकी है: Google पक्का करना चाहता है कि दुकान आपकी है।")}</p>
                {asked && <div className="space-y-2"><label htmlFor="g-pin" className="block text-xs font-semibold text-muted">{T("Google's code", "Google का code")}</label><div className="flex gap-2"><input id="g-pin" value={pin} onChange={(e) => setPin(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={10} className={`${box} border-border`} /><button type="button" onClick={() => void code()} disabled={!!busy || pin.trim().length < 4} className={ghost}>{spin("code")}{T("Done", "डालें")}</button></div>{say("code")}</div>}
                {v.ways.length > 0 && <div className="flex flex-wrap gap-2">{v.ways.map((w) => <button key={w.method + w.to} type="button" onClick={() => void send(w)} disabled={!!busy} className={ghost}>{spin("send")}{(hi ? WAY_NAMES[w.method]?.hi : WAY_NAMES[w.method]?.en) ?? w.method}{w.to && <span className="font-normal text-muted">{w.to}</span>}</button>)}</div>}
                {!v.waiting && <div className="rounded-xl bg-surface2 p-3 text-sm"><p>{v.ways.length ? T("Or by a short video on Google's own page.", "या Google के अपने पेज पर छोटा video बनाकर।") : T("Google wants a short video: the board outside, the shop inside, and you opening it. It is made on Google's own page.", "Google छोटा video माँग रहा है: बाहर का बोर्ड, अंदर की दुकान, और आप दुकान खोलते हुए। यह Google के अपने पेज पर बनता है।")}</p><a href={GOOGLE_PAGE} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1 font-semibold text-brand-ink">{T("Open Google's page", "Google का पेज खोलें")}<ExternalLink className="h-3.5 w-3.5" /></a></div>}
              </>}
            {say("verify")}
          </section>
        ) : f && <>
          {d.existing.length > 0 && <section className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4"><p className="text-sm font-semibold">{T("This Google login has a profile already:", "इस Google login पर पहले से profile है:")}</p>{d.existing.map((x) => <div key={x.name} className="flex items-center gap-3"><p className="min-w-0 flex-1 text-sm"><b>{x.title}</b>{x.address && <span className="block truncate text-xs text-muted">{x.address}</span>}</p><button type="button" onClick={() => void linkThis(x.name)} disabled={!!busy} className={ghost}>{T("Link this", "यही जोड़ें")}</button></div>)}{say("existing")}</section>}
          <section className="space-y-4 rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm text-muted">{T("Filled in from your account. Look at it once and change what is not right.", "आपके account से भर दिया है। एक बार देखें, जो सही न हो बदल दें।")}</p>
            {field("title", T("Business name", "दुकान का नाम"), <input value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={100} className={line("title")} />, T("Exactly as on the board. Nothing added to it.", "वही जो बोर्ड पर लिखा है, कुछ जोड़ें नहीं।"))}
            {field("category", T("Kind of business", "क्या काम है"), <><input value={f.categoryName} onChange={(e) => typeCat(e.target.value)} maxLength={80} placeholder={T("Type in English: grocery, salon …", "English में लिखें: grocery, salon …")} className={line("category")} />
              {!f.category && cats && <div className="mt-2 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">{cats.length ? cats.map((c) => <button key={c.name} type="button" onClick={() => set({ category: c.name, categoryName: c.displayName })} className={chip(false)}>{c.displayName}</button>) : <p className="text-xs text-muted">{T("Not in Google's list. Try another English word.", "Google की सूची में नहीं है। दूसरा English शब्द लिखें।")}</p>}</div>}
              {f.category && <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-good"><Check className="h-3 w-3" />{T("Picked from Google's list", "Google की सूची से चुना")}</p>}</>)}
            {field("place", T("Where do customers come?", "ग्राहक कहाँ आते हैं?"), <div className="flex flex-wrap gap-2">{([["shop", T("To my shop", "मेरी दुकान पर")], ["visit", T("I go to them", "मैं उनके पास जाता हूँ")], ["both", T("Both", "दोनों")]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={f.place === k} onClick={() => set({ place: k })} className={chip(f.place === k)}>{l}</button>)}</div>, f.place === "visit" ? T("Your address will not be shown on Google.", "आपका पता Google पर नहीं दिखेगा।") : "")}
            {<>
              {f.place !== "visit" && field("address", T("Address", "पता"), <input value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={240} placeholder={T("Shop number, street, near …", "दुकान नंबर, गली, किसके पास")} className={line("address")} />)}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {field("city", f.place === "visit" ? T("City you go to", "किस शहर में जाते हैं") : T("City", "शहर"), <input value={f.city} onChange={(e) => set({ city: e.target.value })} maxLength={80} className={line("city")} />)}
                {f.place !== "visit" && field("pin", "PIN code", <input value={f.pin} onChange={(e) => set({ pin: e.target.value.replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" className={line("pin")} />)}
                <div className="col-span-2 sm:col-span-1">{field("state", T("State", "राज्य"), <select value={f.state} onChange={(e) => set({ state: e.target.value })} className={line("state")}><option value="">{T("Pick", "चुनें")}</option>{STATES.map((x) => <option key={x}>{x}</option>)}</select>)}</div>
              </div>
            </>}
            <div className="grid gap-4 sm:grid-cols-2">
              {field("phone", T("Phone", "फ़ोन"), <input value={f.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" maxLength={16} className={line("phone")} />)}
              {field("website", "Website", <input value={f.website} onChange={(e) => set({ website: e.target.value })} inputMode="url" maxLength={300} className={line("website")} />)}
            </div>
            {field("days", T("Open on", "किस दिन खुला"), <div className="flex flex-wrap gap-1.5">{(hi ? DAYS_HI : DAYS_EN).map((x, i) => <button key={x} type="button" aria-pressed={f.days.includes(i)} onClick={() => set({ days: f.days.includes(i) ? f.days.filter((n) => n !== i) : [...f.days, i].sort((a, b) => a - b) })} className={chip(f.days.includes(i))}>{x}</button>)}</div>)}
            {f.days.length > 0 && field("open", T("Timings", "समय"), <div className="flex items-center gap-2"><input type="time" value={f.open} onChange={(e) => set({ open: e.target.value })} aria-label={T("Opens at", "खुलने का समय")} className={line("open")} /><span className="text-sm text-muted">{T("to", "से")}</span><input type="time" value={f.close} onChange={(e) => set({ close: e.target.value })} aria-label={T("Closes at", "बंद होने का समय")} className={line("open")} /></div>)}
            {field("about", T("About the business", "Business के बारे में"), <textarea value={f.about} onChange={(e) => set({ about: e.target.value })} maxLength={750} rows={4} className={line("about")} />)}
          </section>
          {same && <section className="space-y-2 rounded-2xl border border-border bg-surface p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-good"><Check className="h-4 w-4" />{T("Google finds the details right.", "Google को जानकारी सही लगी।")}</p>
            {same.length > 0 && <><p className="text-sm">{T("These are on Google already. If one is yours, do not make a second one.", "Google पर ये पहले से हैं। इनमें कोई आपकी है तो दूसरी न बनाएँ।")}</p>{same.map((x, i) => <div key={i} className="flex items-center gap-3 border-t border-border pt-2"><p className="min-w-0 flex-1 text-sm"><b>{x.title}</b>{x.address && <span className="block truncate text-xs text-muted">{x.address}</span>}</p>{x.claim && <a href={x.claim} target="_blank" rel="noreferrer" className={ghost}>{T("This is mine", "यह मेरी है")}</a>}</div>)}</>}
          </section>}
          <div className="space-y-2">
            {same ? <button type="button" onClick={() => void make()} disabled={!!busy} className={btn}>{spin("make")}{T("Make the profile", "Profile बनाएँ")}</button> : <button type="button" onClick={() => void check()} disabled={!!busy} className={btn}>{spin("check")}{T("Check with Google", "Google से जाँचें")}</button>}
            <p className="text-center text-[11px] text-faint">{same ? T("It is made on your Google account. After this Google makes its own check.", "यह आपके Google account पर बनेगी। इसके बाद Google अपनी जाँच करेगा।") : T("Nothing is made yet, it is only checked.", "अभी कुछ नहीं बनेगा, सिर्फ़ जाँच होगी।")}</p>
            {say("make")}
          </div>
        </>}
      </>}
    </div>
  );
}
