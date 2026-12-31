"use client";
// After any maker finishes: the same three buttons, in the same order (final review D9, 31 Dec 2026):
//   Post now · Share on WhatsApp · Save
// This file posts, sends and charges nothing by itself. Each button only calls what its maker already had: the maker's own
// post box or link, shareFile / sharePoster and downloadPoster of lib/poster-client. A maker with no way to post leaves `post`
// out and two buttons stand. The maker's other buttons (Boost, caption, edit, make another) go below, through `children`.
import type { ReactNode } from "react";
import Link from "next/link";
import { Check, Download, LoaderCircle, Send, Share2 } from "lucide-react";
import { useMadeVideoPost } from "@/components/poster/made-video-post";

export type DoneAct = { onClick: () => void; busy?: boolean; done?: boolean; disabled?: boolean };
/** "Post now": the maker's own handler (`on` = its post box is open), or a link to the place where this kind of thing is posted. */
export type DonePost = (DoneAct & { on?: boolean }) | { href: string };

export const DONE_WORDS = {
  post: ["Post now", "अभी post करें"],
  share: ["Share on WhatsApp", "WhatsApp पर भेजें"],
  save: ["Save", "Save करें"],
} as const;

export function DoneButtons({ hi, post, share, save, small = false, children }: {
  hi: boolean; post?: DonePost; share: DoneAct; save: DoneAct;
  /** for a narrow place: a tile of a grid, a side column */ small?: boolean;
  /** what opens under the three buttons (the post box) and the maker's other buttons */ children?: ReactNode;
}) {
  const w = (k: keyof typeof DONE_WORDS) => DONE_WORDS[k][hi ? 1 : 0];
  const base = `flex w-full flex-col items-center justify-center gap-1 rounded-xl text-center font-semibold leading-tight disabled:opacity-60 ${small ? "min-h-11 px-1 py-1.5 text-[11px]" : "min-h-14 px-1.5 py-2 text-xs"}`;
  const ic = small ? "h-3.5 w-3.5" : "h-4 w-4";
  const icon = (a: DoneAct | undefined, I: typeof Send) => (a?.busy ? <LoaderCircle className={`${ic} animate-spin`} /> : a?.done ? <Check className={ic} /> : <I className={ic} />);
  const postCls = `${base} grad-brand text-white`;
  return (
    <>
      <div className={`grid gap-2 ${post ? "grid-cols-3" : "grid-cols-2"}`}>
        {post && ("href" in post
          ? <Link href={post.href} className={postCls}><Send className={ic} /> {w("post")}</Link>
          : <button type="button" onClick={post.onClick} disabled={post.busy || post.disabled} aria-expanded={post.on} className={postCls}>{icon(post, Send)} {w("post")}</button>)}
        <button type="button" onClick={share.onClick} disabled={share.busy || share.disabled} className={`${base} bg-[#25D366] text-white`}>{icon(share, Share2)} {w("share")}</button>
        <button type="button" onClick={save.onClick} disabled={save.busy || save.disabled} className={`${base} border border-border bg-surface text-ink`}>{icon(save, Download)} {w("save")}</button>
      </div>
      {children}
    </>
  );
}

/** The three buttons of a finished reel or product video. "Post now" opens the box that already posted a made video
 *  (made-video-post.tsx → video-post.tsx): the tap only reads the connected accounts; the video goes out on "Post the video"
 *  inside that box, never before. With no Facebook Page or Instagram connected, the place to connect one stands there instead. */
export function VideoDoneButtons({ url, caption, hi, share, save, small }: { url: string; caption?: string; hi: boolean; share: DoneAct; save: DoneAct; small?: boolean }) {
  const p = useMadeVideoPost({ url, caption, hi });
  return (
    <DoneButtons hi={hi} small={small} share={share} save={save} post={{ onClick: () => { if (!p.opened) void p.open(); }, busy: p.busy, on: p.opened }}>
      {p.panel}
    </DoneButtons>
  );
}
