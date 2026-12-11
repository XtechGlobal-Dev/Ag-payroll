/** Auth names and limits. No imports, so proxy.ts can use it too. */

/**
 * Accountant Genie's firm roles, as its id_token carries them (`role` claim). Payroll has no roles of its
 * own: who may do what follows Accountant Genie (see `readOnly` in session.ts and access.ts).
 */
export type AgRole = "OWNER" | "ADMIN" | "ACCOUNTANT" | "BOOKKEEPER" | "STAFF" | "VIEWER";

export const AG_ROLE_LABEL: Record<string, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  ACCOUNTANT: "Accountant",
  BOOKKEEPER: "Bookkeeper",
  STAFF: "Staff",
  VIEWER: "Viewer",
};

export const roleLabel = (role: string): string => AG_ROLE_LABEL[role] ?? role;

export const COOKIE = {
  /** Payroll's own session (a random token; its hash is the `app_sessions` row id). Host-only. */
  session: "agp_session",
  /** Signed, 10 minutes: state, nonce, PKCE verifier and where to go back to, while the person is at Accountant Genie. */
  oidc: "agp_oidc",
  /** Signed, 12 hours, path /onboard: an invited person activated their link, or gave its password, in this browser (holds the invite id). */
  onboard: "agp_onb",
  /** Signed, 12 hours, path /staff: an employee gave their staff portal password in this browser (server/onboard/staff.ts). */
  staff: "agp_staff",
} as const;

/**
 * Paths anyone can open without a session: the sign-in round trip with Accountant Genie, and an invited person's
 * self-onboarding page and an employee's staff portal, whose links carry their own secret (server/onboard).
 */
export const PUBLIC_PATHS = ["/auth", "/onboard", "/staff"];

export const LIMITS = {
  /** Payroll's own session. When it ends, /auth/login brings the person back silently if Accountant Genie still has them. */
  sessionHours: 12,
  oidcFlowMinutes: 10,
  /** Renew the Accountant Genie tokens this long before the access token expires. */
  refreshEarlySeconds: 60,
  /** How long one request may hold the renewal for a session (others use the still-valid token meanwhile). */
  refreshLockSeconds: 20,
  /** How often a firm's business list is fetched again from Accountant Genie. */
  organisationsSyncMinutes: 5,
} as const;
