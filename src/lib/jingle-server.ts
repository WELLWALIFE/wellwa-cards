// The jingle's money and saving, with every outside call handed in (so jingle.test.mjs can prove the credits move exactly once):
//   charge → make the sound (ffmpeg on this machine) → upload → a done media_jobs row;
//   no ffmpeg here → a queued media_jobs row of kind "jingle" that the media worker finishes ("waiting for the worker");
//   anything fails → the credits come back, once.
// The route (api/poster/jingle) fills the deps from Supabase and bridge/jingle-job.mjs.
import { JINGLE_CREDITS, jingleKey } from "@/lib/jingle";

export type JingleOrder = { ownerId: string; lines: string[]; voice: string; lang: string; music: string; title: string };
export type JingleDeps = {
  /** spend_credits: "" when charged, "short" when the balance is too small, any other text = another failure */
  spend: (ownerId: string, amount: number, ref: string) => Promise<"" | "short" | string>;
  refund: (ownerId: string, amount: number, ref: string) => Promise<void>;
  /** the ffmpeg on this machine, "" when none */
  ffmpeg: () => Promise<string>;
  /** renders with bridge/jingle-job.mjs; returns the mp3 bytes and the length */
  render: (o: JingleOrder, ffmpeg: string) => Promise<{ bytes: Uint8Array; seconds: number; by: string }>;
  /** puts the bytes at a key in the media bucket; returns the public URL or "" */
  upload: (key: string, bytes: Uint8Array) => Promise<string>;
  /** inserts a media_jobs row; "" when written, else the error text (a missing kind in the check constraint = migration 0151 not run) */
  insertJob: (row: { id: string; owner_id: string; kind: "jingle"; status: "queued" | "done"; input: Record<string, unknown>; output_url: string | null; cost: number; stage?: string; progress?: { text: string } }) => Promise<string>;
  newId: () => string;
};
export type JingleResult =
  | { ok: true; id: string; url: string; seconds: number; cost: number; by: string }
  | { ok: true; id: string; url: ""; waiting: true; cost: number }
  | { ok: false; status: 402 | 500 | 502 | 503; error: string; cost: number };

export async function makeJingle(o: JingleOrder, d: JingleDeps): Promise<JingleResult> {
  const cost = JINGLE_CREDITS, id = d.newId();
  const input = { title: o.title, lines: o.lines, text: o.lines.join("\n"), voice: o.voice, lang: o.lang, music: o.music };
  const spent = await d.spend(o.ownerId, cost, id);
  if (spent === "short") return { ok: false, status: 402, error: `Not enough credits (${cost} needed).`, cost };
  if (spent) return { ok: false, status: 500, error: "Could not charge credits.", cost };
  const back = async () => { try { await d.refund(o.ownerId, cost, id); } catch (e) { console.error("[jingle] refund failed", o.ownerId, id, e); } };

  const ffmpeg = await d.ffmpeg().catch(() => "");
  if (!ffmpeg) {
    // No ffmpeg where the app runs: the media worker makes it. If the row cannot be written (kind "jingle" not yet allowed by
    // the database = migration 0151 not run), nothing waits and the money comes back.
    const err = await d.insertJob({ id, owner_id: o.ownerId, kind: "jingle", status: "queued", input, output_url: null, cost, stage: "queued", progress: { text: "Waiting for the worker" } });
    if (err) { await back(); return { ok: false, status: 503, error: "The jingle cannot be made right now — your credits have been returned. Try again in a while.", cost }; }
    return { ok: true, id, url: "", waiting: true, cost };
  }
  try {
    const r = await d.render(o, ffmpeg);
    const url = await d.upload(jingleKey(o.ownerId, id), r.bytes);
    if (!url) throw new Error("upload failed");
    // The row is the library's and the ledger's record; without the migration it is refused, and the jingle still exists in storage.
    const err = await d.insertJob({ id, owner_id: o.ownerId, kind: "jingle", status: "done", input: { ...input, seconds: r.seconds, by: r.by }, output_url: url, cost, stage: "done", progress: { text: "Done" } });
    if (err) console.error("[jingle] job row not written (migration 0151 run?):", err.slice(0, 200));
    return { ok: true, id, url, seconds: r.seconds, cost, by: r.by };
  } catch (e) {
    console.error("[jingle] failed", o.ownerId, id, e instanceof Error ? e.message : e);
    await back();
    return { ok: false, status: 502, error: "The jingle could not be made — your credits have been returned. Try again in a minute.", cost };
  }
}
