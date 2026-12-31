"use client";
import { PARTNER_URL } from "@/lib/site-url";
import { toast } from "@/components/admin/ui";
import { confirmSheet } from "@/components/poster/confirm-sheet";

// Super Admin → Users. EVERY account: app accounts from Supabase Auth, each joined to its partner ID, plus the partner
// IDs that have no app account, newest first (owner's calls, 24 and 27 Sep 2026: "show every user, even the root ID",
// "newest on top"). Edit / delete / plan / credits work on app accounts. A partner-only ID (no app login) is edited
// here too and gets an app login with one click (owner, 20 Oct 2026: "such IDs should be normal too").
// Passwords are never stored or displayed.

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban, CircleCheck, Search, KeyRound, Trash2,
  Pencil, X, LoaderCircle, RefreshCw, CreditCard, ExternalLink, Coins, History, Crown, AlertTriangle, Eye, LogIn, ChevronDown, Download,
} from "lucide-react";
import Link from "next/link";
import { PaymentRequestModal } from "@/components/admin/payment-request";
import { displayLogin } from "@/lib/phone";
import { ADDONS } from "@/lib/addons";
import { adminHeaders } from "@/lib/admin-client";

/** Mobile sign-ups log in with an internal address (p91…@phone.…) — show their mobile number instead, never that address. */
const mobileLogin = (email?: string) => /@phone\./i.test(email ?? "");
const loginOf = (email?: string) => (mobileLogin(email) ? `📱 ${displayLogin(email ?? "")}` : email ?? "");
const who = (u: { name: string; email: string }) => (u.name ? `${u.name} (${loginOf(u.email)})` : loginOf(u.email));

const PKG_LABEL: Record<string, string> = { site_standard: "Website Standard", site_premium: "Website Premium", custom: "Custom Solutions" };
const planStyle: Record<string, string> = {
  free: "bg-surface2 text-muted",
  pro: "bg-brand-soft text-brand-ink",
  team: "bg-ai-soft text-ai",
};

type Partner = {
  code: string; username: string | null; status: "red" | "green"; blocked: boolean; leg: "L" | "R" | null; isRoot: boolean;
  sponsor: string | null; parent: string | null; directs: number; subValidUntil: string | null;
};

type User = {
  id: string;
  /** "account" = an app login (Supabase); "partner" = a partner ID with no app login (the root, Staff-Admin-made IDs). */
  kind?: "account" | "partner";
  username?: string | null;
  partner?: Partner | null;
  email: string;
  /** A mobile sign-up's real email (user_metadata.contact_email); its login email is a placeholder. */
  contactEmail?: string;
  phone?: string;
  /** Every mobile the account is known by, 10 digits each (login, metadata, poster profiles, partner ID). */
  phones?: string[];
  provider?: string;
  posterProfiles?: string[];
  posterPlan?: string;
  name: string;
  associate?: string;
  /** partner (also a partner ID) · pending (came from the website with no sponsor: waiting for review) · consumer (uses the app only). */
  accountKind?: "partner" | "pending" | "consumer";
  addons?: string[];
  franchiseId?: string | null;
  franchise?: string;
  /** The sales team member whose link signed this user up (My team, 18 Dec 2026). */
  soldBy?: string;
  joined: string;
  lastSeen?: string;
  cards: number;
  usernames?: string[];
  plan: string;
  /** The package set by admin (migration 0087): "" | site_standard | site_premium | custom, until its date. */
  package?: string; packageUntil?: string; packageNote?: string;
  planExpires?: string;
  subscription?: { plan: string; status: string; renews: string; amount: number | null } | null;
  status: string;
  credits?: number;
};


type SortKey = "name" | "sponsor" | "joined" | "id" | "plan" | "credits" | "cards";
type View = "all" | "accounts" | "ids" | "partner" | "green" | "red" | "paid" | "check" | "review" | "consumers";
const VIEWS: { id: View; label: string }[] = [
  { id: "all", label: "All" }, { id: "review", label: "To review" }, { id: "consumers", label: "Consumers" }, { id: "accounts", label: "App accounts" }, { id: "ids", label: "Partner IDs" }, { id: "partner", label: "Partner-only IDs" },
  { id: "green", label: "Green IDs" }, { id: "red", label: "Red IDs" }, { id: "paid", label: "Paid plan" },
  { id: "check", label: "Check: same email / mobile" },
];
/** The account says one ID but is tied to another (or to none) — the old email-matching link left it mixed. */
const mixed = (u: User) => u.kind !== "partner" && (u.associate || "") !== (u.partner?.code || "");
const norm = (v?: string | null) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const digits = (v?: string | null) => String(v ?? "").replace(/\D/g, "").slice(-10);
/** Monthly price per plan for the MRR estimate when no subscription amount is on record (Growth ₹2,999). */
const PLAN_MRR: Record<string, number> = { pro: 2999, team: 4999 };
const isAccount = (u: User) => u.kind !== "partner";

