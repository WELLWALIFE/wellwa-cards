"use client";
// AI Manager → Today, the first card: the caring partner (owner, 26 Dec 2026: "ऐसा दोस्त चाहिए था"). The owner's own reminders
// (medicine, food, water, sleep, their own work) ring at their exact minute; a ring that waits stands here as one big card with
// three answers; below it today in time order, the week's record, and "how much shall I speak". It works for one person with no
// staff, without the AI Manager being switched on, and without WhatsApp (the ring then comes as the phone's notification).
// Data: /api/manager/partner (src/lib/partner-server.ts). Before its database step has run the card is the old "My own work" list:
// add, tick, remove, with a reminder by the hour; what cannot work yet is not shown.
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, Loader2, Pause, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { usePush } from "@/components/push-toggle";
import { KINDS, kindOf, sayTime, type DayMark, type SlotState, type TodaySlot } from "@/lib/partner-calc";

type Item = { id: string; title: string; kind: string; repeat: string; on_day: number | null; at_hour: number | null; due_at: string | null; done_at: string | null; times: string[]; days: number[]; until_day: string | null; paused: boolean; next_at: string | null };
type Ring = { id: string; name: string; kind: string; slot: string; hm: string; head_hi: string; head_en: string; body_hi: string; body_en: string };
type State = { ready: boolean; day: string; name: string; named: string; speak: "off" | "less" | "normal" | "more"; morning_hour: number; evening_hour: number; has_phone: boolean; wa?: boolean; items: Item[]; today: TodaySlot[]; ringing: Ring[];
  week: { id: string; title: string; kind: string; marks: { day: string; mark: DayMark }[] }[]; error?: string };
type When = "once" | "daily" | "days" | "monthly";
type Form = { id: string; kind: string; title: string; when: When; at: string; times: string[]; days: number[]; on_day: number; until: string };

const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface2 px-4 py-2.5 text-sm font-semibold disabled:opacity-60";
const chip = (on: boolean) => `min-h-10 rounded-full border px-3 py-2 text-xs font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface2 text-ink"}`;
const icon = "grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface2 disabled:opacity-50";
const DAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], DAYS_HI = ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"];
const pad = (n: number) => String(n).padStart(2, "0");
/** A moment as the phone's own "YYYY-MM-DDTHH:mm" (for the date-and-time field). */
const local = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const EMPTY: Form = { id: "", kind: "", title: "", when: "daily", at: "", times: ["09:00"], days: [], on_day: 1, until: "" };

