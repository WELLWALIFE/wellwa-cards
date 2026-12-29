"use client";
// Phone AI settings (29 Dec 2026, lib/phone-ai.ts): the shop's OWN number and OWN provider account (Twilio or Exotel), hours, greeting,
// hand-over number, the switches. Everything is off until the owner switches it on; nothing is recorded until "record calls" is on.
// The menu stands on top: Provider & keys · Number & hours · Greeting · Switches. "Test call to my own number" only when it is on.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, LoaderCircle, PhoneCall } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";

type Pub = { provider: "twilio" | "exotel"; enabled: boolean; record_calls: boolean; own_number: string; has_sid: boolean; has_key: boolean; has_token: boolean; exotel_subdomain: string; exotel_app_id: string; webhook_token: string; hours_from: number; hours_to: number; language: "hi" | "en"; greeting: string; handover_number: string; max_attempts: number };
type Data = { ready: boolean; settings: Pub | null; defaults: Omit<Pub, "has_sid" | "has_key" | "has_token" | "webhook_token">; webhooks: { twilio: { voice: string; status: string }; exotel: { passthru: string; turn: string; status: string } }; now: { ok: boolean; why: "" | "off" | "hours" }; error?: string };
type Tab = "keys" | "number" | "greeting" | "switches";
const WS_KEY = "akp-crm-ws";
const box = "mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const main = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold disabled:opacity-60";
const HOURS = Array.from({ length: 25 }, (_, i) => i);

