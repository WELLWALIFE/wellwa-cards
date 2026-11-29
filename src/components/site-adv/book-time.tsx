"use client";
// "Book a time" on a website (round 2 of docs/website-framework.md, owner 29 Nov 2026): a day, a free hour, a name and a mobile
// number — a real booking for the business (api/book/[username]: Bookings tab, reminders, a CRM lead, the owner told at once).
// After it, the customer confirms on WhatsApp with a ready line (we never message a number that has not written first).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarCheck, Check, LoaderCircle, X } from "lucide-react";
import { hourLabel } from "@/lib/booking-slots";

type X0 = { ui: (en: string, hi: string) => string; hi: boolean; waHref: (text?: string) => string; wa?: unknown; track: (k: string) => void };

function dayLabel(day: string, i: number, hi: boolean): [string, string] {
  const d = new Date(`${day}T12:00:00+05:30`);
  const top = i === 0 ? (hi ? "आज" : "Today") : i === 1 ? (hi ? "कल" : "Tomorrow") : d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
  return [top, d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })];
}

/** The button and its sheet. `service`: what is booked (a model's name, "Test ride"); `label`: the button's words. */
export function BookTime({ username, x, service, label, className, icon = true, onOpen }: { username: string; x: X0; service?: string; label: string; className?: string; icon?: boolean; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<string[]>([]);
  const [day, setDay] = useState("");
  const [free, setFree] = useState<number[] | null>(null);
  const [hour, setHour] = useState(-1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ when: string; waText: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setFree(null); setHour(-1);
    fetch(`/api/book/${encodeURIComponent(username)}${day ? `?day=${day}` : ""}`).then((r) => r.json()).then((d: { days?: string[]; day?: string; free?: number[] }) => {
      if (!live) return;
      setDays(d.days ?? []); if (!day && d.day) setDay(d.day); setFree(d.free ?? []);
    }).catch(() => { if (live) setFree([]); });
    return () => { live = false; };
  }, [open, day, username]);

  async function book() {
    setErr("");
    if (!name.trim() || !/^[6-9]\d{9}$/.test(phone.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""))) { setErr(x.ui("Please write your name and a 10-digit mobile number.", "कृपया नाम और 10 अंकों का मोबाइल नंबर लिखें।")); return; }
    setBusy(true);
    const r = await fetch(`/api/book/${encodeURIComponent(username)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, phone, day, hour, service, website: trap }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) as { ok?: boolean; error?: string; when?: string; waText?: string } : {};
    setBusy(false);
    if (r?.ok && d.ok) { setDone({ when: d.when ?? "", waText: d.waText ?? "" }); x.track("book-done"); return; }
    if (d.error === "slot_taken") { setErr(x.ui("Someone just took that time — please pick another.", "यह समय अभी किसी ने ले लिया — कृपया दूसरा चुनें।")); setHour(-1); setDay((v) => v); setFree(null); fetch(`/api/book/${encodeURIComponent(username)}?day=${day}`).then((q) => q.json()).then((q: { free?: number[] }) => setFree(q.free ?? [])).catch(() => setFree([])); return; }
    setErr(x.ui("Could not book — please try again, or message us on WhatsApp.", "बुक नहीं हो पाया — दोबारा कोशिश करें, या WhatsApp पर लिखें।"));
  }

  const sheet = open && (
    <div className="bk-wrap" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={label}>
      <div className="bk-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="bk-head"><b>{done ? x.ui("Booked ✓", "बुक हो गया ✓") : label}</b><button type="button" onClick={() => setOpen(false)} aria-label={x.ui("Close", "बंद करें")}><X size={18} /></button></div>
        {done ? (
          <div className="bk-done">
            <p className="bk-ok"><Check size={18} /> {service ? `${service} · ` : ""}{done.when}</p>
            <p>{x.ui("We have your booking. Send it on WhatsApp too, so we can confirm it with you there:", "आपकी बुकिंग मिल गई। इसे WhatsApp पर भी भेज दीजिए, ताकि हम वहीं पक्का कर सकें:")}</p>
            {!!x.wa && <a className="bk-btn bk-wa" href={x.waHref(done.waText)} target="_blank" rel="noreferrer" onClick={() => x.track("book-wa")}>{x.ui("Confirm on WhatsApp", "WhatsApp पर पक्का करें")}</a>}
            <button type="button" className="bk-btn bk-light" onClick={() => setOpen(false)}>{x.ui("Close", "बंद करें")}</button>
          </div>
        ) : (
          <>
            <p className="bk-k">{x.ui("Day", "दिन")}</p>
            <div className="bk-days" role="radiogroup" aria-label={x.ui("Day", "दिन")}>
              {days.map((d, i) => { const [a, b] = dayLabel(d, i, x.hi); return <button key={d} type="button" role="radio" aria-checked={day === d} onClick={() => setDay(d)}><b>{a}</b><small>{b}</small></button>; })}
            </div>
            <p className="bk-k">{x.ui("Time", "समय")}</p>
            {free === null ? <div className="bk-load"><LoaderCircle size={18} className="bk-spin" /></div>
              : free.length === 0 ? <p className="bk-none">{x.ui("No time left this day — pick another day.", "इस दिन कोई समय खाली नहीं — दूसरा दिन चुनें।")}</p>
              : <div className="bk-hours" role="radiogroup" aria-label={x.ui("Time", "समय")}>{free.map((h) => <button key={h} type="button" role="radio" aria-checked={hour === h} onClick={() => setHour(h)}>{hourLabel(h, x.hi)}</button>)}</div>}
            {hour >= 0 && (
              <div className="bk-form">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={x.ui("Your name", "आपका नाम")} autoComplete="name" maxLength={80} />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={x.ui("Mobile number", "मोबाइल नंबर")} inputMode="tel" autoComplete="tel" maxLength={14} />
                <input className="bk-trap" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} aria-hidden="true" />
                <button type="button" className="bk-btn" disabled={busy} onClick={() => void book()}>{busy ? <LoaderCircle size={16} className="bk-spin" /> : <CalendarCheck size={16} />} {x.ui("Book this time", "यह समय बुक करें")}</button>
              </div>
            )}
            {err && <p className="bk-err">{err}</p>}
            {!!x.wa && <a className="bk-alt" href={x.waHref()} target="_blank" rel="noreferrer">{x.ui("Rather talk on WhatsApp?", "WhatsApp पर बात करना चाहें?")}</a>}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      <button type="button" className={className} onClick={() => { setOpen(true); setDone(null); setErr(""); onOpen?.(); x.track("book-open"); }}>{icon && <CalendarCheck size={16} />}{label}</button>
      {typeof document !== "undefined" && sheet ? createPortal(sheet, document.body) : null}
    </>
  );
}

export const BOOK_CSS = `
.bk-wrap{position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
@media(min-width:640px){.bk-wrap{align-items:center;padding:16px}}
.bk-sheet{width:100%;max-width:460px;max-height:90vh;overflow:auto;background:#fff;color:#111;border-radius:24px 24px 0 0;padding:20px 20px max(20px,env(safe-area-inset-bottom));font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
@media(min-width:640px){.bk-sheet{border-radius:24px}}
.bk-head{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:17px;margin-bottom:8px}
.bk-head button{border:0;background:#f1f3f8;border-radius:10px;padding:6px;cursor:pointer;color:#111}
.bk-k{margin:14px 0 8px;font-size:13px;font-weight:600;color:#555}
.bk-days{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
.bk-days button{flex:none;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:68px;padding:8px 10px;border:1px solid #dcdfe6;border-radius:14px;background:#fff;cursor:pointer;font:inherit;color:#111}
.bk-days small{font-size:12px;color:#666}
.bk-hours{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.bk-hours button{padding:10px 6px;border:1px solid #dcdfe6;border-radius:12px;background:#fff;cursor:pointer;font:inherit;font-size:14px;color:#111}
.bk-days button[aria-checked=true],.bk-hours button[aria-checked=true]{border-color:#111;background:#111;color:#fff}
.bk-days button[aria-checked=true] small{color:#ddd}
.bk-form{display:flex;flex-direction:column;gap:8px;margin-top:14px}
.bk-form input{padding:12px 14px;border:1px solid #dcdfe6;border-radius:12px;font:inherit;color:#111;background:#fff}
.bk-trap{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
.bk-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 18px;border:0;border-radius:999px;background:#111;color:#fff;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
.bk-btn:disabled{opacity:.6}
.bk-wa{background:#1fa855}
.bk-light{background:#f1f3f8;color:#111}
.bk-done{display:flex;flex-direction:column;gap:10px}
.bk-done p{margin:0}
.bk-ok{display:flex;align-items:center;gap:8px;font-weight:700;color:#127a3e}
.bk-none,.bk-err{margin:6px 0 0;font-size:13px;color:#b42318}
.bk-none{color:#666}
.bk-load{display:grid;place-items:center;padding:10px}
.bk-spin{animation:bkSpin 1s linear infinite}
@keyframes bkSpin{to{transform:rotate(360deg)}}
.bk-alt{display:block;margin-top:14px;text-align:center;font-size:13px;color:#555;text-decoration:underline}
`;
