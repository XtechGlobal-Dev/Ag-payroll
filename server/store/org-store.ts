import "server-only";
import { LIMITS } from "@server/auth/constants";
import { AgApiError, AgUnavailable, agGet } from "@server/auth/oidc";
import type { ActiveSession } from "@server/auth/session";
import { query } from "@server/db/client";

/**
 * Businesses come from Accountant Genie: each one is an Accountant Genie client of the firm
 * (GET /api/v1/clients, read with the person's own access token, so only their firm's clients come back).
 * A local copy (`organisations`) keeps pages fast and lets access be checked without a round trip; it is
 * refreshed every few minutes, and at once when someone opens a business Payroll has not seen yet.
 */

/** As Accountant Genie's API returns a client (`AppClient` in its shared/contracts/apps.ts). */
export interface AgClient {
  id: string;
  businessName: string;
  abn: string | null;
  entityType: string;
  state: string | null;
  paygWithholdingRegistered: boolean | null;
  archived: boolean;
}

export interface Organisation {
  id: string;
  firmId: string;
  firmName: string;
  name: string;
  abn: string | null;
  entityType: string | null;
  state: string | null;
  archived: boolean;
}

/** A business on the firm's home page, with how far its payroll has got. */
export interface OrganisationListItem extends Organisation {
  hasPayroll: boolean;
  employees: number;
  runStatus: "draft" | "gross" | null;
  updatedAt: string | null;
}

interface OrgRow {
  ag_client_id: string;
  ag_firm_id: string;
  firm_name: string;
  name: string;
  abn: string | null;
  entity_type: string | null;
  state: string | null;
  archived: boolean;
}

const toOrganisation = (r: OrgRow): Organisation => ({
  id: r.ag_client_id,
  firmId: r.ag_firm_id,
  firmName: r.firm_name,
  name: r.name,
  abn: r.abn,
  entityType: r.entity_type,
  state: r.state,
  archived: r.archived,
});

/**
 * Fetch the person's firm's businesses from Accountant Genie and store them, unless this firm was synced in
 * the last `maxAgeSeconds`. Businesses no longer listed are marked archived (never deleted: their payroll stays).
 */
export async function syncOrganisations(session: ActiveSession, opts: { maxAgeSeconds?: number } = {}): Promise<void> {
  const { user, accessToken } = session;
  const maxAge = opts.maxAgeSeconds ?? LIMITS.organisationsSyncMinutes * 60;
  const fresh = await query<{ fresh: boolean | null }>`
    SELECT max(synced_at) > now() - make_interval(secs => ${maxAge}::int) AS fresh FROM organisations WHERE ag_firm_id = ${user.firmId}`;
  if (fresh[0]?.fresh) return;

  const clients = await agGet<AgClient[]>(accessToken, "/clients");
  const ids = clients.map((c) => c.id);
  if (clients.length > 0) {
    await query`
      INSERT INTO organisations (ag_client_id, ag_firm_id, firm_name, name, abn, entity_type, state, archived, synced_at)
      SELECT id, ${user.firmId}, ${user.firmName}, name, abn, entity_type, state, archived, now()
      FROM unnest(${ids}::text[], ${clients.map((c) => c.businessName)}::text[], ${clients.map((c) => c.abn)}::text[],
                  ${clients.map((c) => c.entityType)}::text[], ${clients.map((c) => c.state)}::text[], ${clients.map((c) => c.archived)}::boolean[])
        AS t(id, name, abn, entity_type, state, archived)
      ON CONFLICT (ag_client_id) DO UPDATE SET
        ag_firm_id = EXCLUDED.ag_firm_id, firm_name = EXCLUDED.firm_name, name = EXCLUDED.name, abn = EXCLUDED.abn,
        entity_type = EXCLUDED.entity_type, state = EXCLUDED.state, archived = EXCLUDED.archived, synced_at = now()`;
  }
  await query`
    UPDATE organisations SET archived = true, synced_at = now()
    WHERE ag_firm_id = ${user.firmId} AND NOT (ag_client_id = ANY(${ids}::text[]))`;
}

/** When this firm's businesses were last read from Accountant Genie; null before the first time. */
export async function lastOrganisationsSync(firmId: string): Promise<string | null> {
  const rows = await query<{ at: string | Date | null }>`SELECT max(synced_at) AS at FROM organisations WHERE ag_firm_id = ${firmId}`;
  return rows[0]?.at ? new Date(rows[0].at).toISOString() : null;
}

/** What to tell the person when `syncOrganisations` failed. */
export function syncProblemText(error: unknown): string {
  if (error instanceof AgUnavailable) return "Accountant Genie can't be reached right now, so this list may be out of date.";
  if (error instanceof AgApiError && error.status === 403) return "Your Accountant Genie role can't read the firm's businesses.";
  return "The list couldn't be refreshed from Accountant Genie, so it may be out of date.";
}

export async function findOrganisation(id: string): Promise<Organisation | null> {
  const rows = await query<OrgRow>`
    SELECT ag_client_id, ag_firm_id, firm_name, name, abn, entity_type, state, archived FROM organisations WHERE ag_client_id = ${id}`;
  return rows[0] ? toOrganisation(rows[0]) : null;
}

interface ListRow extends OrgRow {
  has_payroll: boolean;
  employees: number;
  run_status: string | null;
  updated_at: string | Date | null;
}

const toListItem = (r: ListRow): OrganisationListItem => ({
  ...toOrganisation(r),
  hasPayroll: r.has_payroll,
  employees: Number(r.employees) || 0,
  runStatus: r.run_status === "draft" || r.run_status === "gross" ? r.run_status : null,
  updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
});

/** The firm's businesses, active first, with their payroll progress. */
export async function listFirmOrganisations(firmId: string): Promise<OrganisationListItem[]> {
  const rows = await query<ListRow>`
    SELECT o.ag_client_id, o.ag_firm_id, o.firm_name, o.name, o.abn, o.entity_type, o.state, o.archived,
           p.state IS NOT NULL AS has_payroll,
           coalesce(jsonb_array_length(p.state->'emps'), 0) AS employees,
           p.state->'run'->>'status' AS run_status,
           p.updated_at
    FROM organisations o LEFT JOIN org_payruns p ON p.organisation_id = o.ag_client_id
    WHERE o.ag_firm_id = ${firmId}
    ORDER BY o.archived, lower(o.name)`;
  return rows.map(toListItem);
}

/** Every business Payroll knows, across firms — for Accountant Genie staff (/admin). */
export async function listAllOrganisations(): Promise<OrganisationListItem[]> {
  const rows = await query<ListRow>`
    SELECT o.ag_client_id, o.ag_firm_id, o.firm_name, o.name, o.abn, o.entity_type, o.state, o.archived,
           p.state IS NOT NULL AS has_payroll,
           coalesce(jsonb_array_length(p.state->'emps'), 0) AS employees,
           p.state->'run'->>'status' AS run_status,
           p.updated_at
    FROM organisations o LEFT JOIN org_payruns p ON p.organisation_id = o.ag_client_id
    ORDER BY lower(o.firm_name), o.archived, lower(o.name)`;
  return rows.map(toListItem);
}
