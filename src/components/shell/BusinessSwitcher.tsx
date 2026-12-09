"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Duo } from "@/components/ui/duo-icons";
import type { ShellNav } from "./nav-types";

/** Accountant Genie, whose client list is "All businesses" (Payroll itself has no list of every business). */
const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/** Closes a <details> menu on a click or tab outside it and on Escape (focus goes back to its summary). */
function useDismiss(ref: React.RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const close = () => {
      if (ref.current?.open) ref.current.open = false;
    };
    const onOutside = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        close();
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref]);
}

/**
 * The business block on the left of a business page's header card (user request 2026-12-08, from a reference
 * image): a back button (the previous page in this tab, user request 2026-12-08), the business's initials in its
 * colour and its name (this is the chooser: a click opens the list), then its ABN and tags (entity type, state).
 * The chooser's menu (user request 2026-12-09, from a reference image): the search box at the top with the focus,
 * then a row per business (its initials in its colour, its name, a tick on the open one; six at a time, more
 * scroll), then "All businesses", which opens Accountant Genie's client list. Picking one opens it.
 */
export function BusinessSwitcher({ nav }: { nav: ShellNav }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const router = useRouter();
  // read after the first draw (the server can't know the tab's history), so the button starts enabled
  const [canBack, setCanBack] = useState(true);
  useEffect(() => setCanBack(window.history.length > 1), []);
  useDismiss(ref);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };
  const name = nav.org ? nav.org.name : "Choose a business";
  /** The open business (its colour, ABN and tags); none found = blue, no details. */
  const current = nav.businesses.find((b) => b.id === nav.org?.id) ?? { tone: 0, abn: "", tags: [] as string[] };
  const q = query.trim().toLowerCase();
  const shown = q ? nav.businesses.filter((b) => b.name.toLowerCase().includes(q)) : nav.businesses;
  return (
    <div className="bh">
      {/* Back to wherever the person came from, like the browser's back button; not a link to all businesses
          (user request 2026-12-08). A tab opened straight on this page has nowhere to go back to, so it is off. */}
      <button type="button" className="bh-back" aria-label="Go back" title={canBack ? "Go back" : "Nothing to go back to"} disabled={!canBack} onClick={() => router.back()}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 3.5 5.5 8l4.5 4.5" />
        </svg>
      </button>
      {/* The page's heading for the document outline; the visible one is the chooser below. */}
      <h1 className="sr">{name}</h1>
      <details
        ref={ref}
        className="org-menu"
        onToggle={(e) => {
          if (e.currentTarget.open) search.current?.focus();
          else setQuery("");
        }}
      >
        <summary className="org-btn" title={nav.org ? `${name}: switch business` : name} aria-label={nav.org ? `Business: ${name}. Switch business` : name}>
          <span className={`org-av g${current.tone}`} aria-hidden="true">
            {initials(name)}
          </span>
          <span className="org-label">
            <span className="org-name">{name}</span>
            <svg className="chev" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m3 5 4 4 4-4" />
            </svg>
          </span>
        </summary>
        <div className="org-pop">
          <label className="org-search">
            <Duo name="search" size={16} line />
            <span className="sr">Search businesses</span>
            <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search businesses..." />
          </label>
          <div className="org-list">
            {shown.map((b) => {
              const on = b.id === nav.org?.id;
              return (
                <Link key={b.id} href={`/o/${b.id}`} className={`org-item${on ? " on" : ""}`} title={b.meta ? `${b.name} (${b.meta})` : b.name} aria-current={on ? "page" : undefined} onClick={close}>
                  <span className={`org-av sm g${b.tone}`} aria-hidden="true">
                    {initials(b.name)}
                  </span>
                  <b>{b.name}</b>
                  {on && (
                    <svg className="org-tick" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  )}
                </Link>
              );
            })}
            {!nav.businesses.length && <span className="org-empty">No businesses yet. Add them in Accountant Genie.</span>}
            {nav.businesses.length > 0 && !shown.length && <span className="org-empty">No business matches “{query.trim()}”.</span>}
          </div>
          {AG_URL && (
            <a className="org-all" href={`${AG_URL}/clients`} onClick={close}>
              All businesses
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </a>
          )}
        </div>
      </details>
      {nav.org && (
        <span className="bh-details">
          {current.abn && <span className="bh-abn num">ABN {current.abn}</span>}
          {current.abn && current.tags.length > 0 && <span className="bh-dot" aria-hidden="true" />}
          {current.tags.map((t) => (
            <span key={t} className="bh-tag">
              {t}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

/** "J. Whitlam Consulting" → "JW": the first letter of the first two words. */
function initials(name: string): string {
  const words = name.match(/[A-Za-z0-9]+/g) ?? [];
  return (words.slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase();
}
