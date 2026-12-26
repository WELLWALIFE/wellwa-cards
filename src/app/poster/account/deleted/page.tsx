"use client";
// The goodbye page after "Delete my account". The person is signed out by now, so this covers the app's own bars (a full-screen layer)
// and offers only the way out.
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { useT } from "@/lib/poster-i18n";

export default function AccountDeletedPage() {
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  return (
    <div className="fixed inset-0 z-[200] grid place-items-center bg-surface px-6">
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-good/10 text-good"><CheckCircle2 className="h-7 w-7" /></span>
        <h1 className="mt-4 text-xl font-bold">{T("Your account is deleted", "आपका account delete हो गया")}</h1>
        <p className="mt-2 text-sm text-muted">{T("Your card, website, customers and everything else you made are removed, and this phone is logged out. Thank you for using Shubhora.", "आपका card, website, ग्राहक और आपकी बनाई हर चीज़ हट गई है, और यह phone log out हो गया है। Shubhora इस्तेमाल करने के लिए धन्यवाद।")}</p>
        <p className="mt-2 text-xs text-faint">{T("If you come back one day, you can make a new account.", "कभी वापस आएँ तो नया account बना सकते हैं।")}</p>
        <Link href="/" replace className="grad-brand mt-6 inline-flex w-full items-center justify-center rounded-xl py-3 text-sm font-semibold text-white">{T("Close", "बंद करें")}</Link>
      </div>
    </div>
  );
}
