"use client";
// GST page, last tab: filing GSTR-1 and GSTR-3B step by step (owner, 28 Dec 2026). What stops the return → connect with an OTP → send the
// figures → what the portal shows beside ours → the owner's clear yes and a second OTP → filed, with the ARN. A nil return goes the same
// way with fewer words. Every check and every lock is on the server (/api/mobile/gst/filing, lib/gst-filing-server.ts); this page only asks
// and shows. While no provider is switched on it says so and gives the GSTR-1 file for the GST portal. The portal's password is never
// asked for, and the app never pays: the challan is paid on the GST portal or at the bank.
import { noLoad } from "@/lib/say";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Check, Download, LoaderCircle } from "lucide-react";
import { FieldTip } from "@/components/field-tip";
import { AskCa, card, chipOf, dayOf, headsText, lab, mainBtn, money, plainBtn, saveFile, small, type TabProps, type Words } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { monthName, taxOf } from "@/lib/gst";
import { SEC_KEYS, SEC_NAME, cleanPan, isPaid, type Fix, type ReturnKind, type Same, type Sec } from "@/lib/gst-filing";
import type { FilingAnswer, FilingView, ReturnShown } from "@/lib/gst-filing-server";
import { api } from "@/lib/poster-client";

const NAME: Record<ReturnKind, string> = { gstr1: "GSTR-1", gstr3b: "GSTR-3B" }, KINDS: ReturnKind[] = ["gstr1", "gstr3b"];
const strip = "rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900", steps = "list-decimal space-y-1 pl-5 text-[13px]", fold = "rounded-xl border border-border px-3 py-2", foldHead = "cursor-pointer py-1 text-[13px] font-semibold";
const timeOf = (at: string | null | undefined, hi: boolean) => (at ? new Date(at).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: ReactNode }) {
  return (
    <section className={card}>
      <h2 className="flex items-center gap-2 text-sm font-bold"><span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] ${done ? "bg-good text-white" : "bg-brand-soft text-brand-ink"}`}>{done ? <Check className="h-4 w-4" /> : n}</span>{title}</h2>
      {children}
    </section>
  );
}

/** What has to be put right, or looked at, each with the place where that is done. */
function Fixes({ title, list, hi, q, go }: { title: string; list: Fix[]; hi: boolean; q: string; go: TabProps["go"] }) {
  if (!list.length) return null;
  const cls = "flex min-h-11 w-full items-center justify-between gap-2 py-1.5 text-left text-[13px]", arrow = <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />;
  const to = (href: string) => (q ? `${href}${href.includes("?") ? "&" : "?"}${q.slice(1)}` : href);
  return (
    <div>
      <p className={lab}>{title}</p>
      <ul className="divide-y divide-border">{list.map((f, i) => {
        const t = hi ? f.hi : f.en, tab = f.tab;
        return <li key={i}>{tab ? <button type="button" onClick={() => go(tab)} className={cls}>{t}{arrow}</button> : f.href ? <Link href={to(f.href)} className={cls}>{t}{arrow}</Link> : <p className={cls}>{t}</p>}</li>;
      })}</ul>
    </div>
  );
}

const UNIT: Record<string, [string, string]> = { "4A": ["bill", "बिल"], "5": ["bill", "बिल"], "9B": ["credit note", "credit note"], "13": ["number", "नंबर"] };
/** Table by table. alone = only one side is shown (nothing to compare with yet, or it is done). */
function Lines({ rows, hi, T, alone }: { rows: Same[]; hi: boolean; T: Words; alone?: boolean }) {
  const text = (s: Sec | null, no: string) => (s ? [s.count && UNIT[no] ? `${s.count} ${UNIT[no][hi ? 1 : 0]}${!hi && s.count > 1 ? "s" : ""}` : "", s.taxable ? money(s.taxable) : "", taxOf(s) ? headsText(s) : ""].filter(Boolean).join(" · ") : "") || T("nothing", "कुछ नहीं");
  return (
    <ul className="divide-y divide-border">{rows.map((r, i) => (
      <li key={i} className="py-1.5 text-[13px]">
        <p className="flex items-start justify-between gap-2"><span className="font-semibold">{r.no && <span className="mr-1 font-mono text-[12px] font-normal text-muted">{r.no}</span>}{hi ? r.hi : r.en}</span>
          {!alone && <span className={`shrink-0 text-[12px] font-bold ${r.ok ? "text-good" : r.soft ? "text-amber-700" : "text-danger"}`}>{r.ok ? T("same", "एक जैसा") : r.soft ? T("different, may be filed", "अलग, पर भर सकते हैं") : T("different", "अलग")}</span>}</p>
        {alone || r.ok ? <p className="tabular-nums text-muted">{text(r.ours ?? r.portal, r.no)}</p>
          : <><p><span className="text-muted">{T("Yours", "आपका")}: </span><span className="tabular-nums">{text(r.ours, r.no)}</span></p><p><span className="text-muted">Portal: </span><span className="tabular-nums">{text(r.portal, r.no)}</span></p></>}
      </li>))}</ul>
  );
}

export function GstFiling({ d, hi, T, q, go, reload }: TabProps & { /** the other tabs close what is filed */ reload: () => Promise<void> }) {
  const [v, setV] = useState<FilingView | null>(null), [err, setErr] = useState(""), [picked, setPicked] = useState<ReturnKind | null>(null);
  const [busy, setBusy] = useState(""), [note, setNote] = useState<{ ok: boolean; t: string } | null>(null), [paused, setPaused] = useState(false);
  const [user, setUser] = useState<string | null>(null), [asked, setAsked] = useState(false), [otp, setOtp] = useState("");
  const [yes, setYes] = useState(false), [pan, setPan] = useState<string | null>(null), [signing, setSigning] = useState(false), [code, setCode] = useState("");
  const kind: ReturnKind = picked ?? (v?.gstr1.at?.state === "filed" ? "gstr3b" : "gstr1");

  const load = useCallback(async () => {
    try {
      const r = await api<FilingView & { error?: string; hi?: string }>(`/api/mobile/gst/filing?month=${d.month}${q ? `&${q.slice(1)}` : ""}`, { fresh: true });
      if (!r.ok) { setErr((hi && r.data?.hi) || r.data?.error || noLoad()); return; }
      setErr(""); setV(r.data);
    } catch { setErr(hi ? "इंटरनेट नहीं है।" : "No internet."); }
  }, [d.month, q, hi]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  /** One step, then what the server says about the return. quiet = the page asks by itself how far the portal is. */
  const act = useCallback(async (action: string, body: Record<string, unknown> = {}, quiet = false): Promise<ReturnShown | true | null> => {
    if (!quiet) { setBusy(action); setNote(null); setPaused(false); setPicked(kind); }
    let out: ReturnShown | true | null = null;
    try {
      const r = await api<FilingAnswer>("/api/mobile/gst/filing", { method: "POST", json: { as: new URLSearchParams(q).get("as") || undefined, month: d.month, action, kind, ...body } }), at = r.data?.at;
      const say = r.ok ? r.data?.note && (hi ? r.data.note.hi : r.data.note.en) : (hi && r.data?.hi) || r.data?.error || (hi ? "यह नहीं हो पाया। दोबारा कोशिश करें।" : "That did not work. Try again.");
      if (say) setNote({ ok: r.ok, t: say });
      if (r.ok) { out = at ?? true; if (at) setV((o) => o && { ...o, [kind]: { ...o[kind], at: { ...at, changed: at.changed ?? o[kind].at?.changed } } }); if (at && (at.state === "filed" || action === "file" || action === "look")) void reload(); }
      else if (quiet) setPaused(true);
      if (!at) await load();
    } catch {
      setNote({ ok: false, t: action === "file" ? (hi ? "जवाब नहीं पहुँचा। दोबारा न भरें, पहले नीचे देखें कि return कहाँ तक पहुँची।" : "The answer did not come through. Do not file again. Look below first where the return stands.") : hi ? "इंटरनेट नहीं है।" : "No internet." });
      if (quiet) setPaused(true); else await load();
    }
    if (!quiet) setBusy("");
    return out;
  }, [kind, d.month, q, hi, load, reload]);

  const at = v?.[kind].at ?? null, linked = !!v?.link?.until, waiting = at?.state === "sending" && linked && !paused;
  useEffect(() => {
    if (!waiting) return;
    let runs = false, n = 0;
    const t = setInterval(async () => { if (runs || document.visibilityState !== "visible") return; if (++n > 40) { setPaused(true); return; } runs = true; await act("check", {}, true); runs = false; }, 12_000);
    return () => clearInterval(t);
  }, [waiting, act]);

  const spin = (what: string) => busy === what && <LoaderCircle className="h-4 w-4 animate-spin" />;
  const told = note && <p role="status" className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>;
  if (err || !v) return <div className="space-y-3 py-6 text-center">{note?.t !== err && told}{err ? <><p className="font-semibold">{err}</p><button type="button" onClick={() => void load()} className={plainBtn}>{T("Try again", "दोबारा कोशिश करें")}</button></> : <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-muted" />}</div>;

  const side = v[kind], name = NAME[kind], state = at?.state ?? "new", month = monthName(d.month, hi), nil = side.nil, free = !busy;
  const open = state !== "filed" && state !== "filing" && state !== "unsure", go1 = open && !side.stops.length, may = v.on && v.owner;
  const sent = state === "ready" || state === "differs", stale = sent && (!!at?.changed || at?.nil !== nil), due = at?.due ?? null, toPay = due?.open ?? 0, paid = isPaid(due);
  // The locked sales of a GSTR-3B are compared before anything goes there: when they differ, nothing was sent.
  const held = kind === "gstr3b" && state === "differs" && !due && !stale;
  const mine: Same[] = kind === "gstr1" ? SEC_KEYS.flatMap((k) => (v.gstr1.secs[k] ? [{ ...SEC_NAME[k], ours: v.gstr1.secs[k] ?? null, portal: null, ok: true }] : [])) : [];
  // A yes is given to the figures on the screen: other figures need a new one.
  const send = () => { setYes(false); setSigning(false); setCode(""); void act("send", { nil }); }, look = () => void act("look");
  const lookBtn = <button type="button" disabled={!free} onClick={look} className={plainBtn}>{spin("look")}{T("Is it filed?", "भरी गई क्या?")}</button>;
  const panNow = cleanPan(pan ?? v.pan), codeOk = /^\d{4,8}$/.test(code), userNow = (user ?? v.link?.username ?? "").trim();
  const show = (k: ReturnKind) => { setPicked(k); setNote(null); setYes(false); setSigning(false); setCode(""); };

  async function askOtp() { if (await act("otp", { username: userNow })) { setAsked(true); setNote({ ok: true, t: T("An OTP has come to the mobile and e-mail kept on the GST portal.", "GST portal पर दर्ज मोबाइल और e-mail पर OTP आया है।") }); } }
  async function connect() { const ok = await act("connect", { otp }); setOtp(""); if (ok) setAsked(false); }
  async function askSign() { if (await act("fileOtp", { pan: panNow })) { setSigning(true); setNote({ ok: true, t: T("The OTP for filing has come to the mobile and e-mail of the person who signs.", "Return भरने का OTP, हस्ताक्षर करने वाले के मोबाइल और e-mail पर आया है।") }); } }
  async function file() {
    if (!(await confirmSheet({ hi, title: T(`File ${name} of ${month}?`, `${month} की ${name} भर दें?`), body: T(`GSTIN ${d.gstin}. Once filed it cannot be changed, neither here nor on the portal.`, `GSTIN ${d.gstin}। भरने के बाद यह न यहाँ बदली जा सकती है, न portal पर।`), ok: T("Yes, file it", "हाँ, भर दें") }))) return;
    const r = await act("file", { nil, pan: panNow, otp: code, yes }); setCode("");
    if (r && r !== true && r.state !== "ready") { setSigning(false); setYes(false); window.scrollTo({ top: 0 }); }
  }
  async function getFile() {
    setBusy("get"); setNote(null);
    try {
      const r = await api<{ name?: string; text?: string; error?: string; hi?: string }>(`/api/mobile/gst/filing?month=${d.month}&file=gstr1${q ? `&${q.slice(1)}` : ""}`, { fresh: true });
      if (r.ok && r.data?.name && r.data.text) saveFile(r.data.name, r.data.text); else setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not make the file.", "File नहीं बनी।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }

  /** GSTR-1 without a connection: the file for the portal. Uploading it does not file anything. */
  const byFile = nil ? <p className="text-[13px]">{T("On the GST portal: Services → Returns → Returns Dashboard, choose the month, open GSTR-1 with PREPARE ONLINE, tick “File Nil GSTR-1”, then FILE STATEMENT.", "GST portal पर: Services → Returns → Returns Dashboard, महीना चुनें, GSTR-1 को PREPARE ONLINE से खोलें, “File Nil GSTR-1” पर निशान लगाएँ, फिर FILE STATEMENT।")}</p> : (
    <>
      <button type="button" disabled={!free} onClick={() => void getFile()} className={v.on ? plainBtn : mainBtn}>{busy === "get" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{T("GSTR-1 file for the portal", "Portal के लिए GSTR-1 की file")}</button>
      <ol className={steps}>
        <li>{T("Sign in at gst.gov.in yourself. Services → Returns → Returns Dashboard, choose the month.", "gst.gov.in पर ख़ुद login करें। Services → Returns → Returns Dashboard, महीना चुनें।")}</li>
        <li>{T("On the GSTR-1 box press PREPARE OFFLINE, then Choose File, and pick this file. The portal needs some minutes to read it.", "GSTR-1 वाले डिब्बे पर PREPARE OFFLINE दबाएँ, फिर Choose File से यह file चुनें। Portal को पढ़ने में कुछ मिनट लगते हैं।")}</li>
        <li>{T("If it says “Processed with error”, take its error report to your CA.", "“Processed with error” दिखे तो portal की error report अपने CA को दिखाएँ।")}</li>
        <li>{T("Then open it with PREPARE ONLINE, compare the totals with these, press Generate Summary, and file there.", "फिर PREPARE ONLINE से खोलें, जोड़ यहाँ से मिलाएँ, Generate Summary दबाएँ और वहीं से return भरें।")}</li>
      </ol>
      <p className="text-[13px] font-semibold">{T("Uploading the file does not file the return.", "सिर्फ़ file upload करने से return नहीं भर जाती।")}</p>
    </>
  );
  const connectForm = (
    <>
      <details className={fold}><summary className={foldHead}>{T("First time? Switch this on at the GST portal", "पहली बार? GST portal पर यह चालू करें")}</summary>
        <ol className={steps}>
          <li>{T("Sign in at gst.gov.in yourself. The app never asks for that password.", "gst.gov.in पर ख़ुद login करें। App वह password कभी नहीं माँगता।")}</li>
          <li>{T("My Profile → Quick Links → Manage API Access.", "My Profile → Quick Links → Manage API Access।")}</li>
          <li>{T("Enable API Request: Yes. Choose the service that Shubhora support tells you and 30 days, then confirm.", "Enable API Request: Yes करें। Shubhora support जो service बताए वह और 30 दिन चुनें, फिर confirm करें।")}</li>
        </ol></details>
      <label className={lab}>{T("Your user name on the GST portal (not the password)", "GST portal वाला आपका user name (password नहीं)")}<input className={`${small} mt-0.5 min-h-11 w-full`} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={50} value={user ?? v.link?.username ?? ""} onChange={(e) => setUser(e.target.value)} /></label>
      {asked && <label className={lab}>OTP<input className={`${small} mt-0.5 min-h-11 w-full tracking-widest`} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} /></label>}
      <div className="flex flex-wrap gap-2">
        {asked && <button type="button" disabled={!free || otp.length < 4} onClick={() => void connect()} className={mainBtn}>{spin("connect")}{T("Connect", "जोड़ें")}</button>}
        <button type="button" disabled={!free || userNow.length < 3} onClick={() => void askOtp()} className={asked ? plainBtn : mainBtn}>{spin("otp")}{asked ? T("Send a new OTP", "नया OTP भेजें") : T("Send OTP", "OTP भेजें")}</button>
      </div>
    </>
  );
  const connected = linked && <p className="flex flex-wrap items-center justify-between gap-2 text-[13px]"><span>{T(`Connected as ${v.link?.username} until ${timeOf(v.link?.until, false)}`, `${v.link?.username} से जुड़ा है, ${timeOf(v.link?.until, true)} तक`)}</span><button type="button" disabled={!free} onClick={() => void act("disconnect")} className={plainBtn}>{spin("disconnect")}{T("Disconnect", "जुड़ाव हटाएँ")}</button></p>;

  /** GSTR-3B: what is to be paid, and that it is paid on the portal. */
  const paying = due && (
    <div className={toPay > 0 ? strip : "text-[13px]"}>
      {toPay > 0 ? <>
        <p className="font-bold">{T(`Still open on the portal: ${money(toPay)} (credit not used yet)`, `Portal पर अभी बाकी: ${money(toPay)} (credit अभी नहीं लगा)`)}</p>
        <p>{T(`By our working ${money(d.sum.toPay)} is to be paid in money`, `हमारे हिसाब से पैसे से ${money(d.sum.toPay)} भरना है`)}{due.interest + due.fee > 0 ? T(`, and the portal adds interest ${money(due.interest)} and late fee ${money(due.fee)}.`, `, और portal ब्याज ${money(due.interest)} और late fee ${money(due.fee)} जोड़ता है।`) : T(".", "।")} {T("The app never pays. Do this on the GST portal:", "App कभी पैसे नहीं भरता। GST portal पर यह करें:")}</p>
        <ol className={`${steps} mt-1`}>
          <li>{T("Open GSTR-3B of this month and press PROCEED TO PAYMENT.", "इस महीने की GSTR-3B खोलें और PROCEED TO PAYMENT दबाएँ।")}</li>
          <li>{T("If money is missing there, press CREATE CHALLAN and pay it from your bank.", "वहाँ पैसे कम हों तो CREATE CHALLAN दबाएँ और अपने bank से भरें।")}</li>
          <li>{T("Press MAKE PAYMENT/POST CREDIT TO LEDGER, also when nothing is to be paid in money. After this GSTR-3B cannot be changed any more.", "MAKE PAYMENT/POST CREDIT TO LEDGER दबाएँ, तब भी जब पैसे से कुछ नहीं भरना। इसके बाद GSTR-3B नहीं बदली जा सकती।")}</li>
          <li>{T("If “Tax Liability Breakup, As Applicable” is shown, open it and save it.", "“Tax Liability Breakup, As Applicable” दिखे तो उसे खोलकर save करें।")}</li>
          <li>{T("Come back here and press “Compare again”.", "वापस यहाँ आकर “दोबारा मिलाएँ” दबाएँ।")}</li>
        </ol></> : <p className="font-semibold text-good">{paid ? T("Nothing is open on the portal: the tax is paid.", "Portal पर कुछ बाकी नहीं: tax भरा जा चुका है।") : T("There is nothing to pay for this month.", "इस महीने कुछ नहीं भरना है।")}</p>}
    </div>
  );
  const differs = <p className={strip}>{nil ? T("The portal has something for this month, so it is not a nil return. Look at the bills and purchases of this month, or ask your CA.", "Portal पर इस महीने का कुछ है, इसलिए यह nil return नहीं है। इस महीने के बिल और ख़रीद देखें, या CA से पूछें।")
    : paid ? T("The tax is already paid on the portal, so GSTR-3B there cannot be changed any more. Look at the difference with your CA, file it on the portal, then press “Is it filed?”.", "Portal पर tax भरा जा चुका है, इसलिए वहाँ GSTR-3B अब नहीं बदलती। यह फ़र्क़ अपने CA के साथ देखें, portal पर ही भरें, फिर “भरी गई क्या?” दबाएँ।")
    : kind === "gstr1" ? T("The portal holds something that did not come from this app, or not all of it arrived. If nothing else belongs there, press RESET on the GSTR-1 page of the portal (it deletes all of this month's details there) and send the figures again. If your CA has typed something there, ask first.", "Portal पर कुछ ऐसा है जो इस app से नहीं गया, या सब कुछ पहुँचा नहीं। वहाँ और कुछ नहीं होना चाहिए, तो portal के GSTR-1 page पर RESET दबाएँ (इससे इस महीने की वहाँ भरी सारी जानकारी हटती है) और आँकड़े दोबारा भेजें। CA ने वहाँ कुछ भरा हो, तो पहले उनसे पूछें।")
    : T("The portal takes the sales of GSTR-3B from the GSTR-1 that was filed, and they cannot be changed here. If that GSTR-1 was wrong, it is put right with GSTR-1A on the portal before GSTR-3B is filed. Do that with your CA.", "Portal, GSTR-3B की बिक्री भरी हुई GSTR-1 से लेता है, और वह यहाँ नहीं बदलती। वह GSTR-1 ग़लत थी, तो GSTR-3B से पहले portal पर GSTR-1A से ठीक होती है। यह अपने CA के साथ करें।")}</p>;
  const leftOut = nil ? (kind === "gstr1" ? T(`In ${month} I sold nothing, no goods came back, and I took no advance.`, `${month} में मैंने कुछ नहीं बेचा, कोई माल वापस नहीं आया और कोई advance नहीं लिया।`) : T(`In ${month} I sold nothing, bought nothing with GST, and have no GST to pay.`, `${month} में मैंने कुछ नहीं बेचा, GST वाली कोई ख़रीद नहीं की और कोई GST नहीं भरना है।`))
    : kind === "gstr1" ? T("There were no exports, no sales to SEZ units or through online marketplaces, no advances, no cess and no corrections of earlier months: those are not in it.", "इस महीने export, SEZ या online marketplace की बिक्री, advance, cess या पिछले महीनों का सुधार नहीं था: ये इसमें नहीं हैं।")
    : T("Imports, credit shared by a head office (ISD), rules 42 and 43 and cess are not in it.", "विदेश से ख़रीद, head office से बँटा credit (ISD), नियम 42 व 43 और cess इसमें नहीं हैं।");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">{KINDS.map((k) => { const s = v[k].at?.state; return <button key={k} type="button" aria-pressed={kind === k} disabled={!free} onClick={() => show(k)} className={chipOf(kind === k)}>{NAME[k]} · {k === "gstr1" ? T("sales", "बिक्री") : T("tax", "tax")}{s === "filed" ? " ✓" : s === "filing" || s === "unsure" ? " ?" : ""}</button>; })}</div>
      {v.test && <p className={strip}><b>{T("Test: ", "Test: ")}</b>{T("this is the provider's test system. Nothing real is filed.", "यह provider का test system है। असली return नहीं भरी जाती।")}</p>}
      {(note?.ok || state !== "filed") && told}

      {state === "filed" && at && (
        <section className="space-y-2 rounded-2xl border-2 border-good/40 bg-surface p-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-good"><Check className="h-5 w-5" aria-hidden /> {T(`${name} of ${month} is filed`, `${month} की ${name} भरी जा चुकी है`)}</h2>
          <p className="text-sm">{at.arn ? <>ARN: <b className="select-all font-mono">{at.arn}</b></> : <>{T("The portal gives the ARN after some minutes.", "Portal कुछ मिनट बाद ARN देता है।")}{at.ack && ` Reference: ${at.ack}`}</>}</p>
          <p className="text-[13px] text-muted">{[dayOf(at.filed_on ?? "", hi), at.filed_by_name ? T(`filed by ${at.filed_by_name}`, `${at.filed_by_name} ने भरी`) : T("filed on the GST portal", "GST portal पर भरी गई"), at.nil ? T("nil return", "nil return") : ""].filter(Boolean).join(" · ")}</p>
          {!at.arn && may && (linked ? lookBtn : <details className={fold}><summary className={foldHead}>{T("Get the ARN from the portal", "Portal से ARN लाएँ")}</summary><div className="space-y-2 pt-1">{connectForm}</div></details>)}
          {!!at.rows?.length && <details className={fold}><summary className={foldHead}>{at.filed_by_name ? T("The figures that were filed", "जो आँकड़े भरे गए") : T("The figures sent from here", "यहाँ से भेजे गए आँकड़े")}</summary><Lines rows={at.rows} hi={hi} T={T} alone /></details>}
          {at.changed && <p className={strip}>{T("The bills or purchases of this month have changed since. The filed return stays as it was; ask your CA how that goes into a later month.", "इसके बाद इस महीने के बिल या ख़रीद बदले हैं। भरी हुई return वैसी ही रहती है; यह बदलाव आगे के महीने में कैसे जाएगा, CA से पूछें।")}</p>}
          {kind === "gstr1" && v.gstr3b.at?.state !== "filed" && <button type="button" onClick={() => show("gstr3b")} className={mainBtn}>{T("Next: GSTR-3B", "अब GSTR-3B")} <ArrowRight className="h-4 w-4" /></button>}
        </section>
      )}

      {(state === "filing" || state === "unsure") && (
        <section className="space-y-2 rounded-2xl border-2 border-amber-300 bg-surface p-3">
          <h2 className="text-base font-bold">{T("Do not file again", "दोबारा न भरें")}</h2>
          <p className="text-sm">{T(`No clear answer has come from the GST portal on ${name} of ${month}. It may be filed already. Wait some minutes, then press “Is it filed?”.`, `${month} की ${name} पर GST portal से साफ़ जवाब नहीं आया। हो सकता है वह भर चुकी हो। कुछ मिनट रुकें, फिर “भरी गई क्या?” दबाएँ।`)}</p>
          {!may ? <p className="text-[13px] text-muted">{v.on ? T("Only the owner of this account can do this.", "यह सिर्फ़ इस account के मालिक कर सकते हैं।") : T("Look on the GST portal: Services → Returns → Track Return Status.", "GST portal पर देखें: Services → Returns → Track Return Status।")}</p> : linked ? lookBtn : connectForm}
        </section>
      )}

      {open && (
        <Step n={1} title={T("Before you file", "भरने से पहले")} done={!side.stops.length}>
          {nil && !side.stops.length && <p className="text-sm">{kind === "gstr1" ? T(`No sale and no goods back in ${month}. The return is filed all the same, as “nil”.`, `${month} में कोई बिक्री या वापसी नहीं। फिर भी return भरी जाती है, “nil”।`) : T(`No sale, no purchase and no credit in ${month}. The return is filed all the same, as “nil”.`, `${month} में कोई बिक्री, ख़रीद या credit नहीं। फिर भी return भरी जाती है, “nil”।`)}</p>}
          <Fixes title={T("Put these right first", "पहले ये ठीक करें")} list={side.stops} hi={hi} q={q} go={go} />
          <Fixes title={T("Look at these", "ये देख लें")} list={side.looks} hi={hi} q={q} go={go} />
          {!side.stops.length && !side.looks.length && <p className="text-sm font-semibold text-good">{T("Nothing stops it.", "कोई रुकावट नहीं।")}</p>}
          {mine.length > 0 && <details className={fold}><summary className={foldHead}>{T("The figures of this return, by table", "इस return के आँकड़े, table के हिसाब से")}</summary><Lines rows={mine} hi={hi} T={T} alone /></details>}
          {kind === "gstr3b" && !nil && <button type="button" onClick={() => go("pay")} className={plainBtn}>{T("See the figures in “To pay”", "आँकड़े “कितना भरना है” में देखें")} <ArrowRight className="h-4 w-4" /></button>}
        </Step>
      )}

      {open && !v.on && (
        <section className={card}>
          <h2 className="text-sm font-bold">{T("Direct filing from the app is not switched on yet", "App से सीधे return भरना अभी चालू नहीं है")}</h2>
          <p className="text-sm">{kind === "gstr1" ? T("Until then you file on the GST portal; the app makes the figures ready.", "तब तक आप GST portal पर भरें; आँकड़े app तैयार कर देता है।") : T("Until then you file on the GST portal. It fills in the sales from GSTR-1 and the credit from GSTR-2B by itself. Compare them with the tab “To pay”, pay, and file there.", "तब तक आप GST portal पर भरें। वह बिक्री GSTR-1 से और credit GSTR-2B से ख़ुद भरता है। उन्हें “कितना भरना है” से मिलाएँ, tax भरें और वहीं से return भरें।")}</p>
          {kind === "gstr1" && !side.stops.length && byFile}
        </section>
      )}
      {go1 && v.on && !v.owner && <p className={strip}>{T("Only the owner of this account can file a return, from their own login.", "Return सिर्फ़ इस account के मालिक, अपने login से भर सकते हैं।")}</p>}

      {go1 && may && (
        <>
          <Step n={2} title={T("Connect with the GST portal", "GST portal से जोड़ें")} done={linked}>{linked ? connected : connectForm}</Step>
          {linked && (
            <Step n={3} title={nil ? T("Ask the portal", "Portal से पूछें") : T("Send the figures", "आँकड़े भेजें")} done={sent && !stale && !held}>
              {state === "sending" ? (
                <>
                  <p className="flex items-center gap-2 text-sm">{!paused && <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />}{T("The GST portal is reading the figures. This mostly takes one or two minutes. You may leave this page and come back.", "GST portal आँकड़े पढ़ रहा है। इसमें अक्सर एक-दो मिनट लगते हैं। आप यह page छोड़कर बाद में आ सकते हैं।")}</p>
                  <button type="button" disabled={!free} onClick={() => void act("check")} className={plainBtn}>{spin("check")}{T("Look now", "अभी देखें")}</button>
                </>
              ) : (
                <>
                  {stale && <p className={strip}>{paid ? T("Your bills or purchases have changed since, but the tax is paid on the portal and GSTR-3B there cannot be changed any more. Ask your CA about the change, file it on the portal, then press “Is it filed?”.", "इसके बाद आपके बिल या ख़रीद बदले हैं, पर portal पर tax भरा जा चुका है और वहाँ GSTR-3B अब नहीं बदलती। बदलाव के बारे में CA से पूछें, portal पर ही भरें, फिर “भरी गई क्या?” दबाएँ।")
                    : T("Your bills or purchases have changed since the figures were sent. Send them again.", "आँकड़े भेजने के बाद आपके बिल या ख़रीद बदले हैं। दोबारा भेजें।")}</p>}
                  {state === "refused" && <div className="rounded-xl border border-danger/40 px-3 py-2 text-[13px]"><p className="font-bold text-danger">{T("The GST portal did not take the figures:", "GST portal ने आँकड़े नहीं माने:")}</p><ul className="list-disc space-y-1 pl-5">{(at?.errors ?? []).map((e, i) => <li key={i} className="break-words">{hi ? e.hi : e.en}</li>)}</ul></div>}
                  {held ? <p className="text-[13px] text-muted">{T("Not sent: the portal has other figures already.", "नहीं भेजे: portal पर पहले से दूसरे आँकड़े हैं।")}</p> : sent && !stale ? <p className="text-[13px] text-muted">{nil ? T(`Asked ${timeOf(at?.sent_at, false)}. Nothing is filed yet.`, `${timeOf(at?.sent_at, true)} को पूछा। अभी return भरी नहीं गई है।`) : T(`Sent ${timeOf(at?.sent_at, false)}. Nothing is filed yet.`, `${timeOf(at?.sent_at, true)} को भेजे। अभी return भरी नहीं गई है।`)}</p>
                    : !paid && <p className="text-[13px] text-muted">{kind === "gstr3b" && v.gstr1.at?.state !== "filed" ? T("GSTR-1 of this month comes first. If it is already filed on the portal, go on. ", "पहले इस महीने की GSTR-1 भरी जाती है। Portal पर भर चुके हैं, तो आगे बढ़ें। ") : ""}{T("This does not file anything yet.", "इससे अभी return नहीं भरती।")}</p>}
                  {!paid && !held && <button type="button" disabled={!free} onClick={send} className={sent && !stale ? plainBtn : mainBtn}>{spin("send")}{nil ? T("Is there anything on the portal?", "Portal पर कुछ है क्या?") : sent || state === "refused" ? T("Send again", "दोबारा भेजें") : T("Send the figures to the portal", "आँकड़े portal पर भेजें")}</button>}
                </>
              )}
            </Step>
          )}
          {linked && sent && !stale && at && (
            <Step n={4} title={kind === "gstr3b" && !nil ? T("Compare and pay", "मिलाएँ और tax भरें") : T("Compare with the portal", "Portal से मिलाएँ")} done={state === "ready" && !toPay}>
              {state === "ready" && <p className="text-sm font-semibold text-good">{nil ? T("The portal has nothing for this month either.", "Portal पर भी इस महीने का कुछ नहीं है।") : T("The portal shows the same figures.", "Portal पर भी यही आँकड़े हैं।")}</p>}
              {state === "differs" && differs}
              {!!at.rows?.length && <Lines rows={at.rows} hi={hi} T={T} />}
              {state === "ready" && paying}
              {/* A GSTR-3B that has not reached the portal can only be compared by trying to send it. */}
              {!(nil && state === "ready") && <button type="button" disabled={!free} onClick={() => (kind === "gstr3b" && !due ? send() : void act("check"))} className={toPay > 0 || state === "differs" ? mainBtn : plainBtn}>{spin("check")}{T("Compare again", "दोबारा मिलाएँ")}</button>}
            </Step>
          )}
          {linked && state === "ready" && !stale && !toPay && (
            <Step n={5} title={T(`File ${name}`, `${name} भरें`)}>
              {v.company ? (
                <p className="text-sm">{T("A company signs its return with a digital signature (DSC), not with an OTP. Your figures are on the portal now: open this return there, press file, and sign with the DSC. Then press “Is it filed?” to keep the ARN here.", "Company अपनी return पर OTP से नहीं, digital signature (DSC) से हस्ताक्षर करती है। आपके आँकड़े अब portal पर हैं: वहाँ यह return खोलें, file दबाएँ और DSC से हस्ताक्षर करें। फिर ARN यहाँ रखने के लिए “भरी गई क्या?” दबाएँ।")}</p>
              ) : (
                <>
                  <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand" checked={yes} disabled={!free} onChange={(e) => setYes(e.target.checked)} /><span><b>{T(`Yes, file ${name} of ${month} for GSTIN ${d.gstin}.`, `हाँ, GSTIN ${d.gstin} के लिए ${month} की ${name} भरें।`)}</b> {!nil && T("I have looked at the figures; as far as I know they are true and complete. ", "मैंने आँकड़े देख लिए हैं; मेरी जानकारी में ये सही और पूरे हैं। ")}{leftOut}</span></label>
                  {yes && <>
                    <label className={lab}>{T("PAN of the person who signs", "हस्ताक्षर करने वाले का PAN")}<FieldTip lang={hi ? "hi" : "en"} en="The authorised signatory of your GSTIN: usually the owner. The PAN is only passed on to the GST portal and is not kept." hi="आपके GSTIN के authorised signatory का, जो अक्सर मालिक ख़ुद होते हैं। PAN सिर्फ़ GST portal को दिया जाता है, यहाँ नहीं रखा जाता।" /><input className={`${small} mt-0.5 min-h-11 w-full font-mono uppercase`} autoComplete="off" spellCheck={false} maxLength={10} value={pan ?? v.pan} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))} /></label>
                    {signing && <label className={lab}>{T("OTP for filing", "Return भरने का OTP")}<input className={`${small} mt-0.5 min-h-11 w-full tracking-widest`} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></label>}
                    <div className="flex flex-wrap gap-2">
                      {signing && <button type="button" disabled={!free || !panNow || !codeOk} onClick={() => void file()} className={mainBtn}>{spin("file")}{T(`File ${name} now`, `अब ${name} भरें`)}</button>}
                      <button type="button" disabled={!free || !panNow} onClick={() => void askSign()} className={signing ? plainBtn : mainBtn}>{spin("fileOtp")}{signing ? T("Send a new OTP", "नया OTP भेजें") : T("Send the OTP for filing", "Return भरने का OTP भेजें")}</button>
                    </div>
                    {busy === "file" && <p className="text-sm font-semibold">{T("Filing. Keep this page open.", "Return भरी जा रही है। यह page खुला रखें।")}</p>}
                  </>}
                </>
              )}
            </Step>
          )}
          {linked && <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">{lookBtn}<span className="min-w-0 flex-1">{T("If you or your CA filed it on the portal, this brings the ARN here.", "आपने या CA ने portal पर भर दी हो, तो इससे ARN यहाँ आ जाता है।")}</span></div>}
        </>
      )}
      {open && !go1 && may && d.month < d.today.slice(0, 7) && <details className={fold}><summary className={foldHead}>{T("Filed on the GST portal already?", "GST portal पर पहले ही भर चुके हैं?")}</summary><div className="space-y-2 pt-1">{linked ? <>{lookBtn}<p className="text-[13px] text-muted">{T("This brings the ARN here.", "इससे ARN यहाँ आ जाता है।")}</p></> : connectForm}</div></details>}
      {go1 && v.on && kind === "gstr1" && !nil && <details className={fold}><summary className={foldHead}>{T("Without connecting: a file for the portal", "बिना जोड़े: portal के लिए file")}</summary><div className="space-y-2 pt-1">{byFile}</div></details>}
      <p className="text-[13px] text-muted">{T("For a business that files every month. If you file every three months, or are under the composition scheme, file with your CA.", "यह हर महीने return भरने वाले कारोबार के लिए है। तीन महीने में भरते हैं या composition scheme में हैं, तो CA के साथ भरें।")}</p>
      <AskCa T={T} />
    </div>
  );
}
