import type { SessionUser } from "@server/auth/dal";
import { SessionWatch } from "./SessionWatch";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { menuUser } from "./menu-user";

/** Edge-to-edge shell for the dashboards and admin pages: navy side nav | top bar + grey work area. */
export function AppShell({
  user,
  orgId,
  active,
  title,
  alerts,
  alertsLabel,
  children,
}: {
  user: SessionUser;
  /** The business being worked on; none on the firm's home and admin pages. */
  orgId?: string;
  active: string;
  title: string;
  alerts?: number;
  alertsLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="shell two">
      <Sidebar orgId={orgId} staff={user.staff} active={active} />
      <div className="mainwrap">
        <Topbar title={title} alerts={alerts} alertsLabel={alertsLabel} user={menuUser(user)} />
        <main className="workarea">{children}</main>
      </div>
      <SessionWatch userId={user.id} />
    </div>
  );
}
