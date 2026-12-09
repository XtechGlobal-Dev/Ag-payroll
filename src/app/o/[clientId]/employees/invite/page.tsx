import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { mailOn } from "@server/mail/mail";
import { todayIso } from "@server/payroll";
import { InvitePage } from "@/components/employees/InvitePage";

export const metadata: Metadata = { title: "Invite to self-onboard" };
export const dynamic = "force-dynamic";

/**
 * The self-onboarding invite for one business (opened from the Employees page's Onboarding tab): a page of its
 * own, with no side bar. `?type=contractor` starts it on Contractor. People who can only look go back to the
 * Employees page; another firm's business answers 404.
 */
export default async function InviteRoute({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ type?: string | string[] }> }) {
  const [{ clientId }, { type }] = await Promise.all([params, searchParams]);
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees/invite`);
  const back = `/o/${access.id}/employees?tab=onboarding`;
  if (!access.canEdit) redirect(back);
  return <InvitePage companyId={access.id} businessName={access.name} backHref={back} today={todayIso()} payee={type === "contractor" ? "contractor" : "employee"} userId={user.id} mailOn={mailOn()} />;
}
