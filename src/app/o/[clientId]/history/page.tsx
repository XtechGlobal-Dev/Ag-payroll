import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { payrollHistoryOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { HistoryPage } from "@/components/reports/HistoryPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Payroll history" };
export const dynamic = "force-dynamic";

/** Every change made to a business's payroll. Another firm's business answers 404. */
export default async function PayrollHistoryPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/history`);
  const rows = payrollHistoryOf(await loadState(access.id));
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/history`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <HistoryPage rows={rows} today={todayIso()} />
    </AppShell>
  );
}
