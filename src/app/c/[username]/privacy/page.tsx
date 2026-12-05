// The business's own privacy page (lib/site-legal.ts; only with SITE_LEGAL=1, else the address shows what it showed before).
import type { Metadata } from "next";
import { LegalPage, legalMetadata } from "../legal";

type P = { params: Promise<{ username: string }>; searchParams: Promise<{ lang?: string; view?: string }> };

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  return legalMetadata("privacy", params, searchParams);
}

export default function Page({ params, searchParams }: P) {
  return <LegalPage kind="privacy" params={params} search={searchParams} />;
}
