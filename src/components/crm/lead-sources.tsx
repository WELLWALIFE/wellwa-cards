"use client";
// CRM → Lead sources (owner, 20 Nov 2026: "Google Form, IndiaMART ya jo bhi other lead platform hai, wo add karne ka option, aur kisi bhi
// website se connect kar paaye"). One card per place a lead can come from, each with two or three plain steps and a Copy button; the
// technical page (CRM → Integrations: the raw link, the webhook out) stays for developers. Every way ends at the owner's own link
// (/api/crm/hook/<token>), so a lead from anywhere lands in the same list, marked with where it came from.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, ChevronDown, Copy, FileSpreadsheet, Globe, LoaderCircle, Plug, ShoppingBag, Upload, Zap } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Sheet } from "@/components/crm/crm";
import { AppHelp } from "@/components/poster/field-help";
import { HELP_CRM } from "@/lib/help-texts";

type Info = {
  inbound_url: string;
  indiamart: { on: boolean; last4: string; at: string | null; note: string } | null;
  counts: Record<string, number>;
  error?: string;
};

/** The Shubhora tag (api/crm/tag): one line that copies a website's own enquiry forms into the CRM. */
const tagLine = (hookUrl: string) => `<script src="${hookUrl.replace("/api/crm/hook/", "/api/crm/tag/")}" async></script>`;

function websiteForm(url: string, hi: boolean) {
  const L = hi
    ? { name: "आपका नाम", phone: "मोबाइल नंबर", msg: "आपको क्या चाहिए?", btn: "भेजें", ok: "धन्यवाद! हम जल्द आपसे संपर्क करेंगे। 🙏", bad: "कृपया सही 10 अंकों का मोबाइल नंबर लिखें।" }
    : { name: "Your name", phone: "Mobile number", msg: "What do you need?", btn: "Send", ok: "Thank you! We will contact you soon. 🙏", bad: "Please enter a valid 10-digit mobile number." };
  return `<!-- Shubhora lead form: every enquiry goes straight to your CRM -->
<form id="shubhora-lead" action="${url}" method="post" style="max-width:420px;display:grid;gap:10px;font-family:inherit">
  <input name="name" placeholder="${L.name}" required style="padding:12px;border:1px solid #ccc;border-radius:10px">
  <input name="phone" type="tel" placeholder="${L.phone}" required style="padding:12px;border:1px solid #ccc;border-radius:10px">
  <textarea name="message" rows="3" placeholder="${L.msg}" style="padding:12px;border:1px solid #ccc;border-radius:10px"></textarea>
  <input name="_hp" tabindex="-1" autocomplete="off" style="display:none">
  <button type="submit" style="padding:12px;border:0;border-radius:10px;background:#2f4bd8;color:#fff;font-weight:600">${L.btn}</button>
  <p id="shubhora-lead-msg" style="margin:0"></p>
</form>
<script>
(function(){var f=document.getElementById("shubhora-lead");if(!f)return;f.addEventListener("submit",function(e){e.preventDefault();
var d=new URLSearchParams(new FormData(f));d.append("site",location.href);var m=document.getElementById("shubhora-lead-msg");
fetch(f.action,{method:"POST",body:d}).then(function(r){return r.json()}).then(function(j){if(j&&j.ok){f.reset();m.textContent=${JSON.stringify(L.ok)};}else{m.textContent=${JSON.stringify(L.bad)};}}).catch(function(){m.textContent=${JSON.stringify(L.bad)};});});})();
</script>`;
}

function googleFormScript(url: string) {
  return `// Shubhora: every new answer of this Google Form goes to your CRM.
const HOOK = "${url}";
function onFormSubmit(e) {
  const d = { source: "google form" };
  e.response.getItemResponses().forEach(function (r) {
    const q = r.getItem().getTitle().toLowerCase();
    const a = String(r.getResponse());
    if (!d.phone && /mobile|phone|whatsapp|number|contact|मोबाइल|फ़ोन|फोन|नंबर/.test(q)) d.phone = a;
    else if (!d.name && /name|नाम/.test(q)) d.name = a;
    else if (!d.city && /city|town|area|शहर/.test(q)) d.city = a;
    else d.message = (d.message ? d.message + "\\n" : "") + r.getItem().getTitle() + ": " + a;
  });
  UrlFetchApp.fetch(HOOK, { method: "post", contentType: "application/json", payload: JSON.stringify(d), muteHttpExceptions: true });
}`;
}

