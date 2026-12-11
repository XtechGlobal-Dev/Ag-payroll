import type { AppState } from "@server/payroll";

/** The business's saved pay run (companyId = the Accountant Genie client id). */
const endpoint = (companyId: string) => `/api/organisations/${encodeURIComponent(companyId)}/payrun`;

/** A save refused because the session has ended (401): the caller sends the person to sign in again. */
export class SignedOut extends Error {
  constructor() {
    super("Signed out");
    this.name = "SignedOut";
  }
}

/** A save refused because this pay run moved on in another tab since this one opened (409). */
export class StaleRun extends Error {
  constructor() {
    super("Stale pay run");
    this.name = "StaleRun";
  }
}

/** A save refused because it would change a pay run that is reported to the ATO. */
export class ReportedRun extends Error {
  constructor() {
    super("Reported pay run");
    this.name = "ReportedRun";
  }
}

export async function savePayrun(companyId: string, state: AppState): Promise<void> {
  const res = await fetch(endpoint(companyId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  if (res.status === 401) throw new SignedOut();
  if (res.status === 409) throw ((await res.json().catch(() => null)) as { reported?: boolean } | null)?.reported ? new ReportedRun() : new StaleRun();
  if (!res.ok) throw new Error(`Saving the pay run failed (${res.status}).`);
}

export async function resetPayrun(companyId: string): Promise<AppState> {
  const res = await fetch(endpoint(companyId), { method: "DELETE" });
  if (!res.ok) throw new Error(`Resetting the pay run failed (${res.status}).`);
  return (await res.json()) as AppState;
}
