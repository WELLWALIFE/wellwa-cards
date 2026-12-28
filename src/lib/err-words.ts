// What a page of the shop's tools says when the server sent an error in place of its data (components/poster/err-note.tsx). The server answers
// in English; the lines people really meet get their Hindi words here, and the button that helps. Until 28 Dec 2026 an account without a plan
// read "… running Growth Plan. See More → Plan." on a Hindi screen, with no button, and the menu has no "More" any longer.
import { ADDONS } from "@/lib/addons";

export type ErrWords = { text: string; /** where the way on is */ to?: { href: string; label: string }; /** loading once more can help */ again?: boolean };

const THINGS: Record<string, string> = { bill: "बिल", order: "ऑर्डर", job: "काम", paper: "काग़ज़", karigar: "कारीगर", entry: "Entry", item: "Item", purchase: "ख़रीद" };

export function errWords(err: string, hi: boolean): ErrWords {
  const say = (en: string, h: string) => (hi ? h : en);
  if (/growth plan/i.test(err)) return {
    text: say(err.replace(/\s*See [^.]*\.?$/, ""), /^bills/i.test(err) ? "बिल और हिसाब Growth Plan के साथ खुलता है।" : "यह tool Growth Plan के साथ खुलता है।"),
    to: { href: "/poster/plan", label: say("See the plans →", "Plan देखें →") },
  };
  if (/advanced feature/i.test(err)) {
    const name = /^"([^"]+)"/.exec(err)?.[1] ?? "", a = ADDONS.find((x) => x.en === name);
    return {
      text: say(`${name || "This"} is switched on by Shubhora, shop by shop.`, `${a?.hi ?? (name || "यह")}: इसे हर दुकान के लिए Shubhora चालू करता है।`),
      to: { href: "/poster/dukaan", label: say("Open My Shop →", "दुकान खोलें →") },
    };
  }
  if (/^No internet|^इंटरनेट नहीं/.test(err)) return { text: say(err, /[ऀ-ॿ]/.test(err) ? err : "इंटरनेट नहीं है। Network आने पर दोबारा कोशिश करें।"), again: true };
  if (/^Could not load/.test(err)) return { text: say("This page could not be opened.", "यह page खुल नहीं पाया।"), again: true };
  if (/^You do not have the right to/.test(err)) return { text: say(err, "आपके login को इसकी इजाज़त नहीं है। Owner से कहें (Settings → Staff)।") };
  if (/^Not allowed/.test(err)) return { text: say(err, "इसकी इजाज़त नहीं है।") };
  const gone = /^(?:(\w+) )?not found\b/i.exec(err);
  if (gone) return { text: say(err, `${THINGS[(gone[1] ?? "").toLowerCase()] ?? "यह"} नहीं मिला।`) };
  return { text: err };
}
