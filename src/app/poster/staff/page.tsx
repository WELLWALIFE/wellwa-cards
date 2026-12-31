"use client";
// Staff (owner, 24 Dec 2026): add a person, tick their work, give them a login — one screen, no codes.
import Link from "next/link";
import { limitsWords } from "@/lib/staff-limits";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Copy, KeyRound, LoaderCircle, Pencil, Plus, RefreshCw, Send, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { api, isLoggedIn } from "@/lib/poster-client";
import { openWhatsAppChat } from "@/lib/wa-open";
import { useT } from "@/lib/poster-i18n";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { SITE_URL } from "@/lib/site-url";
import { DESIGNATIONS, STAFF_TASKS, loginMessage, needsLogin, type StaffTask } from "@/lib/staff";
import { addStart, onlyOnRegister, peopleParts } from "@/lib/people-parts";
import type { Member } from "@/lib/gm-team-calc";

type Staff = { id: string; name: string; phone: string; designation: string; email: string; tasks: StaffTask[]; active: boolean; login: boolean; mustChange: boolean; lastLogin: string | null; limits?: { discount_bp?: number; see_cost?: boolean } | null };
type Known = { name: string; phone: string; designation: string };
type Data = { staff: Staff[]; known: Known[]; joined: { name: string; phone: string; active: boolean; joined: boolean }[]; modules: { orders: boolean; jewellery: boolean }; business: string };
type Form = { id: string; name: string; phone: string; designation: string; email: string; tasks: StaffTask[]; password: string; login: boolean; discountPct: string; seeCost: boolean };
const box = "mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const main = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold disabled:opacity-60";
const ten = (p: string) => p.replace(/\D/g, "").slice(-10);
const nice = (p: string) => { const d = ten(p); return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p; };
const EMPTY: Form = { id: "", name: "", phone: "", designation: "", email: "", tasks: [], password: "", login: false, discountPct: "", seeCost: false };

