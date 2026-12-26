// AI Manager. The bare address opens its popup over Home (components/poster/manager-dock.tsx, manager-talk-page.tsx); the older addresses of the one long page
// (?tab=work, ?tab=settings, a reminder's ?ring=<id>) go to the page that now holds them (src/lib/manager-place.ts).
import { redirect } from "next/navigation";
import { managerPlace } from "@/lib/manager-place";
import { ManagerTalkPage } from "@/components/poster/manager-talk-page";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const to = managerPlace(await searchParams);
  if (to) redirect(to);
  return <ManagerTalkPage />;
}
