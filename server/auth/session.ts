import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { authEnv } from "@server/config/env";
import { query } from "@server/db/client";
import { COOKIE, LIMITS, type Role } from "./constants";
import { hashToken, randomToken, sign, unsign } from "./tokens";

/** What the app may know about the signed-in user. Safe to pass to the browser. */
export interface SessionUser {
  id: string;
  role: Role;
  name: string;
  email: string;
  firmName: string | null;
  companyId: string | null;
  companyName: string | null;
  mustChangePassword: boolean;
}

function cookieOptions(expires: Date) {
  return { httpOnly: true, secure: authEnv.secureCookies, sameSite: "lax" as const, path: "/", expires };
}

/** Database session: the cookie holds a random token, the table holds its hash. */
export async function createSession(userId: string): Promise<void> {
  const token = randomToken();
  const expires = new Date(Date.now() + LIMITS.sessionHours * 3_600_000);
  await query`INSERT INTO sessions (id, user_id, expires_at) VALUES (${hashToken(token)}, ${userId}, ${expires.toISOString()})`;
  await query`DELETE FROM sessions WHERE user_id = ${userId} AND expires_at < now()`;
  (await cookies()).set(COOKIE.session, token, cookieOptions(expires));
}

/** The signed-in user, checked against the database once per request. Null when signed out, expired or suspended. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE.session)?.value;
  if (!token) return null;
  const rows = await query<{
    id: string;
    role: Role;
    name: string;
    email: string;
    firm_name: string | null;
    company_id: string | null;
    company_name: string | null;
    must_change_password: boolean;
  }>`
    SELECT u.id, u.role, u.name, u.email, u.firm_name, u.company_id, c.name AS company_name, u.must_change_password
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN companies c ON c.id = u.company_id
    WHERE s.id = ${hashToken(token)} AND s.expires_at > now() AND u.status = 'active'`;
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    role: r.role,
    name: r.name,
    email: r.email,
    firmName: r.firm_name,
    companyId: r.company_id,
    companyName: r.company_name,
    mustChangePassword: r.must_change_password,
  };
});

export async function deleteSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE.session)?.value;
  if (token) await query`DELETE FROM sessions WHERE id = ${hashToken(token)}`;
  store.delete(COOKIE.session);
}

/* ---------- short-lived flow cookies (OTP screens and reset) ---------- */

export interface OtpFlow {
  email: string;
  purpose: "verify_email" | "reset_password";
}

/** Remembers which email the OTP screen is for, without putting it in the URL. */
export async function setOtpFlow(flow: OtpFlow): Promise<void> {
  (await cookies()).set(COOKIE.otp, sign({ ...flow }, LIMITS.otpFlowMinutes), cookieOptions(new Date(Date.now() + LIMITS.otpFlowMinutes * 60_000)));
}

export async function getOtpFlow(purpose: OtpFlow["purpose"]): Promise<OtpFlow | null> {
  const flow = unsign<{ email: string; purpose: string }>((await cookies()).get(COOKIE.otp)?.value);
  return flow && flow.purpose === purpose && typeof flow.email === "string" ? { email: flow.email, purpose } : null;
}

export async function clearOtpFlow(): Promise<void> {
  (await cookies()).delete(COOKIE.otp);
}

/** After a correct reset OTP: a one-use token that allows exactly one new password. */
export async function startPasswordReset(userId: string): Promise<void> {
  const token = randomToken();
  const expires = new Date(Date.now() + LIMITS.resetTokenMinutes * 60_000);
  await query`UPDATE password_reset_tokens SET used_at = now() WHERE user_id = ${userId} AND used_at IS NULL`;
  await query`INSERT INTO password_reset_tokens (id, user_id, expires_at) VALUES (${hashToken(token)}, ${userId}, ${expires.toISOString()})`;
  (await cookies()).set(COOKIE.reset, token, cookieOptions(expires));
}

/** The user a live reset token belongs to, or null. */
export async function peekPasswordReset(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE.reset)?.value;
  if (!token) return null;
  const rows = await query<{ user_id: string }>`
    SELECT user_id FROM password_reset_tokens WHERE id = ${hashToken(token)} AND used_at IS NULL AND expires_at > now()`;
  return rows[0]?.user_id ?? null;
}

/** Uses the reset token up. Returns the user id only for the one request that wins. */
export async function consumePasswordReset(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(COOKIE.reset)?.value;
  if (!token) return null;
  const rows = await query<{ user_id: string }>`
    UPDATE password_reset_tokens SET used_at = now()
    WHERE id = ${hashToken(token)} AND used_at IS NULL AND expires_at > now()
    RETURNING user_id`;
  store.delete(COOKIE.reset);
  return rows[0]?.user_id ?? null;
}
