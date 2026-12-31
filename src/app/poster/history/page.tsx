// "Past posters" showed the same daily posters as the Posters tab of All my work (final review C4, 31 Dec 2026): there is ONE list
// now, /poster/library, and this address lands on it. An old link, a bookmark and Home's "Past posters" keep working.
// A staff login is the one exception: its "Posters" tick opens this address and the poster routes only (lib/staff.ts STAFF_TILES and
// RULES), not All my work, so it still gets the list here. The day lib/staff.ts opens /poster/library for that tick, this page is
// only the redirect and staff-posters.tsx can go. (The cookie is only a sign for the screens: every route checks the login itself.)
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { StaffPosters } from "./staff-posters";

export default async function HistoryPage() {
  if ((await cookies()).get("sh_staff")?.value) return <StaffPosters />;
  redirect("/poster/library?tab=poster");
}
