// The Business section (partner panel, served under /partners on this same site) keeps its own session cookie.
// Ending it together with the app session means one logout — a shared phone never keeps the earnings pages open.
// Best effort: the panel being down must never block logging out of the app.
export async function endPartnerSession(): Promise<void> {
  const ask = (url: string, method: string) => fetch(url, { method, credentials: "same-origin", keepalive: true, signal: AbortSignal.timeout(3000) }).then((r) => r.ok).catch(() => false);
  // The panel is a server of its own. When it is down, or refuses the request because this browser's cookies are more than it takes (16 KB; seen
  // twice in December 2026), its cookie stayed here and the next person on this phone could open the earnings of the one before.
  if (!(await ask("/partners/logout", "POST"))) await ask("/api/partner-panel", "DELETE");
}
