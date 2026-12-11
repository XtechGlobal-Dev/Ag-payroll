import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { sheetFileOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { AppShell } from "@/components/shell/AppShell";
import { SheetPage } from "@/components/timesheets/SheetPage";

export const metadata: Metadata = { title: "Timesheet" };
export const dynamic = "force-dynamic";

/** One timesheet. Another firm's business, or a timesheet that isn't there, answers not found. */
export default async function TimesheetPage({ params }: { params: Promise<{ clientId: string; sheetId: string }> }) {
  const { clientId, sheetId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/timesheets/${sheetId}`);
  const file = sheetFileOf(await loadState(access.id), sheetId);
  if (!file) notFound();
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/timesheets`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <SheetPage companyId={access.id} file={file} canEdit={access.canEdit} today={todayIso()} />
    </AppShell>
  );
}
