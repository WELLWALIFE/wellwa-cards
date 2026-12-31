// "Collect today" is now the first part of the one Udhaar page (owner, 31 Dec 2026: who owes stood in five places). Old links,
// bookmarks and the daily push land there on "Ask today"; the shop of a work link (?as=) is kept. The screen itself lives in
// components/mobile/udhaar-collect.tsx.
import { redirect } from "next/navigation";
import { udhaarHref } from "@/lib/udhaar-page";

export default async function CollectPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(udhaarHref(await searchParams, "today"));
}
