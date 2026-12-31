// The old Google SEO checklist page. There is ONE Google page now, /poster/site/seo: the form on top and this checklist under it
// (components/poster/seo-checklist.tsx); an old link or bookmark lands there.
import { redirect } from "next/navigation";

export default function SeoChecklistPage() {
  redirect("/poster/site/seo");
}
