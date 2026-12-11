import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireOrg } from "@server/auth/dal";
import { mailOn } from "@server/mail/mail";
import { employeeFileOf, employerOf, payCycleOf, todayIso } from "@server/payroll";
import { listFiles } from "@server/store/file-store";
import { loadState } from "@server/store/payrun-store";
import { EmployeeDetail } from "@/components/employees/EmployeeDetail";
import { AppShell } from "@/components/shell/AppShell";

export const dynamic = "force-dynamic";

/** The id as it is on file: the address may carry it percent-encoded. */
function plainId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** The page's data, read once for the page and for its tab title. */
const openEmployee = cache(async (clientId: string, employeeId: string) => {
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/${employeeId}`);
  const state = await loadState(access.id);
  const today = todayIso();
  return { user, access, state, today, file: employeeFileOf(state, plainId(employeeId), today) };
});

/** The browser tab says who is open ("Mia Chen · Accountant Genie Payroll"), not just "Employee" (2026-12-10). */
export async function generateMetadata({ params }: { params: Promise<{ clientId: string; employeeId: string }> }): Promise<Metadata> {
  const { clientId, employeeId } = await params;
  const { file } = await openEmployee(clientId, employeeId);
  return { title: file ? file.entry.name || "Employee" : "Page not found" };
}

/**
 * One employee's own page: a click on their row of the Employees page opens it. View-only people see it and can
 * change nothing. Another firm's business, or an id that isn't on file, answers not found.
 */
export default async function EmployeePage({ params }: { params: Promise<{ clientId: string; employeeId: string }> }) {
  const { clientId, employeeId } = await params;
  const { user, access, state, today, file } = await openEmployee(clientId, employeeId);
  if (!file) notFound();
  // staff looking in from outside the firm see the page, not the documents (as the files' own address does)
  const files = access.viaStaff ? [] : await listFiles(access.id, file.entry.id);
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
        employer={employerOf(state, access)}
        me={user.name || user.email}
        mailOn={mailOn()}
        files={files}
      />
    </AppShell>
  );
}
