"use client";
// The reminders under Today's work: one list for what used to be six cards on Home (order and how many: lib/home-remind.ts).
//   red    what is broken now (the same list as Automations and Connections, issuesOf)
//   amber  a date that has passed, no logo, no new photo for six weeks, notifications off on this phone, stock that has expired
//   plain  dates coming up, udhaar to collect, items running low, stock expiring within 30 days
// "Connect Facebook / Instagram" is not here: the Connections line of the set-up box says it.
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CalendarClock, ChevronDown, Hourglass, ImagePlus, LoaderCircle, Package, Volume2, Wallet, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { usePlan } from "@/lib/plan";
import { shownReminders, type RemindTone } from "@/lib/home-remind";
import { useShopModules } from "@/components/poster/advanced-features";
import { usePush } from "@/components/push-toggle";
import { issuesOf, type useChannels } from "@/components/poster/automations";

const DAY = 86_400_000;
/** "Later" on a line: put away on this phone for some days (the keys Home's cards used before). */
const PUSH_LATER = "shubhora-push-home-later";
const away = (k: string) => { try { return Number(localStorage.getItem(k) || 0) > Date.now(); } catch { return false; } };
const putAway = (k: string, days: number) => { try { localStorage.setItem(k, String(Date.now() + days * DAY)); } catch { /* private mode */ } };

type Row = { key: string; tone: RemindTone; I: typeof Bell; text: string; sub?: string; act?: string; href?: string; onClick?: () => void; busy?: boolean; later?: () => void };
type Soon = { kind: string; id: string; title: string; day: string; en: string; hi: string; late: boolean };

