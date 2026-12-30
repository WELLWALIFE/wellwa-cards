"use client";
// E-invoice set-up (owner, 29 Dec 2026): the shop's own GST Suvidha Provider, typed once by the owner. The client secret and the API
// password go to the server and are kept sealed there; this page only learns that they are set. With the set-up whole, every bill gets
// "Make the e-invoice now" and "Make the e-way bill now" (components/mobile/gst-direct.tsx). Sandbox first: nothing real is made.
import { noLoad } from "@/lib/say";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, LoaderCircle, Zap } from "lucide-react";
import { FieldTip } from "@/components/field-tip";
import { card, chipOf, lab, mainBtn, plainBtn } from "@/components/mobile/gst-parts";
import { MsHelp } from "@/components/mobile/page-help";
import { useWorkspace } from "@/components/orders/orders-common";
import { ErrNote } from "@/components/poster/err-note";
import { EINV_RULE } from "@/lib/einvoice";
import type { GspShown } from "@/lib/einvoice-server";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";

type Ans = { gsp: GspShown; gstin: string; gstOn: boolean; error?: string; hi?: string };
type Form = { env: "sandbox" | "production"; irpUrl: string; ewbUrl: string; clientId: string; clientSecret: string; username: string; password: string; pubkey: string };
const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-normal text-ink";

