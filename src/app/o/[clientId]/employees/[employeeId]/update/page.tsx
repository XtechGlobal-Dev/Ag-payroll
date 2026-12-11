import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { runOpen, stpFormOf } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { UpdateDetailsPage } from "@/components/employees/UpdateDetailsPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Update employee details" };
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
 * "Update" on an employee whose income type or TFN is still to come (user request 2026-12-10, from Xero's "Update
 * employee details for Single Touch Payroll Phase 2"). The back button and Cancel go to the Employees list, or to
 * their own page when it was opened from there (`?from=file`). People who can only look go to the employee's own
 * page; an id that isn't on file, or another firm's business, answers not found.
 */
export default async function UpdateEmployeeRoute({ params, searchParams }: { params: Promise<{ clientId: string; employeeId: string }>; searchParams: Promise<{ from?: string }> }) {
  const { clientId, employeeId } = await params;
  const { from } = await searchParams;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/${employeeId}/update`);
  const file = `/o/${access.id}/employees/${encodeURIComponent(plainId(employeeId))}`;
  const list = `/o/${access.id}/employees`;
  if (!access.canEdit) redirect(file);
  const state = await loadState(access.id);
  const form = stpFormOf(state, plainId(employeeId));
  if (!form) notFound();
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/employees`}>
      <UpdateDetailsPage companyId={access.id} form={form} backHref={from === "file" ? file : list} listHref={list} fileHref={file} hasRun={runOpen(state) && !!state.run?.ids.includes(form.id)} />
    </AppShell>
  );
}
