import "server-only";
import { query } from "@server/db/client";
import { LIMITS } from "./constants";
import { generateOtp, hashOtp, safeEqual } from "./tokens";

export type OtpPurpose = "verify_email" | "reset_password";

export type IssueResult = { ok: true; code: string } | { ok: false; retryAfter: number };

/** Makes a new code (and cancels older ones), unless one was sent in the last minute. */
export async function issueOtp(userId: string, purpose: OtpPurpose): Promise<IssueResult> {
  const recent = await query<{ wait: number }>`
    SELECT ceil(extract(epoch FROM (created_at + make_interval(secs => ${LIMITS.otpResendSeconds}::int) - now())))::int AS wait
    FROM otp_codes
    WHERE user_id = ${userId} AND purpose = ${purpose} AND created_at > now() - make_interval(secs => ${LIMITS.otpResendSeconds}::int)
    ORDER BY created_at DESC LIMIT 1`;
  if (recent[0]) return { ok: false, retryAfter: Math.max(1, recent[0].wait) };

  const code = generateOtp();
  await query`UPDATE otp_codes SET consumed_at = now() WHERE user_id = ${userId} AND purpose = ${purpose} AND consumed_at IS NULL`;
  await query`
    INSERT INTO otp_codes (user_id, purpose, code_hash, expires_at)
    VALUES (${userId}, ${purpose}, ${hashOtp(userId, purpose, code)}, now() + make_interval(mins => ${LIMITS.otpMinutes}::int))`;
  return { ok: true, code };
}

export type VerifyResult = "ok" | "wrong" | "expired" | "too_many";

/** Checks a code against the latest live one. Each code can be tried a few times and used once. */
export async function verifyOtp(userId: string, purpose: OtpPurpose, code: string): Promise<VerifyResult> {
  const rows = await query<{ id: string; code_hash: string; attempts: number }>`
    SELECT id, code_hash, attempts FROM otp_codes
    WHERE user_id = ${userId} AND purpose = ${purpose} AND consumed_at IS NULL AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1`;
  const row = rows[0];
  if (!row) return "expired";
  if (row.attempts >= LIMITS.otpMaxAttempts) return "too_many";

  if (!safeEqual(row.code_hash, hashOtp(userId, purpose, code))) {
    await query`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ${row.id}`;
    return row.attempts + 1 >= LIMITS.otpMaxAttempts ? "too_many" : "wrong";
  }
  // Only one request can consume the code, even if two arrive together.
  const used = await query<{ id: string }>`UPDATE otp_codes SET consumed_at = now() WHERE id = ${row.id} AND consumed_at IS NULL RETURNING id`;
  return used[0] ? "ok" : "expired";
}

export const OTP_MESSAGE: Record<Exclude<VerifyResult, "ok">, string> = {
  wrong: "That code is not right. Check the email and try again.",
  expired: "That code has expired. Send a new one.",
  too_many: "Too many wrong tries. Send a new code.",
};
