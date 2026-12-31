// "Download my data" before an account is deleted (final review, B17): GET ?what=customers | bills | items | expenses → one CSV file
// that opens in Excel. Only the owner of the account, only their own rows. Nothing is changed.
import { restAsService } from "@/lib/poster-server";
import { NextResponse } from "next/server";
import { toCsv } from "@/lib/jewellery-reports";
import { EXPENSE_COLS, billsCsvRows, expensesCsvRows, type BillRow, type ExpenseRow, type ItemRow } from "@/lib/mobile";
import { itemsOf, msCtx, msDenied } from "@/lib/mobile-server";
import { exportName, itemRows, leadRows, type Row } from "@/lib/account-export";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, null);
  if (!c.ok) return c.res;
  if (!c.access.owner) return msDenied("download the account's data");
  const o = c.scope.ownerId, what = sp.get("what") ?? "";
  let rows: (string | number)[][];
  if (what === "customers") rows = leadRows(list(await restAsService<Row[]>(`leads?owner_id=eq.${o}&select=*&order=created_at.desc&limit=20000`)));
  else if (what === "bills") rows = billsCsvRows(list(await restAsService<BillRow[]>(`ms_bills?owner_id=eq.${o}&select=code,created_at,kind,status,customer_name,customer_phone,total_paise,balance_paise&order=created_at.desc&limit=20000`)));
  else if (what === "items") rows = itemRows((await itemsOf(o, true)) as ItemRow[]);
  else if (what === "expenses") rows = expensesCsvRows(list(await restAsService<ExpenseRow[]>(`ms_expenses?owner_id=eq.${o}&select=${EXPENSE_COLS}&order=day.desc&limit=20000`)));
  else return NextResponse.json({ error: "Pick what to download." }, { status: 400 });
  return new Response(`\ufeff${toCsv(rows)}`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${exportName(what)}"`, "cache-control": "no-store" } });
}
