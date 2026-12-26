// Plan reminders — once a day, 10:00 IST (the server's crontab still calls it by its first name, trial-reminders).
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/trial-reminders[?dry=1]
// It asked trials_ending(), which finds trial accounts only: a paid plan or one given by Super Admin ended without a word (Rajwal,
// 24 Dec 2026). Now every account with a dated plan is read, and lib/plan-status.ts says what is due:
//   Growth plan / a service   7, 3 and 1 day before, on the day, 3 and 7 days after
//   Website (12 months)       30, 7 and 1 day before, on the day, 3 and 7 days after
// To the phone, on WhatsApp and by email, each once per date and channel (notification_log). ?dry=1 only lists.
import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site-url";
import { getNotificationSettings, logReady, notify } from "@/lib/notify";
import { serviceConfigured, serviceHeaders, SUPA_URL } from "@/lib/admin-guard";
import { planMail, realEmail, sendMail } from "@/lib/mailer";
import { restAsService } from "@/lib/poster-server";
import { dueReminders, reminderText } from "@/lib/plan-status";
import { everyStatus } from "@/lib/plan-status-server";
import { watched } from "@/lib/job-runs";

export const maxDuration = 300;

export const GET = watched((r) => (new URL(r.url).searchParams.get("dry") === "1" ? "" : "trial-reminders"), async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 400 });
  const dry = new URL(request.url).searchParams.get("dry") === "1";
  let list: Awaited<ReturnType<typeof everyStatus>>;
  try { list = await everyStatus(); } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "read failed" }, { status: 503 }); }
  const due = list.filter((x) => !/\(ignore\)/i.test(`${x.account.full_name ?? ""} ${x.account.business ?? ""}`)).flatMap((x) => dueReminders(x.status).map((d) => ({ ...x, d })));
  if (dry) return NextResponse.json({ ok: true, dry, considered: list.length, due: due.map((x) => ({ user: x.account.id, kind: x.d.kind, mark: x.d.mark })) });
  // Nothing goes out when it cannot be written down: the same reminder would go again every day.
  if (due.length && !(await logReady())) return NextResponse.json({ error: "notification_log cannot be written — nothing sent (migration 0127)" }, { status: 503 });

  const settings = await getNotificationSettings(true);
  const sent: Record<string, unknown>[] = [];
  for (const { account, status, d } of due) {
    const t = reminderText(d, status, true, SITE_URL);
    const res = await notify(account.id, "plan_expiry", { title: t.title, body: t.body, path: t.path, ref: d.ref, whatsappText: t.whatsapp });
    const line: Record<string, unknown> = { user: account.id, kind: d.kind, mark: d.mark, push: res.push?.skipped ?? !!res.push?.ok, whatsapp: res.whatsapp?.skipped ?? !!res.whatsapp?.ok };
    if (settings.enabled) line.email = await email(account.id, d.ref, reminderText(d, status, true, SITE_URL), reminderText(d, status, false, SITE_URL));
    sent.push(line);
  }
  return NextResponse.json({ ok: true, considered: list.length, due: due.length, sent });
});

type Words = ReturnType<typeof reminderText>;
async function email(uid: string, ref: string, hi: Words, en: Words): Promise<boolean | string> {
  const seen = await restAsService<{ id: number }[]>(`notification_log?user_id=eq.${uid}&type=eq.plan_expiry&channel=eq.email&ref=eq.${encodeURIComponent(ref)}&ok=is.true&select=id&limit=1`);
  if (!seen.ok) return false;
  if (seen.data?.length) return "already sent";
  const u = await fetch(`${SUPA_URL}/auth/v1/admin/users/${uid}`, { headers: serviceHeaders(), cache: "no-store" }).then((r) => r.json()).catch(() => null) as { email?: string } | null;
  if (!realEmail(u?.email)) return "no email";
  const r = await sendMail({ to: u!.email!, ...planMail({ hi, en }) });
  if (!r.skipped) await restAsService("notification_log", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: uid, type: "plan_expiry", channel: "email", ref, ok: r.ok, error: r.error ?? null }) });
  return r.skipped ? "email not set up" : r.ok;
}
