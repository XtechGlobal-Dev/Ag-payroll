import type { Metadata } from "next";
import { requireOrg } from "@server/auth/dal";
import { settingsPageOf, setupOf, todayIso } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Payroll settings" };
export const dynamic = "force-dynamic";

/** A business's payroll settings. View-only people see them. Another firm's business answers 404. */
export default async function PayrollSettingsPage({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ clientId }, { tab }] = await Promise.all([params, searchParams]);
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/settings`);
  const state = await loadState(access.id);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={`/o/${access.id}/settings`} actions={access.canEdit ? undefined : <span className="badge badge-amber">View only</span>}>
      <SettingsPage key={tab} companyId={access.id} first={tab} setup={setupOf(state, access)} home={access.state} settings={settingsPageOf(state)} today={todayIso()} canEdit={access.canEdit} />
    </AppShell>
  );
}
