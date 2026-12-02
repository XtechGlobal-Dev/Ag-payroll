/**
 * Who may open a business's payroll. Pure, so tests/access.test.ts covers every case.
 *
 * - Someone in the business's own Accountant Genie firm: yes. They may change it unless they are view only
 *   (an Accountant Genie viewer, or a read-only "sign in as") or the business is archived in Accountant Genie.
 * - Accountant Genie staff: any firm's business, view only (support).
 * - Anyone else: no — and callers answer 404, never "forbidden", so another firm's business ids reveal nothing.
 *
 * The firm is always the one Accountant Genie put in the person's token; never one taken from the request.
 */
export interface AccessDecision {
  canEdit: boolean;
  /** Seen as Accountant Genie staff, not as a member of the firm. */
  viaStaff: boolean;
}

export function decideAccess(
  user: { firmId: string; staff: boolean; readOnly: boolean },
  org: { firmId: string; archived: boolean } | null,
): AccessDecision | null {
  if (!org) return null;
  if (org.firmId === user.firmId) return { canEdit: !user.readOnly && !org.archived, viaStaff: false };
  if (user.staff) return { canEdit: false, viaStaff: true };
  return null;
}

/** Accountant Genie client ids (cuid) and similar: anything else is not looked up at all. */
export const isClientId = (value: string): boolean => /^[A-Za-z0-9_-]{1,64}$/.test(value);
