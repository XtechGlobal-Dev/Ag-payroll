import type { AppState } from "@server/payroll";

/** The business's saved pay run (companyId = the Accountant Genie client id). */
const endpoint = (companyId: string) => `/api/organisations/${encodeURIComponent(companyId)}/payrun`;

export async function savePayrun(companyId: string, state: AppState): Promise<void> {
  const res = await fetch(endpoint(companyId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  if (!res.ok) throw new Error(`Saving the pay run failed (${res.status}).`);
}

export async function resetPayrun(companyId: string): Promise<AppState> {
  const res = await fetch(endpoint(companyId), { method: "DELETE" });
  if (!res.ok) throw new Error(`Resetting the pay run failed (${res.status}).`);
  return (await res.json()) as AppState;
}
