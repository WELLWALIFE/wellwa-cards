"use client";
// WhatsApp Business (Cloud API) mode: the user connects their own Meta
// credentials, then gets templates, broadcasts and the green-tick checklist.
// Bearer routes under /api/wa-cloud/* (works inside the Shubhora shell and the dashboard).
import { noLoad } from "@/lib/say";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle, Copy, Check, RefreshCw, Send, Plus, Trash2, BadgeCheck, Megaphone, FileText, Plug, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { readSignup, RUPEE_MARK, SIGNUP_EXTRAS, signupErrorText, type SignupEvent } from "@/lib/wa-api-calc";
import { libraryFor, libraryForm, KIND_WORDS, type LibKind, type LibLang } from "@/lib/wa-template-library";
import type { Report } from "@/lib/wa-segment";

type Account = { phone_number_id: string; waba_id: string; access_token: string; app_secret: string; verify_token: string; display_phone: string; verified_name: string; quality_rating: string; messaging_limit: string; official: boolean; enabled: boolean; ai_enabled: boolean; last_error: string; connected_at: string; ours?: boolean };
type Tpl = { id: string; name: string; status: string; category: string; language: string; components: { type: string; format?: string; text?: string; buttons?: { type: string; text: string; url?: string }[] }[]; rejected_reason?: string };
type Bc = { id: string; name: string; template_name: string; status: string; total: number; sent: number; delivered: number; read: number; failed: number; created_at: string; scheduled_at: string | null };

const inputCls = "w-full rounded-xl border border-border bg-surface2/50 px-3 py-2 text-sm outline-none focus:border-brand";
const Copyable = ({ v }: { v: string }) => { const [ok, setOk] = useState(false); return <button type="button" onClick={() => { navigator.clipboard?.writeText(v); setOk(true); setTimeout(() => setOk(false), 1500); }} className="p-1 text-muted" aria-label="Copy">{ok ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />}</button>; };
const tierLabel = (t: string) => ({ TIER_50: "50 / day (test)", TIER_250: "250 / day", TIER_1K: "1,000 / day", TIER_10K: "10,000 / day", TIER_100K: "100,000 / day", TIER_UNLIMITED: "Unlimited" } as Record<string, string>)[t] ?? (t || "—");
const bodyOf = (t: Tpl) => t.components.find((c) => c.type === "BODY")?.text ?? "";
const varsOf = (t: Tpl) => (bodyOf(t).match(/\{\{\d+\}\}/g) ?? []).length;

