"use client";
// Shown in the page's place while the next screen of the app is on its way (a slow network). It sits inside app/poster/layout.tsx, so
// the top menu and the tab bar stay where they are. Same place and size as each screen's own spinner, so nothing jumps.
import { LoaderCircle } from "lucide-react";
import { useT } from "@/lib/poster-i18n";

export default function PosterLoading() {
  const { lang } = useT();
  return (
    <div className="grid place-items-center gap-2 py-24 text-muted" role="status">
      <LoaderCircle className="h-6 w-6 animate-spin" />
      <p className="text-sm">{lang === "en" ? "Opening…" : "खुल रहा है…"}</p>
    </div>
  );
}
