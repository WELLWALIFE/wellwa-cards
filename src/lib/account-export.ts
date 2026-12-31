// "Download my data": the rows of the account's own lists as they go into a CSV file (app/api/account/export).
export type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? "" : String(v).replace(/\s+/g, " ").trim());
const day = (v: unknown) => { const t = Date.parse(String(v ?? "")); return Number.isNaN(t) ? "" : new Date(t + 5.5 * 3600_000).toISOString().slice(0, 10); };

/** Customers: the columns a lead may have, whichever are there. */
export function leadRows(rows: Row[]): (string | number)[][] {
  const cols: [string, string][] = [["name", "Name"], ["phone", "Mobile"], ["email", "E-mail"], ["city", "City"], ["status", "Status"], ["source", "Source"], ["notes", "Note"], ["note", "Note"], ["follow_up_at", "Call back on"]];
  // Name and mobile always; the rest only when some row has it; one column for a heading.
  const use: [string, string][] = cols.slice(0, 2), seen = new Set(use.map(([, t]) => t));
  for (const [k, t] of cols.slice(2)) { if (seen.has(t) || !rows.some((r) => s(r[k]))) continue; seen.add(t); use.push([k, t]); }
  return [[...use.map(([, t]) => t), "Added on"], ...rows.map((r) => [...use.map(([k]) => (k === "follow_up_at" ? day(r[k]) : s(r[k]))), day(r.created_at)])];
}
export function itemRows(items: { name: string; brand?: string; variant?: string; price_paise: number; mrp_paise?: number; cost_paise?: number; qty?: number; unit?: string; barcode?: string; gst_bp?: number; hsn?: string; active?: boolean }[]): (string | number)[][] {
  return [["Name", "Brand", "Variant", "Price", "MRP", "Cost", "Stock", "Unit", "Barcode", "GST %", "HSN", "On sale"],
    ...items.map((i) => [i.name, i.brand ?? "", i.variant ?? "", i.price_paise / 100, (i.mrp_paise ?? 0) / 100, (i.cost_paise ?? 0) / 100, Number(i.qty ?? 0), i.unit ?? "", i.barcode ?? "", (i.gst_bp ?? 0) / 100, i.hsn ?? "", i.active === false ? "no" : "yes"])];
}
export const exportName = (what: string) => `shubhora-${what.replace(/[^a-z]/g, "") || "data"}.csv`;
