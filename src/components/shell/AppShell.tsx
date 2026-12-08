import type { ReactNode } from "react";
import type { SessionUser } from "@server/auth/dal";
import { BusinessSwitcher } from "./BusinessSwitcher";
import { menuUser } from "./menu-user";
import { shellNav } from "./shell-data";
import { SideNav } from "./SideNav";

/**
 * The page frame for the signed-in pages that aren't the pay run screen (businesses, admin, a business's home and
 * its employees): the side bar, and beside it the page column: the artifact's page header (crumbs, title, sub
 * line, actions), then the page's cards in the container. Accountant Genie's theme. On a business's pages the
 * header holds only the business chooser (`BusinessSwitcher`) and the actions: no crumbs, title or sub line (user
 * request 2026-12-08), so `crumbs`, `title` and `sub` only apply without `org`.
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
  const nav = await shellNav(user, active, org);
  return (
    <div className="appframe">
      <SideNav nav={nav} user={menuUser(user)} alerts={alerts} alertsLabel={alertsLabel} />
      <div className="appmain">
        {bare ? (
          children
        ) : (
          <>
            <div className={`page-header${org ? " biz" : ""}`}>
              <div className="page-header-inner px">
                {org ? (
                  <BusinessSwitcher nav={nav} />
                ) : (
                  <div>
                    {crumbs && <div className="crumbs">{crumbs}</div>}
                    <h1>{title}</h1>
                    {sub && <div className="page-sub">{sub}</div>}
                  </div>
                )}
                {actions && <div className="page-actions">{actions}</div>}
              </div>
            </div>
            <main className={`container px${org ? " flush" : ""}`}>{children}</main>
          </>
        )}
      </div>
    </div>
  );
}

/** Whose business this is, for the sub line: the firm, archived, or seen as Accountant Genie staff. */
export function orgNote(a: { viaStaff: boolean; archived: boolean; firmName: string }): string {
  if (a.viaStaff) return `${a.firmName || "Another firm"} · seen as Accountant Genie staff`;
  if (a.archived) return `Archived in Accountant Genie · ${a.firmName}`;
  return `Client of ${a.firmName}`;
}
