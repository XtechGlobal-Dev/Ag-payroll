import type { Metadata } from "next";
import { staffForLink, staffSignedIn } from "@server/onboard/staff";
import { employerOf, portalPageOf, todayIso } from "@server/payroll";
import { findOrganisation } from "@server/store/org-store";
import { OnboardGone } from "@/components/onboard/SelfOnboardPage";
import { StaffGate, StaffPage, type StaffTab } from "@/components/staff/StaffPage";

// never listed by a search engine, and the address (which holds the secret) is never passed on to a site it links to
export const metadata: Metadata = { title: "Staff portal", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const TABS: readonly StaffTab[] = ["payslips", "leave", "timesheets", "details", "approve"];

/**
 * An employee's own page (the staff portal). The link's secret finds them; their password opens it in this browser,
 * and nothing about them is sent before that. A link that opens nothing gets one plain answer.
 */
export default async function StaffRoute({ params, searchParams }: { params: Promise<{ clientId: string; employeeId: string; secret: string }>; searchParams: Promise<{ tab?: string; sheet?: string }> }) {
  const [{ clientId, employeeId, secret }, q] = await Promise.all([params, searchParams]);
  const found = await staffForLink(clientId, employeeId, secret);
  if (!found) return <OnboardGone staff />;
  const { state, employee, access } = found;
  const link = { org: clientId, employee: employeeId, secret };
  const org = await findOrganisation(clientId);
  const business = org?.name ?? "your employer";
  if (!(await staffSignedIn(clientId, employee.id, access))) return <StaffGate link={link} business={business} first={!access.hash} />;
  const today = todayIso();
  const page = portalPageOf(state, employee, today, String(q.sheet ?? ""));
  // an archived business is view only
  if (org?.archived) page.shut = true;
  const tab = TABS.find((t) => t === q.tab && (t !== "approve" || page.approver)) ?? "payslips";
  return <StaffPage link={link} page={page} employer={employerOf(state, { name: business, abn: org?.abn ?? null })} today={today} tab={tab} />;
}
