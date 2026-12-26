"use client";
// AI Manager → its own WhatsApp number (24 Dec 2026): link it with the 8-letter code (from the phone itself) or the QR (from a computer),
// see that it is linked, take it off. The work is in /api/manager/line and bridge/manager-line.mjs.
import { useCallback, useEffect, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { Check, Loader2, Smartphone, TriangleAlert } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { niceNumber } from "@/lib/ai-manager-setup";
import type { MgrPerson } from "@/lib/ai-manager";

const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold disabled:opacity-60";
type Line = { state?: string; phone?: string; saved?: string; qr?: string | null; pairPhone?: string | null; pairCode?: string | null; clash?: "owner" | "business"; same?: { id: string; name: string } | null; error?: string };

type Act = (action: string, json: Record<string, unknown>, done?: string) => Promise<boolean>;
/** A team member saved with the AI Manager's own number: no message can reach them until their other number is filled in, right here. */
export function SameNumber({ person, busy, act, after }: { person: MgrPerson; busy: string; act: Act; after?: () => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [other, setOther] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act("person_edit", { ...person, phone: other }, T("Saved.", "Save हो गया।")).then((ok) => { if (ok) { setOther(""); after?.(); } }); }} className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
      <p className="flex items-start gap-2 text-sm"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />{T(`${person.name} is saved with the AI Manager's own number, so no message can reach them. Enter their other number.`, `${person.name} के नाम पर AI Manager वाला ही number लिखा है, इसलिए उन्हें message नहीं जा सकता। उनका दूसरा number लिखें।`)}</p>
      <div className="grid grid-cols-[1fr_auto] gap-2"><input value={other} onChange={(e) => setOther(e.target.value)} required inputMode="tel" aria-label={T(`${person.name}'s number`, `${person.name} का number`)} placeholder={T(`${person.name}'s number`, `${person.name} का number`)} className={box} /><button disabled={busy === "person_edit"} className={btn}>{T("Save", "Save करें")}</button></div>
    </form>
  );
}

