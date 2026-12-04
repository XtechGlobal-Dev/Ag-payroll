import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { rosterOf } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { EmployeesPage } from "@/components/employees/EmployeesPage";
import { AppShell, orgNote } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Employees" };
export const dynamic = "force-dynamic";

/** One business's employees on file. View-only people see the list only. Another firm's business answers 404. */
export default async function BusinessEmployeesPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees`);
  const state = await loadState(access.id);
  return (
    <AppShell
      user={user}
      org={{ id: access.id, name: access.name }}
      active={`/o/${access.id}/employees`}
      crumbs={<>{access.name} › <b>Employees</b></>}
      title="Employees"
      sub={orgNote(access)}
      actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}
    >
      <EmployeesPage companyId={access.id} roster={rosterOf(state)} hasRun={!!state.run} canEdit={access.canEdit} payrollHref={`/o/${access.id}/pay-runs`} />
    </AppShell>
  );
}
