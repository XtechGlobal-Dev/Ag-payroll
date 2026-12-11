import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { setupOf } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { SetupPage } from "@/components/setup/SetupPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Set up payroll" };
export const dynamic = "force-dynamic";

/** What is left to set up before a business's first pay run. Another firm's business answers 404. */
export default async function PayrollSetupPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/setup`);
  const setup = setupOf(await loadState(access.id), access);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/settings`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <SetupPage companyId={access.id} setup={setup} canEdit={access.canEdit} />
    </AppShell>
  );
}