export default function PhoneAiPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [as] = useState<string | null>(() => { try { return localStorage.getItem(WS_KEY); } catch { return null; } });
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("keys");
  const [f, setF] = useState<Record<string, string | number | boolean>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  const q = as ? `?as=${as}` : "";
  const load = useCallback(async () => {
    const r = await api<Data>(`/api/crm/phone-ai${q}`, { fresh: true });
    if (!r.ok) { setErr(r.data.error || T("Could not load.", "लोड नहीं हो सका।")); return; }
    setD(r.data); setErr("");
    const s = r.data.settings ?? r.data.defaults;
    setF({ provider: s.provider, own_number: s.own_number, exotel_subdomain: s.exotel_subdomain, exotel_app_id: s.exotel_app_id, hours_from: s.hours_from, hours_to: s.hours_to, language: s.language, greeting: s.greeting, handover_number: s.handover_number, max_attempts: s.max_attempts, account_sid: "", api_key: "", api_token: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent("/poster/crm/phone-ai")}`); return; } load(); })(); }, [router, load]);

  const save = async (patch: Record<string, unknown>, okText?: string) => {
    setBusy(true); setMsg(""); setErr("");
    const r = await api<Data>("/api/crm/phone-ai", { method: "POST", json: { as: as ?? undefined, ...patch } });
    setBusy(false);
    if (!r.ok) {
      const e = r.data.error ?? "";
      setErr(e === "being switched on" ? T("Phone AI is being switched on — try in a little while.", "Phone AI अभी चालू हो रहा है — थोड़ी देर में फिर देखें।") : e === "number" ? T("Add the shop's own number first.", "पहले दुकान का अपना number भरें।") : e === "keys" ? T("Add the provider's keys first.", "पहले provider की keys भरें।") : e || T("Not saved.", "save नहीं हुआ।"));
      return false;
    }
    setD((x) => ({ ...(x as Data), ...r.data }));
    setF((x) => ({ ...x, account_sid: "", api_key: "", api_token: "" }));
    setMsg(okText ?? T("Saved.", "Save हो गया।"));
    return true;
  };
  const testCall = async () => {
    setBusy(true); setMsg(""); setErr("");
    const r = await api<{ ok?: boolean; to?: string; error?: string }>("/api/crm/phone-ai", { method: "POST", json: { as: as ?? undefined, test: true } });
    setBusy(false);
    if (!r.ok) { setErr(r.data.error === "hours" ? T("Outside the hours you set — the AI does not call now.", "आपके तय घंटों के बाहर — AI अभी call नहीं करता।") : r.data.error === "off" ? T("Switch the AI on first.", "पहले AI चालू करें।") : r.data.error || T("The call could not be placed.", "Call नहीं लग पाई।")); return; }
    setMsg(T(`Calling ${r.data.to} now — pick up and listen.`, `${r.data.to} पर call जा रही है — उठाकर सुनिए।`));
  };
  const copy = async (k: string, v: string) => { try { await navigator.clipboard.writeText(v); setCopied(k); setTimeout(() => setCopied(""), 1500); } catch { /* ignore */ } };
  const s = d?.settings;
  const set = (k: string, v: string | number | boolean) => setF((x) => ({ ...x, [k]: v }));
  const str = (k: string) => String(f[k] ?? "");
  const tabBtn = (k: Tab, label: string) => <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k} className={`min-h-11 flex-1 whitespace-nowrap border-b-2 px-2 text-sm font-semibold ${tab === k ? "border-brand text-brand-ink" : "border-transparent text-muted"}`}>{label}</button>;
  const hook = (k: string, v: string) => <div className="mt-1 flex items-center gap-2 rounded-xl border border-border bg-bg px-3 py-2"><code className="min-w-0 flex-1 truncate text-xs text-ink">{v}</code><button type="button" onClick={() => copy(k, v)} className="shrink-0 text-muted" aria-label="copy">{copied === k ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />}</button></div>;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-3">
      <div className="flex items-center gap-2">
        <Link href="/poster/crm" aria-label={T("Back", "वापस")} className="grid h-10 w-9 place-items-center rounded-lg text-muted hover:bg-surface2"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="flex items-center gap-2 text-lg font-bold text-ink"><PhoneCall className="h-5 w-5 text-brand" />{T("Phone AI", "Phone AI")}</h1>
        {s && <span className={`ml-auto rounded-full px-2.5 py-1 text-xs font-semibold ${s.enabled ? "bg-good/12 text-good" : "bg-surface2 text-muted"}`}>{s.enabled ? (d?.now.ok ? T("ON · answering now", "ON · अभी जवाब दे रहा") : T("ON · outside hours", "ON · घंटों के बाहर")) : T("OFF", "OFF")}</span>}
      </div>
      <p className="mt-1 text-xs text-muted">{T("The AI answers calls on YOUR number and calls customers for the CRM. You add your own number and your own Twilio or Exotel account; the calls run on that account — Shubhora charges nothing for the line.", "AI आपके अपने number पर call उठाता है और CRM के लिए ग्राहकों को call करता है। Number और Twilio या Exotel का account आपका अपना; call उसी पर चलती हैं — Shubhora line का कुछ नहीं लेता।")}</p>
      {err && <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
      {msg && <p role="status" className="mt-3 rounded-xl bg-good/10 px-3 py-2 text-sm text-good">{msg}</p>}
      {!d && !err && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {d && !d.ready && <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">{T("Phone AI is being switched on. Come back in a little while.", "Phone AI चालू हो रहा है। थोड़ी देर में फिर आइए।")}</p>}
      {d?.ready && (
        <>
          <div className="mt-3 flex border-b border-border">{tabBtn("keys", T("Provider & keys", "Provider और keys"))}{tabBtn("number", T("Number & hours", "Number और घंटे"))}{tabBtn("greeting", T("Greeting", "Greeting"))}{tabBtn("switches", T("Switches", "Switch"))}</div>

          {tab === "keys" && (
            <section className="mt-4 space-y-3">
              <div className="flex gap-2">{(["twilio", "exotel"] as const).map((p) => <button key={p} type="button" onClick={() => set("provider", p)} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${str("provider") === p ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-ink"}`}>{p === "twilio" ? "Twilio" : "Exotel (India)"}</button>)}</div>
              <label className="block text-sm"><span className="font-semibold text-ink">{str("provider") === "twilio" ? "Account SID" : T("Exotel account SID", "Exotel account SID")}</span>{s?.has_sid && <span className="ml-2 text-xs text-good">{T("saved", "saved")}</span>}<input value={str("account_sid")} onChange={(e) => set("account_sid", e.target.value)} className={box} placeholder={s?.has_sid ? "••••••••  " + T("(leave empty to keep)", "(वैसा ही रखने को ख़ाली छोड़ें)") : str("provider") === "twilio" ? "ACxxxxxxxx" : "your-sid"} autoComplete="off" /></label>
              <label className="block text-sm"><span className="font-semibold text-ink">{str("provider") === "twilio" ? "Auth Token" : "API key"}</span>{s?.has_key && <span className="ml-2 text-xs text-good">{T("saved", "saved")}</span>}<input type="password" value={str("api_key")} onChange={(e) => set("api_key", e.target.value)} className={box} placeholder={s?.has_key ? "••••••••" : ""} autoComplete="new-password" /></label>
              {str("provider") === "exotel" && (
                <>
                  <label className="block text-sm"><span className="font-semibold text-ink">API token</span>{s?.has_token && <span className="ml-2 text-xs text-good">{T("saved", "saved")}</span>}<input type="password" value={str("api_token")} onChange={(e) => set("api_token", e.target.value)} className={box} placeholder={s?.has_token ? "••••••••" : ""} autoComplete="new-password" /></label>
                  <label className="block text-sm"><span className="font-semibold text-ink">{T("Exotel API host", "Exotel API host")}</span><input value={str("exotel_subdomain")} onChange={(e) => set("exotel_subdomain", e.target.value)} className={box} placeholder="api.exotel.com / api.in.exotel.com" /></label>
                  <label className="block text-sm"><span className="font-semibold text-ink">{T("App id of the flow (for outgoing calls)", "Flow का App id (outgoing calls के लिए)")}</span><input value={str("exotel_app_id")} onChange={(e) => set("exotel_app_id", e.target.value)} className={box} placeholder="123456" /></label>
                </>
              )}
              <button type="button" disabled={busy} onClick={() => save({ provider: f.provider, account_sid: f.account_sid, api_key: f.api_key, api_token: f.api_token, exotel_subdomain: f.exotel_subdomain, exotel_app_id: f.exotel_app_id })} className={main}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}{T("Save keys", "Keys save करें")}</button>
              <div className="rounded-2xl border border-border bg-surface p-3 text-xs text-muted">
                <p className="font-semibold text-ink">{T("Paste these in your provider's console, on your number", "ये अपने provider की console में, अपने number पर, paste करें")}</p>
                {str("provider") === "twilio" ? (
                  <><p className="mt-2">{T("A call comes in (Voice webhook, POST):", "Call आने पर (Voice webhook, POST):")}</p>{hook("tv", d.webhooks.twilio.voice)}<p className="mt-2">{T("Call status changes (POST):", "Call status callback (POST):")}</p>{hook("ts", d.webhooks.twilio.status)}</>
                ) : (
                  <><p className="mt-2">{T("In the flow: Passthru applet (as the call begins):", "Flow में: Passthru applet (call शुरू होते ही):")}</p>{hook("ep", d.webhooks.exotel.passthru)}<p className="mt-2">{T("Speech turn (Voicebot / adapter):", "Speech turn (Voicebot / adapter):")}</p>{hook("et", d.webhooks.exotel.turn)}<p className="mt-2">{T("Status callback (call ended):", "Status callback (call ख़त्म):")}</p>{hook("es", d.webhooks.exotel.status)}<p className="mt-2">{T("The AI's spoken conversation on Exotel needs their Voicebot applet (or an adapter); without it the flow can record and connect to your hand-over number, and every call is still written in the CRM.", "Exotel पर AI की बोलती बातचीत के लिए उनका Voicebot applet (या adapter) चाहिए; उसके बिना flow record करके आपके hand-over number पर जोड़ सकता है, और हर call फिर भी CRM में लिखी जाती है।")}</p></>
                )}
              </div>
            </section>
          )}

          {tab === "number" && (
            <section className="mt-4 space-y-3">
              <label className="block text-sm"><span className="font-semibold text-ink">{T("The shop's own number (at the provider)", "दुकान का अपना number (provider वाला)")}</span><input inputMode="tel" value={str("own_number")} onChange={(e) => set("own_number", e.target.value)} className={box} placeholder="+91 ..." /></label>
              <label className="block text-sm"><span className="font-semibold text-ink">{T("\"Talk to a person\" rings this number", "\"किसी से बात कराओ\" पर यह number बजेगा")}</span><input inputMode="tel" value={str("handover_number")} onChange={(e) => set("handover_number", e.target.value)} className={box} placeholder="+91 ..." /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm"><span className="font-semibold text-ink">{T("AI answers from", "AI जवाब दे — से")}</span><select value={Number(f.hours_from ?? 9)} onChange={(e) => set("hours_from", Number(e.target.value))} className={box}>{HOURS.slice(0, 24).map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label>
                <label className="block text-sm"><span className="font-semibold text-ink">{T("till", "— तक")}</span><select value={Number(f.hours_to ?? 21)} onChange={(e) => set("hours_to", Number(e.target.value))} className={box}>{HOURS.map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label>
              </div>
              <p className="text-xs text-muted">{T("Outside these hours the AI tells the caller when to call again, writes the call down and tells you. Times are India time.", "इन घंटों के बाहर AI बताता है कब call करें, call लिख लेता है और आपको बताता है। समय भारत का।")}</p>
              <label className="block text-sm"><span className="font-semibold text-ink">{T("Language", "भाषा")}</span><select value={str("language") || "hi"} onChange={(e) => set("language", e.target.value)} className={box}><option value="hi">हिंदी</option><option value="en">English</option></select></label>
              <button type="button" disabled={busy} onClick={() => save({ own_number: f.own_number, handover_number: f.handover_number, hours_from: f.hours_from, hours_to: f.hours_to, language: f.language })} className={main}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}{T("Save", "Save करें")}</button>
            </section>
          )}

          {tab === "greeting" && (
            <section className="mt-4 space-y-3">
              <label className="block text-sm"><span className="font-semibold text-ink">{T("The first line the caller hears", "Call उठते ही पहली बात")}</span><textarea rows={3} value={str("greeting")} onChange={(e) => set("greeting", e.target.value.slice(0, 300))} className={box} placeholder={T("Empty = \"Namaste, welcome to <your shop>. I am the AI assistant…\"", "ख़ाली = \"नमस्ते, <आपकी दुकान> में आपका स्वागत है। मैं AI सहायक…\"")} /></label>
              <p className="text-xs text-muted">{T("When \"record calls\" is on, the AI adds \"yeh call record ho rahi hai\" by itself.", "\"Calls record करें\" ON हो तो AI ख़ुद जोड़ देता है: \"यह call record हो रही है\"।")}</p>
              <button type="button" disabled={busy} onClick={() => save({ greeting: f.greeting })} className={main}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}{T("Save", "Save करें")}</button>
            </section>
          )}

          {tab === "switches" && (
            <section className="mt-4 space-y-3">
              <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-3 py-2 text-sm"><span><span className="font-semibold text-ink">{T("Phone AI on", "Phone AI चालू")}</span><br /><span className="text-xs text-muted">{T("Answers incoming calls and can call customers. Needs the number and the keys.", "आने वाली calls उठाता है और ग्राहकों को call कर सकता है। Number और keys चाहिए।")}</span></span><input type="checkbox" checked={!!s?.enabled} disabled={busy} onChange={(e) => save({ enabled: e.target.checked }, e.target.checked ? T("Phone AI is ON.", "Phone AI चालू है।") : T("Phone AI is OFF.", "Phone AI बंद है।"))} className="h-5 w-5 accent-brand" /></label>
              <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-3 py-2 text-sm"><span><span className="font-semibold text-ink">{T("Record calls", "Calls record करें")}</span><br /><span className="text-xs text-muted">{T("The recording shows on the customer's page with a play button; the greeting says the call is recorded.", "Recording ग्राहक के page पर play button के साथ दिखती है; greeting में बताया जाता है कि call record हो रही है।")}</span></span><input type="checkbox" checked={!!s?.record_calls} disabled={busy} onChange={(e) => save({ record_calls: e.target.checked })} className="h-5 w-5 accent-brand" /></label>
              <label className="block text-sm"><span className="font-semibold text-ink">{T("Outgoing: tries per customer for one purpose (7 days)", "Outgoing: एक काम के लिए एक ग्राहक को कितनी बार (7 दिन)")}</span><select value={Number(f.max_attempts ?? 3)} onChange={(e) => { set("max_attempts", Number(e.target.value)); void save({ max_attempts: Number(e.target.value) }); }} className={box}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              {s?.enabled && <button type="button" disabled={busy} onClick={testCall} className={ghost}><PhoneCall className="h-4 w-4 text-brand" />{T("Test call to my own number", "मेरे अपने number पर test call")}</button>}
              <p className="text-xs text-muted">{T("Each AI call shows in the CRM with its words, duration and recording; the leaderboard counts it too.", "हर AI call CRM में उसकी बातों, समय और recording के साथ दिखती है; leaderboard में भी गिनती है।")} <Link href="/poster/crm/leaderboard" className="font-semibold text-brand-ink underline">{T("Leaderboard →", "Leaderboard →")}</Link></p>
            </section>
          )}
        </>
      )}
    </main>
  );
}
