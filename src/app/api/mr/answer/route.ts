// The customer's repair link → "Approve the estimate" / "Do not repair": POST { id, t, ok } → { answer }. The answer is written
// on the job's timeline and the shop is told by push; nothing else changes — the shop still decides the status. Public; the
// token in the link is the key. The same answer asked twice is written once.
import { NextResponse } from "next/server";
import { clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService } from "@/lib/poster-server";
import { JOB_COLS, canAnswerEstimate, estimateAnswer, estimateAnswerText, type JobRow } from "@/lib/mobile-repair";
import { shopOpen } from "@/lib/mobile-server";
import { notify } from "@/lib/notify";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (rateLimited(clientKey(request, "mr-answer"), 6, 10 * 60_000)) return NextResponse.json({ error: "Please try again in a few minutes." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { id?: unknown; t?: unknown; ok?: unknown };
  const id = String(b.id ?? ""), t = String(b.t ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{16,40}$/i.test(t) || typeof b.ok !== "boolean") return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const job = (await restAsService<JobRow[]>(`ms_jobs?id=eq.${id}&token=eq.${t}&select=${JOB_COLS}&limit=1`)).data?.[0];
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const want = b.ok ? "yes" : "no";
  if (estimateAnswer(job) === want) return NextResponse.json({ answer: want });
  if (!canAnswerEstimate(job) || !(await shopOpen(job.owner_id))) return NextResponse.json({ error: "Please call the shop about this." }, { status: 409 });
  const text = estimateAnswerText(b.ok, job.est_paise);
  const events = [...(job.events ?? []), { at: new Date().toISOString(), by: "Customer", text }].slice(-60);
  const r = await restAsService(`ms_jobs?id=eq.${job.id}&owner_id=eq.${job.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ events, updated_at: new Date().toISOString() }) });
  if (!r.ok) return NextResponse.json({ error: "Could not save just now. Please try again." }, { status: 500 });
  await notify(job.owner_id, "new_lead", { title: `${b.ok ? "✅ Estimate approved" : "❌ Estimate not approved"}: ${job.customer_name || job.customer_phone || job.code}`, body: `${job.code} · ${job.device} · ₹${Math.round(job.est_paise / 100).toLocaleString("en-IN")}`.slice(0, 160), path: `/poster/mobile/repair/${job.id}`, channels: ["push"] }).catch(() => undefined);
  return NextResponse.json({ answer: want });
}
