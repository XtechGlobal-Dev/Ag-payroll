import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { employerOf, payPeopleOf, payRunOf, runSendOf } from "@server/payroll";
import { mailOn } from "@server/mail/mail";
import { loadState } from "@server/store/payrun-store";
import { PaySlipView } from "@/components/runs/PaySlipView";
import { AppShell } from "@/components/shell/AppShell";
import { plainId } from "@/lib/plain-id";

export const metadata: Metadata = { title: "Payslip" };
export const dynamic = "force-dynamic";

/** One payslip of a confirmed pay run. Another firm's business, or one that isn't there, answers not found. */
export default async function PayslipPage({ params }: { params: Promise<{ clientId: string; runId: string; employeeId: string }> }) {
  const { clientId, runId, employeeId } = await params;
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/pay-runs/${runId}/${employeeId}`);
  const state = await loadState(access.id);
  const file = payRunOf(state, plainId(runId));
  const id = plainId(employeeId);
  if (!file?.pays.some((p) => p.id === id)) notFound();
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/pay-runs/all`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <PaySlipView key={id} companyId={access.id} file={file} id={id} into={payPeopleOf(state)[id]?.into ?? []} employer={employerOf(state, access)} mail={access.canEdit ? runSendOf(state, file, access.name, mailOn()).mail : undefined} />
    </AppShell>
  );
}
