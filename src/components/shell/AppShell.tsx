import type { SessionUser } from "@server/auth/dal";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

/** Edge-to-edge shell for the dashboards and admin pages: white side nav | top bar + grey work area. */
export function AppShell({
  user,
  active,
  title,
  alerts,
  alertsLabel,
  children,
}: {
  user: SessionUser;
  active: string;
  title: string;
  alerts?: number;
  alertsLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="shell two">
      <Sidebar role={user.role} active={active} />
      <div className="mainwrap">
        <Topbar title={title} alerts={alerts} alertsLabel={alertsLabel} user={{ name: user.name, email: user.email, role: user.role, org: user.firmName ?? user.companyName }} />
        <main className="workarea">{children}</main>
      </div>
    </div>
  );
}
