import "server-only";
// Admin v2 → Sales team: who may see / change which team (owner, 18 Dec 2026). The server decides, never the page.
//   a franchise login  → its own team (may change it); a parent franchise also SEES its sub-franchises' teams (read-only)
//   Shubhora's staff   → only people who may manage staff (Super Admin / Admin): Shubhora's own team (may change it),
//                        and any franchise's team with ?franchise=<id> (read-only — "Open as this franchise" changes it)
import { requireAdmin, franchiseById, type Identity } from "@/lib/admin-v2";

export type TeamAccess = { ok: true; me: Identity; franchiseId: string | null; franchise: { id: string; code: string; name: string } | null; write: boolean } | { ok: false; res: Response };
const deny = (error: string, status = 403) => ({ ok: false as const, res: Response.json({ error, code: "forbidden" }, { status }) });

export async function teamAccess(request: Request, wantRaw: string | null | undefined): Promise<TeamAccess> {
  const g = await requireAdmin(request, "users.view"); if (!g.ok) return g;
  const { me } = g;
  const want = /^[0-9a-f-]{36}$/i.test(String(wantRaw ?? "")) ? String(wantRaw).toLowerCase() : "";
  if (me.franchise) {
    const own = me.franchise.id;
    if (!want || want === own) return { ok: true, me, franchiseId: own, franchise: { id: own, code: me.franchise.code, name: me.franchise.name }, write: true };
    if (!(me.franchiseIds ?? []).includes(want)) return deny("That team is not in your franchise.");
    const fr = await franchiseById(want);
    if (!fr) return deny("Franchise not found.", 404);
    return { ok: true, me, franchiseId: fr.id, franchise: { id: fr.id, code: fr.code, name: fr.name }, write: false };
  }
  // A franchise login whose franchise has ended, or staff who do not manage people: no team.
  if (me.franchiseId || !me.rights.includes("staff.manage")) return deny("Only the Super Admin sees Shubhora's sales team.");
  if (!want) return { ok: true, me, franchiseId: null, franchise: null, write: true };
  const fr = await franchiseById(want);
  if (!fr) return deny("Franchise not found.", 404);
  return { ok: true, me, franchiseId: fr.id, franchise: { id: fr.id, code: fr.code, name: fr.name }, write: false };
}
