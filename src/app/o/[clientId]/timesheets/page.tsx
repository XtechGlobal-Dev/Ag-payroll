import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { sheetsPageOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { AppShell } from "@/components/shell/AppShell";
import { SheetsPage } from "@/components/timesheets/SheetsPage";

export const metadata: Metadata = { title: "Timesheets" };
export const dynamic = "force-dynamic";

/** A business's timesheets. View-only people see them. Another firm's business answers 404. */
export default async function TimesheetsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/timesheets`);
  const state = await loadState(access.id);
  const today = todayIso();
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/timesheets`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <SheetsPage companyId={access.id} page={sheetsPageOf(state, today)} today={today} canEdit={access.canEdit} />
    </AppShell>
  );
}
