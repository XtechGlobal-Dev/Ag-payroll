import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@server/auth/dal";
import { rosterOf } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { EmployeesPage } from "@/components/employees/EmployeesPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Employees · TAXUP" };
export const dynamic = "force-dynamic";

/** A company user's employees on file. */
export default async function EmployeesRoute() {
  const user = await requireUser(["company"]);
  if (!user.companyId) notFound();
  const state = await loadState(user.companyId);
  return (
    <AppShell user={user} active="/employees" title="Employees">
      <EmployeesPage companyId={user.companyId} roster={rosterOf(state)} hasRun={!!state.run} payrollHref="/payroll" />
    </AppShell>
  );
}