export default function StaffPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState("");
  const [ready, setReady] = useState<{ s: Staff; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [added, setAdded] = useState("");    // the name of the person just added: the next step (their first work) shows until closed
  // The one list out of the app's other lists (api/manager/crew, read only): who is only on the staff register. Not read = not shown.
  const [crew, setCrew] = useState<Member[]>([]);

  const say = useCallback((k?: string) => {
    const t = (en: string, h: string) => (hi ? h : en);
    const m: Record<string, string> = {
      name: t("Type the name.", "नाम लिखें।"), phone: t("Enter a 10-digit mobile number.", "10 अंक का mobile number लिखें।"), email: t("Check the email.", "Email ठीक से लिखें।"),
      tasks: t("Tick at least one work.", "कम से कम एक काम पर tick करें।"), line: t("This is the AI Manager's own number. Enter the person's own number.", "ये AI Manager का number है। इनका अपना number लिखें।"),
      have: t("This mobile is already in your staff.", "ये number आपके staff में पहले से है।"), full: t("The staff list is full.", "Staff की list भर गई है।"),
      short: t("The password needs at least 8 letters or numbers.", "Password में कम से कम 8 अक्षर या अंक रखें।"), easy: t("This password is too easy. Choose another.", "ये password आसान है। दूसरा रखें।"),
      wait: t("Too many changes. Try again in an hour.", "बहुत बदलाव हो गए। एक घंटे बाद करें।"), database: t("This is not ready on your account yet. Please tell Shubhora support.", "यह आपके account पर अभी तैयार नहीं है। कृपया Shubhora support को बताएँ।"), gone: t("This person is no longer in the list.", "ये अब list में नहीं हैं।"),
    };
    return m[k ?? ""] ?? t("Not saved. Check the internet and try again.", "Save नहीं हुआ। Internet देखकर फिर करें।");
  }, [hi]);
  const load = useCallback(async () => {
    const r = await api<Data & { error?: string }>("/api/staff", { fresh: true }).catch(() => null);
    if (r?.ok) { setD(r.data); setErr(""); } else setErr(say(r?.data.error));
    void api<{ team?: { members?: Member[] } }>("/api/manager/crew", { fresh: true }).then((c) => { if (c.ok && Array.isArray(c.data.team?.members)) setCrew(c.data.team.members); }).catch(() => {});
    return r?.ok ? r.data : null;
  }, [say]);
  // ?add=ca (from the books, docs/ca-books.md) opens the form with that work ticked, once. Also ?add=work (from the AI Manager's
  // People), ?add=orders (from Orders) and ?add=crm: the places that used to have an add form of their own (lib/people-parts.ts).
  const asked = useRef(false);
  useEffect(() => { void (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/staff"); return; }
    const got = await load(); const want = asked.current || !got ? null : addStart(new URLSearchParams(location.search).get("add"), got.modules); asked.current = true;
    if (want) setForm({ ...EMPTY, designation: want.designation, tasks: want.tasks });
  })(); }, [router, load]);

  const send = async (key: string, method: string, json: Record<string, unknown> | undefined, path = "/api/staff") => {
    setBusy(key); setErr("");
    const r = await api<{ staff?: Staff; password?: string; workFailed?: boolean; error?: string }>(path, { method, ...(json ? { json } : {}) }).catch(() => null);
    setBusy("");
    if (!r?.ok) { setErr(say(r?.data.error)); return null; }
    if (r.data.staff && r.data.password) { setReady({ s: r.data.staff, password: r.data.password }); setCopied(false); }
    await load();
    if (r.data.workFailed) setErr(T("Saved, but the AI Manager's list did not take it. Open AI Manager → Team.", "Save हो गया, पर AI Manager की list में नहीं जुड़ा। AI Manager → टीम में देखें।"));
    return r.data;
  };
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!form) return;
    const { id, name, phone, designation, email, tasks, password, discountPct, seeCost } = form;
    // Their own limits (lib/staff-limits.ts) only when a bill tick is on; null clears them. Sent on a change only (a new person has none yet).
    const limits = tasks.some((t) => ["bill", "stock", "accounts"].includes(t)) && (discountPct.trim() || seeCost) ? { discount_pct: discountPct.trim() === "" ? null : Number(discountPct), see_cost: seeCost } : null;
    const ok = await send("save", id ? "PATCH" : "POST", { ...(id ? { id, limits } : {}), name, phone, designation, email, tasks, ...(password.trim() ? { password } : {}) });
    if (ok) { setAdded(id || tasks.join() === "ca" ? "" : name.trim()); setForm(null); window.scrollTo({ top: 0 }); }
  }
  const open = (f: Partial<Form>) => { setErr(""); setReady(null); setAdded(""); setForm({ ...EMPTY, ...f }); window.scrollTo({ top: 0 }); };
  const shown = STAFF_TASKS.filter((t) => !t.module || d?.modules[t.module]);
  const pickDesignation = (en: string) => { const p = DESIGNATIONS.find((x) => x.en === en); if (p && form) setForm({ ...form, designation: hi ? p.hi : p.en, tasks: p.tasks }); };
  const toggle = (k: StaffTask) => { if (!form) return; const on = form.tasks.includes(k); setForm({ ...form, tasks: on ? form.tasks.filter((x) => x !== k && !(k === "crm" && x === "crm_all")) : [...form.tasks, k] }); };
  const elsewhere = d ? onlyOnRegister(crew, [...d.staff, ...d.known, ...d.joined].map((x) => x.phone)) : [];
  const message = ready ? loginMessage({ name: ready.s.name, business: d?.business || "Shubhora", phone: ready.s.phone, password: ready.password, url: `${SITE_URL}/login?staff=1`, hi }) : "";

  if (!d) return err ? <div className="space-y-3 py-16 text-center"><p className="text-sm text-danger">{err}</p><button type="button" className={ghost} onClick={() => void load()}><RefreshCw className="h-4 w-4" /> {T("Try again", "फिर से")}</button></div> : <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div><h1 className="text-xl font-bold">Staff</h1><p className="text-sm text-muted">{T("Each person logs in with their mobile and sees only the work you tick.", "हर व्यक्ति अपने mobile से login करेगा और वही देखेगा जिस पर आप tick करेंगे।")}</p></div>
        {!form && <button type="button" onClick={() => open({})} className={`${main} shrink-0`}><Plus className="h-4 w-4" /> {T("Add staff", "Staff जोड़ें")}</button>}
      </div>

      {ready && (
        <section className="space-y-3 rounded-2xl border-2 border-good/40 bg-good/5 p-4">
          <p className="flex items-center gap-2 font-bold"><Check className="h-5 w-5 text-good" /> {T(`${ready.s.name}'s login is ready`, `${ready.s.name} का login तैयार है`)}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm"><dt className="text-muted">Mobile</dt><dd className="font-semibold">{nice(ready.s.phone)}</dd><dt className="text-muted">Password</dt><dd className="select-all font-mono text-base font-bold">{ready.password}</dd></dl>
          <p className="text-xs text-muted">{T("The password shows only now. Send it before you close this.", "Password सिर्फ़ अभी दिखेगा। बंद करने से पहले भेज दें।")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => openWhatsAppChat(ready.s.phone.replace(/\D/g, ""), message)} className={main}><Send className="h-4 w-4" /> {T("Send on WhatsApp", "WhatsApp पर भेजें")}</button>
            <button type="button" onClick={() => void navigator.clipboard.writeText(message).then(() => setCopied(true)).catch(() => setErr(T("Could not copy.", "Copy नहीं हुआ।")))} className={ghost}><Copy className="h-4 w-4" /> {copied ? T("Copied", "Copy हो गया") : "Copy"}</button>
            <button type="button" onClick={() => setReady(null)} className={ghost}>{T("Close", "बंद करें")}</button>
          </div>
        </section>
      )}
      {added && !form && (
        <Link href="/poster/manager/desk?tab=work" className="flex min-h-12 items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-3 text-sm">
          <span className="min-w-0 flex-1"><b className="block">{T(`Next: give ${added} their first work`, `अब: ${added} को पहला काम दें`)}</b><span className="text-muted">{T("In AI Manager, open Work. It reminds them and tells you when it is done.", "AI Manager में “काम” खोलें। वह उन्हें याद दिलाएगा और काम होने पर आपको बताएगा।")}</span></span>
          <ArrowRight className="h-5 w-5 shrink-0 text-brand" aria-hidden />
        </Link>
      )}
      {err && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{err}</p>}

      {form && (
        <form onSubmit={save} className="space-y-4 rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between"><h2 className="font-bold">{form.id ? T("Change staff", "Staff बदलें") : T("Add staff", "Staff जोड़ें")}</h2><button type="button" onClick={() => setForm(null)} aria-label={T("Close", "बंद करें")} className="p-1 text-muted"><X className="h-5 w-5" /></button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">{T("Name", "नाम")}<input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={box} /></label>
            <label className="text-sm font-medium">{T("Mobile number", "Mobile number")}<input required inputMode="tel" maxLength={16} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={box} /></label>
          </div>
          <div>
            <label className="text-sm font-medium">{T("Designation", "पद (designation)")}<input maxLength={40} value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className={box} /></label>
            <div className="mt-2 flex flex-wrap gap-1.5">{DESIGNATIONS.map((x) => { const on = [x.en, x.hi].includes(form.designation); return <button key={x.en} type="button" aria-pressed={on} onClick={() => pickDesignation(x.en)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border"}`}>{hi ? x.hi : x.en}</button>; })}</div>
          </div>
          <fieldset><legend className="text-sm font-medium">{T("Work: tick what they may do", "काम: जो देना है उस पर tick करें")}</legend>
            <div className="mt-2 divide-y divide-border rounded-xl border border-border">{shown.filter((t) => !t.under || form.tasks.includes(t.under)).map((t) => (
              <label key={t.key} className={`flex cursor-pointer items-start gap-3 p-3 ${t.under ? "pl-10" : ""}`}><input type="checkbox" checked={form.tasks.includes(t.key)} onChange={() => toggle(t.key)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]" /><span className="min-w-0 text-sm"><span className="font-semibold"><span aria-hidden>{t.emoji}</span> {hi ? t.hi : t.en}</span><span className="block text-xs text-muted">{hi ? t.noteHi : t.noteEn}</span></span></label>
            ))}</div>
          </fieldset>
          {form.id && form.tasks.some((t) => ["bill", "stock", "accounts"].includes(t)) && (
            <div className="space-y-2 rounded-xl border border-border p-3">
              <p className="text-sm font-medium">{T("Their own limits (optional)", "इनकी अपनी सीमा (ज़रूरी नहीं)")}</p>
              <label className="block text-sm">{T("Discount they may give, % of the bill (empty = the shop's rule)", "कितनी छूट दे सकते हैं, बिल का % (खाली = दुकान का नियम)")}<input inputMode="decimal" value={form.discountPct} onChange={(e) => setForm({ ...form, discountPct: e.target.value.replace(/[^\d.]/g, "").slice(0, 5) })} placeholder="5" className={box} /></label>
              <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={form.seeCost} onChange={(e) => setForm({ ...form, seeCost: e.target.checked })} className="h-5 w-5 accent-[var(--brand)]" />{T("May see the purchase cost and profit", "खरीद दाम और मुनाफ़ा देख सकते हैं")}</label>
            </div>
          )}
          <label className="block text-sm font-medium">{T("Email (if any)", "Email (हो तो)")}<input type="email" maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={box} /></label>
          {needsLogin(form.tasks) && !form.login && <label className="block text-sm font-medium">Password<input value={form.password} autoComplete="off" maxLength={72} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={T("Leave empty: we make one", "खाली छोड़ें: app खुद बना देगा")} className={box} /><span className="mt-1 block text-xs font-normal text-muted">{T("They will make their own the first time they log in.", "पहली बार login करते ही वो अपना नया बनाएँगे।")}</span></label>}
          {form.tasks.length > 0 && !needsLogin(form.tasks) && <p className="rounded-xl bg-surface2 p-3 text-sm text-muted">{T("Only WhatsApp work is ticked, so no login is made.", "सिर्फ़ WhatsApp वाला काम चुना है, इसलिए login नहीं बनेगा।")}</p>}
          <button disabled={!!busy} className={`${main} w-full py-3`}>{busy === "save" && <LoaderCircle className="h-4 w-4 animate-spin" />}{form.id ? T("Save", "Save करें") : T("Create", "बनाएँ")}</button>
        </form>
      )}

      {!form && d.staff.length === 0 && d.known.length === 0 && <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">{T("No staff yet. Tap Add staff.", "अभी कोई staff नहीं है। Staff जोड़ें दबाएँ।")}</p>}
      {!form && d.staff.map((s) => (
        <section key={s.id} className={`space-y-3 rounded-2xl border border-border bg-surface p-4 ${s.active ? "" : "opacity-70"}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><p className="truncate font-bold">{s.name}{s.designation && <span className="font-normal text-muted"> · {s.designation}</span>}</p><p className="text-sm text-muted">{nice(s.phone)}{s.email && ` · ${s.email}`}</p>{limitsWords(s.limits, hi) && <p className="text-xs text-brand-ink">{limitsWords(s.limits, hi)}</p>}</div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${!s.active ? "bg-surface2 text-muted" : "bg-good/15 text-good"}`}>{!s.active ? T("Off", "बंद") : !s.login ? T("WhatsApp only", "सिर्फ़ WhatsApp") : s.lastLogin ? T("On", "चालू") : T("Not logged in yet", "अभी login नहीं किया")}</span>
          </div>
          <p className="flex flex-wrap gap-1.5">{STAFF_TASKS.filter((t) => s.tasks.includes(t.key)).map((t) => <span key={t.key} className="rounded-full bg-surface2 px-2.5 py-1 text-xs"><span aria-hidden>{t.emoji}</span> {hi ? t.hi : t.en}</span>)}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={ghost} onClick={() => open({ id: s.id, name: s.name, phone: ten(s.phone), designation: s.designation, email: s.email, tasks: s.tasks, login: s.login, discountPct: typeof s.limits?.discount_bp === "number" ? String(s.limits.discount_bp / 100) : "", seeCost: !!s.limits?.see_cost })}><Pencil className="h-4 w-4" /> {T("Change", "बदलें")}</button>
            {s.login && s.active && <button type="button" disabled={!!busy} className={ghost} onClick={() => void send(`pw${s.id}`, "PATCH", { id: s.id, password: true })}>{busy === `pw${s.id}` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {T("New password", "नया password")}</button>}
            <button type="button" disabled={!!busy} className={ghost} onClick={() => void send(`on${s.id}`, "PATCH", { id: s.id, active: !s.active })}>{s.active ? T("Switch off", "बंद करें") : T("Switch on", "चालू करें")}</button>
            <button type="button" disabled={!!busy} className={`${ghost} text-danger`} onClick={() => { void confirmSheet({ title: T(`Remove ${s.name}?`, `${s.name} को हटाएँ?`), body: T("Their login ends now. Their customers come back to you and their work stays. To bring them back you add them again.", "इनका login अभी बंद हो जाएगा। इनके ग्राहक आपके पास लौट आएँगे और किया हुआ काम रहेगा। वापस लाने के लिए इन्हें फिर से जोड़ना होगा।"), ok: T("Yes, remove", "हाँ, हटा दें"), danger: true, hi }).then((yes) => { if (yes) void send(`del${s.id}`, "DELETE", undefined, `/api/staff?id=${s.id}`); }); }}><Trash2 className="h-4 w-4" /> {T("Remove", "हटाएँ")}</button>
          </div>
        </section>
      ))}

      {!form && d.known.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-4"><h2 className="text-sm font-bold">{T("In the AI Manager, no login yet", "AI Manager में हैं, login नहीं है")}</h2>
          {d.known.map((k) => <div key={k.phone} className="flex items-center justify-between gap-3"><p className="min-w-0 truncate text-sm">{k.name} <span className="text-muted">· {nice(k.phone)}</span></p><button type="button" className={ghost} onClick={() => open({ name: k.name, phone: ten(k.phone), designation: k.designation, tasks: ["work"] })}>{T("Give a login", "Login दें")}</button></div>)}
        </section>
      )}
      {!form && d.joined.length > 0 && (
        <section className="space-y-1 rounded-2xl border border-border bg-surface p-4"><h2 className="text-sm font-bold">{T("Joined with a code (the old way)", "Code से जुड़े (पुराना तरीका)")}</h2>
          {d.joined.map((j) => <p key={j.phone + j.name} className="text-sm">{j.name} <span className="text-muted">· {nice(j.phone)}{!j.active && ` · ${T("off", "बंद")}`}</span></p>)}
          <p className="text-xs text-muted">{T("They keep working as before. Change them in ", "ये पहले की तरह चलते रहेंगे। इन्हें यहाँ बदलें: ")}<Link href="/poster/crm?s=settings" className="font-semibold text-brand-ink">{T("CRM → Settings", "CRM → सेटिंग")}</Link></p>
        </section>
      )}
      {!form && elsewhere.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-4"><h2 className="text-sm font-bold">{T("Only in Staff records, no login or work yet", "सिर्फ़ Staff के record में हैं, login या काम नहीं है")}</h2>
          {elsewhere.map((k) => <div key={k.key} className="flex items-center justify-between gap-3"><p className="min-w-0 truncate text-sm">{k.name || T("No name", "नाम नहीं")} <span className="text-muted">{k.post && `· ${k.post} `}{k.phone ? `· ${k.phone.slice(0, 5)} ${k.phone.slice(5)}` : `· ${T("no mobile number", "mobile number नहीं है")}`}</span></p>{k.phone && k.name.length >= 2 && <button type="button" className={`${ghost} shrink-0`} onClick={() => open({ name: k.name, phone: k.phone, designation: k.post.slice(0, 40) })}>{T("Give a login or work", "Login या काम दें")}</button>}</div>)}
        </section>
      )}
      {!form && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold">{T("More about your people", "आपके लोगों के बारे में और")}</h2>
          <p className="text-xs text-muted">{T("People are added here, once. These open the rest of their record.", "लोग यहीं जोड़े जाते हैं, एक बार। बाक़ी record यहाँ से खुलता है।")}</p>
          <div className="grid gap-2 sm:grid-cols-2">{peopleParts(d.modules).map((p) => (
            <Link key={p.key} href={p.href} className="flex min-h-12 items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-sm">
              <span aria-hidden className="text-xl">{p.emoji}</span>
              <span className="min-w-0 flex-1"><b className="block">{hi ? p.hi : p.en}</b><span className="block text-xs text-muted">{hi ? p.noteHi : p.noteEn}</span></span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            </Link>
          ))}</div>
        </section>
      )}
    </div>
  );
}
