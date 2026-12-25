"use client";
// What the reel's last page shows besides the logo and the name (owner, 25 Dec 2026: "mobile number optional ho aur by default off …
// on kar de to aage on hi rahe, off kar de to off hi rahe"; the website the same way). Both are off until switched on; the
// switches and what was typed are remembered on this phone, what was typed per business.
import { useEffect, useState } from "react";
import { api } from "@/lib/poster-client";

type Typed = { phone?: string; web?: string };
type Saved = { phoneOn?: boolean; webOn?: boolean; by?: Record<string, Typed> };
const KEY = "reel.endcard";
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") ?? {}; } catch { return {}; } };
const bare = (u: string) => u.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");

export function useEndCard(profileId: string, profilePhone: string) {
  const [s, setS] = useState<Saved>({}); const [site, setSite] = useState("");
  useEffect(() => { setS(read()); api<{ url?: string }>("/api/site/print-kit").then((r) => { if (r.ok && r.data.url) setSite(bare(r.data.url)); }).catch(() => {}); }, []);
  const mine = s.by?.[profileId] ?? {};
  const phone = mine.phone ?? profilePhone, web = mine.web ?? site, phoneOn = s.phoneOn === true, webOn = s.webOn === true;
  function keep(x: Partial<Saved>) { const n = { ...read(), ...x }; setS(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* private window */ } }
  const type = (x: Typed) => { const by = read().by ?? {}; keep({ by: { ...by, [profileId]: { ...by[profileId], ...x } } }); };
  return { phone, web, phoneOn, webOn, keep, type, shownPhone: phoneOn ? phone.trim() : "", shownWeb: webOn ? bare(web) : "", site };
}

export function ReelEndCard({ hi, end }: { hi: boolean; end: ReturnType<typeof useEndCard> }) {
  const row = (on: boolean, title: string, flip: () => void, value: string, set: (v: string) => void, max: number, ph: string, mode: "tel" | "url") => (
    <div className="py-1">
      <div className="flex min-h-11 items-center justify-between gap-3"><span className="text-sm font-semibold">{title}</span>
        <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={flip} className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-border-strong"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></button></div>
      {on && <input value={value} maxLength={max} inputMode={mode} aria-label={title} placeholder={ph} onChange={(e) => set(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-[15px] outline-none focus:border-brand" />}
    </div>);
  return (
    <div className="divide-y divide-border">
      {row(end.phoneOn, hi ? "Mobile number दिखाएँ" : "Show mobile number", () => end.keep({ phoneOn: !end.phoneOn }), end.phone, (v) => end.type({ phone: v }), 20, hi ? "Mobile number" : "Mobile number", "tel")}
      {row(end.webOn, hi ? "Website दिखाएँ" : "Show website", () => end.keep({ webOn: !end.webOn }), end.web, (v) => end.type({ web: v }), 60, "example.com", "url")}
    </div>
  );
}
