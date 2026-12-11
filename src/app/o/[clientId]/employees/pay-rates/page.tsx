import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrg } from "@server/auth/dal";
import { rosterOf, runOpen } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { PayRatesPage, type RateRow } from "@/components/employees/PayRatesPage";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Update pay rates" };
export const dynamic = "force-dynamic";

/**
 * "Update pay rates" for the employees ticked on the Employees page: `?ids=` is their ids, comma separated, and
 * they are listed in the roster's order. Only current employees count (the Past tab has no tick boxes). With
 * nobody to update, and for people who can only look, the address goes back to the Employees page; another
 * firm's business answers not found.
 */
export default async function PayRatesRoute({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ ids?: string | string[] }> }) {
  const [{ clientId }, { ids }] = await Promise.all([params, searchParams]);
  const { user, access } = await requireOrg(clientId, `/o/${clientId}/employees`);
  const list = `/o/${access.id}/employees`;
  if (!access.canEdit) redirect(list);
  const wanted = new Set(
    (Array.isArray(ids) ? ids.join(",") : (ids ?? ""))
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  const state = await loadState(access.id);
  const employees: RateRow[] = rosterOf(state)
    .all.filter((e) => e.active && wanted.has(e.id))
    .map((e) => ({ id: e.id, name: e.name, short: [e.first, e.last].filter(Boolean).join(" ") || e.name, first: e.first || e.name, cls: e.cls, basis: e.basis, rate: e.rate, inRun: e.inRun && runOpen(state), photo: e.photo }));
  if (!employees.length) redirect(list);
  return (
    <AppShell user={user} org={{ id: access.id, name: access.name }} active={list}>
      <PayRatesPage companyId={access.id} business={access.name} employees={employees} listHref={list} />
    </AppShell>
  );
}
