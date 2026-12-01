import "server-only";
import { query } from "@server/db/client";
import type { SessionUser } from "./session";

export interface CompanyAccess {
  companyId: string;
  companyName: string;
  caName: string;
  firmName: string | null;
  /** Company users and their own CA can change the pay run; the super admin can only look. */
  canEdit: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Who may open a company's payroll:
 * - a company user: only their own company (edit)
 * - a CA: only companies they added (edit)
 * - the super admin: any company (view only)
 * Returns null when the company does not exist or the user may not see it (callers answer 404, never "forbidden").
 */
export async function companyAccess(user: SessionUser, companyId: string): Promise<CompanyAccess | null> {
  if (!UUID.test(companyId)) return null;
  const rows = await query<{ id: string; name: string; ca_id: string; ca_name: string; firm_name: string | null }>`
    SELECT c.id, c.name, c.ca_id, ca.name AS ca_name, ca.firm_name
    FROM companies c JOIN users ca ON ca.id = c.ca_id
    WHERE c.id = ${companyId}`;
  const c = rows[0];
  if (!c) return null;

  let canEdit: boolean;
  if (user.role === "company" && user.companyId === c.id) canEdit = true;
  else if (user.role === "ca" && c.ca_id === user.id) canEdit = true;
  else if (user.role === "super_admin") canEdit = false;
  else return null;

  return { companyId: c.id, companyName: c.name, caName: c.ca_name, firmName: c.firm_name, canEdit };
}
