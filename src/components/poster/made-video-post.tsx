"use client";
// "Video made → post it" (launch plan F3). One row under a finished reel or product video. A tap opens the same box that
// posts a phone video (video-post.tsx), already holding this video and its caption. Nothing is posted until the person
// taps "Post the video" there. With no Facebook Page or Instagram connected, the row leads to the place to connect one.
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, LoaderCircle, Send } from "lucide-react";
import { fetchSocialAccounts } from "@/components/poster/social-connect";
import { VideoPost, type VideoAccount } from "@/components/poster/video-post";

export function MadeVideoPost({ url, caption, hi }: { url: string; caption?: string; hi: boolean }) {
  const [accounts, setAccounts] = useState<VideoAccount[] | null>(null);   // null = the row is still closed
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const row = "flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-semibold disabled:opacity-60";

  async function open() {
    setBusy(true); setErr("");
    try {
      const r = await fetchSocialAccounts();
      if (r.ok === false) { setErr(hi ? "अभी नहीं खुल पाया। Internet देखकर फिर करें।" : "Could not open this just now. Check the internet and try again."); return; }
      setAccounts(r.accounts.filter((a): a is typeof a & { provider: "facebook" | "instagram" } => a.is_active !== false && (a.provider === "facebook" || a.provider === "instagram")).map((a) => ({ id: a.id, provider: a.provider, name: a.name, status: a.status })));
    } catch { setErr(hi ? "Internet नहीं चल रहा। फिर से करें।" : "No internet. Please try again."); }
    finally { setBusy(false); }
  }

  if (accounts === null) return (
    <>
      <button type="button" onClick={() => void open()} disabled={busy} className={row}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 text-brand" />} {hi ? "Facebook / Instagram पर post करें" : "Post it on Facebook / Instagram"}</button>
      {err && <p role="alert" className="text-xs font-semibold text-danger">{err}</p>}
    </>
  );
  const ready = accounts.filter((a) => a.status === "ok");
  if (!ready.length) return (
    <Link href="/poster/social" className={row}>{hi ? "पहले Facebook / Instagram जोड़ें, फिर यहाँ से post होगा" : "Connect Facebook / Instagram first, then post from here"} <ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></Link>
  );
  return <VideoPost en={!hi} accounts={accounts} current={ready[0].id} made={{ url, caption }} />;
}
