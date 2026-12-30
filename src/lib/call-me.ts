// "Call me": what the form may send (pure; tested in call-me.test.mjs). null = no phone number that can be dialled.
export function callMeFields(b: unknown): { phone: string; note: string; screen: string } | null {
  const o = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
  let d = String(o.phone ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  const note = typeof o.note === "string" ? o.note.trim().slice(0, 500) : "";
  // Only the app's own screens, and never what follows a "?": a search can hold a name or a number.
  const s = typeof o.screen === "string" ? o.screen.split("?")[0].slice(0, 120) : "", screen = /^\/[a-z0-9\-/_]*$/i.test(s) ? s : "";
  return { phone: `+91${d}`, note, screen };
}
