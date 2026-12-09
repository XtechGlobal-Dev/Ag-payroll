"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { BellIcon } from "@/components/ui/icons";
import { LAST_ORG_COOKIE, SIDE_COOKIE, type ShellNav } from "./nav-types";
import { SessionWatch } from "./SessionWatch";
import { SideGlide, sideMemo } from "./SideGlide";
import { UserMenu, type MenuUser } from "./UserMenu";

/** Accountant Genie's address, for the link back (public: it's only a link). Unset = no link. */
const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

export interface SideItem {
  href: string;
  label: string;
  icon: DuoName;
  tag?: string;
}

/** The staff row, and a business's pages. The loading outline (`ShellSkeleton`) draws the same rows. */
export const SIDE_ADMIN: SideItem = { href: "/admin", label: "Admin", icon: "sliders", tag: "staff" };
export const sidePages = (base: string): SideItem[] => [
  { href: base, label: "Overview", icon: "grid" },
  { href: `${base}/employees`, label: "Employees", icon: "users" },
  { href: `${base}/pay-runs`, label: "Payroll", icon: "note" },
];
export const SIDE_SOON = { label: "Reporting", icon: "draft" as DuoName };

/** A link's icon: a plain line drawing in the text's colour, no tile (user request 2026-12-08). */
export function SideIcon({ name }: { name: DuoName }) {
  return (
    <span className="side-ic" aria-hidden="true">
      <Duo name={name} size={18} stroke={1.8} line />
    </span>
  );
}

function NavLink({ item, active, onPick }: { item: SideItem; active: string; onPick: (href: string) => void }) {
  const on = item.href === active;
  return (
    <Link
      href={item.href}
      className={`side-link${on ? " active" : ""}`}
      aria-current={on ? "page" : undefined}
      title={item.label}
      onClick={(e) => {
        // a plain click opens it here: the highlight goes there at once, without waiting for the page
        if (!e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) onPick(item.href);
      }}
    >
      <SideIcon name={item.icon} />
      <span className="side-text">{item.label}</span>
      {item.tag && <em>{item.tag}</em>}
    </Link>
  );
}

/** The bell: a red dot when something needs attention; the words are its title and for screen readers. */
function Bell({ alerts, label }: { alerts: number; label: string }) {
  return (
    <span className={`side-bell${alerts ? " on" : ""}`} title={label}>
      <BellIcon />
      <span className="sr">{label}</span>
    </span>
  );
}

/**
 * The side bar (user request 2026-12-08: the navigation moved here from the top bar; its structure follows a
 * reference image the same day). Two floating white cards on the grey ground: the top card (logo, the bell and the
 * user menu), as tall as the page header card beside it; and the menu card (Admin for staff; under a "PAYROLL"
 * label, the open business's pages: Home, Employees, Payroll, Reporting; at its foot "Accountant Genie" as a light blue button),
 * with the round blue fold button on its right edge. The business chooser lives in the page header
 * (`BusinessSwitcher`). It folds to a rail of icons (the choice is kept in a cookie, so the server draws it right
 * the first time); folded, the bell and user menu move to the menu card's foot. Under 1000px it is a drawer opened
 * from a slim bar at the top. Every signed-in page uses it; it also watches the sign-in (SessionWatch).
 * Its motion (user request 2026-12-09): the open page's highlight slides from row to row (`SideGlide`), a clicked
 * row is highlighted at once, and the fold animates.
 */
