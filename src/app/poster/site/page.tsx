"use client";
// /poster/site — ONLY a door now (owner, 29 Dec 2026: "kya is page ki zaroorat hai? Edit ke pages lag chuke hain"). Everything this
// page used to show lives elsewhere, once: Share → the Share button on top and /poster/share; Edit card / Edit website → the one
// editor with its Card | Website switch (lib/edit-nav.ts); progress → the Set-up bar; Premium / SEO → the editor's Settings and
// /poster/seo; "being made" / "paused" → the strip on top of the editor (components/poster/site-status.tsx). Twenty screens, the
// Set-up page, WhatsApp alerts and old links still say /poster/site, so the address stays and opens the editor at once:
//   /poster/site, /poster/site?edit=1   → the editor last used (website when it is on)
//   /poster/site?edit=site | ?edit=card → that editor
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { editHref, lastEdit, type EditAt } from "@/lib/edit-nav";

export default function SiteDoor() {
  const router = useRouter();
  useEffect(() => {
    let at: EditAt | null = null;
    try {
      const edit = new URLSearchParams(window.location.search).get("edit");
      at = edit === "card" || edit === "site" ? edit : null;
    } catch { /* ignore */ }
    router.replace(editHref(at ?? lastEdit() ?? "site"));
  }, [router]);
  return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
}
