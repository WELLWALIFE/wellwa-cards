// "Where do I ask, and how fast is the answer" (launch plan E8): one plain line with the support WhatsApp. No hooks, so it
// works inside the app, on the guide list and on the "something went wrong" screens. It only opens WhatsApp with words ready;
// the person sends the message themselves.
import { MessageCircle } from "lucide-react";
import { waLink } from "@/lib/site-brand";

// The hours are the ones already written on the public grievance page (Monday to Saturday, 10 am to 6 pm). The owner must
// confirm they hold for WhatsApp too; change them in both places together.
const HOURS = { en: "Monday to Saturday, 10 am to 6 pm", hi: "सोमवार से शनिवार, सुबह 10 से शाम 6 बजे" };

export function SupportLine({ hi, className = "" }: { hi: boolean; className?: string }) {
  return (
    <a href={waLink(hi ? "नमस्ते, मुझे Shubhora app में मदद चाहिए: " : "Hello, I need help with the Shubhora app: ")} target="_blank" rel="noreferrer"
      className={`flex min-h-12 items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left ${className}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#25D366]/15 text-[#128C7E]"><MessageCircle className="h-5 w-5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{hi ? "मदद चाहिए? हमें WhatsApp पर लिखें" : "Need help? Message us on WhatsApp"}</span>
        <span className="mt-0.5 block text-xs text-muted">{hi ? `हम जवाब देते हैं: ${HOURS.hi}।` : `We answer ${HOURS.en}.`}</span>
      </span>
    </a>
  );
}
