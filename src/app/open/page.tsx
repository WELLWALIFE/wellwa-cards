"use client";
// web+shubhora:// links (29 Dec 2026, "Shubhora on the PC"). The installed app registers itself for them (manifest protocol_handlers), and
// Chrome / Edge open /open?u=web+shubhora://bill here. lib/pc.ts routeOfProtocol turns the link into a page of the app; a link it does not
// know stays here with a way in. Nothing outside the app is ever opened.
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { routeOfProtocol } from "@/lib/pc";

function Open() {
  const router = useRouter();
  const sp = useSearchParams();
  const [unknown, setUnknown] = useState(false);
  useEffect(() => {
    const to = routeOfProtocol(sp.get("u") || "");
    if (to) router.replace(to); else setUnknown(true);
  }, [sp, router]);
  if (!unknown) return <div className="grid min-h-[60vh] place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  return (
    <div className="mx-auto max-w-md space-y-3 px-5 py-16 text-center">
      <p className="text-lg font-bold">यह link समझ नहीं आया</p>
      <p className="text-sm text-muted">This Shubhora link is not one the app knows. Open the app instead.</p>
      <Link href="/poster" className="inline-flex rounded-xl grad-brand px-5 py-3 text-sm font-semibold text-white">Shubhora खोलें →</Link>
    </div>
  );
}

export default function OpenPage() {
  return <Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Open /></Suspense>;
}
