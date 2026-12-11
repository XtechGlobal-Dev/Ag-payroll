import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { onFileKeys, runOpen, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { ImportPage } from "@/components/employees/ImportPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Import employees" };
export const dynamic = "force-dynamic";

/**
 * "Import employees" for one business: where "Bulk import" goes (the Employees page's New employee menu and its
 * Onboarding tab). People who can only look go back to the Employees page; another firm's business answers not
 * found.
 */
export default async function ImportEmployeesRoute({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/import`);
  const list = `/o/${access.id}/employees`;
  if (!access.canEdit) redirect(list);
  const state = await loadState(access.id);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={list}>
      <ImportPage companyId={access.id} today={todayIso()} listHref={list} hasRun={runOpen(state)} onFile={onFileKeys(state)} />
    </AppShell>
  );
}
