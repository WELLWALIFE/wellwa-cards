"use client";

// Who may use the paid AI tools, and what they see.
//   active   = subscription running, or credits in hand (pay-as-you-go)
//   inactive = nothing of those: credit prices stay hidden and every AI button opens the unlock popup
//              (a subscription or "Add credits"; partners pay with Razorpay here like everyone else).
import { useCallback, useEffect, useState } from "react";
import { Coins, LoaderCircle, Sparkles, X } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { api } from "@/lib/poster-client";
import { staffInfo, staffOwnerId } from "@/lib/staff-client";
import { AddCredits } from "@/components/poster/add-credits";
import { planPrice } from "@/lib/billing";
import { SubscribeButton } from "@/components/subscribe-button";

export type AiAccess = { loading: boolean; active: boolean; subscribed: boolean; balance: number; associate: boolean; refresh: () => void };

let cached: Promise<Omit<AiAccess, "loading" | "refresh">> | null = null;
async function load(): Promise<Omit<AiAccess, "loading" | "refresh">> {
  const sb = getBrowserSupabase();
  if (!sb) return { active: false, subscribed: false, balance: 0, associate: false };
  if (await staffOwnerId()) { const me = await staffInfo(); const ok = !!me && me !== "off"; return { active: ok && (me.paid || me.credits > 0), subscribed: ok && me.paid, balance: ok ? me.credits : 0, associate: false }; }   // the business's plan
  const [{ data: plan }, { data: credits }, { data: user }] = await Promise.all([
    sb.rpc("my_plan"), sb.rpc("my_credits"), sb.auth.getUser(),
  ]);
  const row = Array.isArray(plan) ? plan[0] : plan;
  const subscribed = !!row && !row.expired && row.plan !== "free";
  const balance = typeof credits === "number" ? credits : 0;
  const associate = typeof user.user?.user_metadata?.associate_id === "string" && !!user.user.user_metadata.associate_id;
  return { active: subscribed || balance > 0, subscribed, balance, associate };
}

export function useAiAccess(): AiAccess {
  const [s, setS] = useState<Omit<AiAccess, "refresh">>({ loading: true, active: false, subscribed: false, balance: 0, associate: false });
  const refresh = useCallback(() => {
    cached = load().catch(() => ({ active: false, subscribed: false, balance: 0, associate: false }));
    cached.then((v) => setS({ ...v, loading: false }));
  }, []);
  useEffect(() => {
    if (!cached) cached = load().catch(() => ({ active: false, subscribed: false, balance: 0, associate: false }));
    cached.then((v) => setS({ ...v, loading: false }));
  }, []);
  return { ...s, refresh };
}

/** The payment popup (owner, 14 Oct 2026: no explaining messages, just Razorpay). Subscribed → credit packs, Razorpay opens
 *  when one is chosen. Not subscribed → the subscription (Razorpay autopay), with credits as the other choice. `title` and
 *  `reason` are kept for callers but not shown. */
export function UnlockDialog({ onClose, subscriptionOnly = false }: { reason?: string; onClose: () => void; title?: string; subscriptionOnly?: boolean }) {
  const a = useAiAccess();
  const [pick, setPick] = useState<"sub" | "credits">("sub");
  // The server's word on "subscribed" (it also counts a partner's running subscription, which my_plan does not).
  const [srv, setSrv] = useState<boolean | null>(null);
  useEffect(() => { void api<{ subscribed?: boolean }>("/api/poster/pay/credits").then((r) => setSrv(r.ok ? !!r.data.subscribed : false)).catch(() => setSrv(false)); }, []);
  const subscribed = a.subscribed || srv === true;
  const done = () => { a.refresh(); onClose(); };
  const showCredits = !subscriptionOnly && (subscribed || pick === "credits");
  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center bg-black/40 p-3" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-surface p-5 shadow-float space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl grad-brand text-white"><Sparkles className="h-5 w-5" /></span>
          <p className="flex-1 font-semibold">{showCredits ? "Pay with Razorpay" : "Subscribe"}</p>
          <button onClick={onClose} aria-label="Close" className="text-muted hover:text-ink"><X className="h-5 w-5" /></button>
        </div>
        {a.loading || srv === null ? <LoaderCircle className="h-5 w-5 animate-spin text-muted" /> : showCredits ? (
          <>
            <AddCredits onDone={done} />
            {!subscribed && <button type="button" onClick={() => setPick("sub")} className="w-full text-center text-sm font-semibold text-brand-ink">Subscribe instead · {planPrice("growth")}/month</button>}
          </>
        ) : (
          <>
            <div className="rounded-xl border-2 border-brand bg-brand-soft p-4">
              <p className="font-semibold text-ink">Subscription <span className="font-normal text-muted">· {planPrice("growth")}/month, GST included</span></p>
              <SubscribeButton tier="growth" className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand py-2.5 text-sm font-semibold text-white disabled:opacity-60" onDone={done}>Pay by UPI / card — Razorpay</SubscribeButton>
            </div>
            {!subscriptionOnly && (
              <button type="button" onClick={() => setPick("credits")} className="flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-brand-ink"><Coins className="h-4 w-4" /> Or add credits</button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** A price like "· 8 credits" — shown only to users who can use the tools. */
export function CreditPrice({ credits, prefix = " · " }: { credits: number; prefix?: string }) {
  const a = useAiAccess();
  if (a.loading || !a.active) return null;
  return <>{prefix}{credits} credits</>;
}

/** Wraps a whole AI tool page: users who can use it see the page; everyone else sees what it does and one button
 *  that opens the unlock popup — no prices or credit counts. */
export function AiPageGate({ title, reason, reasonHi, children }: { title: string; reason: string; reasonHi?: string; children: React.ReactNode }) {
  const a = useAiAccess();
  // The language saved on this device (this gate also stands outside the app's language provider).
  const [hi, setHi] = useState(false);
  useEffect(() => { try { setHi(localStorage.getItem("akp-ui-lang") === "hi"); } catch { /* private mode */ } }, []);
  const why = (hi && reasonHi) || reason;
  const [open, setOpen] = useState(false);
  if (a.loading) return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  if (a.active) return <>{children}</>;
  return (
    <div className="mx-auto max-w-md py-10 text-center space-y-4">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl grad-brand text-white"><Sparkles className="h-7 w-7" /></span>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted">{why}</p>
      <button type="button" onClick={() => setOpen(true)} className="w-full rounded-2xl grad-brand py-4 text-base font-semibold text-white">{hi ? "खोलें" : "Unlock"}</button>
      {open && <UnlockDialog reason={why} onClose={() => { setOpen(false); a.refresh(); }} />}
    </div>
  );
}
