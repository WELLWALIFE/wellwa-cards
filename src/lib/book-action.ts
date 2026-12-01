// What a website's booking button does (1 Dec 2026). Several designs draw "Book an appointment / Test ride / Demo class / Site visit"
// through BookTime (components/site-adv/book-time.tsx) without knowing whether this business can take a booking. The button must
// never open a sheet that leads nowhere: when a booking cannot happen, the SAME button (label, class, place) opens the next best
// real action — WhatsApp with a ready line naming the service, else a call, else the button is not drawn.
// Pure: no window, no fetch. `can` is what is known: true (the server just offered free hours), false (the owner does not take
// bookings / the server said no), undefined (not known yet — the button is drawn and the server is asked on the tap).

export type BookStep =
  | { kind: "sheet" }
  | { kind: "ask" }                    // drawn as the booking button; the tap asks the server first
  | { kind: "wa"; href: string; text: string }
  | { kind: "call"; href: string }
  | { kind: "none" };

/** "I'd like to book <service> — which time suits?" in the page's language. */
export function bookAsk(service: string | undefined, hi: boolean): string {
  const s = String(service ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (hi) return s ? `नमस्ते 🙏 मुझे ${s} बुक करना है — कौन सा समय ठीक रहेगा?` : "नमस्ते 🙏 मुझे समय बुक करना है — कौन सा समय ठीक रहेगा?";
  return s ? `Hello 🙏 I'd like to book ${s} — which time suits?` : "Hello 🙏 I'd like to book a time — which time suits?";
}

/** A number as a tel: link, "" when there are no digits to dial. */
export function telHref(v: string | undefined | null): string {
  const d = String(v ?? "").replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return d.replace(/\D/g, "").length >= 5 ? `tel:${d}` : "";
}

export type BookFacts = {
  can: boolean | undefined;
  /** The card's WhatsApp number (digits), "" when it has none. */
  wa?: string | null;
  /** The card's phone number, "" when it has none. */
  phone?: string | null;
  service?: string;
  hi: boolean;
  /** The page's own wa.me link maker (business name and number already in it). */
  waHref: (text?: string) => string;
};

/** The next best real action when the sheet cannot be used. */
export function bookFallback(f: Omit<BookFacts, "can">): BookStep {
  if (String(f.wa ?? "").replace(/\D/g, "")) {
    const text = bookAsk(f.service, f.hi);
    const href = f.waHref(text);
    if (href && href !== "#") return { kind: "wa", href, text };
  }
  const tel = telHref(f.phone);
  return tel ? { kind: "call", href: tel } : { kind: "none" };
}

/** What the button is, from what is known now. */
export function bookAction(f: BookFacts): BookStep {
  if (f.can === true) return { kind: "sheet" };
  if (f.can === undefined) return { kind: "ask" };
  return bookFallback(f);
}

/** The server's answer to the tap (GET api/book/<username>) → may the sheet open? Old answers (no `ok`) count by their hours. */
export function canBookFrom(status: number, body: unknown): boolean {
  if (status < 200 || status >= 300 || !body || typeof body !== "object") return false;
  const b = body as { ok?: unknown; open?: unknown; days?: unknown; free?: unknown };
  if (b.ok === false || b.open === false) return false;
  if (!Array.isArray(b.days) || b.days.length === 0) return false;
  if (b.open === true) return true;
  return Array.isArray(b.free) && b.free.length > 0;
}
