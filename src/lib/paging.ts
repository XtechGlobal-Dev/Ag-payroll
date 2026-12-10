/**
 * A long list shown a page at a time (the Employees page's three lists, user request 2026-12-10). Pure, so it is
 * tested (`tests/paging.test.ts`).
 */

/** How many rows a page can hold; the first is the default. */
export const PAGE_SIZES = [10, 25, 50] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** `?per=` from the address: one of the sizes, else the default. */
export function readPageSize(v: string | null | undefined): PageSize {
  const n = Number(v);
  return (PAGE_SIZES as readonly number[]).includes(n) ? (n as PageSize) : PAGE_SIZES[0];
}

export interface PageCut {
  /** The page shown, from 1; a page past the end (a search made the list shorter) becomes the last one. */
  page: number;
  /** How many pages there are; 1 for an empty list. */
  pages: number;
  /** The rows to show: `list.slice(from, to)`. */
  from: number;
  to: number;
}

/** Which rows of a list of `total` the asked-for page holds. `asked` is `?page=` as written, so anything can be in it. */
export function cutPage(total: number, asked: string | number | null | undefined, per: number): PageCut {
  const pages = Math.max(1, Math.ceil(total / per));
  const n = Math.floor(Number(asked));
  const page = Number.isFinite(n) ? Math.min(Math.max(n, 1), pages) : 1;
  const from = (page - 1) * per;
  return { page, pages, from, to: Math.min(from + per, total) };
}

/**
 * The page buttons to draw: every page up to seven, else the first, the last and the ones around the open page,
 * with 0 for a gap ("…"). Always seven places once there are more than seven pages, so the buttons don't shift.
 */
export function pageButtons(page: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 0, pages];
  if (page >= pages - 3) return [1, 0, pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, 0, page - 1, page, page + 1, 0, pages];
}
