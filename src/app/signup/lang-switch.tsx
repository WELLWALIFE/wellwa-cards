"use client";
// "हिंदी | English" at the top of sign-up and login (26 Dec 2026: both were English only, and the language was never asked before
// login). It is the app's own stored language (lib/poster-i18n.tsx, one key for the whole app), so what is chosen here is what the app
// opens in after login. A phone that has never chosen starts in English, as the app does.
import { useT, type UiLang } from "@/lib/poster-i18n";

export function LangSwitch() {
  const { lang, setLang } = useT();
  return (
    <div className="mb-4 flex justify-center">
      <div className="inline-flex rounded-full border border-border bg-surface p-0.5 text-sm font-semibold" role="group" aria-label="भाषा / Language">
        {(["hi", "en"] as UiLang[]).map((l) => (
          <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`rounded-full px-4 py-1.5 ${lang === l ? "grad-brand text-white" : "text-muted"}`}>{l === "hi" ? "हिंदी" : "English"}</button>
        ))}
      </div>
    </div>
  );
}

/** Sign-up errors in plain words (26 Dec 2026: the auth server's own English sentence was shown as it came). */
export function signupErrorText(message: unknown, status: unknown, hi: boolean): string {
  const m = String(message ?? "").toLowerCase(), s = Number(status) || 0;
  const T = (en: string, h: string) => (hi ? h : en);
  if (/already (registered|been registered|exists)|user_already_exists|email_exists/.test(m)) return T("This mobile number already has an account. Log in instead.", "इस mobile number से account पहले से बना है। Log in करें।");
  if (/password/.test(m) && /(at least|should be|weak|short|characters|pwned|strong)/.test(m)) return T("This password is too easy or too short. Use at least 6 letters or numbers, not a common word.", "यह password बहुत आसान या छोटा है। कम से कम 6 अक्षर या अंक रखें, कोई आम शब्द नहीं।");
  if (/(invalid|unable to validate).*(email|format)|email.*(invalid|not valid)/.test(m)) return T("This mobile number or email is not right. Check it and try again.", "Mobile number या email सही नहीं है। देखकर फिर कोशिश करें।");
  if (s === 429 || /rate limit|too many|security purposes|after \d+ seconds/.test(m)) return T("Too many tries. Wait a minute and try again.", "बहुत बार कोशिश हुई। एक मिनट रुककर फिर करें।");
  if (/failed to fetch|network|load failed|fetch failed|timeout|timed out/.test(m)) return T("No internet. Check your connection and try again.", "Internet नहीं है। Connection देखकर फिर कोशिश करें।");
  return T("Could not create the account. Try again.", "Account नहीं बन पाया। फिर कोशिश करें।");
}
