import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { loadState } from "@server/store/payrun-store";
import { PayrollApp } from "@/components/PayrollApp";
import { menuUser } from "@/components/shell/menu-user";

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
  const note = access.viaStaff
    ? `${access.firmName || "Another firm"} · seen as Accountant Genie staff`
    : access.archived
      ? `Archived in Accountant Genie · ${access.firmName}`
      : `Client of ${access.firmName}`;
  return (
    <PayrollApp
      initialState={await loadState(access.id)}
      companyId={access.id}
      readOnly={!access.canEdit}
      staff={user.staff}
      active={`/o/${access.id}/pay-runs`}
      user={menuUser(user)}
      context={{ companyName: access.name, note, backHref: access.viaStaff ? "/admin" : "/", backLabel: access.viaStaff ? "Admin" : "All businesses", employeesHref: `/o/${access.id}/employees` }}
    />
  );
}
