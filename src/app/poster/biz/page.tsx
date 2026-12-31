// The old "More tools" index. Every small tool (lib/biz.ts) is in All tools now (/poster/tools, lib/tool-catalog.ts), in its own
// group; an old link, a bookmark or the "More tools" arrow on a tool's page lands there.
import { redirect } from "next/navigation";

export default function BizHome() {
  redirect("/poster/tools");
}
