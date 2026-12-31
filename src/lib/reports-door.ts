// The one Reports door (owner, 31 Dec 2026: reports stood in three places plus a leaderboard). Every report page carries the same
// short list on top (components/mobile/reports-door.tsx), so each is one tap from the others and none has to be found by itself.
// The files for the CA and for Tally stand only in the books (CA_FILES); the shop's report page points there.

export type DoorKey = "shop" | "books" | "marketing" | "staff";
export type ReportDoor = { key: DoorKey; href: string; en: string; hi: string };
export const REPORT_DOORS: ReportDoor[] = [
  { key: "shop", href: "/poster/mobile/reports", en: "Sale and money", hi: "बिक्री और पैसा" },
  { key: "books", href: "/poster/mobile/books/reports", en: "Books and CA files", hi: "बही-खाता और CA की files" },
  { key: "marketing", href: "/poster/report", en: "Marketing", hi: "Marketing" },
  { key: "staff", href: "/poster/crm/leaderboard", en: "Staff", hi: "Staff" },
];
/** Where the files for the CA and Tally are: one place. */
export const CA_FILES = "/poster/mobile/books/reports";

const shop = (as: unknown) => (typeof as === "string" && /^[0-9a-f-]{36}$/i.test(as) ? as : "");
/** The address of a door; the pages of Bills & accounts keep the shop that is open (`as`), the others have no such choice. */
export const doorHref = (d: Pick<ReportDoor, "href">, as?: string | null): string => (shop(as) && d.href.startsWith("/poster/mobile/") ? `${d.href}?as=${shop(as)}` : d.href);
/** Which door a page is behind; the longest address wins, so a report inside the books is "books" and not "shop". */
export function doorAt(pathname: string): DoorKey | null {
  const p = pathname.split("?")[0].replace(/\/+$/, "");
  const hit = REPORT_DOORS.filter((d) => p === d.href || p.startsWith(`${d.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return hit ? hit.key : null;
}
