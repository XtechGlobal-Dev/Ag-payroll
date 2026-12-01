import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@server/auth/dal";
import { rosterOf, summariseRun } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { CompanyDashboard } from "@/components/dashboard/CompanyDashboard";

export const metadata: Metadata = { title: "Dashboard · TAXUP" };
export const dynamic = "force-dynamic";

export default async function CompanyDashboardPage() {
  const user = await requireUser(["company"]);
  if (!user.companyId) notFound();
  const state = await loadState(user.companyId);
  return <CompanyDashboard user={user} run={summariseRun(state)} roster={rosterOf(state)} />;
}
