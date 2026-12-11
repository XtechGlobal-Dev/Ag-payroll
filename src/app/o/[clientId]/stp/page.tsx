import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { stpPageOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { AppShell } from "@/components/shell/AppShell";
import { StpPage } from "@/components/stp/StpPage";
import { STP_TABS, type StpTab } from "@/components/stp/stp-tabs";

export const metadata: Metadata = { title: "Single Touch Payroll" };
export const dynamic = "force-dynamic";

/** Single Touch Payroll for one business. Another firm's business answers 404. */
export default async function SingleTouchPayrollPage({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ tab?: string; year?: string }> }) {
  const [{ clientId }, { tab, year }] = await Promise.all([params, searchParams]);
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/stp`);
  const state = await loadState(access.id);
  const today = todayIso();
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/stp`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <StpPage key={year} companyId={access.id} page={stpPageOf(state, today, String(year ?? ""))} employer={{ name: access.name, abn: access.abn }} today={today} canEdit={access.canEdit} first={STP_TABS.some(([k]) => k === tab) ? (tab as StpTab) : "overview"} />
    </AppShell>
  );
}
