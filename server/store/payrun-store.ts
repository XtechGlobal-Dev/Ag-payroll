import "server-only";
import { query } from "@server/db/client";
import { defaultState, emptyState, isAppState, keepCalendar, sealRun, syncPayslips, tidyParked, upgradeState, type AppState } from "../payroll";

/**
 * Pay run persistence in Neon: one document per business (table `org_payruns`, keyed by the Accountant
 * Genie client id). Callers must check access first (server/auth/access.ts); this module trusts the id.
 * A business with nothing saved yet starts with no employees. Older documents are brought up to the
 * current shape on load (`upgradeState`).
 */
export async function loadState(orgId: string): Promise<AppState> {
  const rows = await query<{ state: unknown }>`SELECT state FROM org_payruns WHERE organisation_id = ${orgId}`;
  const saved = rows[0]?.state;
  return isAppState(saved) ? upgradeState(saved) : emptyState();
}

/**
 * `userId` is the Accountant Genie user id of whoever saved it. Every save goes through here, so this is where a
 * confirmed pay run's payslips are kept, and taken back when it returns to draft (`syncPayslips`).
 */
export async function saveState(orgId: string, state: AppState, userId: string): Promise<void> {
  keepCalendar(state);
  tidyParked(state);
  sealRun(state);
  syncPayslips(state);
  await query`
    INSERT INTO org_payruns (organisation_id, state, updated_by, updated_at)
    VALUES (${orgId}, ${JSON.stringify(state)}::jsonb, ${userId}, now())
    ON CONFLICT (organisation_id) DO UPDATE SET state = EXCLUDED.state, updated_by = EXCLUDED.updated_by, updated_at = now()`;
}

export async function resetState(orgId: string, userId: string): Promise<AppState> {
  const fresh = defaultState();
  await saveState(orgId, fresh, userId);
  return fresh;
}