function Gsp() {
  const router = useRouter(), ws = useWorkspace(), asQ = ws.q ? `?${ws.q}` : "";
  const { lang } = useT(); const hi = lang !== "en", tl = hi ? "hi" : "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Ans | null>(null), [err, setErr] = useState(""), [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(""), [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await api<Ans>(`/api/mobile/gst/einvoice?gsp=1${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (!r.ok) { setErr((hi && r.data?.hi) || r.data?.error || noLoad()); return; }
      setErr(""); setD(r.data); const g = r.data.gsp; setF({ env: g.env, irpUrl: g.irpUrl, ewbUrl: g.ewbUrl, clientId: g.clientId, clientSecret: "", username: g.username, password: "", pubkey: "" });
    } catch { setErr(hi ? "इंटरनेट नहीं है।" : "No internet."); }
  }, [ws.q, hi]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  async function act(action: "gsp" | "forget") {
    if (!f) return;
    setBusy(action); setNote(null);
    try {
      const r = await api<{ data?: GspShown; error?: string; hi?: string }>("/api/mobile/gst/einvoice", { method: "POST", json: { as: ws.as || undefined, action, ...(action === "gsp" ? { ...f, provider: "nic" } : {}) } });
      if (!r.ok) setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
      else { setNote({ ok: true, t: action === "gsp" ? T("✅ Saved. Open any bill: the e-invoice and e-way bill buttons are on.", "✅ Save हो गया। कोई भी बिल खोलें: e-invoice और e-way bill के बटन चालू हैं।") : T("✅ Forgotten. Direct e-invoicing is off; the files still work.", "✅ हटा दिया। सीधा e-invoice बंद; files चलती रहेंगी।") }); await load(); }
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }

  if (err) return <ErrNote err={err} />;
  if (!d || !f) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const g = d.gsp, whole = !!(g.irpUrl && g.clientId && g.username && g.hasSecret && g.hasPassword && g.hasKey);
  const box = (label: string, k: keyof Form, x: { secret?: boolean; has?: boolean; tip?: string; tipHi?: string; wide?: boolean; rows?: number } = {}) => (
    <label className={`${lab} ${x.wide ? "sm:col-span-2" : ""}`}>{label}{x.tip && <FieldTip lang={tl} en={x.tip} hi={x.tipHi ?? x.tip} />}
      {x.rows ? <textarea rows={x.rows} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={`${inp} font-mono text-[12px]`} placeholder={x.has ? T("Saved. Paste again only to change it.", "Saved है। बदलना हो तभी दोबारा paste करें।") : "-----BEGIN PUBLIC KEY-----"} />
        : <input type={x.secret ? "password" : "text"} autoComplete="off" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={inp} placeholder={x.has ? T("Saved. Type again only to change it.", "Saved है। बदलना हो तभी दोबारा लिखें।") : ""} />}
    </label>
  );

  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile/gst${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> GST</Link>
      <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold"><Zap className="h-5 w-5 text-brand" /> {T("E-invoice set-up", "E-invoice का set-up")} <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-800">{T("NEW — check with your CA", "नया — CA से जँचवाएँ")}</span></h1>
      <MsHelp k="gstGsp" />
      <p className="text-[13px] text-muted">{hi ? EINV_RULE.hi : EINV_RULE.en}</p>
      {!d.gstOn && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{T("Turn GST on and write your GSTIN in the settings first.", "पहले settings में GST चालू करें और अपना GSTIN लिखें।")} <Link href={`/poster/mobile/settings${asQ}`} className="font-semibold underline">{T("Settings →", "Settings →")}</Link></p>}
      <section className={card}>
        <p className="flex items-center gap-1.5 text-sm font-bold">{whole ? <><Check className="h-4 w-4 text-good" /> {T("Connected", "जुड़ा हुआ")} · {g.env === "production" ? T("production — real", "production — असली") : T("sandbox — nothing real", "sandbox — असली नहीं")}</> : T("Not connected yet", "अभी जुड़ा नहीं")}{d.gstin && <span className="font-mono text-[12px] font-normal text-muted"> · {d.gstin}</span>}</p>
        <div className="flex flex-wrap gap-2">{(["sandbox", "production"] as const).map((e) => <button key={e} type="button" aria-pressed={f.env === e} onClick={() => setF({ ...f, env: e })} className={chipOf(f.env === e)}>{e === "sandbox" ? T("Sandbox (practice)", "Sandbox (अभ्यास)") : T("Production (real)", "Production (असली)")}</button>)}</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {box(T("E-invoice address from your GSP", "GSP का e-invoice address"), "irpUrl", { wide: true, tip: "The https:// address your GSP gives for the e-invoice (IRP) API; its sandbox and production addresses differ.", tipHi: "आपका GSP e-invoice (IRP) API के लिए जो https:// address देता है; sandbox और production के address अलग होते हैं।" })}
          {box(T("E-way bill address from your GSP (if any)", "GSP का e-way bill address (हो तो)"), "ewbUrl", { wide: true, tip: "Needed only for an e-way bill of a bill that has no e-invoice. The e-way bill of an e-invoiced bill goes through the e-invoice address.", tipHi: "सिर्फ़ उस बिल के e-way bill के लिए जिसका e-invoice नहीं है। E-invoice वाले बिल का e-way bill e-invoice address से ही बनता है।" })}
          {box("Client id", "clientId")}
          {box("Client secret", "clientSecret", { secret: true, has: g.hasSecret })}
          {box(T("API user name (einvoice1.gst.gov.in)", "API user name (einvoice1.gst.gov.in)"), "username", { tip: "The API user you made on the e-invoice portal under this GSP — not your GST portal login.", tipHi: "E-invoice portal पर इसी GSP के नीचे बनाया API user — GST portal का login नहीं।" })}
          {box(T("API password", "API password"), "password", { secret: true, has: g.hasPassword })}
          {box(T("The site's public key", "Site की public key"), "pubkey", { wide: true, rows: 4, has: g.hasKey, tip: "A text that begins with -----BEGIN PUBLIC KEY-----, from the e-invoice portal's API page (sandbox and production have their own). The password is sealed with it before it leaves this server.", tipHi: "-----BEGIN PUBLIC KEY----- से शुरू होने वाला text, e-invoice portal के API page से (sandbox और production की अलग-अलग)। Password इसी से seal होकर server से बाहर जाता है।" })}
        </div>
        <p className="text-[12px] text-muted">{T("Kept sealed on the server; never shown again, never sent to a browser. The GST portal's own password is never asked.", "Server पर seal करके रखा जाता है; दोबारा कभी नहीं दिखता, browser को नहीं जाता। GST portal का अपना password कभी नहीं माँगा जाता।")}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!!busy} onClick={() => void act("gsp")} className={mainBtn}>{busy === "gsp" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {T("Save", "Save करें")}</button>
          {(g.clientId || g.hasSecret) && <button type="button" disabled={!!busy} onClick={() => void act("forget")} className={`${plainBtn} text-danger`}>{T("Forget this set-up", "यह set-up हटाएँ")}</button>}
        </div>
        {note && <p role="status" className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
      </section>
      <p className="text-[12px] text-muted">{T("Which GSP? Any that passes the government's own e-invoice API through: Sandbox, MasterGST, GSTZen, Vayana, Cygnet, TaxPro, Alankit and others. Ask your CA which one they use.", "कौन-सा GSP? कोई भी जो सरकार की अपनी e-invoice API सीधे आगे देता है: Sandbox, MasterGST, GSTZen, Vayana, Cygnet, TaxPro, Alankit वग़ैरह। CA से पूछें वे किसे इस्तेमाल करते हैं।")}</p>
    </div>
  );
}

export default function GspPage() { return <Suspense><Gsp /></Suspense>; }
