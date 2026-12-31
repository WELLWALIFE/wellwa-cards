"use client";
// "Use this website" on a complete website template (/templates/<key>/site) lands here, also after the login or the sign-up.
//   No card yet      → the business's name and work first, then the editor filled with the template (nothing is public before Save)
//   A card already   → only the design (the owner's pages, words, photos and prices stay), or the whole website with its pages
//   No website plan  → what it comes with, and the way to it
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, ExternalLink, FileText, LoaderCircle, Palette } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { loadOwnDetails } from "@/lib/card-personalize";
import { useT } from "@/lib/poster-i18n";
import { confirmSheet } from "@/components/poster/confirm-sheet";

type Info = { name: string; picture: string; can: boolean; card: { id: string; name: string; siteOn: boolean } | null; error?: string };

function TakeTemplate() {
  const router = useRouter();
  const key = (useSearchParams().get("key") ?? "").replace(/[^a-z0-9-]/g, "").slice(0, 60);
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Info | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    const here = `/poster/template?key=${key}`;
    if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(here)}`); return; }
    const r = await api<Info>(`/api/site/template?key=${key}`, { fresh: true }).catch(() => null);
    if (!r?.ok) { setErr(r?.status === 404 ? "gone" : "net"); return; }
    if (!r.data.card && r.data.can) {
      const own = await loadOwnDetails().catch(() => null);
      // Asked once: a person who left that screen empty goes on to the editor, not round and round.
      const asked = `tpl-asked:${key}`; let again = window.location.search.includes("saved=");
      try { again ||= sessionStorage.getItem(asked) === "1"; if (!own?.business) sessionStorage.setItem(asked, "1"); } catch { /* private window */ }
      router.replace(own?.business || again ? `/poster/d/editor?id=new&template=${key}` : `/poster/onboard?step=trade&back=${encodeURIComponent(here)}`);
      return;
    }
    setErr(""); setD(r.data);
  }, [key, router]);
  useEffect(() => { void load(); }, [load]);

  const design = async () => {
    if (!d?.card) return;
    if (d.card.siteOn && !(await confirmSheet({ title: T("Your live website changes to this design now. Go on?", "आपकी live website अभी इस design में बदल जाएगी। बदलें?"), body: T("Your words, photos and prices stay.", "आपका लिखा, photos और दाम वही रहेंगे।"), ok: T("Change", "बदलें"), hi }))) return;
    setBusy(true); setErr("");
    const r = await api<{ status?: { url?: string }; error?: string }>("/api/site/template", { method: "POST", body: JSON.stringify({ key, card_id: d.card.id }) }).catch(() => null);
    setBusy(false);
    if (r?.ok) { setDone(r.data.status?.url ?? "/poster/site"); return; }
    setErr(r?.data?.error ?? T("Not changed. Check the internet and try again.", "नहीं बदला। Internet देखकर फिर करें।"));
  };

  if (!d) return err
    ? <div className="mx-auto max-w-md space-y-3 py-12 text-center"><p role="alert" className="text-sm">{err === "gone" ? T("This template is not here any more.", "यह template अब नहीं है।") : T("Could not load. Check the internet.", "नहीं खुला। Internet देखें।")}</p>
      {err === "gone" ? <Link href="/templates" className="inline-flex min-h-11 items-center rounded-xl grad-brand px-5 text-sm font-semibold text-white">{T("All templates", "सभी templates")}</Link>
        : <button type="button" onClick={() => { setErr(""); void load(); }} className="inline-flex min-h-11 items-center rounded-xl grad-brand px-5 text-sm font-semibold text-white">{T("Try again", "फिर करें")}</button>}</div>
    : <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;

  const row = "flex min-h-16 w-full items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-left disabled:opacity-60";
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/templates/${key}/site`} aria-label={T("Back to the sample", "Sample पर वापस")} className="grid h-11 w-11 shrink-0 place-items-center text-muted"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="text-lg font-bold">{T(`${d.name} website`, `${d.name} website`)}</h1>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {d.picture && <img src={d.picture} alt="" className="aspect-[16/9] w-full rounded-2xl object-cover object-top" />}
      {done ? (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <p className="flex items-center gap-2 font-semibold"><Check className="h-5 w-5 text-emerald-600" />{T("Your website wears this design now.", "आपकी website इस design में आ गई।")}</p>
          <a href={done} target="_blank" rel="noreferrer" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl grad-brand px-4 text-sm font-semibold text-white"><ExternalLink className="h-4 w-4" />{T("Open my website", "मेरी website खोलें")}</a>
          <Link href="/poster/website/edit" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold">{T("Edit it", "बदलाव करें")}</Link>
        </div>
      ) : !d.can ? (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <p className="font-semibold">{T("This comes with a website package.", "यह website package के साथ आती है।")}</p>
          <p className="text-sm text-muted">{T("Take a package, then choose this design again from the templates.", "Package लें, फिर templates में से यही design चुनें।")}</p>
          <Link href="/poster/site/plans" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl grad-brand px-4 text-sm font-semibold text-white">{T("See the packages", "Package देखें")}</Link>
          <Link href={d.card ? "/poster/site" : "/poster/welcome"} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold">{d.card ? T("Not now", "अभी नहीं") : T("Make the free digital card first", "पहले free digital card बनाएँ")}</Link>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted">{T(`For ${d.card?.name ?? ""}. What do you want from it?`, `${d.card?.name ?? ""} के लिए। इसमें से क्या चाहिए?`)}</p>
          <button type="button" disabled={busy} onClick={() => void design()} className={row}>
            {busy ? <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-brand" /> : <Palette className="h-5 w-5 shrink-0 text-brand" />}
            <span><b className="block text-sm">{T("Only the design", "सिर्फ़ design")}</b><span className="text-xs text-muted">{T("Your pages, words, photos and prices stay as they are.", "आपके pages, लिखा हुआ, photos और दाम वही रहेंगे।")}</span></span>
          </button>
          <button type="button" disabled={busy} onClick={() => router.push(`/poster/d/editor?id=${d.card?.id}&template=${key}`)} className={row}>
            <FileText className="h-5 w-5 shrink-0 text-brand" />
            <span><b className="block text-sm">{T("The whole website, with its pages", "पूरी website, इसके pages के साथ")}</b><span className="text-xs text-muted">{T("It takes the place of your pages. Nothing goes live until you press Save.", "यह आपके pages की जगह लेगी। Save दबाने तक कुछ live नहीं होगा।")}</span></span>
          </button>
          {err && <p role="alert" className="text-sm text-rose-600">{err}</p>}
        </div>
      )}
    </div>
  );
}

export default function TemplatePage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><TakeTemplate /></Suspense>;
}
