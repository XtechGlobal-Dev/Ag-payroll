import type { Metadata } from "next";
import { requireStaff } from "@server/auth/dal";
import { listAllOrganisations } from "@server/store/org-store";
import { BusinessTable } from "@/components/dashboard/BusinessTable";
import { CardHead } from "@/components/dashboard/parts";
import { AppShell } from "@/components/shell/AppShell";
import { ShieldIcon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

/**
 * Accountant Genie staff (platform super admin or support): every business Payroll knows, across firms,
 * view only — for support. Anyone else gets a 404.
 */
export default async function AdminPage() {
  const user = await requireStaff("/admin");
  const items = await listAllOrganisations();
  const firms = new Set(items.map((o) => o.firmId)).size;
  return (
    <AppShell user={user} active="/admin" crumbs={<>Payroll › <b>Admin</b></>} title="Admin" sub="Every business in Payroll, across firms · view only">
      <div className="pagecol">
        <section className="dcard">
          <CardHead title="All businesses in Payroll" icon={<ShieldIcon />} extra={<span className="badge badge-blue num">{items.length} in {firms} firms</span>} />
          <p className="dcard-text">
            View only. A firm&apos;s businesses appear here once someone from that firm has opened Payroll. Changes are made by the firm itself.
          </p>
          {items.length ? <BusinessTable items={items} showFirm viewOnly /> : <p className="dcard-text">No businesses yet.</p>}
        </section>
      </div>
    </AppShell>
  );
}
