import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { calendarsOf, openCalendarId, overviewOf, paidPays, setupOf, summariseRun, todayIso, waitingOf } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { CompanyDashboard } from "@/components/dashboard/CompanyDashboard";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

/** One business's payroll at a glance (the side bar's "Overview"). Another firm's business answers 404. */
export default async function BusinessDashboardPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}`);
  const state = await loadState(access.id);
  const run = summariseRun(state);
  const { freq, start, pay, back } = state.settings;
  // the calendar repeats the pay calendar's own dates, not an unscheduled run's
  const { start: next, pay: payDay } = calendarsOf(state).find((c) => c.id === openCalendarId(state))!;
  const schedule = { freq, start: next, pay: payDay };
  return <CompanyDashboard user={user} org={access} run={run} schedule={schedule} overview={overviewOf({ freq, start, pay, back }, run, todayIso(), paidPays(state))} waiting={waitingOf(state)} setup={setupOf(state, access)} />;
}
