"use client";
// /poster/d/editor: the card's full editor inside the Shubhora phone shell. The eleven copies of the old dashboard pages that
// also lived here (/poster/d/overview, /leads, /settings …) are gone: an old link or bookmark opens today's screen
// (lib/poster-sections.ts).
import { Suspense, useEffect, useState, type MouseEvent } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, ChevronLeft } from "lucide-react";
import { CardEditor } from "@/components/editor/card-editor";
import { isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { appPath, sectionNow } from "@/lib/poster-sections";
import { goBack } from "@/lib/nav-back";

function Inner() {
  const { section } = useParams<{ section: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const { lang } = useT();
  const [ready, setReady] = useState(false);
  const editor = section === "editor";
  // Replace, not push: Back from the login page must not land here again and bounce straight back to it. The address keeps its ?id= (a card's editor).
  useEffect(() => {
    if (!editor) { router.replace(sectionNow(section)); return; }
    (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(`/poster/d/${section}${window.location.search}`)}`); return; } setReady(true); })();
  }, [router, section, editor]);

  // Links inside the editor that point at the old desktop pages (/cards …) open today's screen in the app.
  function intercept(e: MouseEvent<HTMLDivElement>) {
    const a = (e.target as HTMLElement).closest("a");
    if (!a || a.target === "_blank") return;
    const to = appPath(a.getAttribute("href") ?? "");
    if (to) { e.preventDefault(); router.push(to); }
  }

  if (!ready || !editor) return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const fallback = /^\/(?![/\\])[^\s]*$/.test(sp.get("back") ?? "") ? (sp.get("back") as string) : "/poster/card";
  return (
    <div className="space-y-3">
      <div data-embed-hide className="flex items-center gap-2">
        {/* Back = the screen the owner was just on (the card page, Card & Website). Only with no earlier screen (a link opened
            fresh): the ?back= it was opened with (Card & Website → Edit → Full editor), else the card. */}
        <button type="button" onClick={() => goBack(router, fallback)} className="text-muted" aria-label={lang === "en" ? "Back" : "पीछे"}><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="text-base font-bold">{lang === "en" ? "Edit my card" : "Card बदलें"}</h1>
      </div>
      <div className="poster-embed" onClickCapture={intercept}>
        <CardEditor id={sp.get("id") ?? "new"} />
      </div>
    </div>
  );
}
export default function SectionPage() {
  return <Suspense fallback={<div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Inner /></Suspense>;
}
