import "server-only";
import { findOrganisation, syncOrganisations, type Organisation } from "@server/store/org-store";
import { decideAccess, isClientId } from "./access-rules";
import type { ActiveSession } from "./session";

export interface OrgAccess extends Organisation {
  canEdit: boolean;
  /** Opened by Accountant Genie staff from another firm (view only). */
  viaStaff: boolean;
}

/**
 * A business the signed-in person may open, or null (callers answer 404). The rules are in access-rules.ts.
 * A business Payroll has not seen yet (just added in Accountant Genie) is looked for once in Accountant
 * Genie, at most every 30 seconds per firm, so a guessed id cannot make Payroll call Accountant Genie on
 * every request.
 */
export async function orgAccess(session: ActiveSession, clientId: string): Promise<OrgAccess | null> {
  if (!isClientId(clientId)) return null;
  let org = await findOrganisation(clientId);
  if (!org) {
    await syncOrganisations(session, { maxAgeSeconds: 30 }).catch((error) => console.error("[payroll] business sync failed", error));
    org = await findOrganisation(clientId);
  }
  const decision = decideAccess(session.user, org);
  return org && decision ? { ...org, ...decision } : null;
}
