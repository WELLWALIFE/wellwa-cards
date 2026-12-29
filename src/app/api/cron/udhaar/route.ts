// Udhaar collection, every hour (lib/udhaar-server.ts runUdhaar): at the hour a shop picked, its owner gets the push "आज किससे लेना है";
// at 11:00 IST the automatic reminders go to the customers a shop switched them on for (every N days, at most `max_n`, stop when paid).
// Nothing goes to any customer of a shop that switched nothing on. From cron (deploy.sh writes /etc/cron.d/shubhora-udhaar →
// scripts/udhaar.sh):  curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/udhaar
import { NextResponse } from "next/server";
import { SUPA_URL, serviceConfigured, serviceHeaders } from "@/lib/admin-guard";
import { cleanMsSetup } from "@/lib/mobile";
import { shopOpen } from "@/lib/mobile-server";
import { runUdhaar } from "@/lib/udhaar-server";
import { watched } from "@/lib/job-runs";

export const maxDuration = 1800;
/** The hour in India now (0–23). */
export const istHour = (now = Date.now()) => new Date(now + 5.5 * 3600_000).getUTCHours();

export const GET = watched("udhaar", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  const hour = istHour();
  const get = async <T,>(path: string): Promise<T[]> => fetch(`${SUPA_URL}/rest/v1/${path}`, { headers: serviceHeaders(), cache: "no-store" }).then((r) => (r.ok ? r.json() : [])).catch(() => []) as Promise<T[]>;
  // Who has work this hour: the shops whose push hour this is, and (at 11) the shops with any customer on automatic reminders.
  const pushers = await get<{ owner_id: string }>(`owner_prefs?crm->mobileSetup->>collectHour=eq.${hour}&select=owner_id&limit=5000`);
  const autos = hour === 11 ? await get<{ owner_id: string }>("ms_udhaar?auto=is.true&select=owner_id&limit=20000") : [];
  const owners = [...new Set([...pushers, ...autos].map((r) => r.owner_id))];
  let shops = 0, pushed = 0, sent = 0, reset = 0;
  for (const ownerId of owners) {
    try {
      if (!(await shopOpen(ownerId))) continue;   // the plan ran out: nothing goes by itself
      const row = (await get<{ crm: Record<string, unknown> | null }>(`owner_prefs?owner_id=eq.${ownerId}&select=crm&limit=1`))[0];
      const setup = cleanMsSetup(row?.crm?.mobileSetup);
      const r = await runUdhaar(ownerId, setup, hour);
      shops += 1; if (r.pushed) pushed += 1; sent += r.sent; reset += r.reset;
    } catch (e) { console.error("[udhaar]", ownerId, e); }
  }
  return NextResponse.json({ ok: true, hour, shops, pushed, sent, reset });
});
