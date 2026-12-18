// The free website preview's home page (view.tsx). Never indexed.
import type { Metadata } from "next";
import { PreviewSite, previewMetadata } from "./view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  return previewMetadata((await params).token);
}

export default async function PreviewHome({ params }: { params: Promise<{ token: string }> }) {
  return <PreviewSite token={(await params).token} />;
}
