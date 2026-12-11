import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { runOpen, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { NewEmployeePage } from "@/components/employees/NewEmployeePage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "New employee" };
export const dynamic = "force-dynamic";

/**
 * "New employee" for one business: where "Add manually" goes (the Employees page's New employee menu, its
 * Onboarding tab and empty list, and the Overview's New task menu). People who can only look go back to the
 * Employees page; another firm's business answers not found.
 */
export default async function NewEmployeeRoute({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/new`);
  const list = `/o/${access.id}/employees`;
  if (!access.canEdit) redirect(list);
  const state = await loadState(access.id);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={list}>
      <NewEmployeePage companyId={access.id} today={todayIso()} listHref={list} hasRun={runOpen(state)} />
    </AppShell>
  );
}
