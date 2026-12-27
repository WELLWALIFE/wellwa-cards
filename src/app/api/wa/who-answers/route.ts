// "Who answers the customer on WhatsApp" (launch plan C, 26 Dec 2026). One choice, stored in the WhatsApp worker's own config
// (bridge/index.mjs; the rules are in bridge/answer-mode.mjs) so the worker obeys it at once:
//   GET  → { mode, linked, connected, waitMinutes, stopAll, aiActive? }
//          mode: "ai" | "me" | "ai_then_me", or null when no WhatsApp number is linked. An account that never chose reads from the old
//          switch: AI replies on → "ai", off → "me". Asked without starting a WhatsApp process (GET /status, like the setup bar).
//   POST { mode }              the choice. "me" switches the AI replies off; "ai" / "ai_then_me" switch them on: the owner's own tap
//                              is the only thing here that ever does.
//        { waitMinutes }       "nobody answered in N minutes": 15 | 30 | 60, 0 = off (the default).
//        { stopAll: boolean }  "Stop all automatic sending" (owner_prefs.crm.stopAll, lib/customer-send.ts).
//        → the same answer as GET.
// An official API number (Meta) follows the same choice (27 Dec 2026, lib/api-answer.ts): with both numbers one tap sets both and the
// answer carries api: { phone, mode }; with only the API number the answer is about that one (line: "api", no waitMinutes).
// The owner only: a staff login gets 403. The old switch (POST /api/wa/config { enabled }) stays and shows the same truth.
import { NextResponse } from "next/server";
import { requireUser, sameOrigin } from "@/lib/api-security";
import { runningUntil, serviceDates } from "@/lib/single-services-server";
import { serviceExpiry } from "@/lib/single-services-server";
import { setStopAll, stopAllOn } from "@/lib/customer-send";
import { apiMode, setApiMode } from "@/lib/api-answer";
import { cloudAccount } from "@/lib/wa-cloud";
import { sameNumber } from "@/lib/wa-api-calc";
import { configFor, isMode, modeOf, waitMinutes, WAIT_CHOICES } from "../../../../../bridge/answer-mode.mjs";

const BRIDGE = "http://127.0.0.1:8787";
const FAR = "2999-12-31T23:59:59.000Z";
type Session = NonNullable<Awaited<ReturnType<typeof requireUser>>>;
type Mode = "ai" | "me" | "ai_then_me";

