"use client";
// The top of every app page on a phone: search, my links, and my own photo at the corner. The photo opens "Me" (owner, 27 Dec 2026: "Me ko
// neeche na rakh ke upar, jaise zyadatar photo icon hota hai… photo bhi lag jaye aur click hone ke baad open ho") — so Me has no place in the
// bottom bar any more, and the little menu that opened here (its lines all stand on Me, Home and the bottom bar) is gone.
// Home keeps the photo at the left with the name beside it (owner, 29 Sep 2026). Hidden during onboarding and when nobody is logged in.
import { initials } from "@/lib/initials";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Camera, Share2 } from "lucide-react";
import { ShareSheet } from "@/components/poster/share-links";
import { FindButton } from "@/components/poster/find-anything";
import { useIsStaff } from "@/lib/staff-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { useT } from "@/lib/poster-i18n";

const faceOf = (u: { email?: string; user_metadata?: Record<string, unknown> }) => {
  const md = u.user_metadata ?? {};
  return { name: String(md.display_name ?? md.full_name ?? md.name ?? "").trim() || (u.email ?? ""), photo: (md.photo_url as string) || null, partnerId: typeof md.associate_id === "string" ? md.associate_id : "" };
};

export function TopMenu() {
  const p = usePathname();
  const { lang } = useT();
  const staff = useIsStaff();
  const en = lang === "en";
  const [me, setMe] = useState<{ name: string; photo: string | null; partnerId: string } | null>(null);
  const [username, setUsername] = useState("");
  const [sharing, setSharing] = useState(false);
  /** On Me itself: the ring says so, and the photo is read again (it is changed from there). */
  const onMe = /^\/poster\/(more|settings|account)(\/|$)/.test(p);

  useEffect(() => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    let live = true;
    // This is the only way to "Me" on a phone, so a slow or missing network must not take it away: when the server does not answer, the
    // login kept on the phone is enough for the name and the photo.
    void sb.auth.getUser().then(async ({ data }) => {
      const u = data.user ?? (await sb.auth.getSession()).data.session?.user; if (!live) return; if (!u) { setMe(null); return; }
      const mine = faceOf(u);
      setMe((x) => ({ ...mine, photo: mine.photo ?? x?.photo ?? null }));
      if (mine.photo) return;
      // No photo on the login: the one on the posters, as the Me page shows.
      const { api } = await import("@/lib/poster-client");
      const r = await api<{ profiles?: { is_default?: boolean; photo_url?: string | null }[] }>("/api/poster/profiles");
      const list = r.ok ? r.data.profiles ?? [] : [], photo = (list.find((x) => x.is_default) ?? list[0])?.photo_url;
      if (live && photo) setMe({ ...mine, photo });
    }).catch(() => { /* offline: the letters stand there */ });
    return () => { live = false; };
  }, [onMe]);
  useEffect(() => {
    // The account's username for the Home header (owner's call, 29 Sep 2026: photo, name, @username on the left).
    import("@/lib/poster-client").then(({ api }) => api<{ username: string | null }>("/api/account").then((r) => { if (r.ok && r.data.username) setUsername(r.data.username); })).catch(() => {});
    const { data: sub } = getBrowserSupabase()?.auth.onAuthStateChange((_e, s) => { if (!s) { setMe(null); return; } const mine = faceOf(s.user); setMe((x) => ({ ...mine, photo: mine.photo ?? x?.photo ?? null })); }) ?? { data: null };
    return () => sub?.subscription.unsubscribe();
  }, []);
  useEffect(() => { setSharing(false); }, [p]);

  if (!me || /^\/poster\/start/.test(p)) return null;

  const home = p === "/poster";
  const face = (
    <Link href="/poster/more" aria-label={en ? "Me: my details, photo and account" : "मेरा: मेरी जानकारी, photo और account"} aria-current={onMe ? "page" : undefined} className={`flex items-center gap-2.5 active:scale-95 ${home ? "min-w-0 flex-1" : "shrink-0"}`}>
      <span className="relative shrink-0">
        <span className={`grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-surface shadow-sm ${onMe ? "ring-2 ring-brand" : "border border-border"}`}>
          {me.photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={me.photo} alt="" className="h-full w-full object-cover" />
            : <span className="text-sm font-bold text-brand-ink">{initials(me.name)}</span>}
        </span>
        {!me.photo && <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full grad-brand text-white ring-2 ring-surface"><Camera className="h-2.5 w-2.5" /></span>}
      </span>
      {home && (
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-bold leading-tight">{me.name}</span>
          {(username || me.partnerId) && <span className="block truncate text-xs text-muted leading-tight">{[username ? `@${username}` : "", me.partnerId].filter(Boolean).join(" · ")}</span>}
        </span>
      )}
    </Link>
  );
  return (
    <div className={`absolute z-40 flex items-start gap-2 ${home ? "inset-x-3" : "right-3"}`} style={{ top: "max(0.6rem, env(safe-area-inset-top))" }}>
      {sharing && <ShareSheet onClose={() => setSharing(false)} />}
      {home && face}
      {/* Any tool or setting by its name, one tap from every page. */}
      {!staff && <FindButton look="round" />}
      {/* Share: card link + LEFT / RIGHT join links, one tap from every page. */}
      <button type="button" onClick={() => setSharing(true)} aria-label="Share my links"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#25D366] text-white shadow-sm">
        <Share2 className="h-4 w-4" />
      </button>
      {!home && face}
    </div>
  );
}
