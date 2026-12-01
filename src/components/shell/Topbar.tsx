import { BellIcon } from "@/components/ui/icons";
import { UserMenu, type MenuUser } from "./UserMenu";

/** White bar across the top of the main column: page title, alerts bell, user menu. */
export function Topbar({ title, user, alerts = 0, alertsLabel = "Items that need attention" }: { title: string; user: MenuUser; alerts?: number; alertsLabel?: string }) {
  return (
    <header className="topbar">
      <h1 className="topbar-title">{title}</h1>
      <span className="grow" />
      <span className="bell" title={alerts ? `${alerts} ${alertsLabel.toLowerCase()}` : alertsLabel} aria-label={`${alerts} ${alertsLabel}`}>
        <BellIcon />
        <b hidden={!alerts}>{alerts}</b>
      </span>
      <UserMenu user={user} />
    </header>
  );
}
