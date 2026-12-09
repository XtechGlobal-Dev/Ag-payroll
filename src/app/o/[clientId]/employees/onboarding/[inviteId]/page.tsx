import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { mailOn } from "@server/mail/mail";
import { dayMonthYear, findInvite, incomeLabel, inviteFormOf, onboardSummaryOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { NewEmployeePage } from "@/components/employees/NewEmployeePage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Review invite" };
export const dynamic = "force-dynamic";

/**
 * "Review" on an invite in the Employees page's Onboarding list (user request 2026-12-09): what the invited person
 * sent from their own page (masked; nothing whole leaves the server), or that Payroll is still waiting, and the New
 * employee form started from it. "Add employee" puts the person on file and takes the invite off the list. People who can
 * only look go back to the list; an invite that is gone, or another firm's business, answers not found.
 */
export default async function ReviewInviteRoute({ params }: { params: Promise<{ clientId: string; inviteId: string }> }) {
  const { clientId, inviteId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/onboarding/${inviteId}`);
  const list = `/o/${access.id}/employees?tab=onboarding`;
  if (!access.canEdit) redirect(list);
  const state = await loadState(access.id);
  const invite = findInvite(state, inviteId);
  if (!invite) notFound();
  const name = `${invite.first} ${invite.last}`.trim();
  const about = [
    `Invited ${dayMonthYear(invite.sentOn)}${invite.by ? ` by ${invite.by}` : ""}`,
    invite.emailedOn ? `emailed ${dayMonthYear(invite.emailedOn)}` : "not emailed",
    `due ${dayMonthYear(invite.due)}`,
    incomeLabel(invite),
  ].join(" · ");
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/employees`}>
      <NewEmployeePage
        companyId={access.id}
        today={todayIso()}
        listHref={list}
        hasRun={!!state.run}
        invite={{
          id: invite.id,
          name,
          about: `${about}.`,
          start: inviteFormOf(invite),
          first: invite.first,
          email: invite.email,
          business: access.name,
          due: invite.due,
          mailOn: mailOn(),
          sent: onboardSummaryOf(invite),
        }}
      />
    </AppShell>
  );
}