/** `inSetup`: the set-up card stands right below (a new account), and the logo and this phone's notifications are two of its steps: not said twice. */
export function HomeReminders({ hi, ch, logo, inSetup = false }: { hi: boolean; ch: ReturnType<typeof useChannels>; logo: string | null | undefined; inSetup?: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const plan = usePlan(), shop = useShopModules(), push = usePush();
  const [soon, setSoon] = useState<Soon[]>([]);
  type ShopNow = { due?: { count: number; paise: number }; low?: unknown[]; expiring?: { expired: number; soon: number }; today_in?: { count: number; paise: number } | null };
  const [shopNow, setShopNow] = useState<ShopNow | null>(null);
  const [photoOld, setPhotoOld] = useState(false);   // a product photo exists and the newest is over 6 weeks old
  const [all, setAll] = useState(false);
  const [, bump] = useState(0);
  useEffect(() => {
    void api<{ soon?: Soon[] }>("/api/biz?soon=1").then((r) => { if (r.ok) setSoon(r.data.soon ?? []); }).catch(() => undefined);
    const sb = getBrowserSupabase();
    if (sb) sb.from("poster_products").select("created_at").not("photo_url", "is", null).order("created_at", { ascending: false }).limit(1)
      .then(({ data, error }) => { const at = !error && data?.[0]?.created_at ? Date.parse(data[0].created_at) : 0; setPhotoOld(at > 0 && Date.now() - at > 42 * DAY); }, () => undefined);
  }, []);
  const bills = shop.mobile || (!plan.loading && plan.plan !== "free");
  useEffect(() => {
    if (!bills) return;
    void api<ShopNow>("/api/mobile").then((r) => { if (r.ok) setShopNow(r.data); }).catch(() => undefined);
  }, [bills]);

  const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const later = (k: string, days: number) => () => { putAway(k, days); bump((n) => n + 1); };
  const rows: Row[] = [];
  if (ch.c) for (const i of issuesOf(ch.c, hi)) rows.push({ key: i.key, tone: "red", I: AlertTriangle, text: i.text, act: i.act, href: i.href });
  for (const s of soon) rows.push({ key: `${s.id}${s.en}`, tone: s.late ? "amber" : "plain", I: CalendarClock, text: s.title, sub: `${hi ? s.hi : s.en} · ${nice(s.day)}${s.late ? T(" · passed", " · निकल गई") : ""}`, act: T("Open", "खोलें"), href: `/poster/biz/${s.kind}` });
  if (!inSetup && (push.state === "off" || push.state === "ios-install" || (push.state === "blocked" && push.error)) && !away(PUSH_LATER)) rows.push({
    key: "push", tone: "amber", I: Bell, text: T("Turn on notifications on this phone", "इस फ़ोन पर notification चालू करें"),
    sub: push.state === "ios-install" ? T("Share → Add to Home Screen, then open Shubhora from there", "Share → Add to Home Screen करें, फिर Shubhora वहीं से खोलें")
      : push.state === "blocked" ? T("Blocked: allow them in the phone's settings for this app", "Block है: फ़ोन की settings में इस app के लिए allow करें")
      : push.error ? T("They are still off. Tap again and choose Allow.", "अभी बंद हैं। फिर दबाएँ और Allow चुनें।") : T("New customers and reminders, at once", "नए ग्राहक और याद दिलाना, उसी समय"),
    ...(push.state === "off" ? { act: T("Turn on", "चालू करें"), onClick: () => void push.enable(), busy: push.busy } : {}), later: later(PUSH_LATER, 7),
  });
  if (!inSetup && (logo === null || logo === "") && !away("nudge:logo")) rows.push({ key: "logo", tone: "amber", I: ImagePlus, text: T("Your logo is missing", "आपका logo नहीं लगा है"), sub: T("It goes on your posters, bills and website", "Posters, bill और website पर दिखेगा"), act: T("Add", "लगाएँ"), href: "/poster/brand/setup", later: later("nudge:logo", 14) });
  if (photoOld && !away("nudge:photos")) rows.push({ key: "photos", tone: "amber", I: ImagePlus, text: T("No new photo in 6 weeks", "6 हफ़्ते से कोई नई photo नहीं"), sub: T("Fresh photos make better posters and reels", "नई photo से poster और reel अच्छे बनते हैं"), act: T("Add", "डालें"), href: "/poster/photos", later: later("nudge:photos", 14) });
  const due = shopNow?.due?.paise ?? 0, low = shopNow?.low?.length ?? 0, came = shopNow?.today_in;
  // Payment sound (migration 0152): what came in today, as the app knows it; the line opens the sound page.
  if (came && came.count > 0) rows.push({ key: "came", tone: "plain", I: Volume2, text: T(`Came in today: ₹${Math.round(came.paise / 100).toLocaleString("en-IN")}`, `आज आया: ₹${Math.round(came.paise / 100).toLocaleString("en-IN")}`), sub: T(`${came.count} payment${came.count === 1 ? "" : "s"} · the phone can say each one aloud`, `${came.count} payment · फ़ोन हर एक को बोलकर बता सकता है`), act: T("Open", "खोलें"), href: "/poster/mobile/sound" });
  if (due > 0) rows.push({ key: "due", tone: "plain", I: Wallet, text: T(`Udhaar to collect: ₹${Math.round(due / 100).toLocaleString("en-IN")}`, `उधार लेना बाक़ी: ₹${Math.round(due / 100).toLocaleString("en-IN")}`), sub: T(`${shopNow!.due!.count} bills · remind in one tap`, `${shopNow!.due!.count} बिल · एक tap में याद दिलाएँ`), act: T("Open", "खोलें"), href: "/poster/mobile/bills" });
  if (low > 0) rows.push({ key: "low", tone: "plain", I: Package, text: T(`Running low: ${low}${low >= 50 ? "+" : ""} items`, `माल कम है: ${low}${low >= 50 ? "+" : ""} items`), sub: T("To order again", "दोबारा मँगाने हैं"), act: T("Open", "खोलें"), href: "/poster/mobile/items" });
  // Expiry (migration 0147): one line — what has expired is to be done (sent back or thrown away); what expires soon is good to know.
  const ex = shopNow?.expiring, expired = ex?.expired ?? 0, soonExp = ex?.soon ?? 0;
  if (expired + soonExp > 0) rows.push({ key: "expiry", tone: expired > 0 ? "amber" : "plain", I: Hourglass,
    text: expired > 0 ? T(`Expired stock: ${expired} ${expired === 1 ? "batch" : "batches"}${soonExp ? ` · ${soonExp} more within 30 days` : ""}`, `Expiry निकल गई: ${expired} batch${soonExp ? ` · ${soonExp} और 30 दिन में` : ""}`) : T(`Expiring within 30 days: ${soonExp} ${soonExp === 1 ? "batch" : "batches"}`, `30 दिन में expiry: ${soonExp} batch`),
    sub: expired > 0 ? T("Send back to the supplier or take out of stock", "सप्लायर को लौटाएँ या स्टॉक से निकालें") : T("Sell these first", "इन्हें पहले बेचें"), act: T("Open", "खोलें"), href: "/poster/mobile/items?view=expiry" });

  const show = shownReminders(rows, all);
  if (!show.rows.length) return null;
  const color: Record<RemindTone, string> = { red: "text-danger", amber: "text-amber-600", plain: "text-muted" };
  const btn = "inline-flex min-h-9 shrink-0 items-center rounded-lg px-2.5 text-xs font-bold";
  return (
    <ul aria-label={T("Reminders", "याद रखें")} className="divide-y divide-border border-t border-border">
      {show.rows.map((r) => {
        const words = (<><span className={`block text-[13px] font-semibold leading-snug ${r.tone === "red" ? "text-danger" : ""}`}>{r.text}</span>{r.sub && <span className="block text-[11px] leading-snug text-muted">{r.sub}</span>}</>);
        const look = r.tone === "red" ? "bg-danger text-white" : "bg-brand-soft text-brand-ink";
        return (
          <li key={r.key} className="flex min-h-[52px] items-center gap-2.5 py-1.5 pl-4 pr-2.5">
            <r.I className={`h-4.5 w-4.5 shrink-0 ${color[r.tone]}`} />
            {r.href ? <Link href={r.href} className="min-w-0 flex-1">{words}</Link> : <div className="min-w-0 flex-1">{words}</div>}
            {r.act && (r.href ? <Link href={r.href} className={`${btn} ${look}`}>{r.act}</Link>
              : <button type="button" onClick={r.onClick} disabled={r.busy} className={`${btn} ${look} disabled:opacity-60`}>{r.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : r.act}</button>)}
            {r.later && <button type="button" onClick={r.later} aria-label={T("Later", "बाद में")} className="grid h-9 w-7 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button>}
          </li>
        );
      })}
      {(show.more > 0 || all) && (
        <li><button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="flex min-h-10 w-full items-center justify-center gap-1 text-xs font-bold text-brand-ink">
          {all ? T("Show less", "कम दिखाएँ") : T(`See all · ${show.more} more`, `सब देखें · ${show.more} और`)} <ChevronDown className={`h-4 w-4 ${all ? "rotate-180" : ""}`} />
        </button></li>
      )}
    </ul>
  );
}
