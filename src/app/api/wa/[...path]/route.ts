// Proxy to the local WhatsApp bridge (bridge/index.mjs on :8787).
// Keeps the dashboard same-origin; returns a clear error when the
// bridge isn't running.

import { requireUser, sameOrigin } from "@/lib/api-security";
import { runningUntil, serviceDates } from "@/lib/single-services-server";

const BRIDGE = "http://127.0.0.1:8787";

const ALLOWED = new Set([
  "status", "qr", "pair", "config", "contacts", "send", "logout",
  "followups", "followups/start", "followups/stop", "followups/test", "stats", "asks", "asks/done",
]);

/* "send" and "status" carry a file ADDRESS that the worker downloads. Only the known fields go on, each with its own type, and an
 * address must be a plain https one (26 Dec 2026): nothing else a caller puts in the body reaches the worker. null = refuse. */
const httpsUrl = (v: unknown): string | null | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > 2000) return null;
  try { const u = new URL(v.trim()); return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null; } catch { return null; }
};
function cleanBody(route: string, raw: string): string | null {
  let b: Record<string, unknown>;
  try { const j = JSON.parse(raw || "{}"); if (!j || typeof j !== "object" || Array.isArray(j)) return null; b = j as Record<string, unknown>; } catch { return null; }
  const out: Record<string, unknown> = {};
  const urls = route === "send" ? ["imageUrl", "videoUrl", "documentUrl"] : ["imageUrl", "videoUrl"];
  for (const k of urls) { const u = httpsUrl(b[k]); if (u === null) return null; if (u) out[k] = u; }
  const text = (k: string, max: number) => { if (typeof b[k] === "string") out[k] = (b[k] as string).slice(0, max); else if (typeof b[k] === "number") out[k] = String(b[k]); };
  if (route === "status") { text("caption", 1000); return JSON.stringify(out); }
  text("to", 40); text("text", 8000); text("fileName", 200); text("sentBy", 80); text("reviewLink", 300);
  if (typeof out.to !== "string" || (out.to as string).replace(/\D/g, "").length < 8) return null;
  if (b.asOwner === true) out.asOwner = true;
  if (b.expect === "rating") out.expect = "rating";
  return JSON.stringify(out);
}

async function proxy(request: Request, path: string[]) {
  const route = path.join("/");
  if (!ALLOWED.has(route)) return Response.json({ error: "not found" }, { status: 404 });
  if (request.method === "POST" && !sameOrigin(request)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const session = await requireUser();
  if (!session) return Response.json({ error: "sign in required" }, { status: 401 });
  // Everyone may link WhatsApp (owner's call, 27 Sep 2026): a free card links its number too — Status posting, and every
  // message saved as a lead. The AI auto-reply (chat bot, follow-ups) runs only on a paid plan: a card plan (pro / team,
  // incl. the trial) or a running Shubhora subscription (Growth / Pro). Same paid rule as waPlanExpiry() in crm-server.
  const FAR = "2999-12-31T23:59:59.000Z";
  // Both plan reads at once: the database is a far round trip away and the status bar asks this on every screen.
  const [{ data: planData }, { data: saasData }] = await Promise.all([session.supabase.rpc("my_plan"), session.supabase.rpc("my_saas")]);
  const plan = Array.isArray(planData) ? planData[0] : planData;
  let expiresAt: string | null = plan && ["pro", "team"].includes(plan.plan) && !plan.expired ? (plan.expires_at || FAR) : null;
  if (!expiresAt) {
    const saas = Array.isArray(saasData) ? saasData[0] : saasData;
    if (saas && saas.tier && saas.tier !== "none" && ["active", "grace"].includes(String(saas.state))) expiresAt = saas.expires_at || FAR;
  }
  // Without a plan: the WhatsApp AI bought alone (single service, 28 Nov 2026) turns the AI replies on until its end + grace.
  const aiUntil = expiresAt ?? runningUntil((await serviceDates(session.user.id)).wa_ai);
  // "?link=1": the WhatsApp page is open to link this number, so the bridge may start a WhatsApp process for it. Other
  // callers (the setup bar asks on every screen) get an answer without one (owner's review, 28 Sep 2026).
  const link = new URL(request.url).searchParams.get("link") === "1";
  const target = `${BRIDGE}/${route}${link ? "?link=1" : ""}`;
  try {
    const headers: Record<string, string> = {
      "X-Shubhora-User": session.user.id,
      // The linked number itself works as long as the account does; "none" = no AI replies (free plan).
      "X-Shubhora-Plan-Expires": expiresAt ?? FAR,
      "X-Shubhora-Ai-Until": aiUntil ?? "none",
    };
    const init: RequestInit = { method: request.method, headers };
    if (request.method === "POST") {
      const raw = await request.text();
      if (route === "send" || route === "status") {
        const clean = cleanBody(route, raw);
        if (clean === null) return Response.json({ error: "bad_request", message: "This message could not be sent: a file address must start with https://." }, { status: 400 });
        init.body = clean;
      } else init.body = raw;
      headers["Content-Type"] = "application/json";
    }
    const r = await fetch(target, init);
    const body = await r.text();
    return new Response(body, {
      status: r.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return Response.json(
      { error: "bridge_offline", message: "WhatsApp bridge is not running. Start it with: npm run wa" },
      { status: 503 },
    );
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  return proxy(request, path);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  return proxy(request, path);
}
