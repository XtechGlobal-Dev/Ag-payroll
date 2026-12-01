import Link from "next/link";
import type { Role } from "@server/auth/constants";
import { BuildingIcon, ChartIcon, FileIcon, GearIcon, GridIcon, PeopleIcon, WalletIcon } from "@/components/ui/icons";

interface NavItem {
  href?: string; // no href = not built yet (shown with a "Soon" tag)
  label: string;
  icon: React.ReactNode;
}

const NAV: Record<Role, NavItem[]> = {
  company: [
    { href: "/", label: "Dashboard", icon: <GridIcon /> },
    { href: "/payroll", label: "Pay runs", icon: <WalletIcon /> },
    { href: "/employees", label: "Employees", icon: <PeopleIcon /> },
    { label: "Reports", icon: <FileIcon /> },
    { label: "Settings", icon: <GearIcon /> },
  ],
  ca: [
    { href: "/ca", label: "Dashboard", icon: <GridIcon /> },
    { href: "/ca/companies", label: "Companies", icon: <BuildingIcon /> },
    { label: "Reports", icon: <ChartIcon /> },
    { label: "Settings", icon: <GearIcon /> },
  ],
  super_admin: [
    { href: "/super-admin", label: "Dashboard", icon: <GridIcon /> },
    { label: "Reports", icon: <ChartIcon /> },
    { label: "Settings", icon: <GearIcon /> },
  ],
};

/** White side nav for every signed-in page. `active` is the href of the current section. */
export function Sidebar({ role, active }: { role: Role; active: string }) {
  return (
    <aside className="side" aria-label="Main navigation">
      <Link href={NAV[role][0].href ?? "/"} className="logo" aria-label="TAXUP home">
        <i>T</i>TAXUP
      </Link>
      <nav className="snav-list">
        {NAV[role].map((item) =>
          item.href ? (
            <Link key={item.label} href={item.href} className={`snav${item.href === active ? " active" : ""}`} aria-current={item.href === active ? "page" : undefined}>
              {item.icon}
              {item.label}
            </Link>
          ) : (
            <span key={item.label} className="snav soon" aria-disabled="true" title="Coming soon">
              {item.icon}
              {item.label}
              <em>Soon</em>
            </span>
          ),
        )}
      </nav>
      <div className="note">
        <i>T</i>
        <b>Learning prototype</b>
        Demo payroll data, General Retail Industry Award 2020.
      </div>
    </aside>
  );
}
