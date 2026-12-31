"use client";
// /poster/share — the card link and the LEFT / RIGHT join links, each with WhatsApp, copy, share and QR.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { useAccountKind } from "@/lib/use-account-kind";
import { ShareLinks } from "@/components/poster/share-links";
import { PrintKit } from "@/components/poster/print-kit";

export default function SharePage() {
  const router = useRouter();
  const { lang } = useT(); const en = lang === "en";
  // The Left / Right words are the partner office: a shop that is not a partner never reads them (final review C10).
  const partner = useAccountKind() === "partner";
  // replace, not push: Back from the login screen must not land here and bounce straight back to it.
  useEffect(() => { isLoggedIn().then((ok) => { if (!ok) router.replace("/login?next=/poster/share"); }); }, [router]);
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">{en ? "Share my links" : "मेरे links share करें"}</h1>
      <p className="text-sm text-muted">{en ? "Your card link is for your customers." : "Card का link आपके customers के लिए है।"}{partner ? (en ? " To build a team, partners also get a Left link and a Right link." : " Team बनाने के लिए partners को Left और Right link भी मिलते हैं।") : ""}</p>
      <ShareLinks />
      <PrintKit />
    </div>
  );
}
