// The card as visitors, the website's chat and the share picture get it, and the files a chat in the CRM can send: without those that are no
// longer in our storage (bridge/gone-files.mjs says how; the WhatsApp assistant uses the same). Server only: one memory for the app process.
import { goneFilter } from "../../bridge/gone-files.mjs";

const host = (() => { try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname; } catch { return ""; } })();
const filter = goneFilter(host);

export const withoutGoneFiles = <T>(value: T): T => filter(value) as T;
