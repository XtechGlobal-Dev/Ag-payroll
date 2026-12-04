"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { BellIcon, ChevronDownIcon } from "@/components/ui/icons";
import type { ShellNav } from "./nav-types";
import { SessionWatch } from "./SessionWatch";
import { UserMenu, type MenuUser } from "./UserMenu";

/** Accountant Genie's address, for the link back (public: it's only a link). Unset = no link. */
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

interface Tab {
  href: string;
  label: string;
}

/** The artifact's business button (`.org-btn`): the open business, and a menu of the firm's others. */
function BusinessSwitcher({ nav, tabs }: { nav: ShellNav; tabs: Tab[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useDismiss(ref);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };
  const current = nav.org?.id;
  return (
    <details ref={ref} className="org-menu">
      <summary className="org-btn" aria-label={nav.org ? `Business: ${nav.org.name}. Switch business` : "Choose a business"}>
        <span className="org-name">{nav.org ? nav.org.name : "Choose a business"}</span>
        <ChevronDownIcon />
      </summary>
      <div className="org-pop" role="menu">
        {/* Small screens hide the tabs (as the artifact does), so the switcher carries them there. */}
        {tabs.length > 0 && (
          <div className="org-tabs">
            {tabs.map((t) => (
              <Link key={t.href} href={t.href} className={`org-item${t.href === nav.active ? " on" : ""}`} role="menuitem" onClick={close}>
                {t.label}
              </Link>
            ))}
            <div className="org-sep" role="separator" />
          </div>
        )}
        <Link href="/" className="org-item" role="menuitem" onClick={close}>
          All businesses
        </Link>
        {nav.staff && (
          <Link href="/admin" className="org-item" role="menuitem" onClick={close}>
            Admin <em>staff</em>
          </Link>
        )}
        <div className="org-sep" role="separator" />
        <div className="org-list">
          {nav.businesses.map((b) => (
            <Link
              key={b.id}
              href={`/o/${b.id}`}
              className={`org-item${b.id === current ? " on" : ""}`}
              role="menuitem"
              aria-current={b.id === current ? "page" : undefined}
              onClick={close}
            >
              {b.name}
              {b.archived && <em>Archived</em>}
            </Link>
          ))}
          {!nav.businesses.length && <span className="org-empty">No businesses yet. Add them in Accountant Genie.</span>}
        </div>
      </div>
    </details>
  );
}

/**
 * The artifact's top bar on Accountant Genie's navy: logo, business switcher, the business's tabs
 * (Home · Employees · Payroll · Reporting), and on the right the way back to Accountant Genie, the
 * alerts bell and the user menu. Every signed-in page uses it; it also watches the sign-in (SessionWatch).
 */
export function TopNav({ nav, user, alerts, alertsLabel = "Items that need attention" }: { nav: ShellNav; user: MenuUser; alerts?: number; alertsLabel?: string }) {
  const base = nav.org ? `/o/${nav.org.id}` : null;
  const tabs: Tab[] = base
    ? [
        { href: base, label: "Home" },
        { href: `${base}/employees`, label: "Employees" },
        { href: `${base}/pay-runs`, label: "Payroll" },
      ]
    : [];
  const back = AG_URL ? (nav.org ? `${AG_URL}/clients/${encodeURIComponent(nav.org.id)}` : AG_URL) : null;

  return (
    <>
      <div className="demo-banner px">Learning prototype · demo payroll data, General Retail Industry Award 2020. Pay runs aren&apos;t lodged with the ATO.</div>
      <header className="topbar">
        <div className="topbar-inner px">
          <Link href="/" className="brand" aria-label="Accountant Genie Payroll: all businesses">
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
            <img src="/images/logo-full-dark.png" alt="Accountant Genie" width={120} height={46} />
            <span className="brand-app">Payroll</span>
          </Link>
          <BusinessSwitcher nav={nav} tabs={tabs} />
          {base && (
            <nav className="mainnav" aria-label="Main">
              {tabs.map((t) => (
                <Link key={t.href} href={t.href} className={`nav-item${t.href === nav.active ? " active" : ""}`} aria-current={t.href === nav.active ? "page" : undefined}>
                  {t.label}
                </Link>
              ))}
              <span className="nav-item soon" aria-disabled="true" title="Coming soon">
                Reporting <em>Soon</em>
              </span>
            </nav>
          )}
          <span className="grow" />
          {back && (
            <a className="top-back" href={back}>
              <span aria-hidden="true">←</span> Accountant Genie
            </a>
          )}
          {alerts !== undefined && (
            <span className="bell" title={alerts ? `${alerts} ${alertsLabel.toLowerCase()}` : alertsLabel} aria-label={`${alerts} ${alertsLabel}`}>
              <BellIcon />
              <b hidden={!alerts}>{alerts}</b>
            </span>
          )}
          <UserMenu user={user} />
        </div>
      </header>
      <SessionWatch userId={user.id} />
    </>
  );
}
