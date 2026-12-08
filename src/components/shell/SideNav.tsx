"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { BellIcon } from "@/components/ui/icons";
import { SIDE_COOKIE, type ShellNav, type SwitchItem } from "./nav-types";
import { SessionWatch } from "./SessionWatch";
import { UserMenu, type MenuUser } from "./UserMenu";

/** Accountant Genie's address, for the link back (public: it's only a link). Unset = no link. */
const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/** With more businesses than this, the chooser gets a search box. */
const SEARCH_FROM = 6;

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

/** A business's small coloured tile: the same picture and colour as on its card. */
function Tile({ item }: { item: Pick<SwitchItem, "icon" | "tone"> }) {
  return (
    <span className={`org-tile g${item.tone}`} aria-hidden="true">
      <Duo name={item.icon} size={16} />
    </span>
  );
}

/**
 * The business chooser (`.org-btn`): the open business with its tile, and a menu of the firm's businesses (a
 * heading with their count, a search box once there are more than a handful, then one row each: tile, name and a
 * small line with its entity type and state). The menu is as wide as the side bar. Picking one opens it.
 */
function BusinessSwitcher({ nav }: { nav: ShellNav }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  useDismiss(ref);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };
  const current = nav.org ? (nav.businesses.find((b) => b.id === nav.org?.id) ?? { icon: "case" as const, tone: 0 }) : null;
  const q = query.trim().toLowerCase();
  const shown = q ? nav.businesses.filter((b) => b.name.toLowerCase().includes(q)) : nav.businesses;
  const searchable = nav.businesses.length > SEARCH_FROM;
  return (
    <details
      ref={ref}
      className="org-menu"
      onToggle={(e) => {
        if (e.currentTarget.open) search.current?.focus();
        else setQuery("");
      }}
    >
      <summary className="org-btn" title={nav.org ? nav.org.name : "Choose a business"} aria-label={nav.org ? `Business: ${nav.org.name}. Switch business` : "Choose a business"}>
        {current ? (
          <Tile item={current} />
        ) : (
          <span className="org-tile g0" aria-hidden="true">
            <Duo name="case" size={16} />
          </span>
        )}
        <span className="org-name">
          <b>{nav.org ? nav.org.name : "Choose a business"}</b>
          <small>{nav.org ? "Switch business" : `${nav.businesses.length} to pick from`}</small>
        </span>
        <svg className="chev" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 5 4 4 4-4" />
        </svg>
      </summary>
      <div className="org-pop">
        <p className="org-head">
          Your businesses <b>{nav.businesses.length}</b>
        </p>
        {searchable && (
          <label className="org-search">
            <Duo name="search" size={16} />
            <span className="sr">Find a business</span>
            <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a business" />
          </label>
        )}
        <div className="org-list">
          {shown.map((b) => (
            <Link key={b.id} href={`/o/${b.id}`} className={`org-item${b.id === nav.org?.id ? " on" : ""}`} title={b.name} aria-current={b.id === nav.org?.id ? "page" : undefined} onClick={close}>
              <Tile item={b} />
              <span className="org-item-name">
                <b>{b.name}</b>
                {b.meta && <small>{b.meta}</small>}
              </span>
            </Link>
          ))}
          {!nav.businesses.length && <span className="org-empty">No businesses yet. Add them in Accountant Genie.</span>}
          {nav.businesses.length > 0 && !shown.length && <span className="org-empty">No business matches “{query.trim()}”.</span>}
        </div>
      </div>
    </details>
  );
}

interface Item {
  href: string;
  label: string;
  icon: DuoName;
  /** The colour of its tile (`.g0`–`.g5`, `.g-slate`). */
  tone: string;
  tag?: string;
}

function NavLink({ item, active }: { item: Item; active: string }) {
  const on = item.href === active;
  return (
    <Link href={item.href} className={`side-link${on ? " active" : ""}`} aria-current={on ? "page" : undefined} title={item.label}>
      <span className={`side-ic ${item.tone}`} aria-hidden="true">
        <Duo name={item.icon} size={15} stroke={2.1} />
      </span>
      <span className="side-text">{item.label}</span>
      {item.tag && <em>{item.tag}</em>}
    </Link>
  );
}

/**
 * The side bar (user request 2026-12-08: the navigation moved here from the top bar). Logo and "Payroll"; the
 * overview links (Businesses, and Admin for staff); the business chooser with the open business's pages (Home,
 * Employees, Payroll, Reporting); and at the foot what needs attention, the way back to Accountant Genie and the
 * user menu. It folds to a rail of icons (the choice is kept in a cookie, so the server draws it right the first
 * time). Under 1000px it is a drawer opened from a slim bar at the top. Every signed-in page uses it; it also
 * watches the sign-in (SessionWatch).
 */