export default function AdminUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [partnerNote, setPartnerNote] = useState("");
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);   // the row whose Manage panel is open
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);   // null = newest first, as loaded
  // Admin v2: the franchise filter (a franchise login is already limited to its own users by the server).
  const [franchises, setFranchises] = useState<{ id: string; code: string }[]>([]);
  const [fr, setFr] = useState("");
  const [meFr, setMeFr] = useState<{ code: string; canActivate?: boolean } | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [viewingCredits, setViewingCredits] = useState<User | null>(null);
  /** "Payment link" for one user (owner, 1 Nov 2026): any agreed amount — plan months, advance, custom. */
  const [payFor, setPayFor] = useState<User | null>(null);

  // Real data only: an error is shown as an error, never replaced by sample users.
  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const r = await fetch("/api/admin/users", { headers: await adminHeaders() });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.configured && Array.isArray(d.users)) {
        setUsers(d.users);
        setFranchises(Array.isArray(d.franchises) ? d.franchises : []);
        setMeFr(d.me?.franchise ?? null);
        setLive(true);
        setPartnerNote(d.partnerLinked === false ? `Partner IDs could not be loaded (${d.partnerError ?? "partner panel not reachable"}) — app accounts only.` : "");
      } else {
        setLive(false);
        setErr(r.status === 401 ? "Not authorised — unlock the panel again." : d.configured === false ? "SUPABASE_SERVICE_ROLE_KEY is missing on the server." : d.error ?? `Could not load users (${r.status}).`);
      }
    } catch {
      setLive(false);
      setErr("No internet or the server did not answer — press Refresh.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function remove(u: User) {
    if (!(await confirmSheet({ title: `Permanently delete "${who(u)}"?`, body: "Their cards and leads will be removed too.", ok: "Delete", danger: true, hi: false }))) return;
    const r = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: await adminHeaders(),
      body: JSON.stringify({ id: u.id }),
    }).catch(() => null);
    if (!r?.ok) toast((await r?.json().catch(() => null))?.error || `"${who(u)}" was not deleted (${r?.status ?? "no internet"}).`, "err");
    load();
  }

  async function giveCredits(u: User) {
    const raw = prompt(meFr ? `"${who(u)}" ko kitne credits dene hain? (1 se 200 tak; ₹10 per credit aapke balance se katega)` : `"${who(u)}" ko kitne credits dene hain?\n(negative likhkar wapas bhi le sakte hain)`, meFr ? "50" : "500");
    if (!raw) return;
    const amount = Math.trunc(Number(raw));
    if (!amount) return;
    const r = await fetch("/api/admin/credits", {
      method: "POST",
      headers: await adminHeaders(),
      body: JSON.stringify({ userId: u.id, amount }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, credits: d.balance } : x)));
    toast(r.ok ? `Ho gaya — naya balance: ${d.balance} credits` : `Failed: ${d.error ?? r.status}`, r.ok ? "ok" : "err");
  }

  const [busyLogin, setBusyLogin] = useState("");
  const [loginInfo, setLoginInfo] = useState<{ user: User; mode: string; link?: string; password?: string; phone?: string; email?: string; login_url?: string } | null>(null);
  async function loginAs(u: User) {
    setBusyLogin(u.id);
    const r = await fetch("/api/admin/users", { method: "POST", headers: await adminHeaders(), body: JSON.stringify({ action: "login_as", id: u.id }) });
    const j = await r.json().catch(() => ({}));
    setBusyLogin("");
    if (!r.ok) { toast(j.error || "Failed", "err"); return; }
    setLoginInfo({ user: u, ...j });
  }
  async function setPlan(u: User, plan: string) {
    let months: number | undefined;
    if (plan !== "free") {
      const raw = prompt(`${who(u)} ko Growth Plan kitne mahine ke liye?${meFr ? "\n(Payment aapne liya hai ya baad mein lenge — record Shubhora ko dikhta hai.)" : ""}`, "12");
      if (raw === null) return;
      months = Math.min(meFr ? 12 : 24, Math.max(1, Math.trunc(Number(raw)) || 1));
    }
    const before = u.plan;
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, plan } : x)));
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: await adminHeaders(),
      body: JSON.stringify({ id: u.id, plan, ...(months ? { months } : {}) }),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, plan: before } : x)));
      toast(j.error || `Could not change the plan (${r.status}).`, "err");
      return;
    }
    void load();
  }

  /** Back to Free: the package and the plan both go (Shubhora only). */
  async function makeFree(u: User) {
    if (!(await confirmSheet({ title: `${who(u)} ko Free par le jaayein?`, body: "Website package aur Growth dono hat jayenge (data rahega).", ok: "Free par le jaayein", danger: true, hi: false }))) return;
    const r = await fetch("/api/admin/users", { method: "PATCH", headers: await adminHeaders(), body: JSON.stringify({ id: u.id, plan: "free", package: "", packageNote: u.packageNote ?? "" }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); toast(j.error || `Could not change the plan (${r.status}).`, "err"); return; }
    void load();
  }

  /** The package (owner, 5 Nov 2026): Website Standard / Premium for a year (Growth 1 month free with Premium only, 16 Nov 2026), or Custom Solutions. */
  async function setPackage(u: User, pkg: string) {
    let months = 12; let note = u.packageNote ?? "";
    if (pkg) {
      const m = prompt(`${who(u)} — ${PKG_LABEL[pkg] ?? pkg} kitne mahine ke liye? (website + V-Card live rahenge${pkg === "site_premium" ? "; Growth features 1 mahina free" : ""})`, "12");
      if (m === null) return; months = Math.min(meFr ? 12 : 24, Math.max(1, Math.trunc(Number(m)) || 12));
      const n = prompt("Note (optional): payment kaise/kab aayega, kya custom banana hai…", note); if (n === null) return; note = n;
    } else if (!(await confirmSheet({ title: `${who(u)} ka package hata dein?`, body: "Plan jaisa hai waisa rahega.", ok: "Package hata dein", danger: true, hi: false }))) return;
    const before = { package: u.package, packageUntil: u.packageUntil, packageNote: u.packageNote };
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, package: pkg, packageNote: note } : x)));
    const r = await fetch("/api/admin/users", { method: "PATCH", headers: await adminHeaders(), body: JSON.stringify({ id: u.id, package: pkg, packageMonths: months, packageNote: note }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, ...before } : x))); toast(j.error || `Could not set the package (${r.status}).`, "err"); return; }
    void load();
  }

  /** Advanced feature (owner, 30 Oct 2026): switched on only after the customisation is paid. */
  async function toggleAddon(u: User, key: string, label: string) {
    const on = !(u.addons ?? []).includes(key);
    if (!(await confirmSheet(on ? { title: `Switch ON "${label}" for ${who(u)}?`, body: "Do this after the customisation is paid. Their team (tailors) gets it too.", ok: "Switch on", hi: false } : { title: `Switch OFF "${label}" for ${who(u)}?`, body: "Their data stays; the screens close.", ok: "Switch off", hi: false }))) return;
    const r = await fetch("/api/admin/users/addons", { method: "POST", headers: await adminHeaders(), body: JSON.stringify({ id: u.id, key, on }) });
    if (!r.ok) { toast((await r.json().catch(() => ({}))).error || "Failed", "err"); return; }
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, addons: on ? [...(x.addons ?? []), key] : (x.addons ?? []).filter((k) => k !== key) } : x)));
  }

  async function toggleSuspend(u: User) {
    const suspend = u.status !== "suspended";
    if (!(await confirmSheet(suspend
      ? { title: `Block "${who(u)}"?`, body: "Unki card(s) turant band ho jayengi — public page, WhatsApp bot aur naye leads sab ruk jayenge.", ok: "Block", danger: true, hi: false }
      : { title: `Unblock "${who(u)}"?`, body: "Unki card(s) wapas live ho jayengi.", ok: "Unblock", hi: false }))) return;
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, status: suspend ? "suspended" : "active" } : x)));
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: await adminHeaders(),
      body: JSON.stringify({ id: u.id, suspend }),
    }).catch(() => null);
    if (r?.ok) return;
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, status: u.status } : x)));
    toast((await r?.json().catch(() => null))?.error || `Could not ${suspend ? "block" : "unblock"} "${who(u)}" (${r?.status ?? "no internet"}).`, "err");
  }

  // Rows that share a name, email or mobile with another row — the place to spot one person with two IDs.
  // The same email or the same mobile on two rows. A name is not counted (owner, 18 Nov 2026: "name to kisi ke bhi same ho sakte hain").
  const twins = useMemo(() => {
    const count = new Map<string, number>();
    const keys = (u: User) => [norm(u.email) && `e:${norm(u.email)}`, norm(u.contactEmail ?? "") && `e:${norm(u.contactEmail ?? "")}`, digits(u.phone).length === 10 && `m:${digits(u.phone)}`, ...(u.phones ?? []).map((d) => `m:${d}`)].filter(Boolean) as string[];
    for (const u of users) for (const k of keys(u)) count.set(k, (count.get(k) ?? 0) + 1);
    return new Set(users.filter((u) => keys(u).some((k) => (count.get(k) ?? 0) > 1)).map((u) => u.id));
  }, [users]);

  const [linkNote, setLinkNote] = useState("");
  async function links(body: Record<string, unknown>, done: (d: Record<string, unknown>) => string) {
    setLinkNote("Working…");
    const r = await fetch("/api/admin/users/links", { method: "POST", headers: await adminHeaders(), body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setLinkNote(r.ok ? done(d) : `Not done: ${d.error ?? r.status}`);
    if (r.ok) load();
  }
  /** The kind of an account (owner, 17 Oct 2026): consumer (app only), back to review, or a partner with the sponsor and place chosen here. */
  async function kindCall(body: Record<string, unknown>, ok: string) {
    setLinkNote("Working…");
    const r = await fetch("/api/admin/users/kind", { method: "POST", headers: await adminHeaders(), body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setLinkNote(r.ok ? (typeof d.code === "string" ? `${ok} ${d.code}.` : ok) : `Not done: ${d.error ?? r.status}`);
    if (r.ok) load();
  }
  async function makeConsumer(u: User) {
    if (!(await confirmSheet({ title: `Make ${who(u)} a consumer?`, body: "They keep using the app (card, website, posters, plan) but have no partner ID and never see the partner side. You can make them a partner later.", ok: "Make consumer", hi: false }))) return;
    void kindCall({ op: "consumer", id: u.id }, `${who(u)} is a consumer.`);
  }
  function makePartner(u: User) {
    const sponsor = prompt(`Make ${who(u)} a partner.\n\nSponsor's username:`)?.trim(); if (!sponsor) return;
    const leg = prompt("Side under the place: L (left) or R (right)", "L")?.trim().toUpperCase(); if (leg !== "L" && leg !== "R") return;
    const parent = prompt("Place under which username? (leave empty to place at the end of the sponsor's own " + (leg === "L" ? "left" : "right") + " line)", "")?.trim() ?? "";
    void kindCall({ op: "make-partner", id: u.id, sponsor, leg, parent }, `${who(u)} is now a partner:`);
  }
  const repairLinks = () => links({ op: "repair" }, (d) => {
    const c = (d.changes as { email: string; from: string; to: string }[]) ?? [];
    return c.length ? `Fixed ${c.length}: ${c.map((x) => `${x.email} ${x.from || "none"} → ${x.to || "none"}`).join(" · ")}` : "All links were already correct.";
  });
  async function unlinkId(u: User) {
    const code = u.partner?.code; if (!code) return;
    if (!(await confirmSheet({ title: `Unlink ${code} from the app account ${who(u)}?`, body: "The ID stays as it is (team, wallet, income). Only the app login is detached — link it again to the right account afterwards.", ok: "Unlink", danger: true, hi: false }))) return;
    void links({ op: "unlink", code }, () => `${code} unlinked from ${who(u)}.`);
  }
  function linkId(u: User) {
    if (isAccount(u)) {
      const code = prompt(`Link which partner ID to ${who(u)}? (e.g. SH100053)`, u.associate || "")?.trim().toUpperCase();
      if (code) void links({ op: "link", code, account: u.id }, () => `${code} linked to ${who(u)}.`);
    } else {
      const code = u.partner?.code; if (!code) return;
      const account = prompt(`Link ${code} to which app account? Enter its login email.`, u.email || "")?.trim();
      if (account) void links({ op: "link", code, account }, () => `${code} linked to ${account}.`);
    }
  }

  // ---- partner-only IDs (no app login yet): edit the ID here, or give it an app login ----
  const [editingPartner, setEditingPartner] = useState<User | null>(null);
  const [creating, setCreating] = useState("");
  /** An app account for the ID: mobile login like a mobile sign-up, name / username / email copied, tied to the ID. */
  async function createLogin(u: User, quiet = false): Promise<boolean> {
    const code = u.partner?.code; if (!code) return false;
    if (!quiet && !(await confirmSheet({ title: `Create an app login for ${u.name} (${code})?`, body: `Login = their mobile ${u.phone || "(none on file)"}; name, username and email are copied from the ID. Set the password with "Edit login"; "Login as" opens the account without one.`, ok: "Create login", hi: false }))) return false;
    setCreating(code); if (!quiet) setLinkNote("Working…");
    const r = await fetch("/api/admin/users/partner-only", { method: "POST", headers: await adminHeaders(), body: JSON.stringify({ op: "create_login", code }) });
    const d = await r.json().catch(() => ({}));
    setCreating("");
    if (!quiet) { setLinkNote(r.ok ? `${code}: app login created — mobile ${d.login}${d.username ? `, username ${d.username}` : ""}.` : `${code}: ${d.error ?? r.status}`); if (r.ok) load(); }
    return r.ok;
  }
  /** A partner ID made by mistake, removed from the tree for good. The partner panel refuses an ID that paid or has anyone under it. */
  async function deleteId(u: User) {
    const code = u.partner?.code; if (!code) return;
    if (!(await confirmSheet({ title: `Remove partner ID ${code} (${u.name}) from the tree for good?`, body: "This cannot be undone. It works only for an ID that never paid and has nobody under it.", ok: "Remove", danger: true, hi: false }))) return;
    setLinkNote("Working…");
    const r = await fetch("/api/admin/users/partner-only", { method: "DELETE", headers: await adminHeaders(), body: JSON.stringify({ code }) });
    const d = await r.json().catch(() => ({}));
    setLinkNote(r.ok ? `${code} removed from the tree.` : `${code} was NOT removed: ${d.error ?? r.status}`);
    if (r.ok) { setOpen(null); load(); }
  }
  /** Every partner-only ID in the list (not the company root), one after another. */
  async function createAllLogins() {
    const list = users.filter((u) => !isAccount(u) && u.partner && !u.partner.isRoot);
    if (!list.length) { setLinkNote("Every partner ID already has an app login."); return; }
    if (!(await confirmSheet({ title: `Create app logins for ${list.length} partner ID${list.length === 1 ? "" : "s"} without one?`, body: "Each gets a mobile login (its mobile on file). IDs without a valid mobile are skipped and listed.", ok: "Create logins", hi: false }))) return;
    const done: string[] = [], failed: string[] = [];
    for (const u of list) {
      setLinkNote(`Creating ${done.length + failed.length + 1} of ${list.length}: ${u.partner!.code}…`);
      const r = await fetch("/api/admin/users/partner-only", { method: "POST", headers: await adminHeaders(), body: JSON.stringify({ op: "create_login", code: u.partner!.code }) });
      const d = await r.json().catch(() => ({}));
      (r.ok ? done : failed).push(r.ok ? u.partner!.code : `${u.partner!.code} (${d.error ?? r.status})`);
    }
    setLinkNote(`${done.length} created${done.length ? `: ${done.join(", ")}` : ""}.${failed.length ? ` Not done: ${failed.join(" · ")}` : ""}`);
    load();
  }

  const listTop = useRef<HTMLDivElement>(null);
  /** A summary card was clicked: its list, and the page scrolls down to it. */
  function pick(v: View) {
    setView(v); setQ("");
    requestAnimationFrame(() => listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const inView = users.filter((u) =>
      view === "all" ? true
        : view === "accounts" ? isAccount(u)
        : view === "ids" ? !!u.partner
        : view === "partner" ? !isAccount(u)
        : view === "green" ? u.partner?.status === "green"
        : view === "red" ? u.partner?.status === "red"
        : view === "review" ? isAccount(u) && u.accountKind === "pending"
        : view === "consumers" ? isAccount(u) && u.accountKind === "consumer"
        : view === "check" ? twins.has(u.id) || mixed(u)
        : u.plan !== "free").filter((u) => !fr || (fr === "none" ? !u.franchiseId : u.franchiseId === fr));
    if (!s) return inView;
    // A number typed in any form (+91 87082 75430, 8708275430, 75430) matches every mobile the account is known by.
    const sd = s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    return inView.filter((u) =>
      [u.name, u.email, u.contactEmail, loginOf(u.email), u.phone, u.username, u.associate, u.plan, u.status, u.partner?.code, u.partner?.username, u.partner?.sponsor, u.partner?.isRoot ? "root" : ""]
        .some((v) => String(v ?? "").toLowerCase().includes(s)) ||
      (u.usernames ?? []).some((n) => n.toLowerCase().includes(s)) ||
      (sd.length >= 4 && (u.phones ?? []).some((d) => d.includes(sd))),
    );
  }, [users, q, view, twins, fr]);

  // Sorting by a column of the header (Wellwa-style): the first press sorts A→Z / newest first, the second turns it round.
  const sorted = useMemo(() => {
    if (!sort) return shown;
    const val = (u: User): string | number =>
      sort.key === "name" ? u.name.toLowerCase()
        : sort.key === "sponsor" ? (u.partner?.sponsor ?? "~").toLowerCase()
        : sort.key === "joined" ? ((u as { joinedAt?: string }).joinedAt || u.joined || "")
        : sort.key === "id" ? (u.partner ? (u.partner.status === "green" ? "0" : "1") + u.partner.code : "9")
        : sort.key === "plan" ? (u.package === "site_premium" ? 0 : u.package === "site_standard" ? 1 : u.package === "custom" ? 2 : u.plan && u.plan !== "free" ? 3 : 9)
        : sort.key === "credits" ? -(u.credits ?? 0)
        : -(u.cards ?? 0);
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...shown].sort((x, y) => { const a = val(x), b = val(y); return (a < b ? -1 : a > b ? 1 : 0) * dir; });
  }, [shown, sort]);
  const th = (key: SortKey, label: string) => (
    <th className="px-3 py-3.5">
      <button type="button" onClick={() => setSort((x) => (x?.key === key ? (x.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }))} className="inline-flex items-center gap-1 uppercase tracking-wide hover:underline" title="Sort">
        {label} <span className={sort?.key === key ? "text-sky-300" : "opacity-50"}>{sort?.key === key ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}</span>
      </button>
    </th>
  );
  /** "18 Nov 2026 · 14:05" (India time). */
  const when = (u: User) => {
    const iso = (u as { joinedAt?: string }).joinedAt;
    if (!iso) return u.joined || "—";
    const d = new Date(iso);
    return `${d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" })} · ${d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}`;
  };
  const act = "inline-grid h-8 w-8 place-items-center rounded-lg text-white hover:opacity-90";
  const btn = "inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface2 disabled:opacity-40";
  /** The list as it is shown (the view, the search, the sort), as a spreadsheet. */
  function downloadCsv() {
    const rows = [["#", "Name", "Username", "Partner ID", "ID status", "Sponsor", "Placed", "Phone", "Email", "Registered", "Plan", "Credits", "Cards", "Kind", "Status"]];
    sorted.forEach((u, i) => {
      const p = u.partner;
      rows.push([String(i + 1), u.name, u.username ?? "", p?.code ?? "", p ? (p.status === "green" ? "Active" : "Inactive") : "", p?.sponsor ?? "", p?.leg ? `${p.leg === "L" ? "Left" : "Right"} of ${p.parent ?? ""}` : "",
        mobileLogin(u.email) ? displayLogin(u.email) : u.phone ?? "", u.contactEmail || (mobileLogin(u.email) ? "" : u.email), when(u),
        [u.package ? PKG_LABEL[u.package] ?? u.package : "", u.plan && u.plan !== "free" ? "Growth" : ""].filter(Boolean).join(" + ") || "Free", String(u.credits ?? 0), String(u.cards ?? 0), isAccount(u) ? u.accountKind ?? "partner" : "partner ID only", u.status]);
    });
    const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" })); a.download = `shubhora-users-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  }

  const accounts = users.filter(isAccount);
  const partnerIds = users.filter((u) => u.partner);
  const revenue = accounts
    .filter((u) => u.plan === "pro" || u.plan === "team")
    .reduce((sum, u) => sum + (u.subscription?.amount ?? PLAN_MRR[u.plan] ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-muted mt-1">
            Every app account with its partner ID, plus partner IDs without an app login — newest first.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {users.some((u) => !isAccount(u) && u.partner && !u.partner.isRoot) && (
            <button onClick={createAllLogins} disabled={!live || !!creating} title="Give every partner-only ID (no app login) an app account with its mobile as the login"
              className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold hover:bg-surface2 disabled:opacity-40">
              Create app logins ({users.filter((u) => !isAccount(u) && u.partner && !u.partner.isRoot).length})
            </button>
          )}
          {!meFr && <button onClick={repairLinks} disabled={!live} title="Make every app account show the partner ID it is really tied to"
            className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold hover:bg-surface2 disabled:opacity-40">
            Fix ID links{users.some(mixed) ? ` (${users.filter(mixed).length})` : ""}
          </button>}
          <button onClick={load} className="ed-icon" title="Refresh" aria-label="Refresh">
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {err && (
        <div className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /> <span>{err}</span>
        </div>
      )}
      {linkNote && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm">
          <span>{linkNote}</span><button onClick={() => setLinkNote("")} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
      )}
      {partnerNote && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" /> <span>{partnerNote}</span>
        </div>
      )}

      {/* Summary — each card opens its own list (owner's call, 28 Sep 2026); "N green" opens the green IDs. */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Everyone listed" value={users.length} on={view === "all"} onClick={() => pick("all")} />
        <Stat label="App accounts" value={accounts.length} on={view === "accounts"} onClick={() => pick("accounts")} />
        {!meFr && <Stat label="Partner IDs" value={partnerIds.length} on={view === "ids" || view === "green"} onClick={() => pick("ids")}
          extra={<button type="button" onClick={(e) => { e.stopPropagation(); pick("green"); }}
            className={`ml-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${view === "green" ? "bg-good text-white" : "bg-good/10 text-good hover:bg-good/20"}`}>
            {partnerIds.filter((u) => u.partner?.status === "green").length} green</button>} />}
        {!meFr && <Stat label="To review" value={accounts.filter((u) => u.accountKind === "pending").length} on={view === "review"} onClick={() => pick("review")} hint="From the website, no sponsor" />}
        {!meFr && <Stat label="Consumers" value={accounts.filter((u) => u.accountKind === "consumer").length} on={view === "consumers"} onClick={() => pick("consumers")} hint="App only" />}
        <Stat label="Paid plan" value={accounts.filter((u) => u.plan !== "free").length} on={view === "paid"} onClick={() => pick("paid")} />
        <Stat label="MRR (est.)" value={`₹${revenue.toLocaleString("en-IN")}`} accent on={false} onClick={() => pick("paid")} hint="Paid accounts" />
      </div>

      {/* The list, in the layout of the Wellwa admin (owner, 18 Nov 2026: "aisa design karo, proper aur professional"): one line a person -
          serial number, name and username, sponsor, phone, email, registered, ID, plan - under a dark header whose columns sort; search, the
          view and CSV in one bar above. Everything that was a small button inside the row lives in "Manage", which opens under the row. */}
      <div ref={listTop} className="flex flex-wrap items-center gap-2 scroll-mt-20 rounded-2xl border border-border bg-surface p-3 shadow-card">
        <label className="flex min-w-[240px] flex-1 items-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 focus-within:ring-1 focus-within:ring-brand">
          <Search className="h-4 w-4 shrink-0 text-faint" />
          <input className="flex-1 bg-transparent text-sm outline-none" placeholder="Search name, username, SH code, mobile, email…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search"><X className="h-4 w-4 text-faint" /></button>}
        </label>
        <select value={view} onChange={(e) => setView(e.target.value as View)} aria-label="Show" className="rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink outline-none">
          {VIEWS.filter((v) => !meFr || !["ids", "partner", "green", "red", "review", "consumers"].includes(v.id)).map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
        {!meFr && franchises.length > 0 && (
          <select value={fr} onChange={(e) => setFr(e.target.value)} aria-label="Franchise" className="rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink outline-none">
            <option value="">All franchises</option>
            <option value="none">No franchise</option>
            {franchises.map((f) => <option key={f.id} value={f.id}>{f.code}</option>)}
          </select>
        )}
        {meFr && <span className="rounded-full bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-ink">Franchise {meFr.code} · your users only</span>}
        <span className="px-1 text-sm text-muted"><b className="text-brand-ink">{sorted.length}</b> of {users.length}</span>
        <button type="button" onClick={downloadCsv} disabled={!sorted.length} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Download className="h-4 w-4" /> CSV</button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-sm">
            <thead>
              <tr className="bg-[#0b3d6b] text-left text-[11px] font-semibold uppercase tracking-wide text-white">
                <th className="w-12 px-4 py-3.5">#</th>
                {th("name", "Name · Username")}
                {!meFr && th("sponsor", "Sponsor")}
                <th className="px-3 py-3.5">Phone</th>
                <th className="px-3 py-3.5">Email</th>
                {th("joined", "Registered")}
                {!meFr && th("id", "Partner ID")}
                {th("plan", "Plan")}
                {th("credits", "Credits")}
                {th("cards", "Cards")}
                <th className="px-3 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sorted.map((u, i) => {
                const acct = isAccount(u);
                const p = u.partner;
                const isOpen = open === u.id;
                const warn = twins.has(u.id) || mixed(u);
                const phone = mobileLogin(u.email) ? displayLogin(u.email) : u.phone ? `+${u.phone.replace(/^\+/, "")}` : "";
                const mail = u.contactEmail || (mobileLogin(u.email) ? "" : u.email);
                return (
                <Fragment key={u.id}>
                <tr className={`align-middle ${isOpen ? "bg-brand-soft/30" : i % 2 ? "bg-surface2/30" : ""} hover:bg-brand-soft/20 ${p?.isRoot ? "bg-amber-500/5" : ""}`}>
                  <td className="px-4 py-3 text-xs tabular-nums text-muted">{i + 1}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {acct
                        ? <Link href={`/admin/users/${u.id}`} className="font-semibold text-brand-ink hover:underline">{u.name}</Link>
                        : <span className="font-semibold text-ink">{u.name}</span>}
                      {p?.isRoot && <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700"><Crown className="h-3 w-3" /> ROOT</span>}
                      {warn && <span title="Same email or mobile as another row, or the ID link needs fixing"><AlertTriangle className="h-3.5 w-3.5 text-amber-600" /></span>}
                    </div>
                    <p className="mono text-xs text-brand">{u.username ? `@${u.username}` : <span className="text-faint">no username</span>}</p>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {!acct && <span className="rounded bg-surface2 px-1.5 py-0.5 text-[10px] font-semibold text-muted">no app login</span>}
                      {acct && u.accountKind === "pending" && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">to review</span>}
                      {acct && u.accountKind === "consumer" && <span className="rounded bg-good/10 px-1.5 py-0.5 text-[10px] font-semibold text-good">consumer</span>}
                      {u.franchise && <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800">{u.franchise}</span>}
                      {u.soldBy && <span className="rounded bg-surface2 px-1.5 py-0.5 text-[10px] font-semibold text-muted" title="Sold by this team member">by {u.soldBy}</span>}
                    </div>
                  </td>
                  {!meFr && <td className="px-3 py-3">
                    {p ? (p.isRoot ? <span className="text-xs text-muted">Top of the tree</span> : (
                      <>
                        <p className="font-semibold text-ink">{p.sponsor ?? "—"}</p>
                        {p.leg && <p className="text-xs text-muted">{p.leg === "L" ? "Left" : "Right"} of {p.parent ?? "—"}</p>}
                      </>
                    )) : <span className="text-faint">—</span>}
                  </td>}
                  <td className="mono whitespace-nowrap px-3 py-3 text-xs text-ink">{phone || <span className="text-faint">—</span>}</td>
                  <td className="max-w-[210px] truncate px-3 py-3 text-xs text-muted" title={mail}>{mail || <span className="text-faint">—</span>}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">{when(u)}</td>
                  {!meFr && <td className="px-3 py-3">
                    {p ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <a href={`${PARTNER_URL}/admin/members/${p.code}`} target="_blank" rel="noreferrer" className="mono rounded bg-brand-soft px-1.5 py-0.5 text-[11px] font-bold text-brand-ink hover:underline">{p.code}</a>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${p.status === "green" ? "bg-good/15 text-good" : "bg-danger/10 text-danger"}`}>{p.status === "green" ? "Active" : "Inactive"}</span>
                        {p.blocked && <span className="rounded bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white">blocked</span>}
                      </div>
                    ) : <span className="text-xs text-faint">{u.associate ? <span className="font-semibold text-amber-700">{u.associate} · not tied</span> : "—"}</span>}
                  </td>}
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {u.package && u.package !== "custom" && <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-violet-800" title={u.packageNote || ""}>{PKG_LABEL[u.package]}{u.packageUntil ? ` · ${u.packageUntil}` : ""}</span>}
                      {u.package === "custom" && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800" title={u.packageNote || ""}>Custom{u.packageUntil ? ` · ${u.packageUntil}` : ""}</span>}
                      {u.plan && u.plan !== "free" && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${planStyle[u.plan] ?? planStyle.free}`}>Growth{u.planExpires ? ` · ${u.planExpires}` : ""}</span>}
                      {!u.package && (!u.plan || u.plan === "free") && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${planStyle.free}`}>Free</span>}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <button onClick={() => setViewingCredits(u)} disabled={!live || !acct} className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-ink disabled:opacity-40" title="Balance & history"><Coins className="h-3.5 w-3.5 text-amber-500" /> {u.credits ?? 0}</button>
                  </td>
                  <td className="px-3 py-3 tabular-nums">{u.cards}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {acct && <Link href={`/admin/users/${u.id}`} className={`${act} bg-[#0b3d6b]`} title="View profile" aria-label="View profile"><Eye className="h-4 w-4" /></Link>}
                      {acct && !meFr && <Link href={`/admin/users/${u.id}?edit=profile`} className={`${act} bg-brand`} title="Edit profile (name, username, mobile, business…)" aria-label="Edit profile"><Pencil className="h-4 w-4" /></Link>}
                      {acct && !meFr && <button onClick={() => loginAs(u)} disabled={!live || busyLogin === u.id} className={`${act} bg-good disabled:opacity-40`} title="Login as this user" aria-label="Login as">{busyLogin === u.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}</button>}
                      {!acct && p && !p.isRoot && <button onClick={() => setEditingPartner(u)} disabled={!live} className={`${act} bg-brand disabled:opacity-40`} title="Edit this ID (name, username, mobile, email, DOB)" aria-label="Edit partner ID"><Pencil className="h-4 w-4" /></button>}
                      {!acct && p && <a href={`${PARTNER_URL}/admin/members/${p.code}`} target="_blank" rel="noreferrer" className={`${act} bg-[#0b3d6b]`} title="Open in Staff Admin" aria-label="Open in Staff Admin"><ExternalLink className="h-4 w-4" /></a>}
                      <button onClick={() => setOpen(isOpen ? null : u.id)} className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${isOpen ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-ink hover:bg-surface2"}`} aria-expanded={isOpen}>Manage <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} /></button>
                    </div>
                  </td>
                </tr>
                {isOpen && (
                <tr className="bg-brand-soft/20">
                  <td colSpan={meFr ? 9 : 11} className="px-4 pb-4 pt-1">
                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="rounded-xl border border-border bg-surface p-3">
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">Account</p>
                        <p className="text-xs text-muted">{mobileLogin(u.email) ? "Signed up with mobile" : u.provider ? `Signed up via ${u.provider}` : acct ? "" : "Partner panel only (no app login)"}{u.posterProfiles?.length ? ` · profiles: ${u.posterProfiles.join(", ")}` : ""}</p>
                        {u.usernames?.length ? <p className="mt-1 flex flex-wrap gap-2 text-xs">{u.usernames.slice(0, 3).map((n) => <Link key={n} href={`/c/${n}`} target="_blank" className="mono inline-flex items-center gap-0.5 text-brand-ink hover:underline">/{n} <ExternalLink className="h-3 w-3" /></Link>)}</p> : null}
                        {acct && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {!meFr && <button onClick={() => setEditing(u)} disabled={!live} className={btn}><KeyRound className="h-3.5 w-3.5" /> Login &amp; password</button>}
                            <button onClick={() => toggleSuspend(u)} disabled={!live} className={`${btn} ${u.status === "active" ? "" : "border-danger text-danger"}`} title={u.status === "active" ? "Block this user's cards" : "Unblock"}>{u.status === "active" ? <><CircleCheck className="h-3.5 w-3.5 text-good" /> Active · block</> : <><Ban className="h-3.5 w-3.5" /> Blocked · unblock</>}</button>
                            {!meFr && <button onClick={() => remove(u)} disabled={!live || !!p?.isRoot} className={`${btn} text-danger`} title={p?.isRoot ? "The root ID's account cannot be deleted here" : "Delete this user"}><Trash2 className="h-3.5 w-3.5" /> Delete</button>}
                          </div>
                        )}
                        {!acct && p && !p.isRoot && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <button onClick={() => createLogin(u)} disabled={!live || !!creating} className={`${btn} border-brand text-brand-ink`} title="An app account for this ID: mobile login, name / username / email copied, tied to the ID">{creating === p.code ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />} Create app login</button>
                            {!meFr && <button onClick={() => deleteId(u)} disabled={!live} className={`${btn} text-danger`} title="Remove this ID from the tree for good — only an ID that never paid and has nobody under it"><Trash2 className="h-3.5 w-3.5" /> Delete ID</button>}
                          </div>
                        )}
                      </div>
                      {!meFr && (
                      <div className="rounded-xl border border-border bg-surface p-3">
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">Partner ID</p>
                        {p ? (
                          <>
                            <p className="text-xs text-muted">{p.isRoot ? "Top of the tree" : <>Sponsor <b className="text-ink">{p.sponsor ?? "—"}</b>{p.leg ? <> · {p.leg === "L" ? "Left" : "Right"} of {p.parent ?? "—"}</> : null}</>} · {p.directs} direct{p.directs === 1 ? "" : "s"}{p.subValidUntil ? ` · valid till ${p.subValidUntil}` : ""}</p>
                            {mixed(u) && <p className="mt-1 text-xs font-semibold text-amber-700">⚠ app shows {u.associate || "no ID"} — press Fix ID links</p>}
                            {twins.has(u.id) && <p className="mt-1 text-xs font-semibold text-amber-700">Same email or mobile as another row</p>}
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {!p.isRoot && (acct
                                ? <button onClick={() => unlinkId(u)} disabled={!live} className={btn}>Unlink ID</button>
                                : <button onClick={() => linkId(u)} disabled={!live} className={btn}>Link app account</button>)}
                              <a href={`${PARTNER_URL}/admin/members/${p.code}`} target="_blank" rel="noreferrer" className={btn}>Staff Admin <ExternalLink className="h-3 w-3" /></a>
                            </div>
                          </>
                        ) : (
                          <>
                            <p className="text-xs text-muted">{u.associate ? <><span className="mono">{u.associate}</span> <b className="text-amber-700">⚠ not tied — press Fix ID links</b></> : "No partner ID."}{acct && u.accountKind === "pending" ? " New from the website: to review." : acct && u.accountKind === "consumer" ? " Consumer: app only." : ""}</p>
                            {acct && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                <button onClick={() => makePartner(u)} disabled={!live} className={`${btn} border-brand bg-brand text-white hover:bg-brand`}>Make partner ID</button>
                                {u.accountKind !== "consumer" && <button onClick={() => makeConsumer(u)} disabled={!live} className={btn}>Mark consumer</button>}
                                <button onClick={() => linkId(u)} disabled={!live} className={btn}>Link ID</button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                      )}
                      <div className="rounded-xl border border-border bg-surface p-3">
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">Plan &amp; credits</p>
                        {u.plan !== "free" && <p className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-good"><CreditCard className="h-3.5 w-3.5" /> ₹{(u.subscription?.amount ?? PLAN_MRR[u.plan] ?? 0).toLocaleString("en-IN")}/mo · {u.subscription?.renews ? `renews ${u.subscription.renews}` : "manual (admin set)"}</p>}
                    <select value="" onChange={(e) => { const v = e.target.value; e.target.value = ""; if (v === "site_standard" || v === "site_premium" || v === "custom") void setPackage(u, v); else if (v === "growth") void setPlan(u, "pro"); else if (v === "free") void makeFree(u); }}
                      disabled={!live || !acct || (!!meFr && !meFr.canActivate)}
                      title={meFr && !meFr.canActivate ? "Only Shubhora activates plans for your users (ask for \"May activate plans\")" : "Give or change the plan"}
                      className="mono max-w-[220px] rounded border border-border bg-surface px-1.5 py-1 text-[11px] font-semibold text-ink outline-none disabled:opacity-40">
                      <option value="">Set plan…</option>
                      <option value="site_standard">Website Standard · 1 year</option>
                      <option value="site_premium">Website Premium · 1 year</option>
                      <option value="growth">Growth Plan · months</option>
                      {!meFr && <option value="custom">Custom Solutions</option>}
                      {!meFr && <option value="free">Make Free (remove all)</option>}
                    </select>
                    <div className="mt-1 flex items-center gap-1.5">
                      <button onClick={() => giveCredits(u)} disabled={!live || !acct}
                        className="text-[11px] font-semibold text-amber-600 hover:underline disabled:opacity-40">
                        + credits
                      </button>
                      <button onClick={() => setViewingCredits(u)} disabled={!live || !acct}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-muted hover:text-ink disabled:opacity-40" title="Balance & history">
                        <Coins className="h-3 w-3 text-amber-500" /> {u.credits ?? 0}
                      </button>
                      <button onClick={() => setPayFor(u)} disabled={!live || !acct}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-brand-ink hover:underline disabled:opacity-40" title="Make a payment link — any amount, plan or advance">
                        ₹ link
                      </button>
                    </div>
                    {acct && !meFr && ADDONS.map((ad) => {
                      const on = (u.addons ?? []).includes(ad.key);
                      return (
                        <button key={ad.key} onClick={() => toggleAddon(u, ad.key, ad.en)} disabled={!live}
                          title="Advanced feature — switch on after the customisation is paid"
                          className={`mt-1 block rounded-md px-1.5 py-0.5 text-[10px] font-semibold disabled:opacity-40 ${on ? "bg-good/15 text-good" : "border border-border text-muted hover:bg-surface2"}`}>
                          {ad.emoji} {ad.en.split(" ")[0]}: {on ? "ON" : "off"}
                        </button>
                      );
                    })}
                      </div>
                    </div>
                  </td>
                </tr>
                )}
                </Fragment>
                );
              })}
              {sorted.length === 0 && !loading && (
                <tr><td colSpan={meFr ? 9 : 11} className="px-4 py-10 text-center text-muted">{q ? <>No users match &ldquo;{q}&rdquo;.</> : err ? "Nothing to show." : "No users in this view."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>


      {editing && (
        <EditUser
          user={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}

      {viewingCredits && (
        <CreditsHistory user={viewingCredits} onClose={() => setViewingCredits(null)} />
      )}
      <PaymentRequestModal user={payFor ? { id: payFor.id, name: who(payFor), phone: payFor.phone ?? null } : null} onClose={() => setPayFor(null)} />

      {editingPartner && (
        <EditPartnerOnly
          user={editingPartner}
          onClose={() => setEditingPartner(null)}
          onSaved={(note) => { setEditingPartner(null); setLinkNote(note); load(); }}
        />
      )}

      <PasswordSecurityNotice />
      {loginInfo && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setLoginInfo(null)}>
          <div className="w-full max-w-md rounded-2xl bg-surface p-5 shadow-xl space-y-3 text-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold">Login as {loginInfo.user.name}</h3>
            {/* Two accounts can carry one name (owner, 16 Nov 2026: two "Akhilesh" rows): the username and the partner ID say which one this is. */}
            <p className="mono rounded-lg bg-surface2 px-2 py-1 text-xs font-bold">{[loginInfo.user.username ? `@${loginInfo.user.username}` : "", loginInfo.user.partner?.code || loginInfo.user.associate || "", loginInfo.user.phone || ""].filter(Boolean).join(" · ")}</p>
            {loginInfo.mode === "link" ? (
              <>
                <p className="text-muted text-xs">Opens <b>{loginInfo.user.name}</b>&apos;s app, already logged in as <b>{loginOf(loginInfo.email)}</b>. This browser switches to their account — a <b>“← Back to admin”</b> bar at the bottom brings you back to your own account in one tap. The link works once, for a short time.</p>
                <div className="flex items-center gap-2 rounded-lg bg-surface2 p-2 text-xs"><code className="flex-1 truncate">{loginInfo.link}</code><button onClick={() => navigator.clipboard?.writeText(loginInfo.link ?? "")} className="rounded border border-border px-2 py-1">Copy</button></div>
                <a href={loginInfo.link} className="block w-full rounded-lg bg-brand px-3 py-2 text-center font-semibold text-white">Log in as {loginInfo.user.name} →</a>
                <p className="text-[11px] text-faint">Want to stay here as well? Copy the link and open it in a private / incognito window instead.</p>
              </>
            ) : (
              <>
                <p className="text-muted text-xs">This account signs in with a <b>phone number</b>, so a temporary password was set. Log in at <code>{loginInfo.login_url}</code> (private window) with:</p>
                <div className="rounded-lg bg-surface2 p-3 text-sm"><div>Phone: <b>+{loginInfo.phone}</b></div><div>Password: <b className="mono">{loginInfo.password}</b> <button onClick={() => navigator.clipboard?.writeText(loginInfo.password ?? "")} className="ml-2 rounded border border-border px-2 py-0.5 text-xs">Copy</button></div></div>
                <p className="text-[11px] text-lead">Tell the user their password changed, or change it back from the Edit action.</p>
              </>
            )}
            <button onClick={() => setLoginInfo(null)} className="w-full rounded-lg border border-border px-3 py-2">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent, on, onClick, extra, hint }: {
  label: string; value: string | number; accent?: boolean; on: boolean; onClick: () => void; extra?: React.ReactNode; hint?: string;
}) {
  // A div, not a button: the Partner IDs card holds its own "N green" button inside.
  return (
    <div role="button" tabIndex={0} onClick={onClick} title={hint ? `Show: ${hint}` : `Show: ${label}`}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className={`group cursor-pointer rounded-xl border bg-surface p-4 text-left transition-colors hover:border-brand/50 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
        on ? "border-brand bg-brand-soft/40 ring-1 ring-brand/30" : "border-border"}`}>
      <p className="flex items-center justify-between text-xs text-muted">{label}<span className="text-faint opacity-0 transition-opacity group-hover:opacity-100">→</span></p>
      <p className={`mt-1 flex items-center text-xl font-semibold tabular-nums ${accent ? "text-brand-ink" : ""}`}>{value}{extra}</p>
    </div>
  );
}

/* ---------------- edit user (email / password / plan) ---------------- */
function EditUser({ user, onClose, onSaved }: { user: User; onClose: () => void; onSaved: () => void }) {
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState("");
  const [plan, setPlan] = useState(user.plan);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: await adminHeaders(),
      // Only what was changed: the server asks the right for every field it is sent (a plan-only login must not need the edit right).
      body: JSON.stringify({ id: user.id, ...(email && email !== user.email ? { email } : {}), password: password || undefined, ...(plan !== user.plan ? { plan } : {}) }),
    });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(d.error ?? "Update failed"); return; }
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <form onSubmit={save} className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-float space-y-4"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Edit user</h2>
          <button type="button" onClick={onClose} className="ed-icon" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <label className="block">
          <span className="text-xs font-medium text-muted">Email</span>
          <input className="ed-input mt-1" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-muted">New password <span className="text-faint">(blank = unchanged)</span></span>
          <input className="ed-input mt-1" value={password} placeholder="••••••••" onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-muted">Plan</span>
          <select className="ed-input mt-1" value={plan} onChange={(e) => setPlan(e.target.value)}>
            <option value="free">Free</option>
            <option value="pro">Growth Plan (all features)</option>
            <option value="team">White label (old)</option>
          </select>
        </label>
        {err && <p className="text-xs text-red-500">{err}</p>}
        <button type="submit" disabled={busy}
          className="w-full rounded-lg grad-brand py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : "Save changes"}
        </button>
      </form>
    </div>
  );
}

/* ---------------- a partner-only ID: edit the ID itself (it has no app profile yet) ---------------- */
function EditPartnerOnly({ user, onClose, onSaved }: { user: User; onClose: () => void; onSaved: (note: string) => void }) {
  const code = user.partner?.code ?? "";
  const [f, setF] = useState({ name: user.name, username: user.username ?? "", mobile: user.phone ?? "", email: user.email ?? "", dob: "", gender: "" });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    let on = true;
    (async () => {
      const r = await fetch(`/api/admin/users/partner-only?code=${encodeURIComponent(code)}`, { headers: await adminHeaders() });
      const d = await r.json().catch(() => ({}));
      if (!on) return;
      if (r.ok && d.member) setF({ name: d.member.name ?? "", username: d.member.username ?? "", mobile: d.member.mobile ?? "", email: d.member.email ?? "", dob: d.member.dob ?? "", gender: d.member.gender ?? "" });
      else setErr(d.error ?? "Could not load this ID.");
      setLoaded(true);
    })();
    return () => { on = false; };
  }, [code]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await fetch("/api/admin/users/partner-only", { method: "PATCH", headers: await adminHeaders(), body: JSON.stringify({ code, ...f }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(d.error ?? `Error ${r.status}`); return; }
    onSaved(`${code} saved.`);
  }
  const inp = "ed-input mt-1";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <form onSubmit={save} className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-float space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div><h2 className="font-semibold">Edit partner ID <span className="mono">{code}</span></h2><p className="text-xs text-muted">No app login yet — these details live on the ID itself (Staff Admin, tree, welcome letter).</p></div>
          <button type="button" onClick={onClose} className="ed-icon" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        {!loaded ? <div className="grid place-items-center py-6"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></div> : (
          <>
            <label className="block"><span className="text-xs font-medium text-muted">Name</span><input className={inp} value={f.name} onChange={set("name")} required /></label>
            <label className="block"><span className="text-xs font-medium text-muted">Username (what the team sees)</span><input className={`${inp} mono`} value={f.username} onChange={set("username")} placeholder="4–20 letters, numbers, _" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="text-xs font-medium text-muted">Mobile (becomes the app login)</span><input className={inp} value={f.mobile} onChange={set("mobile")} inputMode="numeric" /></label>
              <label className="block"><span className="text-xs font-medium text-muted">Email</span><input className={inp} value={f.email} onChange={set("email")} /></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="text-xs font-medium text-muted">Date of birth</span><input className={inp} type="date" value={f.dob} onChange={set("dob")} /></label>
              <label className="block"><span className="text-xs font-medium text-muted">Gender</span>
                <select className={inp} value={f.gender} onChange={set("gender")}><option value="">—</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label>
            </div>
          </>
        )}
        {err && <p className="text-xs text-red-500">{err}</p>}
        <button type="submit" disabled={busy || !loaded} className="w-full rounded-lg grad-brand py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
      </form>
    </div>
  );
}

/* ---------------- credit balance + ledger ---------------- */
type LedgerRow = { delta: number; reason: string; ref: string | null; created_at: string };

function CreditsHistory({ user, onClose }: { user: User; onClose: () => void }) {
  const [balance, setBalance] = useState(user.credits ?? 0);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const h = await adminHeaders();
      const r = await fetch(`/api/admin/credits?userId=${user.id}`, { headers: h });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { setBalance(d.balance ?? 0); setLedger(d.ledger ?? []); }
      setLoading(false);
    })();
  }, [user.id]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-float space-y-4 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold flex items-center gap-1.5"><History className="h-4 w-4" /> Credit history</h2>
            <p className="text-xs text-muted mt-0.5">{loginOf(user.email)}</p>
          </div>
          <button type="button" onClick={onClose} className="ed-icon" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 flex items-center gap-2">
          <Coins className="h-4 w-4 text-amber-500" />
          <span className="text-lg font-semibold tabular-nums">{balance}</span>
          <span className="text-xs text-muted">credits</span>
        </div>
        {loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : ledger.length === 0 ? (
          <p className="text-sm text-muted">Koi transaction abhi tak nahi.</p>
        ) : (
          <div className="divide-y divide-border -mx-2">
            {ledger.map((l, i) => (
              <div key={i} className="flex items-center justify-between px-2 py-2 text-sm">
                <div>
                  <p className="font-medium">{l.reason}</p>
                  <p className="text-[11px] text-faint mono">{new Date(l.created_at).toLocaleString("en-IN")}</p>
                </div>
                <span className={`tabular-nums font-semibold ${l.delta >= 0 ? "text-good" : "text-danger"}`}>
                  {l.delta >= 0 ? "+" : ""}{l.delta}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PasswordSecurityNotice() {
  return (
    <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-good/10 text-good">
          <KeyRound className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-semibold">Passwords are protected by Supabase Auth</h2>
          <p className="mt-1 text-sm text-muted">
            Shubhora does not store or display customer passwords. Use Edit user only to set a new password when the customer requests help.
          </p>
        </div>
      </div>
    </section>
  );
}
