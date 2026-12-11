import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { mailOn } from "@server/mail/mail";
import { invitesOf, payCycleOf, rosterOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { EmployeesPage } from "@/components/employees/EmployeesPage";
import { EndOfYearReports, NewEmployeeButton } from "@/components/employees/NewEmployeeButton";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Employees" };
export const dynamic = "force-dynamic";

/** One business's employees on file. View-only people see the list only. Another firm's business answers 404. */
export default async function BusinessEmployeesPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees`);
  const state = await loadState(access.id);
  const today = todayIso();
  return (
    <AppShell
      user={user}
      org={{ id: access.id, name: access.name }}
      active={`/o/${access.id}/employees`}
      actions={
        <>
          <EndOfYearReports companyId={access.id} />
          {access.canEdit ? <NewEmployeeButton companyId={access.id} menu /> : <span className="badge badge-amber">View only</span>}
        </>
      }
    >
      <EmployeesPage
        companyId={access.id}
        roster={rosterOf(state, today)}
        invites={invitesOf(state)}
        cycle={payCycleOf(state, today)}
        canEdit={access.canEdit}
        business={access.name}
        mailOn={mailOn()}
      />
    </AppShell>
  );
}
