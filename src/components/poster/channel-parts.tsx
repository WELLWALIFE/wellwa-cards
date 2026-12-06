"use client";
// The parts every channel page (Facebook, Instagram, Status, Google) is built from, so they all look and read the same.
import type { PostRow } from "@/components/poster/automations";

/** One section of a channel page. Every channel page has the same ones, in this order: Connection → Automatic → Recent posts → Tools. */
export function Sec({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-wide text-faint">{title}</p>{right}</div>
      {children}
    </section>
  );
}
/** What went out on this channel lately (the 4 AM posts and the ones sent by hand), failures with their reason. */
export function History({ posts, provider, hi, title, empty }: { posts: PostRow[]; provider: string; hi: boolean; title: string; empty: string }) {
  const mine = posts.filter((p) => p.provider === provider).slice(0, 10);
  return (
    <Sec title={title}>
      {mine.length === 0 && <p className="text-xs text-muted">{empty}</p>}
      {mine.map((p) => (
        <div key={p.id} className="flex items-start gap-2 text-xs rounded-lg border border-border px-3 py-2">
          <span className={p.status === "ok" ? "text-good" : "text-danger"}>{p.status === "ok" ? "✓" : "✕"}</span>
          <span className="flex-1 min-w-0 break-words">{new Date(p.created_at).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{p.error ? ` · ${p.error}` : ""}</span>
        </div>
      ))}
    </Sec>
  );
}
