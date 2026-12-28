import "server-only";
// What ChatGPT and Claude can do for the owner in Shubhora (mcp-calc.ts holds the protocol). Looking: the day's figures, dues, prices,
// a customer, late follow-ups, a question to the AI Manager. Adding (only when the owner ticked it): a customer, a reminder.
// Nothing here writes to a customer, moves money, changes a price or deletes; the owner does that in Shubhora.
import { restAsService } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { bizFigures, hasBooks, istDay } from "@/lib/ai-manager-biz-calc";
import { loadBiz } from "@/lib/ai-manager-biz";
import { leadPhone, mergeLeadId } from "@/lib/lead-in";
import { webBiz } from "@/lib/web-biz";
import { addSelf } from "@/lib/partner-server";
import type { Tool, ToolAnswer } from "@/lib/mcp-calc";

const NONE = { type: "object", properties: {}, additionalProperties: false } as const;
const one = (key: string, about: string, required = true) => ({ type: "object", properties: { [key]: { type: "string", description: about } }, ...(required ? { required: [key] } : {}), additionalProperties: false });
export const TOOLS: Tool[] = [
  { name: "business_summary", title: "How the business is doing", scope: "read", inputSchema: NONE, description: "Sales, profit, expenses and new enquiries for today, yesterday, the last 7 days, this month and last month; what customers owe, what is owed to suppliers, low stock, and enquiries nobody has answered." },
  { name: "money_to_collect", title: "Who owes money", scope: "read", inputSchema: NONE, description: "The unpaid bills: customer, bill number, amount, since when, the largest first, and the total." },
  { name: "find_customer", title: "Find a customer", scope: "read", inputSchema: one("query", "A name or part of it, a mobile number or its last digits, or a city"), description: "Looks for customers and enquiries in the CRM: name, number, city, stage, next follow-up, last enquiry." },
  { name: "follow_ups_due", title: "Follow-ups due", scope: "read", inputSchema: NONE, description: "Customers whose follow-up time is today or already past, the oldest first." },
  { name: "price_list", title: "Price list", scope: "read", inputSchema: one("about", "Product words to look for; empty = the whole list", false), description: "The products and prices customers see on the business's website." },
  { name: "ask_manager", title: "Ask the AI Manager", scope: "read", inputSchema: one("question", "The whole question, in the owner's words"), description: "Shubhora's AI Manager answers a question about this business from its records (staff, attendance, salary, work, bills, stock, CRM). Use it when no other tool fits." },
  { name: "add_customer", title: "Add a customer", scope: "write", description: "Adds a customer or an enquiry to the CRM. If the mobile number is there already, the note is added to that customer. Sends nothing to the customer.", inputSchema: { type: "object", properties: { name: { type: "string" }, phone: { type: "string", description: "Mobile number" }, note: { type: "string", description: "What they want" }, city: { type: "string" } }, required: ["phone"], additionalProperties: false } },
  { name: "add_reminder", title: "Remind the owner", scope: "write", description: "Writes a to-do for the owner in Shubhora and reminds them at that time.", inputSchema: { type: "object", properties: { title: { type: "string", description: "What to be reminded of" }, at: { type: "string", description: "India time as YYYY-MM-DDTHH:mm; leave out for a to-do without a time" } }, required: ["title"], additionalProperties: false } },
];
const S = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const enc = encodeURIComponent, day = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const say = (data: Record<string, unknown>): ToolAnswer => ({ text: JSON.stringify(data), data });
const no = (text: string): ToolAnswer => ({ text, bad: true });
type Lead = { name: string | null; phone: string | null; city: string | null; status: string; message: string | null; next_follow_up: string | null; created_at: string };
const COLS = "name,phone,city,status,message,next_follow_up,created_at", MINE = "tags=not.cs.%7Bpersonal%7D";
const shown = (l: Lead) => ({ name: l.name || "", phone: l.phone || "", city: l.city || "", stage: l.status, asked: (l.message || "").slice(0, 300), next_follow_up: l.next_follow_up, since: istDay(l.created_at) });

