"use client";
// The website package of the signed-in account (profiles.package / package_until, the same row the order page's "Plan: Website Premium"
// reads). The plan context is the Growth plan only, so a paid Website account read "Free" wherever only that was asked. null = none running.
import { getBrowserSupabase } from "@/lib/supabase/browser";

const NAME: Record<string, string> = { site_premium: "Website Premium", site_standard: "Website Standard", custom: "Custom Solutions" };
export async function readSitePackage(): Promise<{ label: string; until: string } | null> {
  const sb = getBrowserSupabase();
  const uid = (await sb?.auth.getUser())?.data.user?.id;
  if (!sb || !uid) return null;
  const { data: p } = await sb.from("profiles").select("package,package_until").eq("id", uid).maybeSingle<{ package: string | null; package_until: string | null }>();
  if (!p?.package_until || Date.parse(p.package_until) <= Date.now()) return null;
  const label = NAME[p.package ?? ""];
  return label ? { label, until: p.package_until } : null;
}
