"use client";
// /poster/manager, opened as an address: the AI Manager is a popup over a screen (manager-dock.tsx, which sends this on to Home and opens
// itself there). Here is only the way in: the login, and the work page while the talk's database step has not run.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { isLoggedIn } from "@/lib/poster-client";
import { MGR_DESK, MGR_TALK } from "@/lib/manager-place";
import { useTellReady } from "@/components/poster/manager-tell";

export function ManagerTalkPage() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const ready = useTellReady(signedIn);
  useEffect(() => { void isLoggedIn().then((v) => { if (v) setSignedIn(true); else router.replace(`/login?next=${MGR_TALK}`); }); }, [router]);
  useEffect(() => { if (ready === false) router.replace(MGR_DESK); }, [ready, router]);
  return <div className="grid place-items-center py-20"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
}
