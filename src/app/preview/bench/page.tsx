// The engine test bench (docs/website-engine-roadmap.md, Phase 0): every TEST shop drawn by the real renderer at phone and
// computer width, checked (src/lib/site-checks.ts) and scored. A developer tool — not served on the live site.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Bench } from "./view";

export const metadata: Metadata = { title: "Engine test bench", robots: { index: false, follow: false } };

export default function BenchPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Bench />;
}