export async function runTool(ownerId: string, app: string, name: string, a: Record<string, unknown>): Promise<ToolAnswer> {
  if (rateLimited(`mcp:${ownerId}`, 300, 3600_000)) return no("Too many requests in this hour. Try again later.");
  const own = `owner_id=eq.${ownerId}`;
  switch (name) {
    case "business_summary": case "money_to_collect": {
      const raw = await loadBiz(ownerId, day()), f = bizFigures(raw, day(), Date.now());
      if (name === "money_to_collect") return say({ currency: "INR", ...f.customers_owe });
      const { stock, customers_owe, ...rest } = f;
      return say({ date: day(), currency: "INR", ...(hasBooks(raw) ? {} : { note: "No bills, stock or expenses are entered in Shubhora yet." }), ...rest, customers_owe: { total: customers_owe.total, bills: customers_owe.bills }, stock_items: stock.length });
    }
    case "find_customer": {
      const q = S(a.query, 60).replace(/[%*,()"\\]/g, " ").trim(), digits = q.replace(/\D/g, "");
      if (q.length < 2) return no("Give at least two letters of the name, or the number.");
      const like = enc(`*${q}*`), r = await restAsService<Lead[]>(`leads?${own}&${MINE}&or=(name.ilike.${like},city.ilike.${like}${digits.length >= 4 ? `,phone.ilike.${enc(`*${digits.slice(-10)}*`)}` : ""})&select=${COLS}&order=updated_at.desc&limit=20`);
      if (!r.ok) return no("The customers could not be read just now.");
      return say({ found: (r.data ?? []).length, customers: (r.data ?? []).map(shown) });
    }
    case "follow_ups_due": {
      const end = enc(`${day()}T23:59:59+05:30`), r = await restAsService<Lead[]>(`leads?${own}&${MINE}&status=not.in.(converted,won,lost)&next_follow_up=lte.${end}&select=${COLS}&order=next_follow_up.asc&limit=50`);
      if (!r.ok) return no("The follow-ups could not be read just now.");
      return say({ due: (r.data ?? []).length, customers: (r.data ?? []).map(shown) });
    }
    case "price_list": { const b = await webBiz(ownerId, S(a.about, 100)); return say({ business: b.name, city: b.city, prices: b.prices ? b.prices.split("; ") : [], ...(b.prices ? {} : { note: "No products with prices are on the website yet." }) }); }
    case "ask_manager": {
      const question = S(a.question, 600);
      if (question.length < 3) return no("Write the question.");
      if (rateLimited(`mcp-ask:${ownerId}`, 30, 24 * 3600_000)) return no("Today's limit for questions to the AI Manager is used up. The other tools still work.");
      const { answerOwner, loadAll } = await import("@/lib/ai-manager");
      const text = (await answerOwner(await loadAll(ownerId), question, { talk: [], notes: [] })).replace(/^🤖 \*[^*\n]+\*\n/, "").trim();
      return text ? { text } : no("The AI Manager had no answer just now.");
    }
    case "add_customer": {
      const phone = leadPhone(a.phone), who = S(a.name, 80), note = S(a.note, 500);
      if (!phone) return no("That is not a mobile number.");
      if (rateLimited(`mcp-add:${ownerId}`, 100, 24 * 3600_000)) return no("Today's limit for adding customers is used up.");
      const old = await mergeLeadId(ownerId, phone, note, { name: who });
      if (old) return say({ added: false, already_there: true, phone, note_added: !!note });
      const card = (await restAsService<{ id: string }[]>(`cards?${own}&select=id&order=created_at.desc&limit=1`)).data?.[0]?.id;
      if (!card) return no("The owner has not made their card in Shubhora yet; it is needed before customers can be added.");
      const r = await restAsService("leads", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, card_id: card, phone, name: who, message: note, city: S(a.city, 60), source: app.toLowerCase() || "app", status: "new" }) });
      return r.ok ? say({ added: true, name: who, phone }) : no("The customer could not be saved just now.");
    }
    case "add_reminder": {
      const title = S(a.title, 200), at = S(a.at, 20), ms = at ? Date.parse(`${at.slice(0, 16)}:00+05:30`) : NaN;
      if (title.length < 2) return no("Write what to be reminded of.");
      if (at && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(at) || !Number.isFinite(ms))) return no("Give the time as YYYY-MM-DDTHH:mm, India time.");
      if (at && ms < Date.now() - 5 * 60_000) return no("That time has passed.");
      if (rateLimited(`mcp-remind:${ownerId}`, 100, 24 * 3600_000)) return no("Today's limit for reminders is used up.");
      const made = await addSelf(ownerId, { title, repeat: "", due: at ? new Date(ms).toISOString() : "", times: [], days: [], until: "", kind: "" });
      return made ? say({ saved: true, title, at: at || null }) : no("The reminder could not be saved just now.");
    }
    default: return no("Unknown tool.");
  }
}
