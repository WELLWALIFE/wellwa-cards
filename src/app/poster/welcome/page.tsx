"use client";
// The first screen after sign-up, kept simple (owner's call, 7 Oct 2026: "ye form simple banao"): congratulations,
// your registration is done, and one main button (Start; since 31 Dec 2026 the form and Later are quiet links). Later opens the app's home — a minimal
// profile is made on the way (the app needs one), and the "Finish your setup" bar brings them back any time.
import Link from "next/link";
import { useEffect, useState } from "react";
import { PartyPopper, ArrowRight, Clock, Sparkles } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { useT } from "@/lib/poster-i18n";
import { PROFILE_STEPS } from "@/components/poster/profile-steps";
import { isScreenKey, screenHref } from "@/lib/setup-steps";
import { finishSignup } from "@/lib/signup-finish";

export default function WelcomePage() {
  const { lang } = useT();
  const hi = lang === "hi";
  const [name, setName] = useState("");
  const [resume, setResume] = useState("");
  useEffect(() => {
    void finishSignup();   // a sign-up that was cut off in the middle gets its username and welcome here
    getBrowserSupabase()?.auth.getUser().then(({ data }) => {
      const m = (data.user?.user_metadata ?? {}) as { display_name?: string; full_name?: string; setup_pos?: unknown };
      setName((m.display_name || m.full_name || "").trim().split(" ")[0]);
      // Some of the set-up is already done: the button opens the screen it was left on, not the first one.
      if (isScreenKey(m.setup_pos)) setResume(screenHref(m.setup_pos));
    }).catch(() => undefined);
  }, []);
  return (
    <div className="mx-auto max-w-md space-y-6 py-10 text-center">
      <span className="mx-auto grid h-20 w-20 place-items-center rounded-full grad-brand text-white shadow-float"><PartyPopper className="h-9 w-9" /></span>
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{hi ? `बधाई हो${name ? `, ${name}` : ""}!` : `Congratulations${name ? `, ${name}` : ""}!`}</h1>
        <p className="text-base font-semibold">{hi ? "आपका registration हो गया है।" : "Your registration is done."}</p>
      </div>
      {/* What happens next, as the app really does it since 18 Dec 2026 (lib/site-preview.ts): the website is made free as a private
          preview in about a minute (the Make screen), and the payment makes that same website live in 24 to 48 hours.
          Before, this said "after you choose a plan … 24 to 48 hours" and never named the free preview (26 Dec 2026). */}
      <ol className="space-y-2.5 rounded-2xl border border-border bg-surface p-4 text-left">
        {(hi
          ? ["कुछ details बताइए", "अपनी website का free preview देखें, लगभग एक मिनट में", "पसंद आए तो confirm करके payment करें। Website और digital card 24 से 48 घंटे में live। पसंद न आए तो कुछ नहीं देना।"]
          : ["Tell us a few details", "See a free preview of your website, in about a minute", "Like it? Confirm and pay. Your website and digital card go live in 24 to 48 hours. Don't like it? You pay nothing."]
        ).map((line, i) => (
          <li key={i} className="flex items-start gap-3 text-sm">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full grad-brand text-xs font-bold text-white">{i + 1}</span>
            <span className="min-w-0 flex-1 font-medium">{line}</span>
          </li>
        ))}
      </ol>
      <div className="space-y-2">
        {/* Owner, 25 Dec 2026: the set-up as a talk with the AI Manager, one question at a time. A fresh account gets it first; the form
            stays right under it. Someone in the middle of the form goes on with the form. */}
        {!resume && <Link href="/poster/hello" className="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand py-4 text-base font-semibold text-white">
          <Sparkles className="h-5 w-5" /> {hi ? "शुरू करें / Start" : "Start / शुरू करें"}
        </Link>}
        {!resume && <p className="text-xs text-muted">{hi ? "AI Manager 2-3 छोटे सवाल पूछेगा। बोलकर भी बता सकते हैं, हिंदी या English में।" : "The AI Manager asks 2 or 3 short questions. You can also speak, in Hindi or English."}</p>}
        {/* Part D of the final review (31 Dec 2026): ONE main button on this screen. With a set-up in the middle it is "Continue"; the form
            and "Later" are quiet links under it, still one tap away. */}
        {resume && <Link href={resume} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand py-4 text-base font-semibold text-white">
          {hi ? "जहाँ छोड़ा था वहीं से आगे बढ़ें" : "Continue where you left off"} <ArrowRight className="h-5 w-5" />
        </Link>}
        <p className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-1 text-sm">
          {/* Owner, 13 Nov 2026: the words say what happens next — a few details are asked — not "Make my card now". */}
          {!resume && <Link href={PROFILE_STEPS[0].href} className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-ink underline underline-offset-2">{hi ? "फ़ॉर्म से details भरें" : "Fill in a form instead"}</Link>}
          <Link href="/poster/onboard?skip=1" className="inline-flex min-h-11 items-center gap-1 font-semibold text-muted underline underline-offset-2"><Clock className="h-4 w-4" /> {hi ? "बाद में" : "Later"}</Link>
        </p>
        <p className="text-[11px] text-muted">{hi ? "बाद में चुनें तो home खुलेगा — वहाँ से कभी भी शुरू कर सकते हैं।" : "Later opens the home screen — you can start from there any time."}</p>
      </div>
    </div>
  );
}
