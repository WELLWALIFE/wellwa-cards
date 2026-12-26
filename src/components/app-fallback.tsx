"use client";
// The friendly screens behind app/error.tsx, app/poster/error.tsx and app/not-found.tsx: what a person sees when a screen crashes or
// an address does not exist, instead of the framework's bare page. The crash is also told to the server (lib/client-error.ts).
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Home, RotateCw } from "lucide-react";
import { UiLangProvider, useT } from "@/lib/poster-i18n";
import { homeFor, reportFault, tryAgain } from "@/lib/client-error";
import { SupportLine } from "@/components/support-line";

const MAIN = "inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white";
const SECOND = "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold text-ink";
const noStore = () => () => {};

function Card({ emoji, title, text, children }: { emoji: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-sm rounded-2xl border border-border bg-surface p-6 text-center shadow-card">
      <p className="text-4xl" aria-hidden>{emoji}</p>
      <h1 className="mt-3 text-lg font-bold text-ink">{title}</h1>
      <p className="mt-2 text-sm text-muted">{text}</p>
      <div className="mt-5 space-y-2">{children}</div>
    </div>
  );
}

/** Home is opened as a fresh page on purpose: after a crash, a clean start is what helps. */
function HomeLink({ className, label }: { className: string; label: string }) {
  const path = usePathname() || "";
  return <a href={homeFor(path)} className={className}><Home className="h-4 w-4" /> {label}</a>;
}

/** "Something went wrong here" + Try again + Go to Home. Inside the app shell it uses the shell's language. */
export function CrashScreen({ error, again }: { error: unknown; again?: () => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  // Read after the page is awake (the server and the first draw do not know): with no internet the words say so.
  const offline = useSyncExternalStore(noStore, () => navigator.onLine === false, () => false);
  useEffect(() => { reportFault(error); }, [error]);
  return (
    <div className="py-10" role="alert">
      <Card emoji="🛠️" title={T("Something went wrong here", "यहाँ कुछ गड़बड़ हो गई")}
        text={offline
          ? T("There is no internet right now. Check your connection, then tap “Try again”.", "अभी internet नहीं है। Connection देखें, फिर “फिर से कोशिश करें” दबाएँ।")
          : T("This screen could not open. Tap “Try again”. If it still does not open, go to Home.", "यह screen नहीं खुल पाई। “फिर से कोशिश करें” दबाएँ। फिर भी न खुले तो Home पर जाएँ।")}>
        <button type="button" onClick={() => tryAgain(error, again)} className={MAIN}><RotateCw className="h-4 w-4" /> {T("Try again", "फिर से कोशिश करें")}</button>
        <HomeLink className={SECOND} label={T("Go to Home", "Home पर जाएँ")} />
      </Card>
      {/* Still stuck: where to ask (launch plan E8). */}
      <SupportLine hi={hi} className="mx-auto mt-3 w-full max-w-sm" />
    </div>
  );
}

function Missing() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  return (
    <Card emoji="🔍" title={T("This page is not here", "यह page यहाँ नहीं है")}
      text={T("The link may be old or typed wrong. Go to Home and open what you need from there.", "Link पुराना हो सकता है या ग़लत लिखा गया है। Home पर जाएँ और वहाँ से जो चाहिए खोलें।")}>
      <HomeLink className={MAIN} label={T("Go to Home", "Home पर जाएँ")} />
    </Card>
  );
}

/** Outside the app shell there is no language yet: these bring the app's own (the one chosen on this phone, else English). */
export function CrashPage({ error, again }: { error: unknown; again?: () => void }) {
  return <UiLangProvider><main className="flex min-h-[70vh] flex-1 items-center justify-center px-5"><div className="w-full"><CrashScreen error={error} again={again} /></div></main></UiLangProvider>;
}
export function MissingPage() {
  return <UiLangProvider><main className="flex min-h-[70vh] flex-1 items-center justify-center px-5 py-16"><Missing /></main></UiLangProvider>;
}
