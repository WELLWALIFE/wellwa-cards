"use client";
// A staff login's Home: what the business ticked for them, and nothing else (owner, 24 Dec 2026).
import Link from "next/link";
import { useEffect } from "react";
import { LoaderCircle } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { tilesFor } from "@/lib/staff";
import { staffOwnerId, useStaffInfo } from "@/lib/staff-client";

export default function StaffHome() {
  const { lang } = useT(); const hi = lang !== "en";
  const me = useStaffInfo();
  // The owner (or anyone else) who opens this address belongs on their own Home.
  useEffect(() => { void staffOwnerId().then((o) => { if (!o) window.location.replace("/poster"); }); }, []);
  if (!me || me === "off") return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const tiles = tilesFor(me.tasks);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{hi ? `नमस्ते ${me.name}` : `Hello ${me.name}`}</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((x) => <Link key={x.href} href={x.href} className="flex min-h-24 flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-card active:scale-[.98]"><span aria-hidden className="text-2xl">{x.emoji}</span><span className="text-sm font-bold">{hi ? x.hi : x.en}</span></Link>)}
      </div>
      {me.tasks.includes("work") && <p className="rounded-xl bg-surface2 p-3 text-sm text-muted">{hi ? "रोज़ का काम और हाज़िरी WhatsApp पर AI Manager से होगी।" : "Your daily work and attendance happen on WhatsApp with the AI Manager."}</p>}
      {!tiles.length && !me.tasks.includes("work") && <p className="text-sm text-muted">{hi ? "अभी कोई काम नहीं दिया गया। मालिक से पूछें।" : "Nothing is given to you yet. Ask the owner."}</p>}
    </div>
  );
}
