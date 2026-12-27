"use client";
// AI Manager → set-up: small work it does by itself, without asking (owner, 27 Dec 2026: "सीमा में खुद काम"). Every switch is off until
// the owner turns it on; what is never done by itself stands under them. The rules are src/lib/gm-own-calc.ts, the work is done in
// src/lib/gm-tell-server.ts. "Work for the team" is the older switch (it stood on the work page before). Data: /api/manager/partner.
import { useEffect, useState } from "react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Toggle } from "@/components/poster/automations";
import type { Own } from "@/lib/gm-own-calc";

type State = { own?: Own; team?: boolean; error?: string };
const pick = "h-10 rounded-xl border border-border bg-bg px-2 text-sm font-semibold outline-none focus:border-brand";

export function ManagerOwn() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [s, setS] = useState<{ own: Own; team: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const take = (d: State | undefined) => { if (d?.own) setS({ own: d.own, team: d.team === true }); };
  useEffect(() => {
    let live = true;
    void api<State>("/api/manager/partner", { fresh: true }).catch(() => null).then((r) => { if (live && r?.ok) take(r.data); });
    return () => { live = false; };
  }, []);
  async function save(key: string, patch: Partial<Own> & { team?: boolean }) {
    if (busy) return;
    setBusy(key); setErr("");
    const r = await api<State>("/api/manager/partner", { method: "POST", json: { action: "own", ...patch } }).catch(() => null);
    setBusy("");
    if (r?.ok) take(r.data); else setErr(r?.data?.error || T("Could not save. Try again.", "Save नहीं हुआ। फिर से करें।"));
  }
  if (!s) return null;
  const { own, team } = s, any = own.notes || own.stock || own.price || team;
  const choose = (key: "pieces" | "pct" | "day", list: number[], label: string, say: (n: number) => string) => (
    <select value={own[key]} disabled={!!busy} aria-label={label} onChange={(e) => void save(key, { [key]: Number(e.target.value) })} className={pick}>
      {[...new Set([...list, own[key]])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{say(n)}</option>)}
    </select>
  );
  const rows: { key: string; on: boolean; name: string; line: string; flip: () => void; limit?: React.ReactNode }[] = [
    { key: "notes", on: own.notes, name: T("Reminders and notes", "याद और नोट"), line: T("Your own reminders, a note or follow-up on a customer, writing a complaint down", "आपकी अपनी याद, ग्राहक पर नोट या follow-up, शिकायत लिखना"), flip: () => void save("notes", { notes: !own.notes }) },
    { key: "stock", on: own.stock, name: T("Stock count", "स्टॉक की गिनती"), line: T("Correcting a count, adding a new item to the bill book", "गिनती ठीक करना, बिल बुक में नया सामान जोड़ना"), flip: () => void save("stock", { stock: !own.stock }),
      limit: choose("pieces", [5, 10, 20, 50, 100], T("At most how many pieces at a time", "एक बार में ज़्यादा से ज़्यादा कितने पीस"), (n) => T(`up to ${n} pieces`, `${n} पीस तक`)) },
    { key: "price", on: own.price, name: T("Small change of a price", "दाम में छोटा बदलाव"), line: T("A bigger change still asks you", "इससे बड़ा बदलाव आपसे पूछकर ही"), flip: () => void save("price", { price: !own.price }),
      limit: choose("pct", [2, 5, 10, 15, 20], T("At most how much up or down", "ज़्यादा से ज़्यादा कितना ऊपर या नीचे"), (n) => T(`up to ${n}%`, `${n}% तक`)) },
    { key: "team", on: team, name: T("Work for the team", "टीम को काम देना"), line: T("When you tell me to, and when I find it myself. They get a WhatsApp from my number.", "जब आप बोलें, और जब मुझे खुद दिखे। उन्हें मेरे नंबर से WhatsApp जाता है।"), flip: () => void save("team", { team: !team }) },
  ];
  return (
    <section id="own" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{T("Small work without asking", "छोटे काम बिना पूछे")}</h2>
      <p className="mt-0.5 text-xs text-muted">{T("Tell me, and I do it at once and show you what I did. Everything else asks you first.", "आप बोलें और मैं तुरंत कर दूँ, फिर दिखा दूँ कि क्या किया। बाकी सब पहले आपसे पूछकर।")}</p>
      <ul className="mt-2 divide-y divide-border">
        {rows.map((r) => (
          <li key={r.key} className="py-3">
            <div className="flex items-center gap-3">
              <p className="min-w-0 flex-1 text-sm font-semibold">{r.name}<span className="block text-xs font-normal text-muted">{r.line}</span></p>
              <Toggle on={r.on} busy={busy === r.key} disabled={!!busy} label={r.name} onClick={r.flip} />
            </div>
            {r.on && r.limit && <div className="mt-2">{r.limit}</div>}
          </li>
        ))}
      </ul>
      {any && <div className="flex items-center gap-3 border-t border-border py-3 text-sm"><span className="min-w-0 flex-1">{T("At most in one day", "एक दिन में ज़्यादा से ज़्यादा")}</span>{choose("day", [5, 10, 20, 50], T("At most in one day", "एक दिन में ज़्यादा से ज़्यादा"), (n) => T(`${n} works`, `${n} काम`))}</div>}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <p className="rounded-xl bg-surface2 p-2.5 text-xs">{T("Always on your yes: money, bills, discounts, supplier orders, ads, messages to customers, posts, and your website.", "हमेशा आपकी हाँ पर ही: पैसा, बिल, छूट, supplier का order, विज्ञापन, ग्राहकों को message, post और आपकी website।")}</p>
    </section>
  );
}