function CopyBox({ text, label, code = false }: { text: string; label: string; code?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* the text stays selectable */ } };
  return (
    <div className="space-y-1">
      {code ? <pre className="max-h-40 overflow-auto rounded-xl bg-surface2 p-2.5 text-[10.5px] leading-snug text-ink">{text}</pre>
        : <code className="block truncate rounded-xl bg-surface2 px-2.5 py-2 text-xs text-ink">{text}</code>}
      <button type="button" onClick={() => void copy()} className="min-h-10 inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-brand-ink">
        {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{done ? "Copied ✓" : label}
      </button>
    </div>
  );
}

function Source({ icon, title, sub, count, status, open, onToggle, children }: { icon: ReactNode; title: string; sub: string; count?: number; status?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-3 py-3 text-left">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink">{icon}</span>
        <span className="min-w-0 flex-1"><b className="block text-sm text-ink">{title}</b><span className="block truncate text-xs text-muted">{sub}</span></span>
        {status}
        {!!count && <span className="shrink-0 rounded-full bg-good/15 px-2 py-0.5 text-xs font-bold text-good">{count}</span>}
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="space-y-2.5 border-t border-border px-3 py-3 text-xs text-muted">{children}</div>}
    </div>
  );
}

const Steps = ({ items }: { items: ReactNode[] }) => <ol className="list-decimal space-y-1 pl-4">{items.map((x, i) => <li key={i}>{x}</li>)}</ol>;

/** Facebook lead forms straight into the CRM (Part 6, 18 Dec 2026) — shown only when the server says so (api/crm/fb-leads `show`). */
type FbLeads = {
  show: boolean;
  pages: { page_id: string; page_name: string; connected_at: string; last_lead_at: string | null; last_error: string; subscribed: boolean }[];
  candidates: { page_id: string; page_name: string; taken: boolean }[];
  problems: { leadgen_id: string; status: string; error: string; created_at: string }[];
  failed: number; noPhone: number; waiting: number;
  results?: { page_id: string; name: string; ok: boolean; error?: string }[];
  error?: string;
};

const FB_RETURN: Record<string, [string, string]> = {
  session: ["For your safety, finish the Facebook login in the same browser where you pressed Connect, while logged in to this account. Press Connect again.", "सुरक्षा के लिए Facebook login उसी browser में पूरा करें जहाँ Connect दबाया था, इसी account में login रहते हुए। फिर Connect दबाएँ।"],
  denied: ["Facebook login was cancelled. Press Connect again and allow every permission.", "Facebook login बीच में बंद हुआ। फिर Connect दबाएँ और सारी permissions allow करें।"],
  permission: ["Facebook did not give the lead permissions. Press Connect again and keep every switch ON.", "Facebook ने lead permissions नहीं दीं। फिर Connect दबाएँ और सारे switch ON रखें।"],
  nopages: ["No Facebook Page found on this login. You must be an admin of the Page.", "इस login पर कोई Facebook Page नहीं मिला। आपको Page का admin होना चाहिए।"],
  migration: ["This needs a small server update first (migration 0118). Ask Shubhora support.", "इसके लिए पहले server update चाहिए (migration 0118)। Shubhora support से कहें।"],
  graph: ["Facebook did not answer. Please try again.", "Facebook से जवाब नहीं आया। दोबारा try करें।"],
  nocode: ["Facebook login did not finish. Please try again.", "Facebook login पूरा नहीं हुआ। दोबारा try करें।"],
};

