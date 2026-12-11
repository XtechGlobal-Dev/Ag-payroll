import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { employerOf, journalOf, payPeopleOf, payRunOf, runLogOf, runMarksOf, runSendOf, todayIso } from "@server/payroll";
import type { AppState, RunFile } from "@server/payroll";
import { mailOn } from "@server/mail/mail";
import { loadState } from "@server/store/payrun-store";
import { RunDetail } from "@/components/runs/RunDetail";
import { AppShell } from "@/components/shell/AppShell";
import { plainId } from "@/lib/plain-id";

export const metadata: Metadata = { title: "Pay run" };
export const dynamic = "force-dynamic";

/** Only the people it paid. */
function peopleOf(state: AppState, file: RunFile) {
  const all = payPeopleOf(state);
  return Object.fromEntries(file.pays.map((p) => [p.id, all[p.id]]));
}

/** One confirmed pay run. Another firm's business, or a run that isn't there, answers not found. */
export default async function PayRunPage({ params }: { params: Promise<{ clientId: string; runId: string }> }) {
  const { clientId, runId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/pay-runs/${runId}`);
  const state = await loadState(access.id);
  const file = payRunOf(state, plainId(runId));
  if (!file) notFound();
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/pay-runs/all`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <RunDetail companyId={access.id} file={file} people={peopleOf(state, file)} mark={runMarksOf(state).find((m) => m.run === file.row.id)} log={runLogOf(state, file.row.id)} journal={journalOf(state, file)} send={access.canEdit ? runSendOf(state, file, access.name, mailOn()) : undefined} employer={employerOf(state, access)} today={todayIso()} canEdit={access.canEdit} />
    </AppShell>
  );
}
