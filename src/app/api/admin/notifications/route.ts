// Super Admin → Notifications: the on/off switches, delivery counts, a test send and a broadcast.
import { NextResponse } from "next/server";
import { adminAllowed, auditFor, serviceConfigured, serviceHeaders, SUPA_URL } from "@/lib/admin-guard";
import {
  companySender, saveCompanySender, defaultSettings, getNotificationSettings, isNotificationType, notify, NOTIFICATION_TYPES, saveNotificationSettings, vapidPublicKey,
  type NotificationSettings,
} from "@/lib/notify";

const rest = (path: string) => fetch(`${SUPA_URL}/rest/v1/${path}`, { headers: { ...serviceHeaders(), Prefer: "count=exact" }, cache: "no-store" });
const count = async (path: string) => {
  const r = await rest(`${path}${path.includes("?") ? "&" : "?"}select=*&limit=1`);
  return Number((r.headers.get("content-range") ?? "*/0").split("/")[1]) || 0;
};

export async function GET(request: Request) {
  if (!(await adminAllowed(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  const since = new Date(Date.now() - 86400_000).toISOString();
  const tableReady = (await rest("notification_settings?id=eq.1&select=id")).ok;
  const [settings, browsers, pushOk, waOk, failed] = await Promise.all([
    getNotificationSettings(true),
    tableReady ? count("push_subscriptions") : 0,
    tableReady ? count(`notification_log?channel=eq.push&ok=is.true&created_at=gte.${since}`) : 0,
    tableReady ? count(`notification_log?channel=eq.whatsapp&ok=is.true&created_at=gte.${since}`) : 0,
    tableReady ? count(`notification_log?ok=is.false&created_at=gte.${since}`) : 0,
  ]);
  const id = await companySender(true);
  const who = id ? ((await (await rest(`profiles?id=eq.${id}&select=full_name,username`)).json().catch(() => [])) as { full_name: string | null; username: string | null }[])[0] : null;
  const sender = id ? { name: who?.full_name ?? "", username: who?.username ?? "" } : null;
  return NextResponse.json({
    settings, types: NOTIFICATION_TYPES, tableReady, pushReady: !!vapidPublicKey(),
    whatsappSender: sender ? "company" : "own", sender,
    stats: { browsers, pushOk, waOk, failed },
  });
}

export async function PUT(request: Request) {
  if (!(await adminAllowed(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Partial<NotificationSettings>;
  const d = defaultSettings();
  const s: NotificationSettings = {
    enabled: !!b.enabled, push: !!b.push, whatsapp: !!b.whatsapp,
    types: Object.fromEntries(Object.keys(d.types).map((k) => {
      const t = (b.types as Record<string, { push?: boolean; whatsapp?: boolean }> | undefined)?.[k];
      return [k, { push: !!t?.push, whatsapp: !!t?.whatsapp }];
    })) as NotificationSettings["types"],
  };
  if (!(await saveNotificationSettings(s))) return NextResponse.json({ error: "Could not save. Has the notifications SQL been run in Supabase?" }, { status: 500 });
  return NextResponse.json({ ok: true, settings: s });
}

async function userIdByEmail(email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: serviceHeaders(), cache: "no-store" });
    if (!r.ok) return null;
    const users = ((await r.json()).users ?? []) as { id: string; email?: string }[];
    const hit = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (hit) return hit.id;
    if (users.length < 1000) return null;
  }
  return null;
}

export async function POST(request: Request) {
  if (!(await adminAllowed(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await request.json().catch(() => ({}));

  if (b.action === "test") {
    const email = String(b.email ?? "").trim().toLowerCase();
    const type = String(b.type ?? "announcement");
    if (!isNotificationType(type)) return NextResponse.json({ error: "unknown type" }, { status: 400 });
    const userId = await userIdByEmail(email);
    if (!userId) return NextResponse.json({ error: "No Shubhora account with that email." }, { status: 404 });
    const result = await notify(userId, type, { title: `Test: ${NOTIFICATION_TYPES[type].label}`, body: "This is a test notification from Shubhora.", path: "/dashboard" });
    return NextResponse.json({ ok: true, result });
  }

  // The company's WhatsApp: the Shubhora account whose linked number sends every plan, payment and alert message.
  if (b.action === "sender") {
    const name = String(b.username ?? "").trim().replace(/^@/, "");
    if (!name) {
      if (!(await saveCompanySender(null))) return NextResponse.json({ error: "Could not save. Run migration 0127." }, { status: 500 });
      await auditFor(request, "notifications.sender", { type: "platform", label: "Company WhatsApp sender", after: { sender: null } });
      return NextResponse.json({ ok: true, sender: null });
    }
    if (!/^[A-Za-z0-9_.-]{2,40}$/.test(name)) return NextResponse.json({ error: "Write the account's username." }, { status: 400 });
    const hit = ((await (await rest(`profiles?username=ilike.${encodeURIComponent(name.replace(/_/g, "\\_"))}&select=id,full_name,username&limit=2`)).json().catch(() => [])) as { id: string; full_name: string | null; username: string }[]);
    if (!Array.isArray(hit) || hit.length !== 1) return NextResponse.json({ error: "No account with this username." }, { status: 404 });
    if (!(await saveCompanySender(hit[0].id))) return NextResponse.json({ error: "Could not save. Run migration 0127." }, { status: 500 });
    await auditFor(request, "notifications.sender", { type: "user", id: hit[0].id, label: `@${hit[0].username}`, after: { sender: hit[0].username } });
    return NextResponse.json({ ok: true, sender: { name: hit[0].full_name ?? "", username: hit[0].username } });
  }

  if (b.action === "announce") {
    const title = String(b.title ?? "").trim().slice(0, 80); const body = String(b.body ?? "").trim().slice(0, 240);
    if (title.length < 3 || body.length < 3) return NextResponse.json({ error: "Write a title and a message." }, { status: 400 });
    const r = await fetch(`${SUPA_URL}/rest/v1/push_subscriptions?select=user_id`, { headers: serviceHeaders(), cache: "no-store" });
    const ids = [...new Set(((r.ok ? await r.json() : []) as { user_id: string }[]).map((x) => x.user_id))];
    const ref = `announce:${Buffer.from(title + body).toString("base64url").slice(0, 40)}`;
    let sent = 0;
    for (const id of ids) {
      const res = await notify(id, "announcement", { title, body, path: String(b.path || "/dashboard"), ref, channels: ["push"] });
      if (res.push?.ok) sent++;
    }
    await auditFor(request, "notifications.announce", { type: "platform", label: title, after: { title, body, users: ids.length, sent } });
    return NextResponse.json({ ok: true, users: ids.length, sent });
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
