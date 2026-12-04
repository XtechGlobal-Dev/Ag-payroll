import type { ReactNode } from "react";
import type { SessionUser } from "@server/auth/dal";
import { menuUser } from "./menu-user";
import { shellNav } from "./shell-data";
import { TopNav } from "./TopNav";

/**
 * The artifact's page frame for the signed-in pages that aren't the pay run screen (businesses, admin, a
 * business's home and its employees): top bar, page header (crumbs, title, sub line, actions), then the
 * page's cards in the container. Accountant Genie's theme.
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
  children,
}: {
  user: SessionUser;
  /** The business being worked on; none on the firm's home and admin pages. */
  org?: { id: string; name: string };
  /** Href of this page (highlights the tab). */
  active: string;
  title: ReactNode;
  crumbs?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  alerts?: number;
  alertsLabel?: string;
  children: ReactNode;
}) {
  const nav = await shellNav(user, active, org);
  return (
    <div className="appframe">
      <TopNav nav={nav} user={menuUser(user)} alerts={alerts} alertsLabel={alertsLabel} />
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
    </div>
  );
}

/** Whose business this is, for the sub line: the firm, archived, or seen as Accountant Genie staff. */
export function orgNote(a: { viaStaff: boolean; archived: boolean; firmName: string }): string {
  if (a.viaStaff) return `${a.firmName || "Another firm"} · seen as Accountant Genie staff`;
  if (a.archived) return `Archived in Accountant Genie · ${a.firmName}`;
  return `Client of ${a.firmName}`;
}