export function SideNav({ nav, user, alerts, alertsLabel = "Items that need attention" }: { nav: ShellNav; user: MenuUser; alerts?: number; alertsLabel?: string }) {
  const [rail, setRail] = useState(nav.rail);
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  const base = nav.org ? `/o/${nav.org.id}` : null;
  const live = nav.businesses.filter((b) => !b.archived).length;
  const top: Item[] = [
    { href: "/", label: "Businesses", icon: "tower", tone: "g0", tag: live ? String(live) : undefined },
    ...(nav.staff ? [{ href: "/admin", label: "Admin", icon: "sliders" as const, tone: "g-slate", tag: "staff" }] : []),
  ];
  const pages: Item[] = base
    ? [
        { href: base, label: "Home", icon: "grid", tone: "g5" },
        { href: `${base}/employees`, label: "Employees", icon: "users", tone: "g3" },
        { href: `${base}/pay-runs`, label: "Payroll", icon: "note", tone: "g1" },
      ]
    : [];
  const back = AG_URL ? (nav.org ? `${AG_URL}/clients/${encodeURIComponent(nav.org.id)}` : AG_URL) : null;
  const attention = alerts ? `${alerts} ${alertsLabel.charAt(0).toLowerCase()}${alertsLabel.slice(1)}` : "Nothing needs attention";

  const fold = () => {
    const next = !rail;
    setRail(next);
    document.cookie = `${SIDE_COOKIE}=${next ? "rail" : "wide"}; path=/; max-age=31536000; samesite=lax`;
  };

  // The drawer (small screens): Escape closes it; focus goes into it when it opens and back to the menu button after.
  useEffect(() => {
    if (!open) return;
    closer.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const button = opener.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [open]);

  return (
    <>
      <header className="mobilebar">
        <button ref={opener} type="button" className="side-btn" aria-label="Open the menu" aria-expanded={open} aria-controls="sidenav" onClick={() => setOpen(true)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5.5h14M3 10h14M3 14.5h14" />
          </svg>
        </button>
        <Link href="/" className="brand" aria-label="Accountant Genie Payroll: all businesses">
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
          <img src="/images/logo-full.png" alt="Accountant Genie" width={83} height={32} />
        </Link>
        <span className="side-app">Payroll</span>
        <span className="grow" />
        {!!alerts && (
          <span className="side-count" title={attention}>
            <BellIcon />
            <b>{alerts}</b>
            <span className="sr">{attention}</span>
          </span>
        )}
      </header>
      {open && <div className="side-scrim" onClick={() => setOpen(false)} />}

      <aside
        id="sidenav"
        className={`sidenav${rail ? " rail" : ""}${open ? " open" : ""}`}
        aria-label="Main"
        onClick={(e) => {
          // a link was followed: the drawer has done its job
          if ((e.target as Element).closest("a")) setOpen(false);
        }}
      >
        <div className="side-top">
          <Link href="/" className="brand" aria-label="Accountant Genie Payroll: all businesses">
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand files, already the right size */}
            <img className="brand-full" src="/images/logo-full.png" alt="Accountant Genie" width={94} height={36} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="brand-mark" src="/images/logo-mark.png" alt="Accountant Genie" width={34} height={34} />
          </Link>
          <span className="side-app">Payroll</span>
          <button type="button" className="side-btn side-fold" aria-label={rail ? "Widen the side bar" : "Fold the side bar to icons"} aria-pressed={rail} title={rail ? "Widen" : "Fold to icons"} onClick={fold}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={rail ? "M7 4.5 11.5 9 7 13.5" : "M11 4.5 6.5 9l4.5 4.5"} />
            </svg>
          </button>
          <button ref={closer} type="button" className="side-btn side-close" aria-label="Close the menu" onClick={() => setOpen(false)}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
              <path d="m4.5 4.5 9 9m0-9-9 9" />
            </svg>
          </button>
        </div>

        <p className="side-label" id="side-overview">
          Overview
        </p>
        <nav className="side-nav" aria-labelledby="side-overview">
          {top.map((item) => (
            <NavLink key={item.href} item={item} active={nav.active} />
          ))}
        </nav>

        <p className="side-label" id="side-business">
          Business
        </p>
        <BusinessSwitcher nav={nav} />
        {base ? (
          <nav className="side-nav" aria-labelledby="side-business">
            {pages.map((item) => (
              <NavLink key={item.href} item={item} active={nav.active} />
            ))}
            <span className="side-link soon" aria-disabled="true" title="Reporting: coming soon">
              <span className="side-ic g4" aria-hidden="true">
                <Duo name="draft" size={15} stroke={2.1} />
              </span>
              <span className="side-text">Reporting</span>
              <em>Soon</em>
            </span>
          </nav>
        ) : (
          <p className="side-hint">Pick a business to open its home, employees and payroll.</p>
        )}

        <span className="grow" />

        {alerts !== undefined && (
          <div className={`side-link side-alert${alerts ? " on" : ""}`} title={attention}>
            <BellIcon />
            <span className="side-text">{alerts ? `${alerts} need attention` : "Nothing needs attention"}</span>
            {!!alerts && <b>{alerts}</b>}
          </div>
        )}
        {back && (
          <a className="side-link" href={back} title="Back to Accountant Genie">
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 8H2m4-4L2 8l4 4" />
            </svg>
            <span className="side-text">Accountant Genie</span>
          </a>
        )}
        <UserMenu user={user} />
      </aside>
      <SessionWatch userId={user.id} />
    </>
  );
}
