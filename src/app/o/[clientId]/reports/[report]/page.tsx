import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { askText, readAsk, reportInfo, reportOf, stpPageOf, taxYearLabel, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { ReportPage } from "@/components/reports/ReportPage";
import { AppShell } from "@/components/shell/AppShell";

type Props = { params: Promise<{ clientId: string; report: string }>; searchParams: Promise<{ from?: string; to?: string; emp?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  return { title: reportInfo((await params).report)?.name ?? "Payroll reports" };
}

/** One payroll report. It is worked out here, so the browser only gets its rows. Another firm's business answers 404. */
export default async function PayrollReportPage({ params, searchParams }: Props) {
  const [{ clientId, report }, raw] = await Promise.all([params, searchParams]);
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/reports/${report}`);
  const info = reportInfo(report);
  if (!info) notFound();
  const state = await loadState(access.id);
  const today = todayIso();
  const ask = readAsk(state, info.dates, raw, today);
  const people = state.emps.map((e) => [e.id, e.name || "Unnamed employee"] as const).sort((a, b) => a[1].localeCompare(b[1]));
  // the year asked for is in the list even when nobody was paid in it
  const ends = new Set([...stpPageOf(state, today).years.map((y) => y.id), ask.to.slice(0, 4)]);
  const years = [...ends].sort().reverse().map((y) => [`${y}-06-30`, taxYearLabel(y)] as const);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/reports`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <ReportPage key={[info.key, ask.from, ask.to, ask.emp].join()} companyId={access.id} business={access.name} report={info} ask={ask} when={askText(info.dates, ask, today)} table={reportOf(state, info.key, ask, today)} people={people} years={years} today={today} />
    </AppShell>
  );
}
