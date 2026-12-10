import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { mailOn } from "@server/mail/mail";
import { todayIso } from "@server/payroll";
import { InvitePage } from "@/components/employees/InvitePage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Invite to self-onboard" };
export const dynamic = "force-dynamic";

/**
 * The self-onboarding invite for one business (opened from the Employees page's Onboarding tab), with the side
 * bar and the business header. `?type=contractor` starts it on Contractor. People who can only look go back to the
 * Employees page; another firm's business answers 404.
 */
export default async function InviteRoute({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ type?: string | string[] }> }) {
  const [{ clientId }, { type }] = await Promise.all([params, searchParams]);
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/invite`);
  const list = `/o/${access.id}/employees`;
  const back = `${list}?tab=onboarding`;
  if (!access.canEdit) redirect(back);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={list}>
      <InvitePage companyId={access.id} businessName={access.name} backHref={back} today={todayIso()} payee={type === "contractor" ? "contractor" : "employee"} mailOn={mailOn()} />
    </AppShell>
  );
}