export function WaCloudPanel() {
  const [tab, setTab] = useState<"connect" | "templates" | "broadcast" | "tick">("connect");
  const [acc, setAcc] = useState<Account | null | undefined>(undefined);
  const [hook, setHook] = useState({ url: "", verify: "" });
  const [loadErr, setLoadErr] = useState(""); // could not read the saved connection — shown on top of the panel with Try again
  const load = useCallback(async () => {
    const r = await api<{ account: Account | null; webhook_url: string; verify_token: string; error?: string }>("/api/wa-cloud/account");
    if (r.ok) { setLoadErr(""); setAcc(r.data.account); setHook({ url: r.data.webhook_url, verify: r.data.verify_token }); }
    else { setLoadErr(r.data?.error || "Could not load your WhatsApp Business connection. Check your internet and try again."); setAcc((a) => a ?? null); }
  }, []);
  useEffect(() => { load(); }, [load]);
  if (acc === undefined) return <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  return (
    <div className="space-y-4">
      {loadErr && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger"><span className="flex-1">{loadErr}</span><button type="button" onClick={() => { setLoadErr(""); load(); }} className="rounded-lg border border-border bg-surface px-2.5 py-1 font-semibold text-ink">Try again</button></div>}
      <div className="inline-flex flex-wrap rounded-full border border-border bg-surface p-0.5 text-xs font-semibold">
        {([["connect", "Connect", Plug], ["templates", "Templates", FileText], ["broadcast", "Broadcast", Megaphone], ["tick", "Green tick", BadgeCheck]] as const).map(([k, l, I]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 ${tab === k ? "grad-brand text-white" : "text-muted"}`}><I className="h-3.5 w-3.5" />{l}</button>
        ))}
      </div>
      {tab === "connect" && <Connect acc={acc} hook={hook} onChange={load} />}
      {tab === "templates" && (acc ? <Templates acc={acc} /> : <NeedConnect />)}
      {tab === "broadcast" && (acc ? <Broadcast acc={acc} /> : <NeedConnect />)}
      {tab === "tick" && <GreenTick acc={acc} onRefresh={load} />}
    </div>
  );
}
const NeedConnect = () => <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">Connect your Cloud API number first (Connect tab).</p>;

/* ---------------- one-button connect (Meta Embedded Signup) ---------------- */
type FBLoginResp = { authResponse?: { code?: string } | null };
type FBSdk = { init: (o: Record<string, unknown>) => void; login: (cb: (r: FBLoginResp) => void, o: Record<string, unknown>) => void };
declare global { interface Window { FB?: FBSdk; fbAsyncInit?: () => void } }
type ConnectCfg = { ready: boolean; appId: string; configId: string; version?: string };
type Outcome = { ok?: boolean; error?: string; onPhone?: boolean; warn?: string; needPin?: boolean; hooked?: boolean };
function loadFb(appId: string, version: string): Promise<FBSdk | null> {
  return new Promise((res) => {
    if (window.FB) return res(window.FB);
    window.fbAsyncInit = () => { window.FB?.init({ appId, autoLogAppEvents: true, xfbml: false, version }); res(window.FB ?? null); };
    const sc = document.createElement("script"); sc.src = "https://connect.facebook.net/en_US/sdk.js"; sc.async = true; sc.defer = true; sc.crossOrigin = "anonymous"; sc.onerror = () => res(null);
    document.body.appendChild(sc);
    setTimeout(() => res(window.FB ?? null), 12_000);
  });
}
/** Shown when the number is saved but Meta still wants its two-step PIN (or was only slow): one field, one button. */
function SwitchOn({ pin: ask, onDone }: { pin: boolean; onDone: () => void }) {
  const [pin, setPin] = useState(""); const [needPin, setNeedPin] = useState(ask); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  async function go() {
    setBusy(true); setErr("");
    const r = await api<Outcome>("/api/wa-cloud/account", { method: "PATCH", json: { register: true, ...(pin ? { pin } : {}) } });
    setBusy(false);
    if (r.ok) onDone(); else { setErr(r.data?.error || "Could not switch the number on. Please try again."); if (r.data?.needPin) setNeedPin(true); }
  }
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex flex-wrap gap-2">
        {needPin && <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit PIN of this number" inputMode="numeric" className={inputCls + " !w-52"} aria-label="Two-step PIN" />}
        <button type="button" disabled={busy || (needPin && pin.length !== 6)} onClick={go} className="rounded-xl border border-brand px-3 py-2 text-xs font-semibold text-brand-ink disabled:opacity-50">{busy ? "Asking Meta…" : "Switch the number on"}</button>
      </div>
      {err && <p role="alert" className="text-xs text-danger">{err}</p>}
    </div>
  );
}
/** The seller's own number on Meta's official API in one go: Meta's window takes the Facebook login, the WhatsApp
 *  Business account and the number; we get a code and the ids back and finish on the server. */
function EmbeddedConnect({ cfg, again, onDone }: { cfg: ConnectCfg; again: boolean; onDone: () => void }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [msg, setMsg] = useState("");
  const sdk = useRef<FBSdk | null>(null);
  // Loaded before the tap: a browser opens Meta's window only straight from a tap, not after waiting for a script.
  useEffect(() => { loadFb(cfg.appId, cfg.version || "v26.0").then((x) => { sdk.current = x; }); }, [cfg.appId, cfg.version]);
  async function start() {
    setState("busy"); setMsg("");
    const FB = sdk.current ?? (await loadFb(cfg.appId, cfg.version || "v26.0"));
    if (!FB) { setState("error"); setMsg("Facebook did not load — check the internet (or an ad blocker) and try again."); return; }
    let said: SignupEvent | null = null;
    const onMsg = (ev: MessageEvent) => {
      let host = ""; try { host = new URL(ev.origin).hostname; } catch { return; }
      if (host !== "facebook.com" && !host.endsWith(".facebook.com")) return;
      const e = readSignup(ev.data); if (e) said = e;
    };
    window.addEventListener("message", onMsg);
    const finish = async (code: string) => {
      // The window's own message usually comes before this; give it a moment. Without it the server asks Meta for the number.
      for (let i = 0; i < 10 && !said; i++) await new Promise((r) => setTimeout(r, 200));
      window.removeEventListener("message", onMsg);
      const e = said as SignupEvent | null;
      if (!code) {
        setState(e?.event === "error" ? "error" : "idle");
        setMsg(e?.event === "error" ? signupErrorText(e.code, e.text) : e?.event === "finish" ? "Almost done — press the button once more and go to the last screen." : "Not connected: the window was closed.");
        return;
      }
      const r = await api<Outcome>("/api/wa-cloud/embedded", { method: "POST", json: { code, ...(e?.event === "finish" ? { phone_number_id: e.phoneId, waba_id: e.wabaId } : {}) } });
      if (r.ok) { setState("idle"); setMsg(r.data.warn ? "" : `Connected ✓${r.data.onPhone ? " — the WhatsApp Business app on your phone keeps working too." : ""}`); onDone(); }
      else { setState("error"); setMsg(r.data?.error || "Could not finish the connection."); }
    };
    FB.login((resp) => { void finish(resp.authResponse?.code ?? ""); }, { config_id: cfg.configId, response_type: "code", override_default_response_type: true, extras: SIGNUP_EXTRAS });
  }
  return (
    <div className="rounded-2xl border border-brand/50 bg-brand-soft/30 p-4">
      <p className="text-sm font-semibold">{again ? "Connect your number again" : "Connect your WhatsApp number — official"}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted">
        <li>Log in to Facebook, choose your business and your number in Meta&apos;s window. Nothing to copy.</li>
        <li>Number on the <b>WhatsApp Business</b> app: it stays on your phone, chats stay. Keep the phone at hand to scan a code.</li>
        <li>Number on the normal WhatsApp: move it to the WhatsApp Business app first. A new number works too.</li>
        <li>Meta bills you directly for messages; add a payment method in Meta when it asks. Choose <b>INR (₹)</b> as the currency: from 1 January 2027 Meta delivers no messages of an Indian number that is billed in another one.</li>
      </ul>
      <button type="button" disabled={state === "busy"} onClick={start} className="grad-brand mt-3 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{state === "busy" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />} Connect with Facebook</button>
      {msg && <p role="status" className={`mt-2 text-xs ${/✓/.test(msg) ? "text-good" : state === "error" ? "text-danger" : "text-muted"}`}>{msg}</p>}
    </div>
  );
}

/* ---------------- connect ---------------- */
function Connect({ acc, hook, onChange }: { acc: Account | null; hook: { url: string; verify: string }; onChange: () => void }) {
  const [f, setF] = useState({ phone_number_id: acc?.phone_number_id ?? "", waba_id: acc?.waba_id ?? "", access_token: "", app_secret: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [test, setTest] = useState({ to: "", text: "", out: "" });
  const [edit, setEdit] = useState(!acc);
  const [ctlErr, setCtlErr] = useState(""); // ON/OFF switches and Disconnect — under those controls
  const [cfg, setCfg] = useState<ConnectCfg | null>(null); // the one-button connect, when it is open for this login
  const [byHand, setByHand] = useState(false);
  const [needPin, setNeedPin] = useState(false);
  useEffect(() => { api<ConnectCfg>("/api/wa-cloud/embedded").then((r) => setCfg(r.ok ? r.data : { ready: false, appId: "", configId: "" })); }, []);
  const gone = !!acc && !acc.enabled && /^Disconnected at Meta/.test(acc.last_error);
  const button = !!cfg?.ready && (!acc || gone);
  const showForm = !button || byHand || !!acc;
  async function save() {
    setBusy(true); setMsg("");
    const body: Record<string, unknown> = { phone_number_id: f.phone_number_id, waba_id: f.waba_id };
    if (f.access_token) body.access_token = f.access_token; if (f.app_secret) body.app_secret = f.app_secret;
    const r = await api<Outcome>("/api/wa-cloud/account", { method: "PUT", json: body });
    setBusy(false); setNeedPin(!!r.data?.needPin); setMsg(r.ok ? (r.data.warn ? "" : r.data.hooked ? "Connected ✓ — send a test below." : "Connected ✓ — now register the webhook below (one time).") : r.data.error || "Could not connect.");
    if (r.ok) { setEdit(false); setF({ ...f, access_token: "", app_secret: "" }); onChange(); }
  }
  async function toggle(k: "enabled" | "ai_enabled", v: boolean) {
    setCtlErr("");
    const r = await api<{ error?: string }>("/api/wa-cloud/account", { method: "PATCH", json: { [k]: v } });
    if (!r.ok) setCtlErr(r.data?.error || "Could not change this setting. Please try again.");
    onChange();
  }
  async function disconnect() {
    if (!(await confirmSheet({ title: "Disconnect the Cloud API number?", body: "Replies and broadcasts will stop.", ok: "Disconnect", danger: true, hi: false }))) return;
    setCtlErr("");
    const r = await api<{ error?: string }>("/api/wa-cloud/account", { method: "DELETE" });
    if (!r.ok) { setCtlErr(r.data?.error || "Could not disconnect. Please try again."); return; }
    onChange(); setEdit(true);
  }
  async function sendTest(template?: boolean) {
    setBusy(true); setTest({ ...test, out: "" });
    const r = await api<{ ok: boolean; error?: string }>("/api/wa-cloud/account", { method: "POST", json: template ? { to: test.to, template: "hello_world", lang: "en_US" } : { to: test.to, text: test.text } });
    setBusy(false); setTest({ ...test, out: r.ok ? "Sent ✓ — check the phone." : r.data.error || "Failed." });
  }
  return (
    <div className="space-y-4">
    {button && <EmbeddedConnect cfg={cfg!} again={gone} onDone={onChange} />}
    {button && !acc && <button type="button" onClick={() => setByHand(!byHand)} aria-expanded={byHand} className="text-xs text-muted underline">{byHand ? "Hide" : "I have my own Meta app — fill the details by hand"}</button>}
    {showForm && <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <h3 className="font-semibold">1 · Your Meta credentials</h3>
        {acc && !edit ? (
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${acc.enabled ? "bg-good" : "bg-faint"}`} /><b className="text-ink">{acc.display_phone || acc.phone_number_id}</b>{acc.verified_name && <span className="text-muted">· {acc.verified_name}</span>}{acc.official && <span className="rounded-full bg-good/15 px-1.5 py-0.5 text-[10px] font-semibold text-good">✓ Official</span>}</div>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted">
              <div>Quality: <b className="text-ink">{acc.quality_rating || "—"}</b></div><div>Limit: <b className="text-ink">{tierLabel(acc.messaging_limit)}</b></div>
              <div>Phone number ID: <span className="mono">{acc.phone_number_id}</span></div><div>WABA ID: <span className="mono">{acc.waba_id || "—"}</span></div>
              <div>Token: <span className="mono">{acc.access_token}</span></div><div>{acc.ours ? "Through Shubhora ✓" : <>App secret: {acc.app_secret ? "set ✓" : <span className="text-lead">not set</span>}</>}</div>
            </div>
            {acc.last_error && <p className="rounded-lg bg-danger/10 px-2 py-1 text-xs text-danger">{acc.last_error.startsWith(RUPEE_MARK) ? "" : "Last error: "}{acc.last_error}</p>}
            {/switched on for the API|two-step PIN|not verified yet|PIN is not right/i.test(acc.last_error) && <SwitchOn pin={needPin || /PIN/.test(acc.last_error)} onDone={onChange} />}
            {acc.enabled && !acc.ai_enabled && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface2/50 px-2 py-1.5 text-xs text-muted"><span className="flex-1">AI replies are off: messages only come into your CRM.</span><button type="button" onClick={() => toggle("ai_enabled", true)} className="rounded-lg border border-border bg-surface px-2.5 py-1 font-semibold text-ink">Turn AI on</button></div>}
            <div className="flex flex-wrap gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={acc.enabled} onChange={(e) => toggle("enabled", e.target.checked)} /> API mode ON</label>
              <label className="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={acc.ai_enabled} onChange={(e) => toggle("ai_enabled", e.target.checked)} /> AI auto-reply</label>
              <button type="button" onClick={() => setEdit(true)} className="ml-auto rounded-lg border border-border px-2 py-1 text-xs text-muted">Edit</button>
              <button type="button" onClick={disconnect} className="rounded-lg border border-border px-2 py-1 text-xs text-danger">Disconnect</button>
            </div>
            {ctlErr && <p role="alert" className="text-xs text-danger">{ctlErr}</p>}
          </div>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="text-xs text-muted">From <b>developers.facebook.com → your app → WhatsApp → API setup</b>. Use a <b>permanent</b> System User token (Business settings → System users → Generate token with whatsapp_business_messaging + whatsapp_business_management).</p>
            <input value={f.phone_number_id} onChange={(e) => setF({ ...f, phone_number_id: e.target.value })} placeholder="Phone number ID *" className={inputCls} inputMode="numeric" />
            <input value={f.waba_id} onChange={(e) => setF({ ...f, waba_id: e.target.value })} placeholder="WhatsApp Business Account ID (for templates & broadcasts)" className={inputCls} inputMode="numeric" />
            <input value={f.access_token} onChange={(e) => setF({ ...f, access_token: e.target.value })} placeholder={acc ? "Access token (leave blank to keep current)" : "Permanent access token *"} className={inputCls + " mono text-xs"} type="password" />
            <input value={f.app_secret} onChange={(e) => setF({ ...f, app_secret: e.target.value })} placeholder={acc?.app_secret ? "App secret (leave blank to keep current)" : "App secret (recommended — verifies webhooks)"} className={inputCls + " mono text-xs"} type="password" />
            <div className="flex gap-2">{acc && <button type="button" onClick={() => setEdit(false)} className="rounded-xl border border-border px-3 py-2 text-xs text-muted">Cancel</button>}<button type="button" disabled={busy || !f.phone_number_id || (!acc && !f.access_token)} onClick={save} className="grad-brand flex-1 rounded-xl py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Checking with Meta…" : acc ? "Save" : "Connect"}</button></div>
          </div>
        )}
        {msg && <p className={`text-xs ${/Connected|✓/.test(msg) ? "text-good" : "text-danger"}`}>{msg}</p>}
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
        {acc?.ours ? <><h3 className="font-semibold">2 · Test</h3><p className="text-xs text-muted">Messages to this number reach Shubhora by themselves — nothing to set up in Meta.</p></> : <>
        <h3 className="font-semibold">2 · Webhook (one time, in Meta)</h3>
        <p className="text-xs text-muted">Meta app → WhatsApp → <b>Configuration</b> → Webhook → Edit. Paste these, click <b>Verify and save</b>, then <b>Subscribe</b> to <b>messages</b>.</p>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center gap-2 rounded-lg bg-surface2/60 p-2"><span className="w-20 shrink-0 text-muted">Callback URL</span><code className="flex-1 truncate text-ink">{hook.url}</code><Copyable v={hook.url} /></div>
          <div className="flex items-center gap-2 rounded-lg bg-surface2/60 p-2"><span className="w-20 shrink-0 text-muted">Verify token</span><code className="flex-1 truncate text-ink">{hook.verify || "(connect first)"}</code>{hook.verify && <Copyable v={hook.verify} />}</div>
        </div>
        <p className="text-[11px] text-faint">Same URL for every user — we route by your phone number ID. Add the app secret above so we can verify Meta&apos;s signature.</p>
        </>}
        {acc && (
          <div className="space-y-2 border-t border-border pt-3">
            {!acc.ours && <h4 className="text-sm font-semibold">3 · Test</h4>}
            <input value={test.to} onChange={(e) => setTest({ ...test, to: e.target.value })} placeholder="Your own number with country code, e.g. 919876543210" className={inputCls} inputMode="tel" />
            <input value={test.text} onChange={(e) => setTest({ ...test, text: e.target.value })} placeholder="Text (only works within 24 h of the customer's last message)" className={inputCls} />
            <div className="flex gap-2"><button type="button" disabled={busy || test.to.length < 10} onClick={() => sendTest(true)} className="flex-1 rounded-xl border border-border py-2 text-xs font-semibold text-ink disabled:opacity-50">Send “hello_world” template</button><button type="button" disabled={busy || test.to.length < 10 || !test.text} onClick={() => sendTest(false)} className="grad-brand inline-flex flex-1 items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5" /> Send text</button></div>
            {test.out && <p className={`text-xs ${/✓/.test(test.out) ? "text-good" : "text-danger"}`}>{test.out}</p>}
            <p className="text-[11px] text-faint">Then message this number from another phone: the AI (or your Menu bot) replies and the chat shows in CRM.</p>
          </div>
        )}
      </section>
    </div>}
    </div>
  );
}

