"use client";
// Share → "Print & policy": the brochure PDF and the table standee PDF made from the owner's website (api/site/print-kit,
// lib/print-kit.ts), and — when the policy pages are on (SITE_LEGAL=1) — the website's own Privacy / Terms / Refund pages with the
// note the owner must read: they are a template written from the card's details; the business is responsible for its own policy.
import { useEffect, useState } from "react";
import { FileText, LoaderCircle, QrCode, Scale } from "lucide-react";
import { authHeaders } from "@/lib/auth-headers";
import { useT } from "@/lib/poster-i18n";
import { LEGAL_KINDS, LEGAL_LABEL } from "@/lib/site-legal";

type Info = { username: string; url: string; what: "menu" | "products" | "services" | "website"; legal: boolean };

export function PrintKit() {
  const { lang } = useT(); const en = lang === "en";
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [err, setErr] = useState("");
  useEffect(() => {
    let off = false;
    (async () => {
      const r = await fetch("/api/site/print-kit", { headers: await authHeaders(), cache: "no-store" }).catch(() => null);
      if (!off && r?.ok) setInfo((await r.json()) as Info);
    })();
    return () => { off = true; };
  }, []);
  // Create opens this box itself (/poster/share#print): it comes after the page, so the browser could not go to it.
  useEffect(() => { if (info && window.location.hash === "#print") document.getElementById("print")?.scrollIntoView({ block: "center" }); }, [info]);
  if (!info) return null;

  const make = async (kind: "brochure" | "standee", size: "a5" | "a4" = "a5") => {
    const id = `${kind}-${size}`;
    setBusy(id); setErr("");
    try {
      const r = await fetch("/api/site/print-kit", { method: "POST", headers: { "content-type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ kind, size }) });
      if (!r.ok) { const d = (await r.json().catch(() => ({}))) as { error?: string }; setErr(d.error || (en ? "Could not make the PDF." : "PDF नहीं बन पाई।")); return; }
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${info.username}-${kind}${kind === "standee" ? `-${size}` : ""}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
    } catch { setErr(en ? "Could not make the PDF." : "PDF नहीं बन पाई।"); }
    finally { setBusy(""); }
  };
  const btn = "flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2 text-left text-[15px] font-semibold disabled:opacity-60";
  const spin = (id: string) => busy === id ? <LoaderCircle className="h-5 w-5 shrink-0 animate-spin" /> : null;
  const scanWhat = { menu: en ? "menu" : "मेनू", products: en ? "products" : "उत्पाद", services: en ? "services" : "सेवाएँ", website: en ? "website" : "वेबसाइट" }[info.what];

  return (
    <div id="print" className="rounded-2xl border border-border bg-surface p-3 space-y-2.5">
      <div>
        <p className="text-[15px] font-bold">{en ? "Print from your website" : "अपनी वेबसाइट से प्रिंट करें"}</p>
        <p className="text-[15px] text-muted">{en ? "Made from your website's own details — name, photo, prices, contact and a QR to your site." : "आपकी वेबसाइट की अपनी जानकारी से — नाम, फ़ोटो, दाम, संपर्क और वेबसाइट का QR।"}</p>
      </div>
      <button type="button" className={btn} disabled={!!busy} onClick={() => make("brochure")}>
        {spin("brochure-a5") ?? <FileText className="h-5 w-5 shrink-0" />}
        <span className="flex-1">{en ? "Brochure (2 pages, A4) — PDF" : "ब्रोशर (2 पेज, A4) — PDF"}</span>
      </button>
      <div className="grid grid-cols-2 gap-2">
        {(["a5", "a4"] as const).map((s) => (
          <button key={s} type="button" className={btn} disabled={!!busy} onClick={() => make("standee", s)}>
            {spin(`standee-${s}`) ?? <QrCode className="h-5 w-5 shrink-0" />}
            <span className="flex-1">{en ? `Table standee ${s.toUpperCase()}` : `टेबल स्टैंडी ${s.toUpperCase()}`}</span>
          </button>
        ))}
      </div>
      <p className="text-[15px] text-muted">{en ? `The standee says "Scan to see our ${scanWhat}" with a big QR and your WhatsApp number.` : `स्टैंडी पर "हमारा ${scanWhat} देखने के लिए स्कैन करें", बड़ा QR और आपका WhatsApp नंबर होगा।`}</p>
      {err && <p className="text-[15px] text-danger" role="alert">{err}</p>}
      {info.legal && (
        <div className="border-t border-border pt-2.5">
          <p className="flex items-center gap-2 text-[15px] font-bold"><Scale className="h-4 w-4" /> {en ? "Your website's policy pages" : "आपकी वेबसाइट के नीति पेज"}</p>
          <div className="mt-1 flex flex-wrap gap-x-4">
            {LEGAL_KINDS.map((k) => <a key={k} href={`${info.url}/${k}`} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center text-[15px] text-brand underline">{en ? LEGAL_LABEL[k].en : LEGAL_LABEL[k].hi}</a>)}
          </div>
          <p className="text-[15px] text-muted">{en
            ? "Template — written from your card's details. Your business is responsible for its own policy: read them, and change your card if anything is not right."
            : "यह एक टेम्पलेट है — आपके कार्ड की जानकारी से लिखा गया। अपनी नीति की ज़िम्मेदारी आपके व्यवसाय की है: इन्हें पढ़ें, और कुछ ग़लत हो तो कार्ड में ठीक करें।"}</p>
        </div>
      )}
    </div>
  );
}
