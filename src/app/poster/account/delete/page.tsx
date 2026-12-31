"use client";
// Me → Delete my account (Google Play asks for it inside the app). Says in plain words what goes and that it cannot be undone, asks
// the person to type DELETE (and the password, for a login that has one), then calls POST /api/account/delete, signs this phone out
// and shows the goodbye page. The back row comes from the layout (components/poster/back-bar.tsx).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";
import { api, authHeaders, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { endPartnerSession } from "@/lib/logout";
import { waLink } from "@/lib/site-brand";

type Look = { needsPassword?: boolean; blocked?: string | null; autopay?: boolean; error?: string; code?: string };

export default function DeleteAccountPage() {
  const router = useRouter();
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [look, setLook] = useState<Look | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [word, setWord] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Why this account cannot delete itself, in both languages (the server sends the code).
  const WHY: Record<string, string> = {
    staff: T("This is a staff login. Only the owner of the business can delete the business account.", "यह staff का login है। Business का account सिर्फ़ उसका मालिक delete कर सकता है।"),
    demo: T("This is a demo account. It cannot be deleted.", "यह demo account है। इसे delete नहीं किया जा सकता।"),
    official: T("This account cannot be deleted from the app. Please message support.", "यह account app से delete नहीं हो सकता। Support को message करें।"),
    admin: T("An admin account cannot be deleted from the app. Please message support.", "Admin account app से delete नहीं हो सकता। Support को message करें।"),
    franchise: T("A franchise account cannot be deleted from the app, because other accounts and payouts depend on it. Please message support.", "Franchise account app से delete नहीं हो सकता, क्योंकि दूसरे accounts और payout इससे जुड़े हैं। Support को message करें।"),
    brand: T("This account manages a brand and its wallet, so it cannot be deleted from the app. Please message support.", "यह account एक brand और उसका wallet सँभालता है, इसलिए app से delete नहीं हो सकता। Support को message करें।"),
    partner: T("Your partner ID has team members or wallet money, so it cannot be deleted from the app. Please message support and we will help you.", "आपकी partner ID में team के लोग हैं या wallet में पैसा है, इसलिए यह app से delete नहीं हो सकती। Support को message करें, हम मदद करेंगे।"),
    busy: T("We could not check your account right now. Nothing was deleted. Please try again in a few minutes.", "अभी आपका account check नहीं हो पाया। कुछ भी delete नहीं हुआ। कुछ मिनट बाद दोबारा try करें।"),
  };
  const ERR: Record<string, string> = {
    ...WHY,
    confirm: T("Type DELETE in capital letters to confirm.", "पक्का करने के लिए बड़े अक्षरों में DELETE लिखें।"),
    password: T("The password is not correct.", "Password सही नहीं है।"),
    locked: T("Too many wrong passwords. Please wait 15 minutes and try again.", "कई बार गलत password डाला गया। 15 मिनट रुककर दोबारा try करें।"),
    wait: T("Too many tries. Please wait one hour and try again.", "बहुत बार try किया गया। एक घंटा रुककर दोबारा try करें।"),
    autopay: T("We could not stop your automatic payment, so nothing was deleted. Stop it from your UPI app or bank and try again, or message support.", "आपका automatic payment बंद नहीं हो पाया, इसलिए कुछ भी delete नहीं हुआ। इसे अपने UPI app या bank से बंद करके दोबारा try करें, या support को message करें।"),
    failed: T("Your account could not be deleted right now. Your data is still there. Please try again, or message support.", "अभी आपका account delete नहीं हो पाया। आपका data वैसा ही है। दोबारा try करें, या support को message करें।"),
  };

  useEffect(() => {
    (async () => {
      if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent("/poster/account/delete")}`); return; }
      try {
        const r = await api<Look>("/api/account/delete", { fresh: true });
        if (r.status === 401) { router.replace(`/login?next=${encodeURIComponent("/poster/account/delete")}`); return; }
        if (r.ok) setLook(r.data);
        else if (r.data.code) setLook({ blocked: r.data.code });
        else setLoadErr(true);
      } catch { setLoadErr(true); }
    })();
  }, [router]);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (word.trim() !== "DELETE") { setErr(ERR.confirm); return; }
    if (look?.needsPassword && !password) { setErr(T("Type your password.", "अपना password लिखें।")); return; }
    setBusy(true); setErr("");
    try {
      const r = await api<{ ok?: boolean; error?: string; code?: string }>("/api/account/delete", { method: "POST", json: { confirm: "DELETE", ...(look?.needsPassword ? { password } : {}) } });
      if (!r.ok || !r.data.ok) { setErr(ERR[r.data.code ?? ""] ?? (hi ? ERR.failed : r.data.error ?? ERR.failed)); setBusy(false); return; }
    } catch { setErr(T("No internet. Nothing was deleted. Please try again.", "Internet नहीं है। कुछ भी delete नहीं हुआ। दोबारा try करें।")); setBusy(false); return; }
    // The account is gone: this phone forgets it (the session, the Business section's session, the drafts it kept).
    try { await getBrowserSupabase()?.auth.signOut({ scope: "local" }); } catch { /* the login no longer exists */ }
    await endPartnerSession();
    try { const keepLang = localStorage.getItem("akp-ui-lang"); localStorage.clear(); sessionStorage.clear(); if (keepLang) localStorage.setItem("akp-ui-lang", keepLang); } catch { /* no storage */ }
    // A full load, not a route change: nothing of the signed-in app stays in memory.
    window.location.replace("/poster/account/deleted");
  }

  /** One list as an Excel file: asked with the login key (a plain link would not carry it), then saved. */
  async function getFile(what: string) {
    setErr("");
    try {
      const r = await fetch(`/api/account/export?what=${what}`, { headers: await authHeaders() });
      if (!r.ok) { setErr(T("This file could not be made. Please try again.", "यह file नहीं बन पाई। दोबारा try करें।")); return; }
      const url = URL.createObjectURL(await r.blob()), el = document.createElement("a");
      el.href = url; el.download = `shubhora-${what}.csv`; el.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch { setErr(T("No internet.", "Internet नहीं है।")); }
  }
  const support = waLink(T("Hello, I need help with deleting my Shubhora account.", "नमस्ते, मुझे अपना Shubhora account delete करने में मदद चाहिए।"));
  if (loadErr) return <div className="space-y-3 py-10 text-center"><p className="text-sm text-danger">{T("We could not open this page. Check your internet and try again.", "यह page नहीं खुल पाया। Internet देखकर दोबारा try करें।")}</p><button type="button" onClick={() => window.location.reload()} className="grad-brand rounded-xl px-5 py-2.5 text-sm font-semibold text-white">{T("Try again", "दोबारा try करें")}</button></div>;
  if (!look) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;

  const gone = [
    T("Your digital card and your website (the link stops working)", "आपका digital card और website (link खुलना बंद हो जाएगा)"),
    T("Your customers, enquiries and follow-ups", "आपके ग्राहक, enquiry और follow-up"),
    T("Your WhatsApp chats and replies saved in Shubhora", "Shubhora में रखी आपकी WhatsApp chats और जवाब"),
    T("Your bills, stock and account records", "आपके bill, stock और हिसाब के records"),
    T("Your posters, photos and videos", "आपके poster, photo और video"),
    T("Your staff logins", "आपके staff के login"),
    T("Your plan and any credits left", "आपका plan और बचे हुए credits"),
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold">{T("Delete my account", "मेरा account delete करें")}</h1>

      {look.blocked ? (
        <div className="space-y-3 rounded-2xl border border-amber/50 bg-amber/10 p-4">
          <p className="text-sm text-ink">{WHY[look.blocked] ?? WHY.busy}</p>
          {look.blocked !== "busy" && look.blocked !== "demo" && look.blocked !== "staff" && <a href={support} className="grad-brand inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-white">{T("Message support on WhatsApp", "Support को WhatsApp करें")}</a>}
          {look.blocked === "busy" && <button type="button" onClick={() => window.location.reload()} className="grad-brand rounded-xl px-4 py-2.5 text-sm font-semibold text-white">{T("Try again", "दोबारा try करें")}</button>}
        </div>
      ) : (
        <>
          <div className="rounded-2xl border-2 border-danger/50 bg-danger/5 p-4">
            <p className="flex items-center gap-1.5 text-sm font-bold text-danger"><AlertTriangle className="h-4 w-4" /> {T("This cannot be undone", "यह वापस नहीं हो सकता")}</p>
            <p className="mt-1 text-sm text-ink">{T("Deleting your account removes everything below for ever. We cannot bring it back, and you will not be able to log in again.", "Account delete करने पर नीचे लिखी हर चीज़ हमेशा के लिए हट जाएगी। हम इसे वापस नहीं ला सकते, और आप दोबारा login नहीं कर पाएँगे।")}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">{gone.map((g) => <li key={g}>{g}</li>)}</ul>
          </div>

          <div className="space-y-2 rounded-2xl border border-border p-4 text-sm">
            <p className="font-bold text-ink">{T("First, download your data", "पहले अपना data download कर लें")}</p>
            <p className="text-muted">{T("Each file opens in Excel. After deleting, these cannot be made any more.", "हर file Excel में खुलती है। Delete के बाद ये नहीं बन सकतीं।")}</p>
            <div className="flex flex-wrap gap-2">{([["customers", T("Customers", "ग्राहक")], ["bills", T("Bills", "बिल")], ["items", T("Items and stock", "Item और stock")], ["expenses", T("Expenses", "ख़र्चे")]] as const).map(([k, t]) => <button key={k} type="button" onClick={() => void getFile(k)} className="rounded-full border border-border px-3 py-1.5 text-[13px] font-semibold text-ink">{t}</button>)}</div>
          </div>

          <div className="space-y-2 rounded-2xl border border-border p-4 text-sm text-muted">
            <p><b className="text-ink">{T("A paid plan is not refunded by deleting.", "Account delete करने से लिए हुए plan का पैसा वापस नहीं होता।")}</b> {T("To see when a refund is given, read the", "Refund कब मिलता है, यह देखने के लिए पढ़ें")} <Link href="/refund" className="text-brand-ink underline">{T("refund page", "refund page")}</Link>.</p>
            {look.autopay && <p>{T("Your automatic monthly payment will be stopped first, so no money is taken after this.", "सबसे पहले आपका हर महीने का automatic payment बंद किया जाएगा, ताकि इसके बाद कोई पैसा न कटे।")}</p>}
            <p>{T("We keep only the payment record that tax law asks us to keep.", "हम सिर्फ़ payment का वह record रखते हैं जो tax कानून के हिसाब से रखना ज़रूरी है।")}</p>
            <p>{T("Only want a break? You can simply log out. Nothing is deleted then.", "बस कुछ दिन रुकना है? सिर्फ़ log out कर लें। तब कुछ भी delete नहीं होता।")}</p>
          </div>

          <form onSubmit={remove} className="space-y-3 rounded-2xl border border-border p-4">
            <label className="block text-sm font-semibold">{T("To confirm, type DELETE in capital letters", "पक्का करने के लिए बड़े अक्षरों में DELETE लिखें")}
              <input value={word} onChange={(e) => { setWord(e.target.value); setErr(""); }} autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" placeholder="DELETE" className="ed-input mt-1.5" />
            </label>
            {look.needsPassword && (
              <label className="block text-sm font-semibold">{T("Your password", "आपका password")}
                <input type="password" value={password} onChange={(e) => { setPassword(e.target.value); setErr(""); }} autoComplete="current-password" className="ed-input mt-1.5" />
                <Link href="/forgot" className="mt-1 inline-block text-xs font-normal text-brand-ink underline">{T("Forgot password?", "Password भूल गए?")}</Link>
              </label>
            )}
            {err && <p className="text-sm text-danger" role="alert">{err}</p>}
            <button type="submit" disabled={busy || word.trim() !== "DELETE"} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-danger py-3 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} {busy ? T("Deleting…", "Delete हो रहा है…") : T("Delete my account for ever", "मेरा account हमेशा के लिए delete करें")}
            </button>
            <Link href="/poster/more" className="block w-full rounded-xl border border-border py-3 text-center text-sm font-semibold text-ink">{T("No, keep my account", "नहीं, मेरा account रहने दें")}</Link>
          </form>
          <p className="text-center text-xs text-muted">{T("Need help instead?", "मदद चाहिए?")} <a href={support} className="text-brand-ink underline">{T("Message support on WhatsApp", "Support को WhatsApp करें")}</a></p>
        </>
      )}
    </div>
  );
}
