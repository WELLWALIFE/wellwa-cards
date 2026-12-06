"use client";
// Automations — everything the app does by itself, in one place (owner, 6 Dec 2026: "systematic karo, professional karo"; the
// pattern of Scalio's Automations page). Each switch here is the same switch a channel page shows (AutomationList), so they can
// never disagree. Connections says what is linked; this page says what runs on it.
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Link2, Users, Search } from "lucide-react";
import { isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { AutomationList, NeedsAttention, useChannels } from "@/components/poster/automations";
import { CustomerTools } from "@/components/poster/customer-tools";

export default function AutomationsPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) router.replace("/login?next=/poster/automations"); })(); }, [router]);
  const ch = useChannels();
  const link = (href: string, Icon: typeof Link2, title: string, sub: string) => (
    <Link href={href} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3">
      <Icon className="h-5 w-5 shrink-0 text-brand" />
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="block text-[11px] text-muted">{sub}</span></span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </Link>
  );
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold">{T("Automations", "Automations — अपने-आप होने वाले काम")}</h1>
        <p className="text-sm text-muted">{T("Everything the app does for you by itself, in one place. A change here applies at once, everywhere.", "App आपके लिए जो कुछ अपने-आप करता है, सब एक जगह। यहाँ बदलते ही हर जगह लागू होता है।")}</p>
      </div>
      <NeedsAttention hi={hi} channels={ch} />
      <AutomationList hi={hi} channels={ch} />
      <section className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-faint">{T("Send now", "अभी भेजें")}</p>
        <CustomerTools offerOnly />
      </section>
      <section className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-faint">{T("Also automatic", "ये भी अपने-आप")}</p>
        {link("/poster/crm?s=settings", Users, T("Customer follow-ups", "ग्राहक follow-up"), T("Birthday wishes, the 8 pm summary, call tasks for new leads — in Customers → Settings", "जन्मदिन की शुभकामना, रात 8 बजे की summary, नए lead पर call task — ग्राहक → Settings में"))}
        {link("/poster/social?tab=google", Search, T("Weekly Google check", "हर हफ़्ते Google जाँच"), T("Every Monday your Google profile and website are checked and you are told what to fix", "हर सोमवार आपकी Google profile और website जाँची जाती है और बताया जाता है क्या ठीक करना है"))}
        {link("/poster/connect", Link2, T("Connections", "Connections"), T("WhatsApp, Facebook, Instagram, Google — what is linked", "WhatsApp, Facebook, Instagram, Google — क्या जुड़ा है"))}
      </section>
    </div>
  );
}
