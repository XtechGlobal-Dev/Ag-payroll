import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { leavePeopleOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { LeavePage } from "@/components/leave/LeavePage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Leave" };
export const dynamic = "force-dynamic";

/** Everyone's leave at one business. View-only people see it. Another firm's business answers 404. */
export default async function BusinessLeavePage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/leave`);
  const state = await loadState(access.id);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/leave`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <LeavePage companyId={access.id} people={leavePeopleOf(state)} today={todayIso()} canEdit={access.canEdit} />
    </AppShell>
  );
}
