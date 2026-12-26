// Super Admin → Platform settings → WhatsApp API: Shubhora's own Meta app for WhatsApp. Needs "settings.manage".
//   GET                                        → { app, webhook? }   (never the secret, only "is there one")
//   PUT  { appId?, secret?, configId?, forAll? } → { app, warn? }    checked with Meta, saved, the webhook set at Meta by itself
//   POST { action: "webhook" }                 → { app, webhook }    set the webhook again and read it back
import { audit, requireAdmin } from "@/lib/admin-v2";
import { publicWaApp, redoWebhook, saveWaApp, waApp, webhookState } from "@/lib/wa-app";

export async function GET(request: Request) {
  const g = await requireAdmin(request, "settings.manage"); if (!g.ok) return g.res;
  const a = await waApp(true);
  return Response.json({ app: publicWaApp(a), webhook: a.appId && a.secret ? await webhookState(a) : null });
}
export async function PUT(request: Request) {
  const g = await requireAdmin(request, "settings.manage", { sensitive: true }); if (!g.ok) return g.res;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const before = publicWaApp(await waApp(true));
  const r = await saveWaApp(b, g.me.id || null);
  if (r.error) return Response.json({ error: r.error }, { status: r.status ?? 400 });
  const app = publicWaApp(r.app);
  // The secret itself is never written down, only that it was changed.
  await audit(g.me, "wa_app.update", { type: "setting", id: "wa_app", before, after: { ...app, secretChanged: typeof b.secret === "string" && !!b.secret.trim() } }, request);
  return Response.json({ app, warn: r.warn ?? "", webhook: await webhookState(r.app) });
}
export async function POST(request: Request) {
  const g = await requireAdmin(request, "settings.manage", { sensitive: true }); if (!g.ok) return g.res;
  const b = (await request.json().catch(() => ({}))) as { action?: string };
  if (b.action !== "webhook") return Response.json({ error: "Unknown action." }, { status: 400 });
  const r = await redoWebhook(g.me.id || null);
  if (r.error) return Response.json({ error: r.error }, { status: 502 });
  await audit(g.me, "wa_app.webhook", { type: "setting", id: "wa_app" }, request);
  return Response.json({ app: publicWaApp(r.app), webhook: await webhookState(r.app) });
}
