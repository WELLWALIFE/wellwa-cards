"use client";
// A staff login's Home: what the business ticked for them, and nothing else (owner, 24 Dec 2026).
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/poster-client";
import { LoaderCircle } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { tilesFor } from "@/lib/staff";
import { staffOwnerId, useStaffInfo } from "@/lib/staff-client";

export default function StaffHome() {
  const { lang } = useT(); const hi = lang !== "en";
  const me = useStaffInfo();
  // The owner (or anyone else) who opens this address belongs on their own Home.
  useEffect(() => { void staffOwnerId().then((o) => { if (!o) window.location.replace("/poster"); }); }, []);
  if (!me || me === "off") return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const tiles = tilesFor(me.tasks);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{hi ? `नमस्ते ${me.name}` : `Hello ${me.name}`}</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((x) => <Link key={x.href} href={x.href} className="flex min-h-24 flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-card active:scale-[.98]"><span aria-hidden className="text-2xl">{x.emoji}</span><span className="text-sm font-bold">{hi ? x.hi : x.en}</span></Link>)}
      </div>
      <Attendance hi={hi} />
      {me.tasks.includes("work") && <p className="rounded-xl bg-surface2 p-3 text-sm text-muted">{hi ? "रोज़ का काम WhatsApp पर AI Manager से होगा; हाज़िरी ऊपर एक टैप में या WhatsApp पर।" : "Your daily work happens on WhatsApp with the AI Manager; attendance by the tap above or on WhatsApp."}</p>}
      {!tiles.length && !me.tasks.includes("work") && <p className="text-sm text-muted">{hi ? "अभी कोई काम नहीं दिया गया। मालिक से पूछें।" : "Nothing is given to you yet. Ask the owner."}</p>}
    </div>
  );
}

/** Attendance by a tap (api/staff/attendance): "I am in" in the morning, "Leaving" in the evening, with the phone's place when it gives one.
 *  Shown only to a person the owner has in the people list (the route says ready). */
function Attendance({ hi }: { hi: boolean }) {
  type Today = { status: string; in_at?: string | null; out_at?: string | null } | null;
  const [st, setSt] = useState<{ ready: boolean; today: Today } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => { const r = await api<{ ready: boolean; today: Today }>("/api/staff/attendance").catch(() => null); if (r?.ok) setSt(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  if (!st?.ready) return null;
  const t = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");
  const where = () => new Promise<{ lat?: number; lng?: number }>((res) => { if (!navigator.geolocation) return res({}); navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res({}), { timeout: 8000, maximumAge: 60000 }); });
  async function tap(out: boolean) {
    setBusy(true); setMsg("");
    const loc = await where();
    const r = await api<{ ok?: boolean; far?: boolean; error?: string }>("/api/staff/attendance", { method: "POST", json: { ...loc, out } }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setMsg(r?.data?.error || (hi ? "नहीं हो पाया। फिर से कोशिश करें।" : "Could not save. Please try again.")); return; }
    setMsg(r.data.far ? (hi ? "दर्ज हो गया — आप दुकान से दूर हैं, मालिक को दिखेगा।" : "Saved — you are away from the workplace; the owner will see that.") : (hi ? "दर्ज हो गया ✓" : "Saved ✓"));
    void load();
  }
  const inAt = st.today?.in_at, outAt = st.today?.out_at, marked = !!st.today;
  return (
    <section className="space-y-2 rounded-2xl border border-border bg-surface p-4 shadow-card">
      <p className="text-sm font-bold">{hi ? "आज की हाज़िरी" : "Today's attendance"}{marked && <span className="ml-2 rounded-full bg-good/15 px-2 py-0.5 text-[11px] font-semibold text-good">{hi ? "हाज़िर" : "Present"}{inAt ? ` · ${t(inAt)}` : ""}{outAt ? ` – ${t(outAt)}` : ""}</span>}</p>
      <div className="flex gap-2">
        {!inAt && !marked && <button type="button" disabled={busy} onClick={() => void tap(false)} className="grad-brand flex-1 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? "…" : hi ? "✅ मैं आ गया / आ गई" : "✅ I am in"}</button>}
        {(inAt || marked) && !outAt && <button type="button" disabled={busy} onClick={() => void tap(true)} className="flex-1 rounded-xl border border-border py-3 text-sm font-semibold disabled:opacity-60">{busy ? "…" : hi ? "🏁 छुट्टी — जा रहा हूँ" : "🏁 Leaving for the day"}</button>}
      </div>
      {msg && <p className="text-xs text-muted">{msg}</p>}
      <p className="text-[11px] text-faint">{hi ? "फ़ोन की location साथ जाती है (पूछे तो हाँ करें) — मालिक को पता रहता है कि दुकान से लगाई है।" : "Your phone's location goes with it (allow it when asked) so the owner knows it was from the workplace."}</p>
    </section>
  );
}
