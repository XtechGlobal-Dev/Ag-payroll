import Link from "next/link";
import { BuildingIcon, FileIcon, GearIcon, GridIcon, PeopleIcon, ShieldIcon, WalletIcon } from "@/components/ui/icons";

interface NavItem {
  href?: string; // no href = not built yet (shown with a "Soon" tag)
  label: string;
  icon: React.ReactNode;
}

/**
 * The navigation for where the person is: the firm's businesses, or one business's payroll.
 * Accountant Genie staff also get the cross-firm admin view.
 */
function navFor(orgId: string | undefined, staff: boolean): NavItem[] {
  const firm: NavItem[] = [{ href: "/", label: "Businesses", icon: <BuildingIcon /> }];
  if (staff) firm.push({ href: "/admin", label: "Admin", icon: <ShieldIcon /> });
  if (!orgId) return firm;
  const base = `/o/${orgId}`;
  return [
    ...firm,
    { href: base, label: "Dashboard", icon: <GridIcon /> },
    { href: `${base}/pay-runs`, label: "Pay runs", icon: <WalletIcon /> },
    { href: `${base}/employees`, label: "Employees", icon: <PeopleIcon /> },
    { label: "Reports", icon: <FileIcon /> },
    { label: "Settings", icon: <GearIcon /> },
  ];
}

/** Accountant Genie's address, for the link back (public: it's only a link). Unset = no link. */
const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/**
 * Navy side nav for every signed-in page, as in Accountant Genie. `orgId` is the business being worked on
 * (none on the firm's home), `active` the href of the current section. The link back goes to the same
 * business in Accountant Genie when there is one.
 */
export function Sidebar({ orgId, staff = false, active }: { orgId?: string; staff?: boolean; active: string }) {
  const nav = navFor(orgId, staff);
  const back = AG_URL ? (orgId ? `${AG_URL}/clients/${encodeURIComponent(orgId)}` : AG_URL) : null;
  return (
    <aside className="side" aria-label="Main navigation">
      <Link href="/" className="logo" aria-label="Accountant Genie Payroll home">
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
        <img src="/images/logo-full-dark.png" alt="Accountant Genie" width={150} height={58} />
        <span>Payroll</span>
      </Link>
      {back ? (
        <a className="back" href={back}>
          <span aria-hidden="true">←</span> Accountant Genie
        </a>
      ) : null}
      <nav className="snav-list">
        {nav.map((item) =>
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
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand file */}
        <img src="/images/logo-mark.png" alt="" width={32} height={32} />
        <b>Learning prototype</b>
        Demo payroll data, General Retail Industry Award 2020.
      </div>
    </aside>
  );
}
