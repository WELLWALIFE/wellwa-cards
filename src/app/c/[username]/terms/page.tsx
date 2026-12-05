// The business's own terms page (lib/site-legal.ts; only with SITE_LEGAL=1, else the address shows what it showed before).
import type { Metadata } from "next";
import { LegalPage, legalMetadata } from "../legal";

type P = { params: Promise<{ username: string }>; searchParams: Promise<{ lang?: string; view?: string }> };

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  return legalMetadata("terms", params, searchParams);
}

export default function Page({ params, searchParams }: P) {
  return <LegalPage kind="terms" params={params} search={searchParams} />;
}
