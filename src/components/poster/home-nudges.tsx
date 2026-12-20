"use client";
// Small reminders on Home (learned from Scalio, Dec 2026): "no logo yet", "no new photo in 6 weeks", "connect Facebook /
// Instagram so posts go on their own" (paid plans), "Facebook needs reconnecting". Each opens the
// screen that fixes it; "Later" hides that one for 14 days on this phone. Nothing shows when everything is in place.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ImagePlus, Share2, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";

const DAY = 86_400_000;
const hidden = (k: string) => { try { return Number(localStorage.getItem(`nudge:${k}`) || 0) > Date.now(); } catch { return false; } };
const hide = (k: string) => { try { localStorage.setItem(`nudge:${k}`, String(Date.now() + 14 * DAY)); } catch { /* private mode */ } };

export function HomeNudges({ hi, logo }: { hi: boolean; logo: string | null | undefined }) {
  const [photoOld, setPhotoOld] = useState(false); // a product photo exists and the newest is over 6 weeks old
  const [social, setSocial] = useState<"" | "connect" | "fix">("");
  const [, bump] = useState(0);
  useEffect(() => {
    const sb = getBrowserSupabase();
    if (sb) sb.from("poster_products").select("created_at").not("photo_url", "is", null).order("created_at", { ascending: false }).limit(1)
      .then(({ data, error }) => { const at = !error && data?.[0]?.created_at ? Date.parse(data[0].created_at) : 0; setPhotoOld(at > 0 && Date.now() - at > 42 * DAY); }, () => undefined);
    // Facebook / Instagram: none connected on a paid plan → "connect"; a connection Meta dropped → "fix".
    api<{ configured?: boolean; plan?: string; accounts?: { provider: string; status: string; is_active?: boolean }[] }>("/api/social/accounts").then((r) => {
      if (!r.ok || !r.data.configured) return;
      const meta = (r.data.accounts ?? []).filter((a) => (a.provider === "facebook" || a.provider === "instagram") && a.is_active !== false);
      if (meta.some((a) => a.status === "reconnect")) setSocial("fix");
      else if (!meta.length && r.data.plan && r.data.plan !== "free") setSocial("connect");
    }).catch(() => undefined);
  }, []);
  const items: { k: string; title: string; sub: string; href: string }[] = [];
  if (logo === null || logo === "") items.push({ k: "logo", href: "/poster/brand/setup", title: hi ? "आपका logo नहीं लगा है" : "Your logo is missing", sub: hi ? "Logo लगाएँ — हर poster, reel और website पर अपने-आप आएगा।" : "Add it once — it goes on every poster, reel and your website." });
  if (photoOld) items.push({ k: "photos", href: "/poster/photos", title: hi ? "6 हफ़्ते से कोई नई photo नहीं" : "No new photo in 6 weeks", sub: hi ? "दुकान, काम या product की नई photo — posters और reels आपके जैसे बनेंगे।" : "A fresh photo of your shop, work or product makes posters and reels look like you." });
  if (social === "fix") items.push({ k: "social-fix", href: "/poster/social", title: hi ? "Facebook / Instagram का connection टूट गया" : "Facebook / Instagram got disconnected", sub: hi ? "फिर से जोड़ें — तब तक रोज़ का post वहाँ नहीं जाएगा।" : "Connect it again — until then the daily post does not go there." });
  if (social === "connect") items.push({ k: "social", href: "/poster/social", title: hi ? "Facebook / Instagram जोड़ें" : "Connect Facebook / Instagram", sub: hi ? "एक बार जोड़ें — रोज़ का poster वहाँ अपने-आप post होगा, आपके चुने समय पर।" : "Connect once — the daily poster posts there by itself, at the time you choose." });
  const show = items.filter((i) => !hidden(i.k));
  if (!show.length) return null;
  return (
    <div className="space-y-2">
      {show.map((i) => (
        <div key={i.k} className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3">
          {i.k.startsWith("social") ? <Share2 className="h-5 w-5 shrink-0 text-amber-700" /> : <ImagePlus className="h-5 w-5 shrink-0 text-amber-700" />}
          <Link href={i.href} className="min-w-0 flex-1"><p className="text-sm font-bold">{i.title}</p><p className="text-[11px] text-muted">{i.sub}</p></Link>
          <Link href={i.href} className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white">{i.k.startsWith("social") ? (hi ? "जोड़ें" : "Connect") : hi ? "अभी" : "Add"}</Link>
          <button type="button" onClick={() => { hide(i.k); bump((n) => n + 1); }} className="shrink-0 rounded p-1 text-muted" aria-label={hi ? "बाद में" : "Later"}><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}
