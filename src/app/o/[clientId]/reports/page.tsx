import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { ReportsHome } from "@/components/reports/ReportsHome";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Payroll reports" };
export const dynamic = "force-dynamic";

/** A business's payroll reports. Another firm's business answers 404. */
export default async function ReportsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/reports`);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/reports`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <ReportsHome companyId={access.id} />
    </AppShell>
  );
}
