"use client";
// A business detail changed, on the Set-up page or by telling the AI Manager: the website follows by the Setup screens' own step
// (syncCardFromSetup), and only in the one thing that changed, so words written on the website by hand are never laid over.
import { api } from "@/lib/poster-client";
import type { BizField } from "@/lib/gm-tell-calc";

/** One after the other: each reads the website, changes its one thing and saves; two at once would lay the older copy over the newer. */
let line: Promise<unknown> = Promise.resolve();
export function websiteFollows(set: { field: BizField; value: string; was: string }, begin?: () => void): Promise<"none" | "ok"> {
  const mine = line.then(() => follow(set, begin));
  line = mine.catch(() => undefined);
  return mine;
}
/** none = there is no website, or it keeps no copy of this; ok = the website has it now. Throws when it could not be done. `begin`: work has started. */
async function follow(set: { field: BizField; value: string; was: string }, begin?: () => void): Promise<"none" | "ok"> {
  const { setupCard, syncCardFromSetup } = await import("@/lib/card-personalize");
  if (!(await setupCard())) return "none";
  const f = set.field, v = set.value, w = set.was;
  if (f === "gstin" || f === "since" || f === "areas") return "none";
  begin?.();
  const r = await api<{ setup?: { phone?: string; city?: string } }>("/api/card/facts", { fresh: true });
  if (!r.ok) throw new Error("the details could not be read");
  const city = (r.data.setup?.city ?? "").trim(), phone = (r.data.setup?.phone ?? "").trim();
  const full = (a: string) => (a.trim() ? [a.trim(), city].filter(Boolean).join(", ") : "");
  const none = { name: "", business: "", photo: null, logo: null };
  if (f === "whatsapp") { if (phone) await syncCardFromSetup({ ...none, phone, whatsapp: v }); }
  else await syncCardFromSetup({ ...none, phone: "", facts: f === "about" ? { about: v, oldAbout: w } : f === "hours" ? { hours: v, oldHours: w } : f === "address" ? { address: full(v), oldAddress: full(w) } : f === "map" ? { map: v } : { [f]: v } });
  return "ok";
}
