// The old "every kind" page. There is ONE list of videos now, on /poster/videos (owner, 29 Dec 2026: "कंफ्यूजन बिल्कुल नहीं
// चाहिए… यहाँ करो या वहाँ करो"); an old link or bookmark lands there.
import { redirect } from "next/navigation";

export default function AllVideos() {
  redirect("/poster/videos");
}
