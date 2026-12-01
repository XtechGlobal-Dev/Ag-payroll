import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { companyAccess } from "@server/auth/access";
import { requireUser } from "@server/auth/dal";
import { loadState } from "@server/store/payrun-store";
import { PayrollApp } from "@/components/PayrollApp";

export const metadata: Metadata = { title: "Company payroll (view only) · TAXUP" };
export const dynamic = "force-dynamic";

/** The super admin looks at any company's payroll for support. View only: the API refuses saves too. */
export default async function AdminCompanyPayrollPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await requireUser(["super_admin"]);
  const access = await companyAccess(user, (await params).companyId);
  if (!access) notFound();
  return (
    <PayrollApp
      initialState={await loadState(access.companyId)}
      companyId={access.companyId}
      readOnly
      active="/super-admin"
      user={{ name: user.name, email: user.email, role: user.role, org: null }}
      context={{
        companyName: access.companyName,
        note: `Client of ${access.firmName ?? access.caName} (${access.caName})`,
        backHref: "/super-admin",
        backLabel: "Dashboard",
      }}
    />
  );
}