export function SideNav({ nav, user, alerts, alertsLabel = "Items that need attention" }: { nav: ShellNav; user: MenuUser; alerts?: number; alertsLabel?: string }) {
  const [rail, setRail] = useState(nav.rail);
  const [open, setOpen] = useState(false);
  // The fold button was used on this page: from then on what comes into view fades in (not on the first paint).
  const [moved, setMoved] = useState(false);
  // The row just clicked, shown as the open one while its page loads. It counts only for the page it was clicked on.
  const [picked, setPicked] = useState<{ href: string; from: string } | null>(null);
  const shown = picked && picked.from === nav.active ? picked.href : nav.active;
  const pick = (href: string) => setPicked(href === nav.active ? null : { href, from: nav.active });
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  const base = nav.org ? `/o/${nav.org.id}` : null;
  const top: SideItem[] = nav.staff ? [SIDE_ADMIN] : [];
  const pages: SideItem[] = base ? sidePages(base) : [];
  const back = AG_URL ? (nav.org ? `${AG_URL}/clients/${encodeURIComponent(nav.org.id)}` : AG_URL) : null;
  const attention = alerts ? `${alerts} ${alertsLabel.charAt(0).toLowerCase()}${alertsLabel.slice(1)}` : "Nothing needs attention";

  const fold = () => {
    const next = !rail;
    setRail(next);
    setMoved(true);
    document.cookie = `${SIDE_COOKIE}=${next ? "rail" : "wide"}; path=/; max-age=31536000; samesite=lax`;
  };

  // Remember the open business, so opening Payroll (`/`) comes back to it next time.
  const orgId = nav.org?.id;
  useEffect(() => {
    if (orgId) document.cookie = `${LAST_ORG_COOKIE}=${encodeURIComponent(orgId)}; path=/; max-age=31536000; samesite=lax`;
  }, [orgId]);

  // The loading outline keeps the Admin row for staff, so the rows under it don't move while a page loads.
  useEffect(() => {
    sideMemo.staff = nav.staff;
  }, [nav.staff]);

  // A page that never arrived (the network dropped, the visit was stopped): the highlight goes back.
  useEffect(() => {
    if (!picked) return;
    const t = setTimeout(() => setPicked(null), 8000);
    return () => clearTimeout(t);
  }, [picked]);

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
        <Link href="/" className="brand" aria-label="Accountant Genie Payroll: home">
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
        className={`sidenav${rail ? " rail" : ""}${open ? " open" : ""}${moved ? " moved" : ""}`}
        aria-label="Main"
        onClick={(e) => {
          // a link was followed: the drawer has done its job
          if ((e.target as Element).closest("a")) setOpen(false);
        }}
      >
        {/* top card: logo, "Payroll", what needs attention and the user menu (as tall as the page header card) */}
        <div className="side-top">
          <Link href="/" className="brand" aria-label="Accountant Genie Payroll: home">
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand files, already the right size */}
            <img className="brand-full" src="/images/logo-full.png" alt="Accountant Genie" width={94} height={36} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="brand-mark" src="/images/logo-mark.png" alt="Accountant Genie" width={34} height={34} />
          </Link>
          <span className="grow" />
          <span className="side-tools">
            {alerts !== undefined && <Bell alerts={alerts} label={attention} />}
            <UserMenu user={user} />
          </span>
          <button ref={closer} type="button" className="side-btn side-close" aria-label="Close the menu" onClick={() => setOpen(false)}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
              <path d="m4.5 4.5 9 9m0-9-9 9" />
            </svg>
          </button>
        </div>

        {/* the round fold button sits on the menu card's right edge */}
        <button type="button" className="side-fold" aria-label={rail ? "Widen the side bar" : "Fold the side bar to icons"} aria-pressed={rail} title={rail ? "Widen" : "Fold to icons"} onClick={fold}>
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 4.5 6.5 9l4.5 4.5" />
          </svg>
        </button>

        {/* menu card: the pages, then the way back to Accountant Genie at its foot */}
        <div className="side-body">
        {top.length > 0 && (
          <>
            <p className="side-label" id="side-overview">
              Overview
            </p>
            <nav className="side-nav" aria-labelledby="side-overview">
              {top.map((item) => (
                <NavLink key={item.href} item={item} active={shown} onPick={pick} />
              ))}
            </nav>
          </>
        )}

        <p className="side-label" id="side-business">
          Payroll
        </p>
        {base ? (
          <nav className="side-nav" aria-labelledby="side-business">
            {pages.map((item) => (
              <NavLink key={item.href} item={item} active={shown} onPick={pick} />
            ))}
            <span className="side-link soon" aria-disabled="true" title="Reporting: coming soon">
              <SideIcon name={SIDE_SOON.icon} />
              <span className="side-text">{SIDE_SOON.label}</span>
              <em>Soon</em>
            </span>
          </nav>
        ) : (
          <p className="side-hint">Open a business to see its home, employees and payroll.</p>
        )}

        <span className="grow" />

        {/* folded to icons, the top card has no room: the bell and the user menu sit here instead */}
        <span className="side-railtools">
          {alerts !== undefined && <Bell alerts={alerts} label={attention} />}
          <UserMenu user={user} />
        </span>
        {back && (
          <a className="side-cta" href={back} title="Back to Accountant Genie">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 8H2m4-4L2 8l4 4" />
            </svg>
            <span className="side-text">Accountant Genie</span>
          </a>
        )}
        {/* the moving highlights behind the rows */}
        <SideGlide at={shown} rail={rail} />
        </div>
      </aside>
      <SessionWatch userId={user.id} />
    </>
  );
}
