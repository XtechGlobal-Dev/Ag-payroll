import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { rosterOf, summariseRun } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { CompanyDashboard } from "@/components/dashboard/CompanyDashboard";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

/** One business's payroll at a glance. Another firm's business answers 404. */
export default async function BusinessDashboardPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}`);
  const state = await loadState(access.id);
  return <CompanyDashboard user={user} org={access} run={summariseRun(state)} roster={rosterOf(state)} />;
}
