import type { ReactNode } from "react";
import type { SessionUser } from "@server/auth/dal";
import { menuUser } from "./menu-user";
import { shellNav } from "./shell-data";
import { BizHeader, ShellAlerts } from "./ShellFrame";
import { SideNav } from "./SideNav";

/**
 * The page frame for the signed-in pages that aren't the pay run screen: the side bar, and beside it the page column:
 * the artifact's page header (crumbs, title, sub line, actions), then the page's cards in the container. Accountant
 * Genie's theme.
 * On a business's pages (`org`) the side bar is already there, in the business's layout (`ShellFrame`), so this adds
 * only the header and the container. That header holds the business chooser and the actions: no crumbs, title or sub
 * line (user request 2026-12-08), so `crumbs`, `title` and `sub` only apply without `org`.
 */
export async function AppShell({
  user,
  org,
  active,
  title,
  crumbs,
  sub,
  actions,
  alerts,
  alertsLabel,
  bare = false,
  children,
}: {
  user: SessionUser;
  /** The business being worked on; none on the firm's home and admin pages. */
  org?: { id: string; name: string };
  /** Href of this page (highlights its link in the side bar). */
  active: string;
  /** The page header's title; not needed with `bare` or `org` (the business chooser is the heading then). */
  title?: ReactNode;
  crumbs?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  alerts?: number;
  alertsLabel?: string;
  /** The page draws its own header and `<main>` (the businesses page's masthead): only the side bar is added. */
  bare?: boolean;
  children: ReactNode;
}) {
  if (org)
    return (
      <>
        <BizHeader actions={actions} />
        <main className="container px flush">{children}</main>
        {alerts !== undefined && <ShellAlerts n={alerts} />}
      </>
    );
  const nav = await shellNav(user, active);
  return (
    <div className="appframe">
      <SideNav nav={nav} user={menuUser(user)} alerts={alerts} alertsLabel={alertsLabel} />
      <div className="appmain">
        {bare ? (
          children
        ) : (
          <>
            <div className="page-header">
              <div className="page-header-inner px">
                <div>
                  {crumbs && <div className="crumbs">{crumbs}</div>}
                  <h1>{title}</h1>
                  {sub && <div className="page-sub">{sub}</div>}
                </div>
                {actions && <div className="page-actions">{actions}</div>}
              </div>
            </div>
            <main className="container px">{children}</main>
          </>
        )}
      </div>
    </div>
  );
}
