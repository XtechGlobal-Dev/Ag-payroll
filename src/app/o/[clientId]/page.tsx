import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { overviewOf, summariseRun, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { CompanyDashboard } from "@/components/dashboard/CompanyDashboard";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

/** One business's payroll at a glance (the side bar's "Overview"). Another firm's business answers 404. */
export default async function BusinessDashboardPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}`);
  const state = await loadState(access.id);
  const run = summariseRun(state);
  const { freq, start, pay } = state.settings;
  const schedule = { freq, start, pay };
  return <CompanyDashboard user={user} org={access} run={run} schedule={schedule} overview={overviewOf(schedule, run, todayIso())} />;
}
