import "server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { authEnv } from "@server/config/env";

/** 256-bit random token for cookies (session, reset). */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What goes in the database for a cookie token: a leaked table cannot be replayed as cookies. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Six-digit code, uniform from 000000 to 999999. */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** OTPs have only a million values, so they are keyed with AUTH_SECRET instead of a plain hash. */
export function hashOtp(userId: string, purpose: string, code: string): string {
  return createHmac("sha256", authEnv.secret).update(`otp:${userId}:${purpose}:${code}`).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function mac(data: string): string {
  return createHmac("sha256", authEnv.secret).update(`cookie:${data}`).digest("base64url");
}

/** Small tamper-proof cookie value: base64url(JSON).hmac. Holds an expiry so it cannot be reused later. */
export function sign(payload: Record<string, unknown>, minutes: number): string {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + minutes * 60_000 })).toString("base64url");
  return `${data}.${mac(data)}`;
}

export function unsign<T extends Record<string, unknown>>(value: string | undefined): T | null {
  if (!value) return null;
  const [data, sig] = value.split(".");
  if (!data || !sig || !safeEqual(sig, mac(data))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString()) as T & { exp?: number };
    return typeof parsed.exp === "number" && parsed.exp > Date.now() ? parsed : null;
  } catch {
    return null;
  }
}
