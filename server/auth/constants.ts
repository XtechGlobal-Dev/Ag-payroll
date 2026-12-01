/** Auth names and limits. No imports, so proxy.ts can use it too. */

export type Role = "super_admin" | "ca" | "company";

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super admin",
  ca: "Admin (CA)",
  company: "Company",
};

/** Where each role lands after login. */
export const HOME_FOR: Record<Role, string> = {
  super_admin: "/super-admin",
  ca: "/ca",
  company: "/",
};

export const COOKIE = {
  session: "taxup_session",
  /** Signed: which email an OTP screen is for and why. */
  otp: "taxup_otp",
  /** Raw reset token after a correct forgot-password OTP. */
  reset: "taxup_reset",
} as const;

/** Pages anyone can open without a session. */
export const PUBLIC_PATHS = ["/login", "/signup", "/verify-email", "/forgot-password", "/reset-password"];

export const LIMITS = {
  sessionHours: 12,
  otpMinutes: 10,
  otpMaxAttempts: 5,
  otpResendSeconds: 60,
  otpFlowMinutes: 30,
  resetTokenMinutes: 15,
  tempPasswordDays: 7,
  maxFailedLogins: 5,
  lockMinutes: 15,
} as const;
