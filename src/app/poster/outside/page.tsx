"use client";
// Registrations and listings on other sites (owner, 27 Dec 2026): each with its real address, cost, papers and steps, and the business's
// details ready to copy, so that nothing is typed twice. The AI Manager opens one with ?key=. The list: src/lib/outside-help.ts.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, Copy, ExternalLink, LoaderCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { FIELD_AT, FIELD_NAMES, GROUPS, OUTSIDE, OUTSIDE_KEYS, type Outside, type ReadyField } from "@/lib/outside-help";

export default function OutsidePage() {
  const { lang } = useT(); const hi = lang !== "en", at = hi ? 1 : 0; const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const [d, setD] = useState<Record<ReadyField, string> | null>(null);
  const [fail, setFail] = useState(false);
  const [open, setOpen] = useState("");
  const [copied, setCopied] = useState("");
  useEffect(() => { void (async () => {
    const key = new URLSearchParams(window.location.search).get("key") ?? "";
    if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(`/poster/outside${key ? `?key=${key}` : ""}`)}`); return; }
    if (OUTSIDE_KEYS.includes(key)) { setOpen(key); setTimeout(() => document.getElementById(`o-${key}`)?.scrollIntoView({ block: "start" }), 60); }
    const r = await api<{ details: Record<ReadyField, string> }>("/api/outside").catch(() => null);
    if (r?.ok) setD(r.data.details); else setFail(true);
  })(); }, [router]);
  const copy = (id: string, words: string) => { void navigator.clipboard?.writeText(words).then(() => { setCopied(id); setTimeout(() => setCopied((x) => (x === id ? "" : x)), 1800); }).catch(() => undefined); };

  const inside = (x: Outside) => {
    const have = x.fields.filter((k) => d?.[k]), gap = x.fields.filter((k) => d && !d[k]);
    return (
      <div className="space-y-4 border-t border-border px-4 pb-4 pt-3 text-sm">
        <p className="text-muted">{x.what[at]}</p>
        <div className="flex flex-wrap gap-2">{(x.links ?? [{ name: T("Open the official site", "असली site खोलें"), url: x.url }]).map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white">{l.name}<ExternalLink className="h-3.5 w-3.5" /></a>)}</div>
        {x.note && <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">{x.note[at]}</p>}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2"><h3 className="font-bold">{T("Your details, ready to copy", "आपकी जानकारी, copy के लिए तैयार")}</h3>
            {have.length > 1 && <button type="button" onClick={() => copy(`${x.key}-all`, have.map((k) => `${FIELD_NAMES[k][0]}: ${d![k]}`).join("\n"))} className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-brand-ink">{copied === `${x.key}-all` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied === `${x.key}-all` ? T("Copied", "Copy हो गया") : T("Copy all", "सब copy करें")}</button>}</div>
          {!d ? (fail ? <p role="alert" className="text-xs text-danger">{T("Your details did not load. Open the page again.", "आपकी जानकारी नहीं आई। पेज दोबारा खोलें।")}</p> : <LoaderCircle className="h-4 w-4 animate-spin text-muted" />) : <ul className="divide-y divide-border rounded-xl border border-border">
            {have.map((k) => <li key={k}><button type="button" onClick={() => copy(`${x.key}-${k}`, d[k])} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left"><span className="w-24 shrink-0 text-xs text-muted">{FIELD_NAMES[k][at]}</span><span className="line-clamp-2 min-w-0 flex-1 break-words">{d[k]}</span>{copied === `${x.key}-${k}` ? <Check className="h-4 w-4 shrink-0 text-good" aria-label={T("Copied", "Copy हो गया")} /> : <Copy className="h-4 w-4 shrink-0 text-faint" aria-hidden />}</button></li>)}
            {gap.length > 0 && <li className="px-3 py-2 text-xs text-muted">{T("Not filled in yet: ", "अभी भरा नहीं है: ")}{gap.map((k, i) => <span key={k}>{i > 0 && ", "}<Link href={FIELD_AT[k]} className="font-semibold text-brand-ink">{FIELD_NAMES[k][at]}</Link></span>)}</li>}
          </ul>}
        </div>
        {x.papers.length > 0 && <div><h3 className="mb-1 font-bold">{T("Keep ready", "साथ रखें")}</h3><ul className="space-y-1">{x.papers.map((p) => <li key={p[0]} className="flex gap-2"><span className="text-brand">•</span><span>{p[at]}</span></li>)}</ul></div>}
        <div><h3 className="mb-1 font-bold">{T("Steps", "Steps")}</h3><ol className="space-y-1.5">{x.steps.map((p, i) => <li key={p[0]} className="flex gap-2.5"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface2 text-[11px] font-bold">{i + 1}</span><span>{p[at]}</span></li>)}</ol></div>
        <p className="text-[11px] text-faint">{T("Looked up on 27 Dec 2026. Fees and forms can change: what the site says counts. Passwords, OTPs and the last Submit are always yours.", "27 दिसंबर 2026 को देखा गया। Fee और form बदल सकते हैं: site पर जो लिखा है वही सही है। Password, OTP और आख़िरी Submit हमेशा आप ख़ुद करें।")}</p>
      </div>
    );
  };
  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/more")} aria-label={T("Back", "पीछे")} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex-1 text-lg font-bold">{T("Registrations and listings", "Registration और listing")}</h1>
      </div>
      {GROUPS.map((g) => (
        <section key={g.key}>
          <h2 className="mb-2 text-sm font-bold text-muted">{hi ? g.hi : g.en}</h2>
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            {OUTSIDE.filter((x) => x.group === g.key).map((x) => (
              <div key={x.key} id={`o-${x.key}`} className="scroll-mt-20 border-b border-border last:border-0">
                <button type="button" onClick={() => setOpen(open === x.key ? "" : x.key)} aria-expanded={open === x.key} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="min-w-0 flex-1"><b className="block text-sm">{hi ? x.hi : x.en}</b><span className="block text-xs text-muted">{x.fee[at]}</span></span>
                  {x.free && <span className="shrink-0 rounded-full bg-good/10 px-2 py-0.5 text-[11px] font-bold text-good">Free</span>}
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${open === x.key ? "rotate-180" : ""}`} />
                </button>
                {open === x.key && inside(x)}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
