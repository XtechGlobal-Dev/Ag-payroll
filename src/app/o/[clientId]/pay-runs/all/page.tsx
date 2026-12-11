import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { payRunsOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { RunsList } from "@/components/runs/RunsList";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Pay employees" };
export const dynamic = "force-dynamic";

/** Every pay run of one business. Another firm's business answers 404. */
export default async function AllPayRunsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/pay-runs/all`);
  const state = await loadState(access.id);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/pay-runs/all`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <RunsList companyId={access.id} rows={payRunsOf(state)} today={todayIso()} canEdit={access.canEdit} />
    </AppShell>
  );
}
