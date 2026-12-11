import "server-only";
import { agGet } from "@server/auth/oidc";
import type { ActiveSession } from "@server/auth/session";

/** One account of a business's chart of accounts in Accountant Genie. */
export interface LedgerAccount {
  code: string;
  name: string;
}

/**
 * A business's accounts, read from Accountant Genie with the person's own access token (2026-12-11, for the account
 * codes on pay template lines and pay items). Nothing is kept here, and a failure is an empty list: the boxes are
 * optional, and take a code typed by hand. Platform staff can't read another firm's, so they get none.
 */
export async function ledgerAccounts(session: ActiveSession, clientId: string): Promise<LedgerAccount[]> {
  try {
    const list = await agGet<{ code?: unknown; name?: unknown }[]>(session.accessToken, `/clients/${encodeURIComponent(clientId)}/accounts`);
    return (Array.isArray(list) ? list : []).filter((a) => a.code !== undefined && a.name).map((a) => ({ code: String(a.code), name: String(a.name) }));
  } catch (error) {
    console.warn("[payroll] the accounts could not be read from Accountant Genie", (error as Error).message);
    return [];
  }
}
