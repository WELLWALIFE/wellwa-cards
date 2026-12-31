import "server-only";
// Shubhora Jewellery, the additions of the final review (B26), server side: reading every row of a long list. The database hands
// out at most a page of rows for one call, so a shop with thousands of pieces is read page by page; a stock-take or a stock value
// that silently stopped at the first page would be wrong.
import { restAsService } from "@/lib/poster-server";

const PAGE = 1000;

/**
 * Every row of `pathAndQuery` (which must have a fixed order and no limit / offset of its own), up to `max`. `complete` is false
 * when a page could not be read or the list is longer than `max`: the caller says so instead of showing a short list as whole.
 */
export async function allRows<T>(pathAndQuery: string, max = 30000): Promise<{ rows: T[]; complete: boolean }> {
  const rows: T[] = [];
  for (let offset = 0; offset < max; offset += PAGE) {
    const r = await restAsService<T[]>(`${pathAndQuery}&limit=${PAGE}&offset=${offset}`);
    if (!r.ok || !Array.isArray(r.data)) return { rows, complete: false };
    rows.push(...r.data);
    if (r.data.length < PAGE) return { rows, complete: true };
  }
  return { rows, complete: false };
}
