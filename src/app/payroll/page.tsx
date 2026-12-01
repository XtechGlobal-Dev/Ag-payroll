import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { companyAccess } from "@server/auth/access";
import { requireUser } from "@server/auth/dal";
import { loadState } from "@server/store/payrun-store";
import { PayrollApp } from "@/components/PayrollApp";

export const metadata: Metadata = { title: "Pay runs · TAXUP" };
export const dynamic = "force-dynamic";

/** A company user's own payroll. */
export default async function PayrollPage() {
  const user = await requireUser(["company"]);
  const access = user.companyId ? await companyAccess(user, user.companyId) : null;
  if (!access) notFound();
  return (
    <PayrollApp
      initialState={await loadState(access.companyId)}
      companyId={access.companyId}
      active="/payroll"
      user={{ name: user.name, email: user.email, role: user.role, org: user.companyName }}
    />
  );
}
