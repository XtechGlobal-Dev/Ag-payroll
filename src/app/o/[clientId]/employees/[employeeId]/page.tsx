import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { employeeFileOf, payCycleOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { EmployeeDetail } from "@/components/employees/EmployeeDetail";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Employee" };
export const dynamic = "force-dynamic";

/** The id as it is on file: the address may carry it percent-encoded. */
function plainId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * One employee's own page: a click on their row of the Employees page opens it. View-only people see it and can
 * change nothing. Another firm's business, or an id that isn't on file, answers not found.
 */
export default async function EmployeePage({ params }: { params: Promise<{ clientId: string; employeeId: string }> }) {
  const { clientId, employeeId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/${employeeId}`);
  const state = await loadState(access.id);
  const today = todayIso();
  const file = employeeFileOf(state, plainId(employeeId), today);
  if (!file) notFound();
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/employees`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <EmployeeDetail
        companyId={access.id}
        file={file}
        cycle={payCycleOf(state, today)}
        today={today}
        canEdit={access.canEdit}
        listHref={`/o/${access.id}/employees`}
        payrollHref={`/o/${access.id}/pay-runs`}
      />
    </AppShell>
  );
}
