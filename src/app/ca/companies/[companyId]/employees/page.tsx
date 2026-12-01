import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { companyAccess } from "@server/auth/access";
import { requireUser } from "@server/auth/dal";
import { rosterOf } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { EmployeesPage } from "@/components/employees/EmployeesPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Client employees · TAXUP" };
export const dynamic = "force-dynamic";

/** A CA adds and manages the employees of one of their own client companies. Other CAs' clients answer 404. */
export default async function CaClientEmployeesPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await requireUser(["ca"]);
  const access = await companyAccess(user, (await params).companyId);
  if (!access || !access.canEdit) notFound();
  const state = await loadState(access.companyId);
  return (
    <AppShell user={user} active="/ca/companies" title={`Employees · ${access.companyName}`}>
      <EmployeesPage
        companyId={access.companyId}
        roster={rosterOf(state)}
        hasRun={!!state.run}
        payrollHref={`/ca/companies/${access.companyId}/payroll`}
        context={{ companyName: access.companyName, note: `Client of ${access.firmName ?? access.caName}`, backHref: "/ca/companies", backLabel: "All companies" }}
      />
    </AppShell>
  );
}