/* ---------------- templates ---------------- */
const STATUS_CLS: Record<string, string> = { APPROVED: "bg-good/15 text-good", PENDING: "bg-lead/15 text-lead", REJECTED: "bg-danger/10 text-danger", PAUSED: "bg-surface2 text-muted", DISABLED: "bg-surface2 text-faint" };
function Templates({ acc }: { acc: Account }) {
  const [tpls, setTpls] = useState<Tpl[] | null>(null);
  const [err, setErr] = useState("");
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ name: "", category: "MARKETING", language: "en", header_text: "", body: "", footer: "", buttons: [] as { type: string; text: string; url?: string }[], examples: "" });
  const [busy, setBusy] = useState(false);
  const [createErr, setCreateErr] = useState(""); // submit for approval — above its button
  const [rowErr, setRowErr] = useState<{ name: string; text: string } | null>(null); // delete — inside that template's card
  const load = useCallback(async () => { const r = await api<{ templates: Tpl[]; error?: string }>("/api/wa-cloud/templates"); if (r.ok) { setTpls(r.data.templates); setErr(""); } else { setTpls([]); setErr(r.data.error || noLoad()); } }, []);
  useEffect(() => { load(); }, [load]);
  async function create() {
    setBusy(true); setErr(""); setCreateErr("");
    const r = await api<{ ok: boolean; status?: string; error?: string }>("/api/wa-cloud/templates", { method: "POST", json: { ...f, examples: f.examples.split("|").map((s) => s.trim()).filter(Boolean) } });
    setBusy(false);
    if (!r.ok) { setCreateErr(r.data.error || "Meta rejected the template."); return; }
    setCreating(false); setF({ name: "", category: "MARKETING", language: "en", header_text: "", body: "", footer: "", buttons: [], examples: "" }); load();
  }
  async function remove(name: string) {
    if (!(await confirmSheet({ title: `Delete template "${name}" in Meta?`, ok: "Delete", danger: true, hi: false }))) return;
    setRowErr(null);
    const r = await api<{ error?: string }>(`/api/wa-cloud/templates?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    if (!r.ok) { setRowErr({ name, text: r.data?.error || "Could not delete this template. Please try again." }); return; }
    load();
  }
  const vars = (f.body.match(/\{\{\d+\}\}/g) ?? []).length;
  // The ready library (src/lib/wa-template-library.ts): pick one, the form fills itself, the owner edits and submits as before.
  const [lib, setLib] = useState<{ open: boolean; lang: LibLang; kind: LibKind | "" }>({ open: false, lang: "hi", kind: "" });
  const have = new Set((tpls ?? []).map((t) => t.name));
  const libRows = libraryFor(lib.lang).filter((t) => !lib.kind || t.kind === lib.kind);
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">Templates are pre-approved messages (Meta reviews them, usually within minutes to a few hours). You need one to message a customer <b>after 24 h</b> of silence and for broadcasts. Use <code>{"{{1}}"}</code>, <code>{"{{2}}"}</code> for variables (name, city, offer…).</p>
      {!acc.waba_id && <p className="rounded-xl bg-lead/10 px-3 py-2 text-xs text-lead">Add your WABA ID in Connect → Edit to manage templates.</p>}
      {err && <p className="text-xs text-danger">{err}</p>}
      {!creating && (
        <section className="rounded-2xl border border-border bg-surface p-3 text-sm shadow-card">
          <button type="button" onClick={() => setLib({ ...lib, open: !lib.open })} className="flex w-full items-center gap-2 text-left"><FileText className="h-4 w-4 text-brand" /><b className="text-ink">Ready templates</b><span className="text-xs text-muted">festival · offer · new stock · payment · booking · thanks, in Hindi and English</span><span className="ml-auto text-xs text-muted">{lib.open ? "Hide" : "Show"}</span></button>
          {lib.open && (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(["hi", "en"] as const).map((l) => <button key={l} type="button" onClick={() => setLib({ ...lib, lang: l })} className={`rounded-full border px-2.5 py-0.5 font-semibold ${lib.lang === l ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{l === "hi" ? "हिंदी" : "English"}</button>)}
                <span className="mx-1 text-faint">|</span>
                <button type="button" onClick={() => setLib({ ...lib, kind: "" })} className={`rounded-full border px-2 py-0.5 ${!lib.kind ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>All</button>
                {(Object.keys(KIND_WORDS) as LibKind[]).map((k) => <button key={k} type="button" onClick={() => setLib({ ...lib, kind: k })} className={`rounded-full border px-2 py-0.5 ${lib.kind === k ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{KIND_WORDS[k][lib.lang]}</button>)}
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {libRows.map((t) => (
                  <div key={t.key} className="rounded-xl border border-border bg-surface2/40 p-3">
                    <div className="flex items-center gap-2"><b className="text-ink">{t.title}</b><span className="text-[10px] text-faint">{t.category === "UTILITY" ? "utility · cheaper" : "marketing"}</span>{have.has(t.key) && <span className="ml-auto rounded-full bg-good/15 px-1.5 py-0.5 text-[10px] font-semibold text-good">in Meta ✓</span>}</div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-muted">{t.body}</p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-faint"><span>{t.vars.map((v, i) => `{{${i + 1}}} = ${v.replace("custom:", "")}`).join(" · ")}</span>
                      <button type="button" disabled={!acc.waba_id} onClick={() => { setF(libraryForm(t)); setCreating(true); setCreateErr(""); }} className="ml-auto rounded-lg border border-brand/40 px-2.5 py-1 text-xs font-semibold text-brand-ink disabled:opacity-50">{have.has(t.key) ? "Use again" : "Use this"}</button></div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-faint">Pressing “Use this” only fills the form below — nothing goes to Meta until you press “Submit for approval”.</p>
            </div>
          )}
        </section>
      )}
      {creating ? (
        <div className="space-y-2 rounded-2xl border border-border bg-surface p-4 text-sm shadow-card">
          <div className="grid grid-cols-2 gap-2">
            <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="name_like_this (lowercase, _)" className={inputCls} />
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={inputCls}><option value="MARKETING">Marketing (offers, promos)</option><option value="UTILITY">Utility (order/booking updates)</option></select>
            <select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })} className={inputCls}><option value="en">English</option><option value="en_US">English (US)</option><option value="hi">Hindi</option><option value="mr">Marathi</option><option value="gu">Gujarati</option><option value="ta">Tamil</option><option value="te">Telugu</option><option value="kn">Kannada</option><option value="bn">Bengali</option><option value="pa">Punjabi</option></select>
            <input value={f.header_text} onChange={(e) => setF({ ...f, header_text: e.target.value })} placeholder="Header (optional, short bold line)" className={inputCls} />
          </div>
          <textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} rows={4} placeholder={"Namaste {{1}} ji! Is hafte {{2}} par special offer hai. Details ke liye reply karein ya call karein."} className={inputCls} />
          {vars > 0 && <input value={f.examples} onChange={(e) => setF({ ...f, examples: e.target.value })} placeholder={`Example values for review, separated by | (${vars} needed) e.g. Rajesh | Aura Plus`} className={inputCls} />}
          <input value={f.footer} onChange={(e) => setF({ ...f, footer: e.target.value })} placeholder="Footer (optional) e.g. Reply STOP to opt out" className={inputCls} />
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-muted">Buttons (up to 3)</div>
            {f.buttons.map((b, i) => (
              <div key={i} className="flex gap-1.5">
                <select value={b.type} onChange={(e) => setF({ ...f, buttons: f.buttons.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)) })} className="rounded-xl border border-border bg-surface px-2 text-xs"><option value="QUICK_REPLY">Quick reply</option><option value="URL">Website link</option><option value="PHONE_NUMBER">Call</option></select>
                <input value={b.text} onChange={(e) => setF({ ...f, buttons: f.buttons.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} placeholder="Button text" className={inputCls} />
                {b.type === "URL" && <input value={b.url ?? ""} onChange={(e) => setF({ ...f, buttons: f.buttons.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} placeholder="https://…" className={inputCls} />}
                {b.type === "PHONE_NUMBER" && <input value={b.url ?? ""} onChange={(e) => setF({ ...f, buttons: f.buttons.map((x, j) => (j === i ? { ...x, url: e.target.value, phone_number: e.target.value } as typeof x : x)) })} placeholder="+91…" className={inputCls} />}
                <button type="button" onClick={() => setF({ ...f, buttons: f.buttons.filter((_, j) => j !== i) })} className="p-1 text-muted" aria-label="Remove"><X className="h-4 w-4" /></button>
              </div>
            ))}
            {f.buttons.length < 3 && <button type="button" onClick={() => setF({ ...f, buttons: [...f.buttons, { type: "QUICK_REPLY", text: "" }] })} className="rounded-lg border border-dashed border-border px-2 py-1 text-xs text-muted">+ Button</button>}
          </div>
          {createErr && <p role="alert" className="text-xs text-danger">{createErr}</p>}
          {(!f.name || !f.body) && !busy && <p className="text-[11px] text-muted">To submit: add the template name and the message text.</p>}
          <div className="flex gap-2"><button type="button" onClick={() => { setCreating(false); setCreateErr(""); }} className="rounded-xl border border-border px-3 py-2 text-xs text-muted">Cancel</button><button type="button" disabled={busy || !f.name || !f.body} onClick={create} className="grad-brand flex-1 rounded-xl py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Submitting to Meta…" : "Submit for approval"}</button></div>
        </div>
      ) : (
        <div className="flex gap-2"><button type="button" disabled={!acc.waba_id} onClick={() => setCreating(true)} className="grad-brand inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus className="h-4 w-4" /> New template</button><button type="button" onClick={load} className="rounded-xl border border-border px-3 py-2 text-xs text-muted" aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button></div>
      )}
      {tpls === null ? <LoaderCircle className="h-5 w-5 animate-spin text-muted" /> : tpls.length === 0 ? <p className="text-xs text-faint">No templates yet. Tap “New template” above to make the first one.</p> : (
        <div className="grid gap-2 md:grid-cols-2">
          {tpls.map((t) => (
            <div key={t.id} className="rounded-xl border border-border bg-surface p-3 text-sm">
              <div className="flex items-center gap-2"><b className="truncate text-ink">{t.name}</b><span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_CLS[t.status] ?? "bg-surface2 text-muted"}`}>{t.status}</span><span className="text-[10px] text-faint">{t.language} · {t.category}</span><button type="button" onClick={() => remove(t.name)} className="ml-auto p-1 text-muted" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button></div>
              <p className="mt-1 whitespace-pre-wrap text-xs text-muted">{bodyOf(t)}</p>
              {rowErr?.name === t.name && <p role="alert" className="mt-1 text-[11px] text-danger">{rowErr.text}</p>}
              {t.rejected_reason && t.rejected_reason !== "NONE" && <p className="mt-1 text-[11px] text-danger">Rejected: {t.rejected_reason}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- broadcast ---------------- */
const STAGES = ["new", "contacted", "interested", "follow_up", "visit_fixed", "visit_done", "converted", "lost"];
function Broadcast({ acc }: { acc: Account }) {
  const [list, setList] = useState<Bc[] | null>(null);
  const [tpls, setTpls] = useState<Tpl[]>([]);
  const [f, setF] = useState({ name: "", template: "", all: true, stages: [] as string[], tags: "", city: "", bought: "" as "" | "30" | "90" | "180" | "never", udhaar: false, params: [] as { source: string; value: string }[], header_image: "", scheduled_at: "" });
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [listErr, setListErr] = useState("");
  const [cancelErr, setCancelErr] = useState<{ id: string; text: string } | null>(null); // Cancel campaign — inside that campaign's card
  const [report, setReport] = useState<{ id: string; data: Report | null; err: string; note: string } | null>(null); // one campaign's report, open under its card
  const audience = useMemo(() => ({ all: f.all, stages: f.stages, tags: f.tags.split(",").map((s) => s.trim()).filter(Boolean), city: f.city.trim(), bought: f.bought, udhaar: f.udhaar }), [f.all, f.stages, f.tags, f.city, f.bought, f.udhaar]);
  const load = useCallback(async () => { const r = await api<{ broadcasts: Bc[] }>("/api/wa-cloud/broadcast"); if (r.ok) { setListErr(""); setList(r.data.broadcasts); } else { setListErr("Could not load your campaigns. Check your internet and try again."); setList((l) => l ?? []); } }, []);
  useEffect(() => { load(); (async () => { const r = await api<{ templates: Tpl[] }>("/api/wa-cloud/templates"); if (r.ok) setTpls(r.data.templates.filter((t) => t.status === "APPROVED")); })(); }, [load]);
  useEffect(() => { const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  const tpl = useMemo(() => tpls.find((t) => `${t.name}|${t.language}` === f.template), [tpls, f.template]);
  const nVars = tpl ? varsOf(tpl) : 0;
  const hasImageHeader = !!tpl?.components.find((c) => c.type === "HEADER" && c.format === "IMAGE");
  useEffect(() => { setF((x) => ({ ...x, params: Array.from({ length: nVars }, (_, i) => x.params[i] ?? { source: i === 0 ? "name" : "custom", value: "" }) })); }, [nVars]);
  useEffect(() => { (async () => { setCount(null); const q = new URLSearchParams({ preview: "1", all: audience.all ? "1" : "0", stages: audience.stages.join(","), tags: audience.tags.join(","), city: audience.city, bought: audience.bought, udhaar: audience.udhaar ? "1" : "0" }); const r = await api<{ count: number }>(`/api/wa-cloud/broadcast?${q}`); setCount(r.ok ? r.data.count : null); })(); }, [audience]);
  async function send() {
    if (!tpl) return; if (!(await confirmSheet({ title: `Send "${tpl.name}" to ${count} customers${f.scheduled_at ? " at the scheduled time" : " now"}?`, ok: "Send", hi: false }))) return;
    setBusy(true); setMsg("");
    const r = await api<{ ok: boolean; total: number; error?: string }>("/api/wa-cloud/broadcast", { method: "POST", json: { name: f.name || tpl.name, template_name: tpl.name, template_lang: tpl.language, params: f.params, header_image: hasImageHeader ? f.header_image : "", audience, scheduled_at: f.scheduled_at ? new Date(f.scheduled_at).toISOString() : undefined } });
    setBusy(false); setMsg(r.ok ? `Queued for ${r.data.total} customers — sending starts within a minute.` : r.data.error || "Failed."); if (r.ok) { setF({ ...f, name: "" }); load(); }
  }
  async function cancel(id: string) {
    setCancelErr(null);
    const r = await api<{ error?: string }>("/api/wa-cloud/broadcast", { method: "PATCH", json: { id, action: "cancel" } });
    if (!r.ok) { setCancelErr({ id, text: r.data?.error || "Could not cancel this campaign. Please try again." }); return; }
    load();
  }
  async function openReport(id: string) {
    if (report?.id === id) { setReport(null); return; }
    setReport({ id, data: null, err: "", note: "" });
    const r = await api<{ report: Report; error?: string }>(`/api/wa-cloud/broadcast?report=${id}`);
    setReport(r.ok ? { id, data: r.data.report, err: "", note: "" } : { id, data: null, err: r.data?.error || "Could not load the report. Please try again.", note: "" });
  }
  /** Only on the owner's press, per campaign: the numbers Meta did not take go again tomorrow at 10:00 IST. */
  async function retry(id: string, n: number) {
    if (!(await confirmSheet({ title: `Send again to the ${n} numbers that failed, tomorrow at 10:00 am?`, body: "Customers who said no are never included.", ok: "Send again", hi: false }))) return;
    const r = await api<{ ok?: boolean; retry?: number; error?: string }>("/api/wa-cloud/broadcast", { method: "PATCH", json: { id, action: "retry" } });
    setReport((x) => (x && x.id === id ? { ...x, note: r.ok ? `✓ ${r.data.retry} numbers queued for tomorrow 10:00 am.` : "", err: r.ok ? "" : r.data?.error || "Could not queue the retry." } : x));
    if (r.ok) load();
  }
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">Send an <b>approved template</b> to many leads at once. Meta charges per marketing conversation (~₹0.8) and limits new numbers to <b>{tierLabel(acc.messaging_limit)}</b>; customers who reply STOP are skipped automatically.</p>
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-4 text-sm shadow-card">
        <h3 className="font-semibold">New campaign</h3>
        {tpls.length === 0 ? <p className="text-xs text-lead">No approved templates yet — create one in the Templates tab.</p> : (
          <>
            <div className="grid gap-2 md:grid-cols-2">
              <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Campaign name (internal)" className={inputCls} />
              <select value={f.template} onChange={(e) => setF({ ...f, template: e.target.value })} className={inputCls}><option value="">Choose template…</option>{tpls.map((t) => <option key={t.id} value={`${t.name}|${t.language}`}>{t.name} ({t.language})</option>)}</select>
            </div>
            {tpl && <pre className="whitespace-pre-wrap rounded-xl bg-surface2/60 p-2.5 text-xs text-ink">{bodyOf(tpl)}</pre>}
            {f.params.map((p, i) => (
              <div key={i} className="flex items-center gap-2 text-xs"><span className="w-10 shrink-0 font-mono text-muted">{`{{${i + 1}}}`}</span>
                <select value={p.source} onChange={(e) => setF({ ...f, params: f.params.map((x, j) => (j === i ? { ...x, source: e.target.value } : x)) })} className="rounded-lg border border-border bg-surface px-2 py-1"><option value="name">Customer first name</option><option value="city">City</option><option value="custom">Fixed text</option></select>
                {p.source === "custom" && <input value={p.value} onChange={(e) => setF({ ...f, params: f.params.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} placeholder="Text" className={inputCls + " py-1"} />}
              </div>
            ))}
            {hasImageHeader && <input value={f.header_image} onChange={(e) => setF({ ...f, header_image: e.target.value })} placeholder="Header image URL (https, jpg/png)" className={inputCls} />}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1"><input type="radio" checked={f.all} onChange={() => setF({ ...f, all: true })} /> All leads</label>
              <label className="inline-flex items-center gap-1"><input type="radio" checked={!f.all} onChange={() => setF({ ...f, all: false })} /> Filter:</label>
              {!f.all && STAGES.map((s) => <button key={s} type="button" onClick={() => setF({ ...f, stages: f.stages.includes(s) ? f.stages.filter((x) => x !== s) : [...f.stages, s] })} className={`rounded-full border px-2 py-0.5 ${f.stages.includes(s) ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{s.replace("_", " ")}</button>)}
              {!f.all && <input value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} placeholder="tags, comma separated" className={inputCls + " max-w-48 py-1"} />}
            </div>
            {/* Segments from the shop's own books (29 Dec 2026): city, last purchase, udhaar. They narrow "All leads" too. */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted">Narrow:</span>
              <input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="City (e.g. Jaipur)" className={inputCls + " max-w-40 py-1"} />
              <select value={f.bought} onChange={(e) => setF({ ...f, bought: e.target.value as typeof f.bought })} className="rounded-lg border border-border bg-surface px-2 py-1"><option value="">Any purchase history</option><option value="30">Bought in last 30 days</option><option value="90">Bought in last 90 days</option><option value="180">Bought in last 6 months</option><option value="never">Never bought (enquiries only)</option></select>
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={f.udhaar} onChange={(e) => setF({ ...f, udhaar: e.target.checked })} /> Only customers with udhaar (pending bill)</label>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-muted">Schedule (optional)</span><input type="datetime-local" value={f.scheduled_at} onChange={(e) => setF({ ...f, scheduled_at: e.target.value })} className={inputCls + " max-w-56 py-1"} /><span className="ml-auto font-semibold text-ink">{count === null ? "…" : `${count} customers`}</span></div>
            <button type="button" disabled={busy || !tpl || !count} onClick={send} className="grad-brand inline-flex w-full items-center justify-center gap-1 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Megaphone className="h-4 w-4" /> {f.scheduled_at ? "Schedule broadcast" : "Send broadcast"}</button>
            {msg && <p className={`text-xs ${/Queued/.test(msg) ? "text-good" : "text-danger"}`}>{msg}</p>}
          </>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Campaigns</h3>
        {listErr && <p role="alert" className="text-xs text-danger">{listErr} <button type="button" onClick={load} className="font-semibold underline">Try again</button></p>}
        {list === null ? <LoaderCircle className="h-5 w-5 animate-spin text-muted" /> : list.length === 0 ? <p className="text-xs text-faint">No campaigns yet. Send the first one from “New campaign” above.</p> : list.map((b) => {
          const pct = b.total ? Math.round(((b.sent + b.failed) / b.total) * 100) : 0;
          return (
            <div key={b.id} className="rounded-xl border border-border bg-surface p-3 text-sm">
              <div className="flex items-center gap-2"><b className="truncate text-ink">{b.name}</b><span className="text-[10px] text-faint">{b.template_name}</span><span className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${b.status === "done" ? "bg-good/15 text-good" : b.status === "sending" ? "bg-ai/10 text-ai" : b.status === "scheduled" ? "bg-lead/15 text-lead" : "bg-surface2 text-muted"}`}>{b.status}</span>{["scheduled", "sending"].includes(b.status) && <button type="button" onClick={() => cancel(b.id)} className="text-[11px] text-danger">Cancel</button>}</div>
              {cancelErr?.id === b.id && <p role="alert" className="mt-1 text-[11px] text-danger">{cancelErr.text}</p>}
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface2"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
              <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-muted"><span>Total <b className="text-ink">{b.total}</b></span><span>Sent <b className="text-ink">{b.sent}</b></span><span>Delivered <b className="text-ink">{b.delivered}</b></span><span>Read <b className="text-good">{b.read}</b></span><span>Failed <b className={b.failed ? "text-danger" : "text-ink"}>{b.failed}</b></span>{b.scheduled_at && b.status === "scheduled" && <span>⏰ {new Date(b.scheduled_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>}
                {b.status !== "scheduled" && <button type="button" onClick={() => openReport(b.id)} className="ml-auto font-semibold text-brand-ink underline">{report?.id === b.id ? "Hide report" : "Report"}</button>}</div>
              {report?.id === b.id && (
                <div className="mt-2 rounded-lg border border-border bg-surface2/40 p-2 text-[11px]">
                  {report.err && <p role="alert" className="text-danger">{report.err}</p>}
                  {report.note && <p className="text-good">{report.note}</p>}
                  {!report.data && !report.err ? <LoaderCircle className="h-4 w-4 animate-spin text-muted" /> : report.data && (
                    <>
                      <div className="flex flex-wrap gap-3 text-muted"><span>Delivered <b className="text-ink">{report.data.delivered}</b>/{report.data.sent}</span><span>Read <b className="text-good">{report.data.read}</b></span><span>Replied <b className="text-brand-ink">{report.data.replied}</b></span><span>Failed <b className={report.data.failed ? "text-danger" : "text-ink"}>{report.data.failed}</b>{report.data.retryable > 0 && <> ({report.data.retryable} can be retried)</>}</span></div>
                      {report.data.failedItems.length > 0 && (
                        <ul className="mt-1.5 max-h-40 space-y-0.5 overflow-auto text-muted">
                          {report.data.failedItems.map((i) => <li key={i.phone} className="flex gap-2"><span className="font-mono text-ink">{i.phone}</span><span className="truncate">{i.name}</span><span className={`ml-auto truncate ${i.retryable ? "text-lead" : "text-faint"}`}>{i.error || "failed"}</span></li>)}
                        </ul>
                      )}
                      {report.data.retryable > 0 && ["done", "failed", "cancelled"].includes(b.status) && (
                        <button type="button" onClick={() => retry(b.id, report.data!.retryable)} className="mt-2 rounded-lg border border-brand/40 px-2.5 py-1 text-xs font-semibold text-brand-ink">Retry {report.data.retryable} failed tomorrow at 10:00 am</button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}

/* ---------------- green tick ---------------- */
function GreenTick({ acc, onRefresh }: { acc: Account | null; onRefresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function refresh() {
    setBusy(true); setErr("");
    const r = await api<{ error?: string }>("/api/wa-cloud/account", { method: "PATCH", json: { refresh: true } });
    setBusy(false);
    if (!r.ok) { setErr(r.data?.error || "Could not re-check with Meta. Please try again."); return; }
    onRefresh();
  }
  const steps = [
    { t: "Business verification in Meta Business Manager", d: "Business settings → Security centre → Start verification. Needs GST / company registration / utility bill with the business name and address. 2-10 days.", ok: !!acc?.verified_name },
    { t: "Display name approved", d: "Your WhatsApp display name must match the verified business. Check WhatsApp Manager → Phone numbers.", ok: acc?.verified_name ? true : false },
    { t: "Good messaging quality", d: "Keep quality rating GREEN: no spam, use templates people opted in for, respect STOP.", ok: acc?.quality_rating === "GREEN" },
    { t: "Two-step verification ON", d: "WhatsApp Manager → Phone numbers → Two-step verification.", ok: undefined },
    { t: "Request Official Business Account (green tick)", d: "WhatsApp Manager → Phone numbers → your number → “Request official business account”. Meta reviews notability (website, press, social presence). Free — never pay an agency for it.", ok: !!acc?.official },
  ];
  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-surface p-4 text-sm shadow-card">
        <div className="flex items-center gap-2"><BadgeCheck className={`h-5 w-5 ${acc?.official ? "text-good" : "text-faint"}`} /><b className="text-ink">{acc?.official ? "Green tick active ✓" : "Green tick not yet"}</b>{acc && <button type="button" disabled={busy} onClick={refresh} className="ml-auto inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs text-muted"><RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Re-check</button>}</div>
        {err && <p role="alert" className="mt-1 text-xs text-danger">{err}</p>}
        {acc && <p className="mt-1 text-xs text-muted">{acc.display_phone} · name: <b>{acc.verified_name || "—"}</b> · quality: <b>{acc.quality_rating || "—"}</b> · limit: <b>{tierLabel(acc.messaging_limit)}</b></p>}
        {!acc && <p className="mt-1 text-xs text-muted">Connect your Cloud API number first. The green tick (Official Business Account) is only possible on the official API, not on the QR/mobile connection.</p>}
      </div>
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-xl border border-border bg-surface p-3 text-sm">
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${s.ok ? "bg-good/15 text-good" : "bg-surface2 text-muted"}`}>{s.ok ? "✓" : i + 1}</span>
            <div><div className="font-semibold text-ink">{s.t}</div><div className="text-xs text-muted">{s.d}</div></div>
          </li>
        ))}
      </ol>
      <p className="text-[11px] text-faint">Tip: the green tick is granted by Meta only; a strong website (your card/website link), consistent business name across Google/Facebook/Instagram and some press or directory listings help the notability check.</p>
    </div>
  );
}
