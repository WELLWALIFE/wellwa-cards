"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, isLoggedIn, saveDraft, loadDraft, clearDraft, setCurrentProfileId, captureRef, takeRef, clearRef, type Profile, type Persona } from "@/lib/poster-client";
import { ProfileForm, emptyDraft, type ProfileDraft } from "@/components/poster/profile-form";
import { useT } from "@/lib/poster-i18n";

// Onboarding: the form first, login only at the moment of creation — the draft
// survives the round-trip through /login so nobody types twice.
export default function StartPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<ProfileDraft>(() => emptyDraft("personal"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const { t, lang } = useT(); const hi = lang !== "en";
  // No account open on this phone: both ways are shown, creating an account first (26 Dec 2026: it went straight to the login
  // page, where a new person has no password to type).
  const [needAccount, setNeedAccount] = useState(false);

  useEffect(() => {
    captureRef();
    const d = loadDraft() as ProfileDraft | null;
    if (d?.persona) setDraft({ ...emptyDraft(d.persona as Persona), ...d });
  }, []);
  useEffect(() => { saveDraft(draft); }, [draft]);

  async function submit() {
    setErr("");
    // Not logged in: the two choices below. What was typed is kept on this phone (saveDraft), so nothing is lost: the login returns
    // here with it; a new account goes through its own first steps.
    if (!(await isLoggedIn())) { setNeedAccount(true); return; }
    setBusy(true);
    const r = await api<{ profile?: Profile; error?: string }>("/api/poster/profiles", { method: "POST", json: { ...draft, is_default: true, ref: takeRef() ?? undefined } });
    setBusy(false);
    if (!r.ok || !r.data.profile) { setErr(r.data.error || t.saveFail); return; }
    clearDraft(); clearRef(); setCurrentProfileId(r.data.profile.id);
    // replace: the profile is made, so Back from the set-up list must not land on this (now empty) form and make a second one.
    router.replace("/poster/setup/all");
  }

  return (
    <div className="py-4 space-y-5">
      <div>
        <p className="text-xs font-semibold tracking-widest text-brand">SHUBHORA</p>
        <h1 className="text-2xl font-bold mt-1">{t.setupTitle}</h1>
        <p className="text-sm text-muted mt-1">{t.setupSub}</p>
      </div>
      <ProfileForm draft={draft} onChange={setDraft} onSubmit={submit} busy={busy} submitLabel={t.makeMine} />
      {err && <p className="text-sm text-danger">{err}</p>}
      {needAccount && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/55 px-4" role="dialog" aria-modal="true" aria-labelledby="need-account-title" onClick={() => setNeedAccount(false)}>
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-surface p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p id="need-account-title" className="text-base font-bold">{hi ? "आगे बढ़ने के लिए account चाहिए" : "You need an account to go on"}</p>
            <p className="text-sm text-muted">{hi ? "आपने जो भरा है वह इस phone में रखा है।" : "What you filled in is kept on this phone."}</p>
            <Link href="/signup" className="inline-flex w-full items-center justify-center rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white">{hi ? "नया account बनाएँ" : "Create a new account"}</Link>
            {/* replace, as before: the login returns here, and a pushed form under the finished set-up would make a second profile on Back. */}
            <button type="button" onClick={() => router.replace("/login?next=/poster/start")} className="inline-flex w-full items-center justify-center rounded-xl border border-border px-4 py-3 text-sm font-semibold">{hi ? "मेरा account पहले से है — log in करें" : "I already have an account — log in"}</button>
          </div>
        </div>
      )}
      <p className="text-[11px] text-faint text-center">{t.setupNote}</p>
    </div>
  );
}
