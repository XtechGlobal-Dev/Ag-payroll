"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { BusinessSwitcher } from "./BusinessSwitcher";
import type { ShellNav } from "./nav-types";
import { SideNav, sidePages } from "./SideNav";
import type { MenuUser } from "./UserMenu";

interface Shell {
  nav: ShellNav;
  canEdit: boolean;
  setAlerts: (n: number) => void;
}
const ShellContext = createContext<Shell | null>(null);

/** The frame the page is in; null outside a business (and while Payroll itself is opening). */
export const useShell = (): Shell | null => useContext(ShellContext);

/** The side bar's row for an address: the longest match, so a page under Employees marks Employees. */
export function rowFor(path: string, base: string): string {
  // the pay run screen and one pay run belong to the list of them
  if (path === `${base}/pay-runs` || path.startsWith(`${base}/pay-runs/`)) return `${base}/pay-runs/all`;
  // setting payroll up belongs to its settings
  if (path === `${base}/setup`) return `${base}/settings`;
  return (
    sidePages(base)
      .slice(1)
      .flatMap((r) => [r.href, ...(r.pages ?? []).map((p) => p.href)])
      .filter((href) => path === href || path.startsWith(`${href}/`))
      .sort((a, b) => b.length - a.length)[0] ?? base
  );
}

/**
 * A business's frame: the side bar and the column the page goes in. It sits in the business's layout, so it stays put
 * while the pages inside it change (user request 2026-12-11: the whole screen used to jump on every click, because
 * each page and each loading outline drew its own side bar). The header is drawn by each page (`BizHeader`), from
 * the same details, because the pay run screen keeps it beside its docked panel.
 */
export function ShellFrame({ nav: given, user, canEdit, alerts, children }: { nav: ShellNav; user: MenuUser; canEdit: boolean; /** Employees that need attention, when the business was opened. */ alerts: number; children: ReactNode }) {
  const path = usePathname() ?? "";
  const base = `/o/${given.org?.id ?? ""}`;
  const active = rowFor(path, base);
  const nav = useMemo(() => ({ ...given, active }), [given, active]);
  // what an open page has counted since, until the layout itself is read again
  const [live, setLive] = useState<{ from: number; n: number } | null>(null);
  const setAlerts = useCallback((n: number) => setLive({ from: alerts, n }), [alerts]);
  const main = useRef<HTMLDivElement>(null);
  useHeldScroll(main, path);
  const shell = useMemo(() => ({ nav, canEdit, setAlerts }), [nav, canEdit, setAlerts]);
  return (
    <ShellContext value={shell}>
      <div className="appframe">
        <SideNav nav={nav} user={user} alerts={live?.from === alerts ? live.n : alerts} alertsLabel="Employees need attention" />
        <div className="appmain" ref={main}>
          {children}
        </div>
      </div>
    </ShellContext>
  );
}

/** The tabs, filters and page numbers that change what is under them without leaving the page. */
const SWITCHES = ".seg button, .edt-tabs button, .edt-tabs a, .lv-chips button, .pgr button";

/**
 * A tab whose page is shorter than the one before doesn't jerk the window back up: the page keeps enough height for
 * the place it is scrolled to, and gives it back as the person scrolls up.
 */
function useHeldScroll(main: RefObject<HTMLDivElement | null>, path: string): void {
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    let held = 0;
    const hold = (y: number) => {
      held = y;
      el.style.minHeight = y > 0 ? `${y + window.innerHeight - (el.getBoundingClientRect().top + window.scrollY)}px` : "";
    };
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element).closest?.(SWITCHES)) hold(window.scrollY);
    };
    const onScroll = () => {
      if (window.scrollY < held) hold(window.scrollY);
    };
    el.addEventListener("click", onClick, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.style.minHeight = "";
      el.removeEventListener("click", onClick, true);
      window.removeEventListener("scroll", onScroll);
    };
  }, [main, path]);
}

/** A page's own count for the side bar's bell. */
export function useShellAlerts(n: number | undefined): void {
  const set = useShell()?.setAlerts;
  useEffect(() => {
    if (n !== undefined) set?.(n);
  }, [n, set]);
}
export function ShellAlerts({ n }: { n: number }) {
  useShellAlerts(n);
  return null;
}

/** A business page's header: the business chooser and the page's buttons. */
export function BizHeader({ actions }: { actions?: ReactNode }) {
  const shell = useShell();
  if (!shell) return null;
  return (
    <div className="page-header biz">
      <div className="page-header-inner px">
        <BusinessSwitcher nav={shell.nav} />
        {actions && <div className="page-actions">{actions}</div>}
      </div>
    </div>
  );
}
