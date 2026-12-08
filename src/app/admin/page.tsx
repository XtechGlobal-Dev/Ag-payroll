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
  const firms = new Set(items.map((o) => o.firmId)).size;
  return (
    <AppShell user={user} active="/admin" bare>
      <BusinessDirectory
        title="Admin"
        sub={
          <>
            Every business in Payroll, view only: <b>{items.length === 1 ? "1 business" : `${items.length} businesses`}</b> in <b>{firms === 1 ? "1 firm" : `${firms} firms`}</b>.
          </>
        }
        rows={businessRows(items, { viewOnly: true })}
        showFirm
        emptyText="A firm's businesses appear here once someone from that firm has opened Payroll."
        foot="A firm's businesses appear here once someone from that firm has opened Payroll. Changes are made by the firm itself."
      />
    </AppShell>
  );
}
