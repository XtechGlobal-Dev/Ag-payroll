import type { Metadata } from "next";
import { requireUser } from "@server/auth/dal";
import { listCompaniesForCa } from "@server/auth/users";
import { CaDashboard } from "@/components/dashboard/CaDashboard";

export const metadata: Metadata = { title: "Dashboard · TAXUP" };

export default async function CaDashboardPage() {
  const user = await requireUser(["ca"]);
  return <CaDashboard user={user} companies={await listCompaniesForCa(user.id)} />;
}
