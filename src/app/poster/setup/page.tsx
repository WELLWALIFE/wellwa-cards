// The older set-up list stood here. There is one list now (owner, 30 Dec 2026: "in one place"): /poster/setup/all. This address is in
// mails and bookmarks, so it stays and goes there.
import { redirect } from "next/navigation";

export default function SetupPage(): never {
  redirect("/poster/setup/all");
}
