import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { companyAccess } from "@server/auth/access";
import { requireUser } from "@server/auth/dal";
import { loadState } from "@server/store/payrun-store";
import { PayrollApp } from "@/components/PayrollApp";

export const metadata: Metadata = { title: "Client payroll · TAXUP" };
export const dynamic = "force-dynamic";

/** A CA runs payroll for one of their own client companies (full access). Other CAs' clients answer 404. */
export default async function CaClientPayrollPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await requireUser(["ca"]);
  const access = await companyAccess(user, (await params).companyId);
  if (!access || !access.canEdit) notFound();
  return (
    <PayrollApp
      initialState={await loadState(access.companyId)}
      companyId={access.companyId}
      active="/ca/companies"
      user={{ name: user.name, email: user.email, role: user.role, org: user.firmName }}
      context={{ companyName: access.companyName, note: `Client of ${access.firmName ?? access.caName}`, backHref: "/ca/companies", backLabel: "All companies", employeesHref: `/ca/companies/${access.companyId}/employees` }}
    />
  );
}