export function ManagerPartner({ tick = 0 }: { tick?: number }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [s, setS] = useState<State | null>(null);
  const [fail, setFail] = useState(false);          // the card could not load
  const [note, setNote] = useState("");             // a save that did not go through
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [gone, setGone] = useState<Item | null>(null);      // asked: remove this one?
  const [naming, setNaming] = useState<string | null>(null);
  const [nowHm, setNowHm] = useState("");           // India time "HH:MM" of the last load
  const [want, setWant] = useState("");             // ?ring=<id> from the notification
  const push = usePush();

  const load = useCallback(async () => {
    const r = await api<State>("/api/manager/partner", { fresh: true }).catch(() => null);
    if (r?.ok) { setS(r.data); setFail(false); setNowHm(new Date(Date.now() + 5.5 * 3600000).toISOString().slice(11, 16)); } else setFail(true);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, tick]);
  // A ring may start while the screen is open: looked at again every minute, and when the owner comes back to the app.
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible") void load(); };
    const t = setInterval(again, 60_000);
    document.addEventListener("visibilitychange", again);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", again); };
  }, [load]);
  const [act, setAct] = useState("");               // ?do=done|later|skip: a button pressed on the notification itself
  useEffect(() => { const t = setTimeout(() => { const q = new URLSearchParams(window.location.search); setWant(q.get("ring") ?? ""); const d = q.get("do") ?? ""; if (d === "done" || d === "later" || d === "skip") setAct(d); }, 0); return () => clearTimeout(t); }, []);
  // The answer from the notification's button is given once, only for that reminder and only while it is still ringing; the
  // address is cleaned so a reload never answers again.
  const acted = useRef(false);
  useEffect(() => {
    if (!act || acted.current || !s || !want) return;
    acted.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    if (!s.ringing.some((r) => r.id === want)) return;
    const t = setTimeout(() => { void (async () => {
      const r = await api<State>("/api/manager/partner", { method: "POST", json: { action: act, id: want, ...(act === "later" ? {} : { ring: true }) } }).catch(() => null);
      if (r?.ok) setS((old) => ({ ...r.data, wa: old?.wa }));
    })(); }, 0);
    return () => clearTimeout(t);
  }, [act, s, want]);

  async function post(action: string, json: Record<string, unknown>): Promise<boolean> {
    if (busy) return false;
    setBusy(`${action}:${String(json.id ?? "")}:${String(json.hm ?? "")}`); setNote("");
    const r = await api<State>("/api/manager/partner", { method: "POST", json: { action, ...json } }).catch(() => null);
    setBusy("");
    if (!r?.ok) { setNote(r?.data?.error || T("Could not save. Try again.", "Save नहीं हुआ। फिर से करें।")); return false; }
    setS((old) => ({ ...r.data, wa: old?.wa }));
    return true;
  }

  if (fail && !s) return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <p className="text-sm">{T("Your reminders could not be loaded.", "आपकी याद अभी नहीं खुल पाई।")}</p>
      <button type="button" onClick={() => void load()} className={`${ghost} mt-2`}>{T("Try again", "फिर से करें")}</button>
    </section>);
  if (!s) return <section className="rounded-2xl border border-border bg-surface p-4"><div className="h-5 w-40 animate-pulse rounded bg-surface2" /><div className="mt-3 h-12 animate-pulse rounded-xl bg-surface2" /></section>;

  const days = hi ? DAYS_HI : DAYS_EN;
  const kindName = (k: string) => { const d = kindOf(k); return d.key ? T(d.en, d.hi) : ""; };
  const clock = (hm: string) => sayTime(hm, !hi);
  const whenText = (x: Item) => {
    if (!x.repeat) return x.due_at ? new Date(x.due_at).toLocaleString(hi ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : T("No time", "समय नहीं");
    const often = x.repeat === "daily" ? (x.days.length ? x.days.map((d) => days[d]).join(", ") : T("Every day", "रोज़")) : x.repeat === "weekly" ? `${T("Every", "हर")} ${days[x.on_day ?? 1]}` : T(`Every month on the ${x.on_day ?? 1}`, `हर महीने ${x.on_day ?? 1} तारीख़`);
    const times = x.times.length ? x.times : x.at_hour != null ? [`${pad(x.at_hour)}:00`] : [];
    return `${often}${times.length ? ` · ${times.map(clock).join(", ")}` : ` · ${T("morning list only", "सिर्फ़ सुबह की सूची में")}`}${x.until_day ? ` · ${T(`until ${x.until_day}`, `${x.until_day} तक`)}` : ""}`;
  };
  const ring = s.ringing.find((r) => r.id === want) ?? s.ringing[0];
  const STATE: Record<SlotState, { text: string; cls: string }> = {
    done: { text: T("Done", "हो गया"), cls: "bg-green-600/15 text-green-700" }, skip: { text: T("Not today", "आज नहीं"), cls: "bg-surface2 text-muted" }, missed: { text: T("Missed", "रह गया"), cls: "bg-red-500/15 text-red-600" },
    ringing: { text: T("Now", "अभी"), cls: "bg-brand text-white" }, waiting: { text: T("Coming", "बाकी"), cls: "bg-surface2 text-muted" } };
  const MARK: Record<DayMark, { ch: string; cls: string; say: string }> = {
    done: { ch: "✓", cls: "bg-green-600 text-white", say: T("done", "हो गया") }, part: { ch: "½", cls: "bg-amber-500 text-white", say: T("partly", "कुछ हुआ") }, skip: { ch: "–", cls: "bg-surface2 text-muted", say: T("not that day", "उस दिन नहीं") },
    missed: { ch: "✕", cls: "bg-red-500 text-white", say: T("missed", "रह गया") }, none: { ch: "", cls: "border border-border", say: T("nothing yet", "अभी कुछ नहीं") }, off: { ch: "·", cls: "text-muted", say: T("not its day", "उस दिन नहीं था") } };
  const SPEAK: { key: State["speak"]; name: string; line: string }[] = [
    { key: "off", name: T("Off", "बंद"), line: T("Nothing comes to you. Your reminders only show on this screen.", "आपको कुछ नहीं आएगा। याद सिर्फ़ इस screen पर दिखेगी।") },
    { key: "less", name: T("Less", "कम"), line: T("Only the reminders you set yourself, at their time.", "सिर्फ़ वही याद जो आपने खुद लगाई है, उसके समय पर।") },
    { key: "normal", name: T("Normal", "ठीक"), line: T(`Your reminders, one more ask after 15 minutes if you do not answer, and one message at ${clock(`${pad(s.morning_hour)}:00`)} and one at ${clock(`${pad(s.evening_hour)}:00`)}.`, `आपकी याद, जवाब न मिले तो 15 मिनट बाद एक बार और, और ${clock(`${pad(s.morning_hour)}:00`)} व ${clock(`${pad(s.evening_hour)}:00`)} पर एक-एक message।`) },
    { key: "more", name: T("More", "ज़्यादा"), line: T(`Everything in "Normal", and one more message at ${clock("14:00")}.`, `"ठीक" वाला सब, और ${clock("14:00")} पर एक message और।`) }];

  const open = (x?: Item) => setForm(!x ? { ...EMPTY, when: s.ready ? "daily" : "once", times: s.ready ? ["09:00"] : [] } : {
    id: x.id, kind: x.kind, title: x.title, when: !x.repeat ? "once" : x.repeat === "monthly" ? "monthly" : x.repeat === "weekly" || x.days.length ? "days" : "daily", at: x.due_at ? local(Date.parse(x.due_at)) : "",
    times: x.times.length ? x.times : x.at_hour != null ? [`${pad(x.at_hour)}:00`] : [], days: x.repeat === "weekly" ? [x.on_day ?? 1] : x.days, on_day: x.repeat === "monthly" ? x.on_day ?? 1 : 1, until: x.until_day ?? "" });
  const pick = (k: string) => setForm((f) => { if (!f) return f; const d = kindOf(k), was = kindOf(f.kind), plain = !f.title.trim() || f.title === was.hi || f.title === was.en;
    return { ...f, kind: k, title: plain && k !== "other" ? T(d.en, d.hi) : plain ? "" : f.title, times: d.times.length && f.when !== "once" ? d.times : f.times }; });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const f = form; if (!f) return;
    if (f.title.trim().length < 2) { setNote(T("Write what to remind you of.", "लिखें कि क्या याद दिलाना है।")); return; }
    if (f.when === "days" && !f.days.length) { setNote(T("Choose at least one day.", "कम से कम एक दिन चुनें।")); return; }
    if (f.when === "once" && f.at && Date.parse(f.at) < Date.now() - 5 * 60_000) { setNote(T("That time has passed. Choose a later time.", "यह समय निकल चुका है। आगे का समय चुनें।")); return; }
    const times = f.times.filter(Boolean);
    // Before the database step: one weekday is the old "every week on that day".
    const old = !s?.ready && f.when === "days";
    const json = { id: f.id, title: f.title.trim(), kind: f.kind, repeat: f.when === "once" ? "" : f.when === "monthly" ? "monthly" : old ? "weekly" : "daily", due: f.when === "once" && f.at ? new Date(f.at).toISOString() : "",
      times: f.when === "once" ? [] : times, days: f.when === "days" && !old ? f.days : [], on_day: f.when === "monthly" ? f.on_day : old ? f.days[0] : undefined, until: f.when === "once" ? "" : f.until };
    if (await post(f.id ? "edit" : "add", json)) setForm(null);
  }
  const answer = (what: "done" | "later" | "skip", id: string, extra: Record<string, unknown>) => void post(what, { id, ...extra });
  const others = s.items.filter((x) => !x.done_at);
  const noBell = s.speak !== "off" && s.wa === false && (push.state === "off" || push.state === "blocked");

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      {/* Its name, and the pencil to change it */}
      {naming === null ? (
        <div className="flex items-center gap-1">
          <h2 className="min-w-0 flex-1 truncate text-base font-bold">{s.name} · <span className="font-semibold text-muted">{T("your partner", "आपका साथी")}</span></h2>
          <button type="button" onClick={() => setNaming(s.named)} aria-label={T("Change its name", "इसका नाम बदलें")} className={icon}><Pencil className="h-4 w-4" /></button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void post("name", { name: naming }).then((ok) => { if (ok) { setNaming(null); window.dispatchEvent(new CustomEvent("gm-name", { detail: naming.trim() || "AI Manager" })); } }); }} className="grid grid-cols-[1fr_auto_auto] gap-2">
          <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} maxLength={24} aria-label={T("Its name", "इसका नाम")} placeholder={T("Give it a name, e.g. Meera", "इसे एक नाम दें, जैसे: मीरा")} className={box} />
          <button disabled={!!busy} className={btn}>{busy.startsWith("name") ? <Loader2 className="h-4 w-4 animate-spin" /> : T("Save", "Save")}</button>
          <button type="button" onClick={() => setNaming(null)} aria-label={T("Close", "बंद करें")} className={icon}><X className="h-4 w-4" /></button>
        </form>
      )}
      <p className="mt-0.5 text-xs text-muted">{s.ready ? T("Medicine, food, water, sleep, your own work: I remind you at the exact time, and ask if it got done.", "दवा, खाना, पानी, नींद, आपका अपना काम: ठीक समय पर याद दिलाता हूँ, और पूछता हूँ कि हुआ या नहीं।") : T("Your own work and reminders — also if you work alone.", "आपके अपने काम और याद — अकेले काम करते हों तब भी।")}</p>

      {/* A ring that waits for an answer: one big card */}
      {ring && (
        <div className="mt-3 rounded-2xl border-2 border-brand bg-brand/5 p-4">
          <p className="text-lg font-bold leading-snug">{hi ? ring.head_hi : ring.head_en}</p>
          <p className="mt-0.5 text-sm text-muted">{hi ? ring.body_hi : ring.body_en}</p>
          <div className="mt-3 grid gap-2">
            <button type="button" disabled={!!busy} onClick={() => answer("done", ring.id, { ring: true })} className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-green-600 px-4 text-base font-bold text-white disabled:opacity-60">{busy.startsWith(`done:${ring.id}`) ? <Loader2 className="h-5 w-5 animate-spin" /> : "✅"} {T("Done", "हो गया")}</button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!!busy} onClick={() => answer("later", ring.id, {})} className={`${ghost} min-h-12`}>⏰ {T("In 10 minutes", "10 मिनट बाद")}</button>
              <button type="button" disabled={!!busy} onClick={() => answer("skip", ring.id, { ring: true })} className={`${ghost} min-h-12`}>{T("Not today", "आज नहीं")}</button>
            </div>
          </div>
          {s.ringing.length > 1 && <p className="mt-2 text-xs text-muted">{T(`${s.ringing.length - 1} more waiting below.`, `${s.ringing.length - 1} और नीचे बाकी हैं।`)}</p>}
        </div>
      )}

      {note && <p role="alert" className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">{note}</p>}
      {fail && <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-amber-600">{T("Could not refresh.", "ताज़ा नहीं हो पाया।")}<button type="button" onClick={() => void load()} className="min-h-10 rounded-lg px-2 font-semibold underline">{T("Try again", "फिर से करें")}</button></p>}

      {/* No way to ring this phone: one line, one button */}
      {noBell && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-surface2 p-3">
          <Bell className="h-4 w-4 shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1 text-sm">{push.state === "blocked" ? T("Notifications are blocked on this phone, so a reminder cannot ring here. Allow them for this site in the phone's settings.", "इस phone पर notification बंद है, इसलिए याद यहाँ बज नहीं पाएगी। Phone की settings में इस site के notification चालू करें।") : T("Allow notifications, so that a reminder can ring on this phone.", "Notification चालू करें, ताकि याद इस phone पर बज सके।")}</p>
          {push.state === "off" && <button type="button" disabled={push.busy} onClick={() => void push.enable()} className={btn}>{push.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{T("Allow", "चालू करें")}</button>}
        </div>
      )}

      {/* Today, in time order */}
      <p className="mt-4 text-xs font-semibold text-muted">{T("Today", "आज")}</p>
      {s.today.length === 0 ? <p className="mt-1 text-sm text-muted">{T("Nothing for today yet. Add your first reminder below.", "आज के लिए अभी कुछ नहीं है। नीचे से पहली याद जोड़ें।")}</p> : (
        <ul className="mt-1 divide-y divide-border">
          {s.today.map((x) => { const k = `${x.id}:${x.hm}`;
            // Its time has passed and it is still open (it rang by the old way, or the answer never came): "Coming" would be untrue.
            const st = x.state === "waiting" && x.hm && nowHm && x.hm < nowHm ? { text: T("Not done yet", "अभी बाकी"), cls: "bg-amber-100 text-amber-800" } : STATE[x.state]; return (
            <li key={k} className="flex items-center gap-2 py-1.5">
              <span className="w-[4.5rem] shrink-0 text-xs font-semibold text-muted">{x.hm ? clock(x.hm) : T("Any time", "कभी भी")}</span>
              <span className="min-w-0 flex-1 text-sm font-semibold"><span aria-hidden>{kindOf(x.kind).emoji} </span>{x.title}</span>
              {x.state === "waiting" || x.state === "ringing" || x.state === "missed"
                ? <button type="button" disabled={!!busy} onClick={() => answer("done", x.id, { hm: x.hm })} aria-label={T(`Done: ${x.title}`, `हो गया: ${x.title}`)} className={`${icon} ${x.state === "missed" ? "text-red-600" : "text-green-700"}`}>{busy === `done:${k}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-5 w-5" />}</button>
                : null}
              <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${st.cls}`}>{st.text}</span>
            </li>); })}
        </ul>
      )}

      {/* A new reminder, one question per row */}
      {!form ? <button type="button" onClick={() => open()} className={`${btn} mt-3 w-full`}><Plus className="h-4 w-4" />{s.ready ? T("Reminder", "याद जोड़ें") : T("Add my work", "मेरा काम जोड़ें")}</button> : (
        <form onSubmit={(e) => void save(e)} className="mt-3 space-y-3 rounded-2xl bg-surface2 p-3">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted">{T("What?", "क्या याद दिलाऊँ?")}</p>
            {s.ready && <div className="mb-2 flex flex-wrap gap-1.5">{KINDS.map((k) => <button type="button" key={k.key} aria-pressed={form.kind === k.key} onClick={() => pick(k.key)} className={chip(form.kind === k.key)}>{k.emoji} {T(k.en, k.hi)}</button>)}</div>}
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} aria-label={T("What to remind", "क्या याद दिलाना है")} placeholder={T("e.g. BP medicine, deposit cash in the bank", "जैसे: BP की दवा, बैंक में cash जमा करना")} className={box} />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted">{T("When?", "कब?")}</p>
            <div className="flex flex-wrap gap-1.5">{([["once", T("Once", "एक बार")], ["daily", T("Every day", "रोज़")], ["days", T("Some days", "कुछ दिन")], ["monthly", T("Every month", "हर महीने")]] as const).map(([k, label]) =>
              <button type="button" key={k} aria-pressed={form.when === k} onClick={() => setForm({ ...form, when: k, times: k !== "once" && !form.times.length ? (kindOf(form.kind).times.length ? kindOf(form.kind).times : ["09:00"]) : form.times })} className={chip(form.when === k)}>{label}</button>)}</div>
            {form.when === "days" && <div className="mt-2 flex flex-wrap gap-1.5">{days.map((n, i) => <button type="button" key={n} aria-pressed={form.days.includes(i)} onClick={() => setForm({ ...form, days: s.ready ? (form.days.includes(i) ? form.days.filter((d) => d !== i) : [...form.days, i]) : [i] })} className={chip(form.days.includes(i))}>{n}</button>)}</div>}
            {form.when === "monthly" && <label className="mt-2 flex items-center gap-2 text-sm">{T("On date", "तारीख़")}<select value={form.on_day} onChange={(e) => setForm({ ...form, on_day: Number(e.target.value) })} className={`${box} w-24`}>{Array.from({ length: 28 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted">{T("At what time?", "कितने बजे?")}</p>
            {form.when === "once" ? <input type="datetime-local" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} aria-label={T("Day and time", "दिन और समय")} className={box} /> : (
              <div className="space-y-2">
                {form.times.map((t, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="time" step={s.ready ? 60 : 3600} value={t} onChange={(e) => setForm({ ...form, times: form.times.map((v, j) => (j === i ? e.target.value : v)) })} aria-label={T(`Time ${i + 1}`, `समय ${i + 1}`)} className={box} />
                    {form.times.length > 1 && <button type="button" onClick={() => setForm({ ...form, times: form.times.filter((_, j) => j !== i) })} aria-label={T("Remove this time", "यह समय हटाएँ")} className={icon}><X className="h-4 w-4" /></button>}
                  </div>))}
                {!form.times.length && <p className="text-xs text-muted">{T("No time: it stays on your list for the day.", "समय नहीं: यह दिन की सूची में रहेगा।")}</p>}
                {(s.ready ? form.times.length < 8 : form.times.length < 1) && <button type="button" onClick={() => setForm({ ...form, times: [...form.times, form.times.length ? "" : "09:00"] })} className="min-h-10 rounded-lg px-1 text-sm font-semibold text-brand">+ {form.times.length ? T("one more time", "एक और समय") : T("add a time", "समय जोड़ें")}</button>}
                {!s.ready && form.times.length > 0 && <p className="text-xs text-muted">{T("For now the reminder comes at the full hour.", "अभी याद पूरे घंटे पर आती है।")}</p>}
              </div>)}
            {form.when === "once" && !form.at && <p className="mt-1 text-xs text-muted">{T("No time: it stays on your list until you tick it.", "समय नहीं: जब तक आप ✓ न करें, सूची में रहेगा।")}</p>}
          </div>
          {s.ready && form.when !== "once" && (
            <label className="block text-xs font-semibold text-muted">{T("Until which day? (leave empty for always)", "किस दिन तक? (हमेशा के लिए खाली छोड़ें)")}
              <input type="date" min={s.day} value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} className={`${box} mt-1.5 font-normal text-ink`} />
            </label>)}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setForm(null); setNote(""); }} className={ghost}>{T("Cancel", "रहने दें")}</button>
            <button disabled={!!busy} className={btn}>{busy.startsWith("add") || busy.startsWith("edit") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{T("Save", "Save करें")}</button>
          </div>
        </form>
      )}

      {/* Every reminder: change, pause, remove */}
      {others.length > 0 && (
        <details className="mt-3">
          <summary className="flex min-h-10 cursor-pointer items-center text-sm font-semibold">{s.ready ? T(`All my reminders (${others.length})`, `मेरी सारी याद (${others.length})`) : T(`All my work (${others.length})`, `मेरे सारे काम (${others.length})`)}</summary>
          <ul className="divide-y divide-border">
            {others.map((x) => (
              <li key={x.id} className={`flex items-center gap-1 py-2 ${x.paused ? "opacity-60" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold"><span aria-hidden>{kindOf(x.kind).emoji} </span>{x.title}{kindName(x.kind) && kindName(x.kind) !== x.title ? <span className="font-normal text-muted"> · {kindName(x.kind)}</span> : null}</p>
                  <p className="text-xs text-muted">{x.paused ? T("Paused", "रुकी हुई") : whenText(x)}</p>
                </div>
                {s.ready && <button type="button" disabled={!!busy} onClick={() => open(x)} aria-label={T(`Change: ${x.title}`, `बदलें: ${x.title}`)} className={icon}><Pencil className="h-4 w-4" /></button>}
                {s.ready && x.repeat && <button type="button" disabled={!!busy} onClick={() => void post(x.paused ? "resume" : "pause", { id: x.id })} aria-label={x.paused ? T(`Start again: ${x.title}`, `फिर चालू करें: ${x.title}`) : T(`Pause: ${x.title}`, `रोकें: ${x.title}`)} className={icon}>{x.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>}
                <button type="button" disabled={!!busy} onClick={() => setGone(x)} aria-label={T(`Remove: ${x.title}`, `हटाएँ: ${x.title}`)} className={icon}><Trash2 className="h-4 w-4" /></button>
              </li>))}
          </ul>
        </details>
      )}

      {/* This week: seven small marks per reminder */}
      {s.ready && s.week.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-muted">{T("This week", "इस हफ़्ते")}</p>
          <ul className="mt-1 space-y-2">
            {s.week.map((w) => (
              <li key={w.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm"><span aria-hidden>{kindOf(w.kind).emoji} </span>{w.title}</span>
                <span className="flex shrink-0 gap-1">{w.marks.map((m) => { const k = MARK[m.mark], d = new Date(`${m.day}T00:00:00Z`).getUTCDay(); return (
                  <span key={m.day} title={`${days[d]}: ${k.say}`} aria-label={`${days[d]}: ${k.say}`} className="flex w-6 flex-col items-center gap-0.5">
                    <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${k.cls}`}>{k.ch}</span>
                    <span className="text-xs leading-none text-muted" aria-hidden>{days[d].slice(0, hi ? 2 : 1)}</span>
                  </span>); })}</span>
              </li>))}
          </ul>
        </div>
      )}

      {/* How much shall I speak? */}
      {s.ready && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-muted">{T("How much shall I speak?", "मैं कितना बोलूँ?")}</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">{SPEAK.map((o) => <button type="button" key={o.key} aria-pressed={s.speak === o.key} disabled={!!busy} onClick={() => s.speak !== o.key && void post("speak", { speak: o.key })} className={`min-h-12 rounded-xl border px-1 text-sm font-bold ${s.speak === o.key ? "border-brand bg-brand text-white" : "border-border bg-surface2"}`}>{o.name}</button>)}</div>
          <p className="mt-1.5 text-xs text-muted">{SPEAK.find((o) => o.key === s.speak)?.line}</p>
          {s.speak !== "off" && <p className="mt-1 text-xs text-muted">{s.wa ? T("It comes on your WhatsApp and as a notification on this phone.", "यह आपके WhatsApp पर और इस phone के notification में आता है।") : s.wa === false ? T("It comes as a notification on this phone.", "यह इस phone के notification में आता है।") : ""}</p>}
        </div>
      )}

      {/* Remove? — a small sheet, never the browser's own box */}
      {gone && (
        <div role="dialog" aria-modal="true" aria-label={T("Remove this reminder?", "यह याद हटाएँ?")} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={() => setGone(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-surface p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-base font-bold">{T("Remove this?", "इसे हटाएँ?")}</p>
            <p className="mt-1 text-sm text-muted">“{gone.title}” {T("will not remind you any more, and its record goes too.", "अब याद नहीं दिलाएगी, और इसका हिसाब भी हट जाएगा।")}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setGone(null)} className={ghost}>{T("Keep it", "रहने दें")}</button>
              <button type="button" disabled={!!busy} onClick={() => void post("delete", { id: gone.id }).then(() => setGone(null))} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-60">{busy.startsWith("delete") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{T("Remove", "हटाएँ")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
