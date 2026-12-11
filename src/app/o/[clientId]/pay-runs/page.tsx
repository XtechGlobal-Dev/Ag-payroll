import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { bringIn, payPeopleOf, runConfirmed, runLogOf, stateForBrowser } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { PayrollApp } from "@/components/PayrollApp";

export const metadata: Metadata = { title: "Pay runs" };
export const dynamic = "force-dynamic";

/**
 * The open pay run of one business: a draft, and (`?employee=`) one of its payslips. A confirmed one has a page of
 * its own, and with none there is only the list of pay runs, so both go there. View only for Accountant Genie
 * viewers, read-only "sign in as", archived businesses and staff from another firm; the API refuses their
 * saves too. Another firm's business answers 404. `?new=1` ("New pay run" on that list) opens
 * Generate, and `?new=extra` opens it on an unscheduled one.
 */
export default async function PayRunsPage({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ new?: string; employee?: string }> }) {
  const [{ clientId }, q] = await Promise.all([params, searchParams]);
  const { access } = await requireOrg(clientId, `/o/${clientId}/pay-runs`);
  const initialState = await loadState(access.id);
  // leave and timesheets approved since the run was last saved
  if (access.canEdit) bringIn(initialState);
  const generate = !access.canEdit || !q.new ? "" : q.new === "extra" ? "extra" : "regular";
  const run = initialState.run;
  if (!generate) {
    if (!run) redirect(`/o/${access.id}/pay-runs/all`);
    if (runConfirmed(initialState)) redirect(`/o/${access.id}/pay-runs/${encodeURIComponent(run.id ?? `${initialState.settings.start}|${initialState.settings.pay}`)}`);
  }
  // the payslip in the address, else the run itself
  const who = run?.ids.includes(q.employee ?? "") ? q.employee! : "";
  Object.assign(initialState, who ? { view: "wizard", sel: who, step: 1 } : { view: "runs" });
  return <PayrollApp initialState={stateForBrowser(initialState)} companyId={access.id} readOnly={!access.canEdit} generate={generate} people={payPeopleOf(initialState)} log={run?.id ? runLogOf(initialState, run.id) : []} />;
}