/** The same headers as the WhatsApp proxy (api/wa/[...path]): the manager keeps a worker's plan dates from them, so they must agree. */
async function bridgeHeaders(session: Session): Promise<Record<string, string>> {
  const [{ data: planData }, { data: saasData }] = await Promise.all([session.supabase.rpc("my_plan"), session.supabase.rpc("my_saas")]);
  const plan = Array.isArray(planData) ? planData[0] : planData;
  let expiresAt: string | null = plan && ["pro", "team"].includes(plan.plan) && !plan.expired ? (plan.expires_at || FAR) : null;
  if (!expiresAt) {
    const saas = Array.isArray(saasData) ? saasData[0] : saasData;
    if (saas && saas.tier && saas.tier !== "none" && ["active", "grace"].includes(String(saas.state))) expiresAt = saas.expires_at || FAR;
  }
  const aiUntil = expiresAt ?? runningUntil((await serviceDates(session.user.id)).wa_ai);
  return { "X-Shubhora-User": session.user.id, "X-Shubhora-Plan-Expires": expiresAt ?? FAR, "X-Shubhora-Ai-Until": aiUntil ?? "none", "Content-Type": "application/json" };
}
async function worker(headers: Record<string, string>, path: "status" | "config", body?: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const r = await fetch(`${BRIDGE}/${path}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(20_000) });
    return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  } catch { return { ok: false, status: 503, data: { error: "bridge_offline" } }; }
}
/** What the screens show, from the worker's own answer (GET /status, or the config POST /config gives back). */
function view(d: Record<string, unknown>, stopAll: boolean, connected?: boolean) {
  const linked = typeof d.enabled === "boolean";
  const stored = d.answerMode;
  const mode: Mode | null = linked ? (modeOf({ enabled: d.enabled === true, answerMode: isMode(stored) ? stored : undefined }) as Mode) : null;
  // aiActive (GET only): false = this account has no plan with AI replies, so "AI answers" would stay silent until it has one.
  return { mode, linked, connected: connected ?? d.state === "connected", waitMinutes: linked ? waitMinutes(d.nobodyAnswered) : 0, stopAll, ...(typeof d.aiActive === "boolean" ? { aiActive: d.aiActive } : {}) };
}
type Api = { phone: string; mode: Mode };
/** The account's official API number, when it is on and is not the QR number itself (then the QR link answers, lib/wa-way.ts). */
async function apiLine(ownerId: string, d: Record<string, unknown>): Promise<Api | null> {
  const a = await cloudAccount(ownerId).catch(() => null);
  if (!a?.enabled) return null;
  const qr = typeof d.enabled === "boolean" ? String((d.me as { id?: string } | null | undefined)?.id ?? "").split(":")[0].split("@")[0] : "";
  if (qr && sameNumber(qr, a.display_phone)) return null;
  return { phone: a.display_phone, mode: await apiMode(ownerId, a.ai_enabled) };
}
/** view() and the API number: beside the QR number, or alone. */
async function both(ownerId: string, d: Record<string, unknown>, stopAll: boolean, api: Api | null, connected?: boolean) {
  const v = view(d, stopAll, connected);
  if (!api) return v;
  if (v.linked) return { ...v, api };
  return { ...v, mode: api.mode, linked: true, connected: true, waitMinutes: 0, line: "api" as const, api, aiActive: !!(await serviceExpiry(ownerId, "wa_ai").catch(() => "unsure")) };
}

async function guard(request: Request, write: boolean) {
  if (write && !sameOrigin(request)) return { err: NextResponse.json({ error: "forbidden" }, { status: 403 }) } as const;
  const session = await requireUser();
  if (!session) return { err: NextResponse.json({ error: "sign in required" }, { status: 401 }) } as const;
  // A staff login works for a business, it does not own its WhatsApp: who answers is the owner's choice.
  if ((session.user.app_metadata as { staff_owner?: string } | undefined)?.staff_owner) return { err: NextResponse.json({ error: "owner_only", message: "Only the owner can change who answers." }, { status: 403 }) } as const;
  return { session } as const;
}

export async function GET(request: Request) {
  const g = await guard(request, false);
  if ("err" in g) return g.err;
  const [st, stopAll] = await Promise.all([bridgeHeaders(g.session).then((h) => worker(h, "status")), stopAllOn(g.session.user.id)]);
  if (!st.ok) return NextResponse.json({ mode: null, linked: false, connected: false, waitMinutes: 0, stopAll, offline: true });
  const me = g.session.user.id;
  return NextResponse.json(await both(me, st.data, stopAll, await apiLine(me, st.data)));
}

export async function POST(request: Request) {
  const g = await guard(request, true);
  if ("err" in g) return g.err;
  const b = (await request.json().catch(() => ({}))) as { mode?: unknown; waitMinutes?: unknown; stopAll?: unknown };
  const me = g.session.user.id;

  if (typeof b.stopAll === "boolean") {
    if (!(await setStopAll(me, b.stopAll))) return NextResponse.json({ error: "not_saved", message: "Could not save. Please try again." }, { status: 502 });
    const st = await worker(await bridgeHeaders(g.session), "status");
    return NextResponse.json(st.ok ? await both(me, st.data, b.stopAll, await apiLine(me, st.data)) : { mode: null, linked: false, connected: false, waitMinutes: 0, stopAll: b.stopAll, offline: true });
  }

  let patch: Record<string, unknown> | null = null;
  if (b.mode !== undefined) patch = configFor(b.mode);
  else if (b.waitMinutes !== undefined) { const n = Number(b.waitMinutes); patch = n === 0 || WAIT_CHOICES.includes(n) ? { nobodyAnswered: n } : null; }
  if (!patch) return NextResponse.json({ error: "bad_request", message: "Choose one of the options." }, { status: 400 });

  const headers = await bridgeHeaders(g.session);
  // Only a linked number has somebody to answer for. Asked through /status first: /config alone would start a WhatsApp process
  // for a number that was never linked.
  const st = await worker(headers, "status");
  if (!st.ok) return NextResponse.json({ error: "bridge_offline", message: "WhatsApp is not reachable right now. Please try again in a minute." }, { status: 503 });
  const linked = typeof st.data.enabled === "boolean", mode = isMode(b.mode) ? (b.mode as Mode) : null;
  let api = await apiLine(me, st.data);
  if (!linked && (!api || !mode)) return NextResponse.json({ error: "not_linked", message: "Link your WhatsApp number first." }, { status: 409 });
  let now = st.data;
  if (linked) {
    const saved = await worker(headers, "config", patch);
    if (!saved.ok) return NextResponse.json({ error: "not_saved", message: "Could not save. Please try again." }, { status: saved.status === 503 ? 503 : 502 });
    now = saved.data;
  }
  if (api && mode) {
    if (!(await setApiMode(me, mode))) return NextResponse.json({ error: "not_saved", message: "Could not save. Please try again." }, { status: 502 });
    api = { ...api, mode };
  }
  return NextResponse.json(await both(me, now, await stopAllOn(me), api, st.data.state === "connected"));
}
