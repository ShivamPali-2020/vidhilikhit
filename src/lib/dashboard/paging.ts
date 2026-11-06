/**
 * Paging the dashboard's lists (docs/supabase/SKILL.md → Lists at scale).
 * Supabase's API returns at most 1,000 rows per request, so a list that can
 * grow comes from the database a page at a time (its search, filters and
 * totals worked out there), and the few lists that stay small are read in
 * full, 1,000 at a time.
 */

/** Rows the dashboard shows at once; "Load more" adds as many again. */
export const PAGE_SIZE = 50;

/** The most rows the API returns for one request (`max_rows` in `supabase/config.toml`). */
const API_ROWS = 1000;

/**
 * Every row of a list that stays small (campaigns, offers, reviews), read
 * 1,000 at a time; `read` asks for one range (`.range(from, to)`), in a
 * stable order.
 */
export const readAll = async <T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
  const rows: T[] = [];
  for (let from = 0; ; from += API_ROWS) {
    const { data, error } = await read(from, from + API_ROWS - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < API_ROWS) return rows;
  }
};

/** The `total` a paged database function gives on each row (0 when there's none). */
export const totalOf = (rows: readonly { total: number }[]): number => Number(rows[0]?.total ?? 0);
