import type { Metadata } from "next";
import { requireStaff } from "@server/auth/dal";
import { listAllOrganisations } from "@server/store/org-store";
import { BusinessDirectory } from "@/components/dashboard/BusinessDirectory";
import { businessRows } from "@/components/dashboard/business-rows";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

/**
 * Accountant Genie staff (platform super admin or support): every business Payroll knows, across firms,
 * view only — for support. Anyone else gets a 404.
 */
export default async function AdminPage() {
  const user = await requireStaff("/admin");
  const items = await listAllOrganisations();
  return (
    <AppShell user={user} active="/admin" bare>
      <BusinessDirectory
        title="Admin"
        rows={businessRows(items, { viewOnly: true })}
        showFirm
        emptyText="A firm's businesses appear here once someone from that firm has opened Payroll."
        foot="A firm's businesses appear here once someone from that firm has opened Payroll. Changes are made by the firm itself."
      />
    </AppShell>
  );
}
