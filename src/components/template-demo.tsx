"use client";
// Around a template's preview: a slim bar that says it is a sample and offers it, and a guard — a sample's call, WhatsApp, map and form
// buttons say what they would do on the visitor's own website instead of reaching a stranger.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Info } from "lucide-react";
import { SampleSwitch } from "@/components/sample-switch";

const OUT = /^(?:tel:|mailto:|sms:|whatsapp:|geo:|upi:|https?:\/\/(?:wa\.me|api\.whatsapp\.com|(?:www\.)?google\.[a-z.]+\/maps|maps\.google|maps\.app\.goo\.gl|goo\.gl))/i;

export function TemplateDemo({ templateKey, name, hi, children }: { templateKey: string; name: string; hi: boolean; children: ReactNode }) {
  const [say, setSay] = useState("");
  useEffect(() => { if (!say) return; const t = setTimeout(() => setSay(""), 4500); return () => clearTimeout(t); }, [say]);
  const tell = (what: "link" | "form") => setSay(what === "link"
    ? (hi ? "यह sample website है। आपकी website पर यह बटन आपके अपने नंबर और पते पर जाएगा।" : "This is a sample website. On yours, this button goes to your own number and address.")
    : (hi ? "यह sample website है, इसलिए form नहीं भेजा गया। आपकी website पर यह सीधे आपके CRM में आएगा।" : "This is a sample website, so nothing was sent. On yours, this form comes straight to your CRM."));
  return (
    <div
      onClickCapture={(e) => {
        const a = (e.target as HTMLElement).closest?.("a[href]");
        if (a && OUT.test(a.getAttribute("href") ?? "")) { e.preventDefault(); e.stopPropagation(); tell("link"); }
      }}
      onSubmitCapture={(e) => { e.preventDefault(); e.stopPropagation(); tell("form"); }}
    >
      <div className="relative z-50 bg-[#0b1230] text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 text-[13px]">
          <Link href="/templates" aria-label={hi ? "सभी websites" : "All websites"} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 hover:bg-white/20"><ArrowLeft className="h-4 w-4" /></Link>
          <SampleSwitch on="site" siteHref={`/templates/${templateKey}/site`} cardHref={`/templates/${templateKey}`} hi={hi} dark />
          <p className="hidden min-w-0 flex-1 truncate md:block"><b className="font-semibold">{name}</b><span className="opacity-75"> · {hi ? "sample website" : "sample website"}</span></p>
          <Link href={`/poster/template?key=${templateKey}`} className="ml-auto shrink-0 rounded-lg bg-white px-3 py-2 font-semibold text-[#0b1230] hover:bg-white/90 sm:px-3.5">{hi ? "यह लें" : "Use this"}<span className="hidden sm:inline">{hi ? "" : " website"}</span></Link>
        </div>
      </div>
      {children}
      {say && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-[120] mx-auto flex max-w-md items-start gap-2.5 rounded-2xl bg-[#0b1230] px-4 py-3 text-sm text-white shadow-float">
          <Info className="mt-0.5 h-4 w-4 shrink-0" /><span>{say}</span>
        </div>
      )}
    </div>
  );
}
