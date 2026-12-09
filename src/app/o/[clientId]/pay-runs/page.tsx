import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { stateForBrowser } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { PayrollApp } from "@/components/PayrollApp";
import { orgNote } from "@/components/shell/AppShell";
import { menuUser } from "@/components/shell/menu-user";
import { shellNav } from "@/components/shell/shell-data";

export const metadata: Metadata = { title: "Pay runs" };
export const dynamic = "force-dynamic";

/**
 * The pay run screen (the Gross Pay Run Classic artifact) for one business. View only for Accountant Genie
 * viewers, read-only "sign in as", archived businesses and staff from another firm; the API refuses their
 * saves too. Another firm's business answers 404.
 */
export default async function PayRunsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/pay-runs`);
  const active = `/o/${access.id}/pay-runs`;
  const [initialState, nav] = await Promise.all([loadState(access.id), shellNav(user, active, { id: access.id, name: access.name })]);
  return (
    <PayrollApp
      initialState={stateForBrowser(initialState)}
      companyId={access.id}
      readOnly={!access.canEdit}
      nav={nav}
      user={menuUser(user)}
      context={{ companyName: access.name, note: orgNote(access) }}
    />
  );
}
