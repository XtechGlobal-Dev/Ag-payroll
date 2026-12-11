import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { superRunsOf, superSetupOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { AppShell } from "@/components/shell/AppShell";
import { SuperPage } from "@/components/super/SuperPage";

export const metadata: Metadata = { title: "Superannuation" };
export const dynamic = "force-dynamic";

/** What one business owes in super. Another firm's business answers 404. */
export default async function SuperannuationPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/super`);
  const state = await loadState(access.id);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/super`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <SuperPage companyId={access.id} runs={superRunsOf(state)} setup={superSetupOf(state, access)} today={todayIso()} canEdit={access.canEdit} />
    </AppShell>
  );
}
