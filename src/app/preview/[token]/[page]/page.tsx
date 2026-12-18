// One page of the free website preview (/preview/<token>/<page>; view.tsx). Never indexed.
import type { Metadata } from "next";
import { PreviewSite, previewMetadata } from "../view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string; page: string }> }): Promise<Metadata> {
  return previewMetadata((await params).token);
}

export default async function PreviewPage({ params }: { params: Promise<{ token: string; page: string }> }) {
  const { token, page } = await params;
  return <PreviewSite token={token} slug={page} />;
}
