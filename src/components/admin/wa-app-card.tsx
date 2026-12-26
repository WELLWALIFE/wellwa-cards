"use client";
// Super Admin → Platform settings: Shubhora's own Meta app for WhatsApp. The owner types three things from Meta; the server checks
// them, keeps the secret where no customer can read it, and tells Meta where to send the messages.
import { useEffect, useState } from "react";
import { MessageCircle, RefreshCw, Save } from "lucide-react";
import { adminApi } from "@/lib/admin-client";
import { Badge, Btn, Card, ErrorBox, Field, Toggle, inputCls, toast } from "@/components/admin/ui";

type App = { appId: string; hasSecret: boolean; configId: string; forAll: boolean; webhookAt: string; name: string; webhookUrl: string };
type Hook = { ok: boolean; url: string; missing: string[]; error: string };
type Got = { app: App; webhook: Hook | null; warn?: string; error?: string };

export function WaAppCard() {
  const [app, setApp] = useState<App | null>(null);
  const [hook, setHook] = useState<Hook | null>(null);
  const [f, setF] = useState({ appId: "", secret: "", configId: "" });
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const take = (g: Got) => { setApp(g.app); setHook(g.webhook); setF({ appId: g.app.appId, secret: "", configId: g.app.configId }); };
  useEffect(() => { (async () => { const r = await adminApi<Got>("/api/admin/v2/wa-app"); if (r.ok) take(r.data); else setErr(r.data.error || "Could not load."); })(); }, []);
  async function send(what: string, method: string, json: Record<string, unknown>) {
    setBusy(what); setErr("");
    const r = await adminApi<Got>("/api/admin/v2/wa-app", { method, json });
    setBusy("");
    if (!r.ok) { setErr(r.data.error || "Could not save."); return; }
    take(r.data);
    if (r.data.warn) setErr(r.data.warn); else toast("Saved.");
  }
  const ready = !!(app?.appId && app.hasSecret && app.configId);
  return (
    <Card title={<span className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-brand" /> WhatsApp API (official)</span>}
      sub="Our own Meta app for WhatsApp. With App ID and secret your own number works; with the Configuration ID the button “Connect with Facebook” appears."
      actions={app ? (hook?.ok ? <Badge tone="good" dot>Meta sends us messages</Badge> : app.appId ? <Badge tone="warn" dot>Webhook not set</Badge> : <Badge>Not set</Badge>) : undefined}>
      <form onSubmit={(e) => { e.preventDefault(); void send("save", "PUT", { appId: f.appId, configId: f.configId, ...(f.secret ? { secret: f.secret } : {}) }); }} className="grid gap-3 sm:grid-cols-3" autoComplete="off">
        <Field label="App ID" hint={app?.name ? `Meta app: ${app.name}` : "Meta app, top left"}><input className={inputCls} inputMode="numeric" value={f.appId} onChange={(e) => setF({ ...f, appId: e.target.value })} /></Field>
        <Field label="App secret" hint="App settings → Basic → Show"><input className={inputCls} type="password" autoComplete="new-password" placeholder={app?.hasSecret ? "saved — blank keeps it" : ""} value={f.secret} onChange={(e) => setF({ ...f, secret: e.target.value })} /></Field>
        <Field label="Configuration ID" hint="Later: Facebook Login for Business → Configurations"><input className={inputCls} inputMode="numeric" value={f.configId} onChange={(e) => setF({ ...f, configId: e.target.value })} /></Field>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-3">
          {app?.appId && <Btn icon={RefreshCw} loading={busy === "hook"} onClick={() => void send("hook", "POST", { action: "webhook" })}>Set webhook again</Btn>}
          <Btn type="submit" variant="primary" icon={Save} loading={busy === "save"} disabled={!app || !f.appId}>Check and save</Btn>
        </div>
      </form>
      {err && <div className="mt-3"><ErrorBox>{err}</ErrorBox></div>}
      {hook && !hook.ok && !err && <p className="mt-3 text-xs text-muted">{hook.error || (hook.missing.length ? `Meta does not send us: ${hook.missing.join(", ")}.` : "Meta sends to another address.")}</p>}
      {ready && <div className="mt-4"><Toggle on={!!app?.forAll} disabled={!!busy} onChange={(v) => void send("all", "PUT", { forAll: v })} label="Every customer may connect their number"
        hint="Off: only your own accounts see the button. Turn on after Meta has approved the app (App Review)." /></div>}
    </Card>
  );
}