export function ManagerLine({ linePhone, people, busy, act, reload, onBusiness }: { linePhone: string; people: MgrPerson[]; busy: string; act: Act; reload: () => Promise<void>; onBusiness?: () => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [way, setWay] = useState<"" | "code" | "qr">("");      // "" = nothing started: WhatsApp is not asked for a code or QR until the owner taps
  const [num, setNum] = useState("");
  const [at, setAt] = useState<Line | null>(null);
  const [wait, setWait] = useState(false);
  const [err, setErr] = useState("");

  const say = (e: string | undefined) => e === "owner" ? T("This is your own number. The AI Manager needs a different one, else it cannot write to you.", "ये आपका अपना number है। AI Manager को दूसरा number चाहिए, नहीं तो वो आपको message नहीं कर पाएगा।")
    : e === "business" ? T("Your customers write to this number. The AI Manager needs a different one.", "इस number पर आपके ग्राहक बात करते हैं। AI Manager को दूसरा number चाहिए।")
    : e === "phone" ? T("Enter the 10-digit number.", "10 अंक का number लिखें।")
    : e === "plan" ? T("The AI Manager's WhatsApp needs a running plan.", "AI Manager के WhatsApp के लिए plan चालू होना चाहिए।")
    : e === "busy" ? T("WhatsApp is busy. Try again in a few minutes.", "WhatsApp अभी व्यस्त है। कुछ मिनट बाद फिर करें।")
    : e === "database" ? T("One database step is pending.", "Database का एक step बाकी है।")
    : T("WhatsApp did not answer. Try again in a minute.", "WhatsApp से जवाब नहीं आया। एक मिनट बाद फिर करें।");
  const look = useCallback(async (link: boolean) => {
    const r = await api<Line>(`/api/manager/line${link ? "?link=1" : ""}`, { fresh: true }).catch(() => null);
    if (!r) return;
    if (!r.ok) { setAt((a) => ({ ...(a ?? {}), error: r.data.error })); return; }
    setAt(r.data);
    if (r.data.clash) setWay("");
  }, []);
  useEffect(() => { if (linePhone && !way) void (async () => { await look(false); })(); }, [linePhone, way, look]);
  useEffect(() => {
    if (!way) return;
    const first = setTimeout(() => void look(true), 0), t = setInterval(() => void look(true), 3000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [way, look]);
  // Linked just now: stop asking, and let the screen load the saved number.
  const linked = at?.state === "connected" && !!at.phone;
  useEffect(() => { if (linked && way) { const t = setTimeout(() => { setWay(""); void reload(); }, 0); return () => clearTimeout(t); } }, [linked, way, reload]);

  async function post(json: Record<string, unknown>) {
    setWait(true); setErr("");
    const r = await api<{ error?: string }>("/api/manager/line", { method: "POST", json }).catch(() => null);
    setWait(false);
    if (!r?.ok) { setErr(say(r?.data.error)); return false; }
    return true;
  }
  async function getCode() { if (await post({ action: "pair", phone: num })) setWay("code"); }
  const clashName = at?.same ? people.find((p) => p.id === at.same!.id) : linePhone ? people.find((p) => p.active && p.phone === linePhone) : undefined;

  if (linePhone && !way) return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface2 p-3">
        <Smartphone className="h-5 w-5 text-muted" />
        <div className="min-w-[10rem] flex-1"><p className="whitespace-nowrap text-base font-bold">{niceNumber(linePhone)}</p>
          <p className={`text-xs ${at?.state === "connected" ? "text-good" : "text-muted"}`}>{!at ? T("Checking…", "देख रहे हैं…") : at.state === "connected" ? T("Linked and working", "जुड़ा है, चल रहा है") : at.error ? say(at.error) : T("Not linked right now. Messages are waiting.", "अभी जुड़ा नहीं है। Message रुके हैं।")}</p></div>
        {at && at.state !== "connected" && <button type="button" onClick={() => { setNum(linePhone.replace(/^\+91/, "")); setWay("qr"); }} className={btn}>{T("Link again", "दोबारा जोड़ें")}</button>}
        <button type="button" disabled={wait} onClick={() => { void confirmSheet({ title: T("Take this number off?", "ये number हटाएँ?"), body: T("The AI Manager's messages will then go from your business number. You can link a number again later.", "फिर AI Manager के message आपके business number से जाएँगे। आप बाद में फिर से number जोड़ सकते हैं।"), ok: T("Remove", "हटाएँ"), danger: true, hi }).then((yes) => { if (yes) void post({ action: "remove" }).then((ok) => { if (ok) { setAt(null); void reload(); } }); }); }} className="rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface">{T("Remove", "हटाएँ")}</button>
      </div>
      {clashName && <SameNumber person={clashName} busy={busy} act={act} after={() => void look(false)} />}
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  );

  return (
    <div className="space-y-3">
      {at?.clash && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{say(at.clash)}</p>}
      {!way && (
        <>
          <input value={num} onChange={(e) => setNum(e.target.value)} inputMode="tel" aria-label={T("The AI Manager's number", "AI Manager का number")} placeholder={T("The AI Manager's number, e.g. 98765 43210", "AI Manager का number, जैसे 98765 43210")} className={box} />
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" disabled={wait || num.replace(/\D/g, "").length < 10} onClick={() => void getCode()} className={btn}>{wait && <Loader2 className="h-4 w-4 animate-spin" />}{T("Link with a code", "Code से जोड़ें")}</button>
            <button type="button" onClick={() => { setErr(""); setWay("qr"); }} className={ghost}>{T("Link with a QR", "QR से जोड़ें")}</button>
          </div>
          <p className="text-xs text-muted">{T("Code: when this number's WhatsApp is on the phone you are holding. QR: when you see this page on a computer.", "Code: जब इस number का WhatsApp इसी phone में हो। QR: जब ये page computer पर खुला हो।")}</p>
          {onBusiness && <button type="button" onClick={onBusiness} className="text-xs font-semibold text-muted underline">{T("I have no other number: use my business number", "मेरे पास दूसरा number नहीं है: business वाला number ही चलाएँ")}</button>}
        </>
      )}
      {way && (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>{T("Open WhatsApp on the AI Manager's phone.", "AI Manager वाले phone में WhatsApp खोलें।")}</li>
            <li>{T("Tap ⋮ (iPhone: Settings) → Linked devices → Link a device.", "⋮ (iPhone में Settings) → Linked devices → Link a device दबाएँ।")}</li>
            <li>{way === "code" ? T("Tap \"Link with phone number instead\" and type this code:", "\"Link with phone number instead\" दबाकर ये code लिखें:") : T("Point the phone at this picture:", "Phone का camera इस पर रखें:")}</li>
          </ol>
          <div className="grid min-h-24 place-items-center rounded-xl border border-border bg-white p-3 text-black">
            {at?.error ? <p className="text-center text-sm">{say(at.error)}</p>
              : way === "code" && at?.pairCode ? <p className="font-mono text-3xl font-bold tracking-widest">{at.pairCode.slice(0, 4)}-{at.pairCode.slice(4)}</p>
              // eslint-disable-next-line @next/next/no-img-element
              : way === "qr" && at?.qr && !at.pairPhone ? <img src={at.qr} alt="WhatsApp QR" className="w-full max-w-64" />
              : <p className="flex items-center gap-2 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" />{T("Coming from WhatsApp…", "WhatsApp से आ रहा है…")}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {way === "code" && <button type="button" disabled={wait} onClick={() => void getCode()} className={ghost}>{T("New code", "नया code")}</button>}
            {way === "code" ? <button type="button" disabled={wait} onClick={() => void post({ action: "cancel" }).then(() => setWay("qr"))} className={ghost}>{T("Show the QR", "QR दिखाएँ")}</button> : at?.pairPhone ? <button type="button" disabled={wait} onClick={() => void post({ action: "cancel" })} className={ghost}>{T("Show the QR", "QR दिखाएँ")}</button> : null}
            <button type="button" onClick={() => { setWay(""); setAt(null); }} className={ghost}>{T("Back", "वापस")}</button>
          </div>
        </div>
      )}
      {linked && <p className="flex items-center gap-1.5 text-sm font-semibold text-good"><Check className="h-4 w-4" />{T("Linked", "जुड़ गया")}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  );
}
