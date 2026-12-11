import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { findInvite, firmReviewOf, incomeLabel, runOpen } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { InviteReviewPage } from "@/components/employees/InviteReviewPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Review onboarding details" };
export const dynamic = "force-dynamic";

/**
 * "Review" on a "Ready to review" invite in the Employees page's Onboarding list (user request 2026-12-10, from
 * Xero's page): what the invited person sent from their own page, read only (masked; the page carries nothing
 * whole, and the bank account number's "Show" asks the server for it), with "Reject and discard" and "Save and
 * continue". There is nothing to review until they have sent
 * their details, so an invite still waiting goes back to the list, as do people who can only look; an invite that
 * is gone, or another firm's business, answers not found.
 */
export default async function ReviewInviteRoute({ params }: { params: Promise<{ clientId: string; inviteId: string }> }) {
  const { clientId, inviteId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/onboarding/${inviteId}`);
  const list = `/o/${access.id}/employees?tab=onboarding`;
  if (!access.canEdit) redirect(list);
  const state = await loadState(access.id);
  const invite = findInvite(state, inviteId);
  if (!invite) notFound();
  const review = firmReviewOf(invite);
  if (!review) redirect(list);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/employees`}>
      <InviteReviewPage companyId={access.id} inviteId={invite.id} listHref={list} review={review} income={incomeLabel(invite)} hasRun={runOpen(state)} />
    </AppShell>
  );
}
