import type { Metadata } from "next";
import { requireUser } from "@server/auth/dal";
import { listAllCompanies, listCas } from "@server/auth/users";
import { SuperAdminDashboard } from "@/components/dashboard/SuperAdminDashboard";

export const metadata: Metadata = { title: "Super admin · TAXUP" };

export default async function SuperAdminPage() {
  const user = await requireUser(["super_admin"]);
  const [cas, companies] = await Promise.all([listCas(), listAllCompanies()]);
  return <SuperAdminDashboard user={user} cas={cas} companies={companies} />;
}
