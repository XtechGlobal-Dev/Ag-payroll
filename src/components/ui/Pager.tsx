"use client";

import type { ReactNode } from "react";
import { PAGE_SIZES, pageButtons, type PageCut, type PageSize } from "@/lib/paging";

const Chev = ({ back = false }: { back?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={back ? { transform: "rotate(180deg)" } : undefined}>
    <path d="m6 3.5 4.5 4.5L6 12.5" />
  </svg>
);

/**
 * The foot of a list shown a page at a time (user request 2026-12-10: "add pagination, everywhere this list is";
 * the look is mine): what is showing ("Showing 11–20 of 26 employees."), the rows per page (10, 25, 50) and the
 * pages (Previous, the page numbers, Next). The rules are in `src/lib/paging.ts`. The list's owner keeps the page
 * and the size (in the address) and passes the cut it made with `cutPage`.
 */
export function Pager({
  total,
  cut,
  per,
  nouns,
  onPage,
  onPer,
  stop = ".",
  children,
}: {
  /** How many rows the list has, after its search. */
  total: number;
  cut: PageCut;
  per: PageSize;
  /** What a row is: ["employee", "employees"]. */
  nouns: readonly [string, string];
  onPage: (page: number) => void;
  onPer: (per: PageSize) => void;
  /** What ends "Showing …": a full stop, or nothing. */
  stop?: string;
  /** More words after "Showing …" (a note, how many are ticked). */
  children?: ReactNode;
}) {
  const { page, pages, from, to } = cut;
  const what = total === 1 ? nouns[0] : nouns[1];
  return (
    <div className="pgr">
      <p className="pgr-info" role="status">
        <b>{total > per ? `Showing ${from + 1}–${to} of ${total} ${what}${stop}` : `Showing ${total} ${what}${stop}`}</b>
        {children}
      </p>
      {total > 0 && (
        <>
          <div className="pgr-per" role="group" aria-label="Rows per page">
            <span aria-hidden="true">Rows per page</span>
            {PAGE_SIZES.map((n) => (
              <button key={n} type="button" className="num" aria-pressed={per === n} aria-label={`${n} rows per page`} onClick={() => per !== n && onPer(n)}>
                {n}
              </button>
            ))}
          </div>
          <nav className="pgr-nav" aria-label="Pages">
            <button type="button" className="pgr-step" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
              <Chev back />
              <span>Previous</span>
            </button>
            {pageButtons(page, pages).map((n, i) =>
              n ? (
                <button key={n} type="button" className="num" aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} onClick={() => n !== page && onPage(n)}>
                  {n}
                </button>
              ) : (
                <span key={`gap${i}`} className="pgr-gap" aria-hidden="true">
                  …
                </span>
              ),
            )}
            <button type="button" className="pgr-step" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}>
              <span>Next</span>
              <Chev />
            </button>
          </nav>
        </>
      )}
    </div>
  );
}
