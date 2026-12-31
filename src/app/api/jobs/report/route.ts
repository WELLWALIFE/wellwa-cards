// The day report of the job cards (bearer; ?as= for a team workspace). For those who see every order ("all_jobs").
//   GET ?day=YYYY-MM-DD (India day; today when left out) → { report, day, today, money, setup, takenJobs, deliveredJobs }
//     report: lib/jobs-more.ts dayReport: taken and delivered on the day, money in by how it was paid, what is still pending now.
//     Without the "money" right the amounts are not sent (money: false).
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { denied, has, jobsCtx, jobsMoreReady } from "@/lib/jobs-server";
import { todayIso, type JobRow } from "@/lib/jobs";
import { dayRange, dayReport, isDay, istDayOf, type DayJob, type DayPay } from "@/lib/jobs-more";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
type Row = DayJob & Pick<JobRow, "id" | "number" | "customer_name" | "item" | "work" | "qty">;

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await jobsCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { scope, access, setup } = c;
  if (!has(access, "all_jobs")) return denied("see the day report");
  const money = has(access, "money");
  const today = todayIso();
  const asked = sp.get("day");
  const day = isDay(asked) && asked <= today ? asked : today;
  const { start, end } = dayRange(day);
  const more = await jobsMoreReady();
  const o = scope.ownerId;
  const [jobs, pays] = await Promise.all([
    restAsService<Row[]>(`job_orders?owner_id=eq.${o}&select=id,number,customer_name,item,work,qty,status,created_at,delivered_at,due_date,amount_paise,advance_paise${more ? ",urgent,trial_date" : ""}&order=created_at.desc&limit=5000`),
    money ? restAsService<DayPay[]>(`job_events?owner_id=eq.${o}&kind=eq.payment&at=gte.${start}&at=lt.${end}&select=amount_paise,status,note,at&limit=5000`) : Promise.resolve({ data: [] as DayPay[] }),
  ]);
  const rows = list(jobs).map((j) => (money ? j : { ...j, amount_paise: 0, advance_paise: 0 }));
  const report = dayReport(rows, list(pays), day);
  const line = (j: Row) => ({ id: j.id, number: j.number, customer_name: j.customer_name, what: [j.item, j.work].filter(Boolean).join(" · "), qty: j.qty, status: j.status, amount_paise: j.amount_paise, due_paise: Math.max(0, j.amount_paise - j.advance_paise) });
  return NextResponse.json({
    report, day, today, money, setup,
    takenJobs: rows.filter((j) => j.status !== "cancelled" && istDayOf(j.created_at) === day).slice(0, 100).map(line),
    deliveredJobs: rows.filter((j) => j.status === "delivered" && !!j.delivered_at && istDayOf(j.delivered_at) === day).slice(0, 100).map(line),
  });
}
