import "server-only";
import { query } from "@server/db/client";
import { defaultState, emptyState, isAppState, type AppState } from "../payroll";

/**
 * Pay run persistence in Neon: one document per company (table `payruns`).
 * Callers must check access first (server/auth/access.ts); this module trusts the company id it is given.
 * A company with nothing saved yet starts with no employees; the company or its CA adds them.
 */
export async function loadState(companyId: string): Promise<AppState> {
  const rows = await query<{ state: unknown }>`SELECT state FROM payruns WHERE company_id = ${companyId}`;
  const saved = rows[0]?.state;
  return isAppState(saved) ? saved : emptyState();
}

export async function saveState(companyId: string, state: AppState, userId: string): Promise<void> {
  await query`
    INSERT INTO payruns (company_id, state, updated_by, updated_at)
    VALUES (${companyId}, ${JSON.stringify(state)}::jsonb, ${userId}, now())
    ON CONFLICT (company_id) DO UPDATE SET state = EXCLUDED.state, updated_by = EXCLUDED.updated_by, updated_at = now()`;
}

export async function resetState(companyId: string, userId: string): Promise<AppState> {
  const fresh = defaultState();
  await saveState(companyId, fresh, userId);
  return fresh;
}
