"use client";
// "What do you need?" (owner, 31 Dec 2026: "the whole set-up is not for everybody … first a list to pick from, in front, so nobody has to
// look for it … then the set-up of what was picked"). A sheet from below on a phone, a box in the middle on a computer. It opens by itself
// once, until the owner has answered; the same list opens again from the line on top of Set-up. Parts not picked are put aside ("Not now"),
// never removed: each can be taken up again on the Set-up page. It sends nothing and switches nothing on.
import { useEffect, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { NEED_GROUPS, SETUP_GROUPS, type GroupKey } from "@/lib/setup-all";

const LIST = SETUP_GROUPS.filter((g) => NEED_GROUPS.includes(g.key));

export function NeedPicker({ hi, had, show, save, onClose }: {
  hi: boolean;
  /** what was picked before; null = never asked */ had: GroupKey[] | null;
  /** the parts this account really has lines in (a part with no line is not offered) */ show: GroupKey[];
  save: (need: GroupKey[]) => Promise<boolean>;
  /** done = the choice was kept */ onClose: (done: boolean) => void;
}) {
  const T = (en: string, h: string) => (hi ? h : en);
  const list = LIST.filter((g) => show.includes(g.key));
  const [pick, setPick] = useState<GroupKey[]>(had ?? []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const all = pick.length === list.length;
  async function go() {
    if (busy) return;
    setBusy(true); setErr(false);
    const ok = await save(pick);
    setBusy(false);
    if (ok) onClose(true); else setErr(true);
  }
  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={T("What do you need?", "आपको क्या-क्या चाहिए?")} onClick={(e) => { if (e.target === e.currentTarget) onClose(false); }}>
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl bg-surface shadow-card sm:rounded-3xl">
        <div className="px-5 pt-5">
          <h2 className="text-lg font-bold">{T("What do you need?", "आपको क्या-क्या चाहिए?")}</h2>
          <p className="mt-1 text-sm text-muted">{T("Tick what you want to use. Only that is set up; the rest waits and can be added any time.", "जो इस्तेमाल करना है उस पर टिक करें। सिर्फ़ वही set-up होगा; बाक़ी रुका रहेगा और कभी भी जोड़ सकते हैं।")}</p>
          <button type="button" onClick={() => setPick(all ? [] : list.map((g) => g.key))} className="mt-2 min-h-10 text-sm font-semibold text-brand-ink underline underline-offset-2">{all ? T("Untick all", "सब हटाएँ") : T("I need everything", "मुझे सब चाहिए")}</button>
        </div>
        <ul className="mt-1 flex-1 space-y-2 overflow-y-auto px-5 pb-3">
          <li className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-surface2 px-3.5 py-2">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-good text-white"><Check className="h-4 w-4" strokeWidth={3} /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold">🏪 {T("You and your business", "आप और आपका business")}</span><span className="block text-xs text-muted">{T("Always needed: everything else is made from this", "हमेशा चाहिए: बाक़ी सब इसी से बनता है")}</span></span>
          </li>
          {list.map((g) => {
            const on = pick.includes(g.key);
            return (
              <li key={g.key}>
                <button type="button" role="checkbox" aria-checked={on} onClick={() => setPick(on ? pick.filter((k) => k !== g.key) : [...pick, g.key])} className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2 text-left ${on ? "border-brand bg-brand-soft/40" : "border-border bg-surface"}`}>
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 ${on ? "border-brand bg-brand text-white" : "border-border"}`}>{on && <Check className="h-4 w-4" strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{g.emoji} {T(g.en, g.hi)}</span><span className="block text-xs text-muted">{T(g.subEn, g.subHi)}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {err && <p role="alert" className="mb-2 text-xs font-semibold text-danger">{T("This was not kept. Check your internet and try again.", "यह save नहीं हुआ। Internet देखकर दोबारा कोशिश करें।")}</p>}
          <button type="button" disabled={busy} onClick={() => void go()} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl grad-brand text-base font-semibold text-white disabled:opacity-60">
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T(`Show my set-up (${pick.length + 1} ${pick.length ? "parts" : "part"})`, `मेरा set-up दिखाएँ (${pick.length + 1} ${pick.length ? "हिस्से" : "हिस्सा"})`)}
          </button>
          <button type="button" onClick={() => onClose(false)} className="mt-1 min-h-11 w-full text-sm font-semibold text-muted">{T("Later", "बाद में")}</button>
        </div>
      </div>
    </div>
  );
}