function FbLeadForms({ data, hi, ret, onData }: { data: FbLeads; hi: boolean; ret?: string; onData: (d: FbLeads) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [ticked, setTicked] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(() => {
    const m = ret && ret !== "pick" ? FB_RETURN[ret] : null;
    return m ? { text: hi ? m[1] : m[0], bad: true } : null;
  });
  const when = (iso: string) => new Date(iso).toLocaleString(hi ? "hi-IN" : "en-IN", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" });

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action + String(extra.page_id ?? "")); setMsg(null);
    const r = await api<FbLeads & { url?: string; tried?: number; ok?: boolean }>("/api/crm/fb-leads", { method: "POST", json: { action, ...extra } }).catch(() => null);
    if (action === "connect" && r?.ok && r.data.url) { window.location.assign(r.data.url); return; }
    setBusy("");
    if (!r?.ok) { setMsg({ text: r?.data.error || T("Could not do it. Please try again.", "नहीं हो पाया। दोबारा try करें।"), bad: true }); return; }
    onData({ ...data, ...r.data, show: true });
    if (action === "pick") {
      const bad = (r.data.results ?? []).filter((x) => !x.ok);
      setTicked([]);
      setMsg(bad.length
        ? { text: bad.map((x) => `${x.name}: ${x.error === "taken" ? T("already connected to another Shubhora account — it must be disconnected there first.", "किसी दूसरे Shubhora account से पहले से जुड़ा है — पहले वहाँ से हटाना होगा।") : x.error}`).join(" · "), bad: true }
        : { text: T("✅ Connected. Every new lead from these Pages' forms comes into this CRM by itself.", "✅ जुड़ गया। इन Pages के forms की हर नई lead अपने-आप इस CRM में आएगी।") });
    }
    if (action === "retry") setMsg({ text: T(`Tried ${r.data.tried ?? 0} again.`, `${r.data.tried ?? 0} दोबारा try कीं।`) });
  }

  return (
    <div className="space-y-2">
      <p className="font-semibold text-ink">{T("A — Connect Facebook lead forms (direct)", "A — Facebook lead forms सीधे जोड़ें")}</p>
      {data.pages.map((p) => (
        <div key={p.page_id} className="space-y-0.5 rounded-xl border border-border p-2.5">
          <div className="flex items-center gap-2">
            <b className="min-w-0 flex-1 truncate text-ink">{p.page_name || p.page_id}</b>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${p.subscribed ? "bg-good/15 text-good" : "bg-danger/15 text-danger"}`}>{p.subscribed ? T("Connected", "जुड़ा है") : T("Not connected", "नहीं जुड़ा")}</span>
          </div>
          <p>{T("Last lead", "पिछली lead")}: {p.last_lead_at ? when(p.last_lead_at) : T("none yet", "अभी कोई नहीं")}</p>
          {p.last_error && <p className="font-semibold text-danger">{/^reconnect/.test(p.last_error) ? T("Facebook stopped giving leads to this login — press “Reconnect” below.", "Facebook ने इस login को leads देना बंद कर दिया — नीचे “Reconnect” दबाएँ।") : p.last_error}</p>}
          <button type="button" onClick={() => void act("disconnect", { page_id: p.page_id })} disabled={!!busy} className="text-xs font-semibold text-danger underline disabled:opacity-50">{busy === `disconnect${p.page_id}` ? "…" : T("Disconnect", "हटाएँ")}</button>
        </div>
      ))}
      {data.candidates.length > 0 && (
        <div className="space-y-1.5 rounded-xl bg-surface2/60 p-2.5">
          <p className="font-semibold text-ink">{T("Tick the Pages whose lead forms should come here:", "जिन Pages के lead forms यहाँ आने चाहिए, उन्हें tick करें:")}</p>
          {data.candidates.map((c) => (
            <label key={c.page_id} className={`flex items-center gap-2 ${c.taken ? "opacity-60" : ""}`}>
              <input type="checkbox" disabled={c.taken} checked={ticked.includes(c.page_id)} onChange={(e) => setTicked((t) => (e.target.checked ? [...t, c.page_id] : t.filter((x) => x !== c.page_id)))} />
              <span className="text-ink">{c.page_name || c.page_id}</span>
              {c.taken && <span className="text-xs text-danger">{T("connected to another Shubhora account", "दूसरे Shubhora account से जुड़ा")}</span>}
            </label>
          ))}
          <button type="button" onClick={() => void act("pick", { page_ids: ticked })} disabled={!!busy || !ticked.length} className="rounded-xl grad-brand px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "pick" ? "…" : T("Connect these Pages", "ये Pages जोड़ें")}</button>
        </div>
      )}
      {(data.failed > 0 || data.waiting > 0) && (
        <div className="space-y-1 rounded-xl border border-danger/40 p-2.5">
          {data.failed > 0 && <p className="font-semibold text-danger">{T(`${data.failed} lead${data.failed > 1 ? "s" : ""} could not be fetched — reconnect, then press Retry.`, `${data.failed} lead Facebook से नहीं आ पाईं — Reconnect करें, फिर Retry दबाएँ।`)}</p>}
          {data.waiting > 0 && <p className="font-semibold text-ink">{T(`${data.waiting} lead${data.waiting > 1 ? "s" : ""} waiting — press Retry to bring ${data.waiting > 1 ? "them" : "it"} in.`, `${data.waiting} lead रुकी हुई हैं — लाने के लिए Retry दबाएँ।`)}</p>}
          <button type="button" onClick={() => void act("retry")} disabled={!!busy} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-brand-ink disabled:opacity-50">{busy === "retry" ? "…" : T("Retry", "Retry")}</button>
        </div>
      )}
      {data.noPhone > 0 && (
        <div className="space-y-0.5 rounded-xl border border-border p-2.5">
          <p className="font-semibold text-ink">{T(`${data.noPhone} lead${data.noPhone > 1 ? "s" : ""} had no phone number, so they are not in the list:`, `${data.noPhone} lead में phone नंबर नहीं था, इसलिए list में नहीं हैं:`)}</p>
          {data.problems.filter((p) => p.status === "no_phone").slice(0, 5).map((p) => <p key={p.leadgen_id} className="truncate">{when(p.created_at)} · {p.error.replace(/^no phone\s*·?\s*/, "") || "—"}</p>)}
          <p className="text-xs text-faint">{T("Make “Phone number” a question in your Facebook form.", "अपने Facebook form में “Phone number” का सवाल रखें।")}</p>
        </div>
      )}
      <button type="button" onClick={() => void act("connect")} disabled={!!busy} className="rounded-xl grad-brand px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
        {busy === "connect" ? "…" : data.pages.length ? T("Reconnect / add a Page", "Reconnect / नया Page जोड़ें") : T("Connect Facebook lead forms", "Facebook lead forms जोड़ें")}
      </button>
      <p className="text-xs text-faint">{T("A separate Facebook login that only lets Shubhora read your Pages' form leads — your posting and ads connection stays as it is. Leads go to the CRM of the account you are logged in with now (a franchise or sales team: connect from your sales CRM login).", "एक अलग Facebook login, जो Shubhora को सिर्फ आपके Pages के form leads पढ़ने देता है — posting और ads वाला connection जैसा है वैसा रहेगा। Leads उसी account के CRM में आएँगी जिससे आप अभी login हैं (franchise या sales team: अपने sales CRM login से जोड़ें)।")}</p>
      {msg && <p className={`text-xs font-semibold ${msg.bad ? "text-danger" : "text-good"}`}>{msg.text}</p>}
    </div>
  );
}

export function LeadSourcesSheet({ onClose, onImport, fbReturn }: { onClose: () => void; onImport: () => void; fbReturn?: string }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [info, setInfo] = useState<Info | null>(null);
  const [fbl, setFbl] = useState<FbLeads | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(fbReturn ? "fb" : "website");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ k: string; text: string; bad?: boolean } | null>(null);

  const load = useCallback(async () => {
    const r = await api<Info>("/api/crm/integrations").catch(() => null);
    if (!r?.ok) { setErr(r?.data.error || T("Could not load. Please try again.", "Load नहीं हुआ। दोबारा try करें।")); return; }
    setInfo(r.data);
    // Facebook lead forms: hidden (show false) until the server switch is on and migration 0118 ran — then the card is as before.
    const f = await api<FbLeads>("/api/crm/fb-leads").catch(() => null);
    if (f?.ok && f.data.show) setFbl(f.data);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  const toggle = (k: string) => setOpen((o) => (o === k ? "" : k));
  const n = (...ks: string[]) => ks.reduce((a, k) => a + (info?.counts[k] ?? 0), 0);

  async function sendTest() {
    if (!info) return;
    setBusy("test"); setNote(null);
    const r = await fetch(info.inbound_url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Test lead (delete me)", phone: "9999999999", message: "This is a test from Lead sources.", source: "test" }) }).then((x) => x.json()).catch(() => null);
    setBusy("");
    setNote(r?.ok ? { k: "test", text: T("✅ A test lead is in your list — “Test lead (delete me)”. Delete it after you see it.", "✅ Test lead आपकी list में आ गई — “Test lead (delete me)”। देखकर delete कर दें।") } : { k: "test", text: T("The test did not arrive. Please try again.", "Test नहीं पहुँचा। दोबारा try करें।"), bad: true });
  }

  async function saveKey(off = false) {
    setBusy("im"); setNote(null);
    const r = await api<{ ok?: boolean; error?: string }>("/api/crm/integrations", { method: "PUT", json: { indiamart_key: off ? "" : key.trim() } }).catch(() => null);
    setBusy("");
    if (!r?.ok) { setNote({ k: "im", text: r?.data.error || T("Could not save. Please try again.", "Save नहीं हुआ। दोबारा try करें।"), bad: true }); return; }
    setKey("");
    setNote({ k: "im", text: off ? T("IndiaMART is disconnected.", "IndiaMART हटा दिया गया।") : T("✅ Connected. New IndiaMART enquiries come in every 15 minutes.", "✅ जुड़ गया। IndiaMART की नई enquiries हर 15 मिनट में आएँगी।") });
    void load();
  }

  const url = info?.inbound_url ?? "";
  const im = info?.indiamart;
  const noteOf = (k: string) => note?.k === k && <p className={`text-xs font-semibold ${note.bad ? "text-danger" : "text-good"}`}>{note.text}</p>;

  return (
    <Sheet title={T("Lead sources", "Leads कहाँ से आएँ")} onClose={onClose}>
      {!info ? (err ? <p className="text-xs text-danger">{err}</p> : <LoaderCircle className="mx-auto h-5 w-5 animate-spin text-muted" />) : (
        <div className="space-y-2.5">
          <p className="text-xs text-muted">{T("Connect a place once — every enquiry from it comes into this CRM by itself, marked with where it came from, and you get an alert. The numbers show leads from each place in the last 30 days.",
            "एक बार जोड़ दें — वहाँ की हर enquiry अपने-आप इस CRM में आएगी, साथ में लिखा होगा कि कहाँ से आई, और आपको alert मिलेगा। नंबर = पिछले 30 दिन में वहाँ से आई leads।")}<AppHelp e={HELP_CRM.sources} /></p>

          <Source icon={<Globe className="h-4 w-4" />} title={T("Any website", "कोई भी website")} sub={T("A ready form, or your own form", "तैयार form, या आपका अपना form")} count={n("website")} open={open === "website"} onToggle={() => toggle("website")}>
            <p className="font-semibold text-ink">{T("A — Ready form (easiest)", "A — तैयार form (सबसे आसान)")}</p>
            <Steps items={[
              T("Copy the code below.", "नीचे का code copy करें।"),
              T("On your website, add an “HTML” / “Custom code” block where the form should be (WordPress: Custom HTML block; Wix: Embed code; Blogger: HTML gadget) and paste it.", "अपनी website में जहाँ form चाहिए वहाँ “HTML” / “Custom code” block लगाएँ (WordPress: Custom HTML block; Wix: Embed code; Blogger: HTML gadget) और paste करें।"),
              T("Publish. Fill it once yourself — the lead shows here.", "Publish करें। एक बार खुद भरकर देखें — lead यहाँ दिखेगी।"),
            ]} />
            <CopyBox text={websiteForm(url, hi)} label={T("Copy form code", "Form code copy करें")} code />
            <p className="pt-1 font-semibold text-ink">{T("B — Keep your website as it is: one line", "B — Website जैसी है वैसी रहे: बस एक line")}</p>
            <p>{T("Your website's own forms keep working as they do; this line also copies every enquiry (with a mobile number) into this CRM. Login and payment forms are never read.", "आपकी website के अपने forms पहले जैसे ही चलेंगे; ये line हर enquiry (जिसमें mobile नंबर हो) इस CRM में भी ले आएगी। Login और payment वाले forms कभी नहीं पढ़े जाते।")}</p>
            <Steps items={[
              T("Copy the line below.", "नीचे की line copy करें।"),
              T("Paste it once in your website's header / footer code (WordPress: a “header and footer scripts” plugin; Wix: Settings → Custom code; Shopify: theme.liquid; a custom site: ask your developer to add it before </body>).", "इसे website के header / footer code में एक बार paste करें (WordPress: “header and footer scripts” plugin; Wix: Settings → Custom code; Shopify: theme.liquid; खुद बनी website: developer से </body> से पहले लगवाएँ)।"),
              T("Fill your website's form once with your number — the lead shows here.", "अपनी website का form एक बार अपने नंबर से भरें — lead यहाँ दिखेगी।"),
            ]} />
            <CopyBox text={tagLine(url)} label={T("Copy the line", "Line copy करें")} code />
            <a href={`https://wa.me/?text=${encodeURIComponent(T("Please add this one line to our website, just before </body>, on every page. It only copies enquiry forms to our CRM; nothing on the site changes:\n\n", "कृपया ये एक line हमारी website के हर page पर </body> से ठीक पहले लगा दें। ये सिर्फ enquiry forms को हमारे CRM में copy करती है; website में कुछ नहीं बदलता:\n\n") + tagLine(url))}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink">{T("Send it to my developer on WhatsApp →", "Developer को WhatsApp पर भेजें →")}</a>
            <p className="pt-1 font-semibold text-ink">{T("C — Your own form", "C — आपका अपना form")}</p>
            <p>{T("If your website already has a form, it can send every enquiry straight here. Copy the link below and give it to the person who made your website; they put it in the form as the place the form sends to. The form's boxes must be named: name, phone (needed), message, city.", "अगर आपकी website पर पहले से form है, तो वह हर enquiry सीधे यहाँ भेज सकता है। नीचे का link copy करके website बनाने वाले को दें; वे इसे form में “form कहाँ भेजे” की जगह लगा देंगे। Form के खानों के नाम ये हों: name, phone (ज़रूरी), message, city।")}</p>
            <CopyBox text={url} label={T("Copy my lead link", "मेरा lead link copy करें")} />
            <p className="text-xs text-faint">{T("For the person who made the website (WordPress): Contact Form 7 with the “CF7 to Webhook” plugin, or WPForms / Elementor Forms → “Webhook” → paste the link.", "Website बनाने वाले के लिए (WordPress): Contact Form 7 के साथ “CF7 to Webhook” plugin, या WPForms / Elementor Forms → “Webhook” → link paste करें।")}</p>
          </Source>

          <Source icon={<FileSpreadsheet className="h-4 w-4" />} title="Google Forms" sub={T("Every new answer becomes a lead", "हर नया जवाब एक lead बनेगा")} count={n("google form")} open={open === "gform"} onToggle={() => toggle("gform")}>
            <a href="/poster/google/forms" className="inline-flex min-h-11 items-center rounded-xl grad-brand px-3 py-2 text-xs font-semibold text-white">{T("Let AI make a new Google Form", "नया Google Form AI से बनवाएँ")}</a>
            <p className="text-xs text-faint">{T("A form you have already: join it this way.", "पहले से बना form ऐसे जोड़ें:")}</p>
            <Steps items={[
              T("Open your Google Form → ⋮ (top right) → “Apps Script”.", "अपना Google Form खोलें → ⋮ (ऊपर दाएँ) → “Apps Script”।"),
              T("Delete what is there, paste the code below, press Save (💾).", "वहाँ जो लिखा है हटाएँ, नीचे का code paste करें, Save (💾) दबाएँ।"),
              T("Left side ⏰ “Triggers” → “Add trigger” → function onFormSubmit, event source “From form”, event type “On form submit” → Save → allow access.", "बाएँ ⏰ “Triggers” → “Add trigger” → function onFormSubmit, event source “From form”, event type “On form submit” → Save → access allow करें।"),
              T("The form must ask for a mobile number (a question with “mobile” or “phone” in it).", "Form में mobile number का सवाल होना चाहिए (जिसमें “mobile” या “phone” लिखा हो)।"),
            ]} />
            <CopyBox text={googleFormScript(url)} label={T("Copy script", "Script copy करें")} code />
          </Source>

          <Source icon={<ShoppingBag className="h-4 w-4" />} title="IndiaMART" sub={im?.on ? (im.note || T("Connected", "जुड़ा हुआ है")) : T("Direct connect with your IndiaMART key", "आपकी IndiaMART key से सीधे जुड़ें")} count={n("indiamart")}
            status={im?.on ? <span className="shrink-0 rounded-full bg-good/15 px-2 py-0.5 text-xs font-bold text-good">{T("ON", "चालू")}</span> : undefined} open={open === "im"} onToggle={() => toggle("im")}>
            {im === null ? <p className="text-danger">{T("This is not ready on your account yet. It needs one more step from Shubhora support; please tell them.", "यह आपके account पर अभी तैयार नहीं है। इसके लिए Shubhora support की तरफ़ से एक काम बाकी है; कृपया उन्हें बता दें।")}</p> : im?.on ? (
              <>
                <p>{T(`Connected with the key ending …${im.last4}.`, `…${im.last4} वाली key से जुड़ा है।`)}{im.at ? ` ${T("Last check", "पिछली जाँच")}: ${new Date(im.at).toLocaleString(hi ? "hi-IN" : "en-IN", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" })}.` : ""}</p>
                {im.note && <p className={/wrong|expired|error|could not/i.test(im.note) ? "font-semibold text-danger" : ""}>{im.note}</p>}
                <p className="text-xs text-faint">{T("IndiaMART stops a key that is not used for 7 days, and a new key replaces the old one — if you make a new key, paste it here again.", "IndiaMART 7 दिन इस्तेमाल न हुई key बंद कर देता है, और नई key बनाने पर पुरानी बंद हो जाती है — नई key बनाएँ तो यहाँ फिर paste करें।")}</p>
                <div className="flex gap-2">
                  <input value={key} onChange={(e) => setKey(e.target.value)} placeholder={T("New key (optional)", "नई key (ज़रूरी नहीं)")} className="min-w-0 flex-1 rounded-xl border border-border bg-bg px-3 py-2 font-mono text-xs outline-none focus:border-brand" />
                  <button type="button" onClick={() => void saveKey()} disabled={!!busy || key.trim().length < 12} className="rounded-xl grad-brand px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{T("Save", "Save")}</button>
                </div>
                <button type="button" onClick={() => void saveKey(true)} disabled={!!busy} className="text-xs font-semibold text-danger underline">{T("Disconnect IndiaMART", "IndiaMART हटाएँ")}</button>
              </>
            ) : (
              <>
                <Steps items={[
                  <>{T("Log in at", "यहाँ login करें:")} <a href="https://seller.indiamart.com/leadmanager/crmapi" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-ink underline">seller.indiamart.com → Lead Manager</a> {T("and open the page named “Pull API”.", "और “Pull API” नाम का page खोलें।")}</>,
                  T("Press “Generate Key” and copy the key (it also comes to your email).", "“Generate Key” दबाएँ और key copy करें (key आपके email पर भी आती है)।"),
                  T("Paste it here and press Connect.", "यहाँ paste करें और Connect दबाएँ।"),
                ]} />
                <div className="flex gap-2">
                  <input value={key} onChange={(e) => setKey(e.target.value)} placeholder={T("Paste your IndiaMART key", "अपनी IndiaMART key paste करें")} className="min-w-0 flex-1 rounded-xl border border-border bg-bg px-3 py-2 font-mono text-xs outline-none focus:border-brand" />
                  <button type="button" onClick={() => void saveKey()} disabled={!!busy || key.trim().length < 12} className="rounded-xl grad-brand px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "im" ? "…" : T("Connect", "Connect")}</button>
                </div>
                <p className="text-xs text-faint">{T("IndiaMART gives this key only to its paid sellers. Keep the key private: anyone with it can read your IndiaMART leads.", "IndiaMART यह key सिर्फ़ अपने paid sellers को देता है। Key किसी को न दें: इससे आपकी IndiaMART leads पढ़ी जा सकती हैं।")}</p>
              </>
            )}
            {noteOf("im")}
          </Source>

          <Source icon={<Zap className="h-4 w-4" />} title={T("Facebook / Instagram Lead Ads", "Facebook / Instagram Lead Ads")}
            sub={fbl?.show ? (fbl.pages.length ? T(`Connected · ${fbl.pages.length} Page${fbl.pages.length > 1 ? "s" : ""}`, `जुड़ा है · ${fbl.pages.length} Page`) : T("Connect your lead forms directly", "अपने lead forms सीधे जोड़ें")) : T("Through Zapier, Make or Pabbly", "Zapier, Make या Pabbly से")}
            status={fbl?.show && (fbl.failed > 0 || fbl.noPhone > 0 || fbl.waiting > 0) ? <span className="shrink-0 rounded-full bg-danger/15 px-2 py-0.5 text-xs font-bold text-danger">!</span> : fbl?.show && fbl.pages.length ? <span className="shrink-0 rounded-full bg-good/15 px-2 py-0.5 text-xs font-bold text-good">{T("ON", "चालू")}</span> : undefined}
            count={n("facebook", "instagram", "meta", "facebook lead form")} open={open === "fb"} onToggle={() => toggle("fb")}>
            {fbl?.show && <FbLeadForms data={fbl} hi={hi} ret={fbReturn} onData={setFbl} />}
            {fbl?.show && <p className="pt-1 font-semibold text-ink">{T("B — Or through Zapier / Make / Pabbly", "B — या Zapier / Make / Pabbly से")}</p>}
            <Steps items={[
              T("In Zapier / Make / Pabbly Connect: trigger “Facebook Lead Ads → New lead”, pick your page and form.", "Zapier / Make / Pabbly Connect में: trigger “Facebook Lead Ads → New lead”, अपना page और form चुनें।"),
              T("Action “Webhooks → POST” (Make: HTTP → Make a request) to your lead link.", "Action “Webhooks → POST” (Make: HTTP → Make a request) — आपके lead link पर।"),
              T("Send these fields: name, phone, city, message — and source = facebook.", "ये fields भेजें: name, phone, city, message — और source = facebook।"),
            ]} />
            <CopyBox text={url} label={T("Copy my lead link", "मेरा lead link copy करें")} />
          </Source>

          <Source icon={<Plug className="h-4 w-4" />} title={T("JustDial, TradeIndia, Sulekha, 99acres, others", "JustDial, TradeIndia, Sulekha, 99acres, बाकी")} sub={T("Any platform that can send a lead to a link", "कोई भी platform जो lead किसी link पर भेज सके")} count={n("justdial", "tradeindia", "sulekha", "99acres", "webhook", "zapier", "make", "pabbly")} open={open === "other"} onToggle={() => toggle("other")}>
            <Steps items={[
              T("If the platform has “Webhook / Lead URL / CRM integration” in its settings, paste your lead link there.", "अगर platform की settings में “Webhook / Lead URL / CRM integration” है, तो वहाँ अपना lead link paste करें।"),
              T("If not (JustDial mostly sends leads by email / SMS): use Zapier or Pabbly “Email Parser” → Webhooks POST to your lead link.", "अगर नहीं है (JustDial ज़्यादातर email / SMS से lead भेजता है): Zapier या Pabbly का “Email Parser” → Webhooks POST आपके lead link पर।"),
              T("Add source = the platform's name (justdial, tradeindia…) so you see where each lead came from.", "source = platform का नाम (justdial, tradeindia…) भेजें, ताकि पता चले lead कहाँ से आई।"),
            ]} />
            <CopyBox text={url} label={T("Copy my lead link", "मेरा lead link copy करें")} />
          </Source>

          <Source icon={<Upload className="h-4 w-4" />} title={T("Excel / CSV file", "Excel / CSV file")} sub={T("Old leads from a sheet", "Sheet से पुरानी leads")} count={n("import", "csv")} open={open === "csv"} onToggle={() => toggle("csv")}>
            <p>{T("Upload a sheet with name and mobile columns — all of them come in at once.", "Name और mobile वाली sheet upload करें — सारी leads एक साथ आ जाएँगी।")}</p>
            <button type="button" onClick={onImport} className="rounded-xl grad-brand px-3 py-2 text-xs font-semibold text-white">{T("Import leads", "Leads import करें")}</button>
          </Source>

          <div className="space-y-1.5 rounded-2xl bg-surface2/60 p-3">
            <p className="text-xs text-muted">{T("Check that it works: a test lead goes to your own link and shows in the list.", "जाँच लें: एक test lead आपके link पर जाएगी और list में दिखेगी।")}</p>
            <button type="button" onClick={() => void sendTest()} disabled={!!busy} className="rounded-xl border border-brand px-3 py-2 text-xs font-semibold text-brand-ink disabled:opacity-50">{busy === "test" ? "…" : T("Send a test lead", "Test lead भेजें")}</button>
            {noteOf("test")}
          </div>
          <p className="text-xs text-faint">{T("Keep your lead link private. If it ever leaks, make a new one in CRM → Settings → Integrations (the old one stops).", "अपना lead link किसी को न दें। अगर कहीं leak हो जाए, CRM → Settings → Integrations में नया बना लें (पुराना बंद हो जाएगा)।")}</p>
        </div>
      )}
    </Sheet>
  );
}
