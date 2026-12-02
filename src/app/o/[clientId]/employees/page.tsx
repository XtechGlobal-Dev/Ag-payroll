import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { rosterOf } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { EmployeesPage } from "@/components/employees/EmployeesPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Employees" };
export const dynamic = "force-dynamic";

/** One business's employees on file. View-only people see the list only. Another firm's business answers 404. */
export default async function BusinessEmployeesPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees`);
  const state = await loadState(access.id);
  return (
    <AppShell user={user} orgId={access.id} active={`/o/${access.id}/employees`} title={`Employees · ${access.name}`}>
      <EmployeesPage
        companyId={access.id}
        roster={rosterOf(state)}
        hasRun={!!state.run}
        canEdit={access.canEdit}
        payrollHref={`/o/${access.id}/pay-runs`}
        context={{
          companyName: access.name,
          note: access.viaStaff ? `${access.firmName || "Another firm"} · seen as Accountant Genie staff` : `Client of ${access.firmName}`,
          backHref: access.viaStaff ? "/admin" : "/",
          backLabel: access.viaStaff ? "Admin" : "All businesses",
        }}
      />
    </AppShell>
  );
}
