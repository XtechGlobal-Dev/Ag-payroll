import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { authEnv } from "@server/config/env";

/** 256-bit random token for cookies. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What goes in the database for a cookie token: a leaked table cannot be replayed as cookies. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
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

/* ---------- Accountant Genie tokens at rest ---------- */

const encryptionKey = () => createHash("sha256").update(`payroll-token-encryption:${authEnv.secret}`).digest();

/**
 * Encrypt a token Accountant Genie issued before it is stored (AES-256-GCM, key derived from AUTH_SECRET):
 * a copy of the `app_sessions` table alone cannot be used to call Accountant Genie. Format: iv.tag.ciphertext.
 */
export function sealToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

/** The stored token, or null when it was tampered with or sealed under another AUTH_SECRET. */
export function openToken(sealed: string): string | null {
  try {
    const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/* ---------- A self-onboarding link's password ---------- */

/** What is kept for a password an invited person chose: scrypt with its own salt, as "salt.hash". */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${scryptSync(password, salt, 32).toString("base64url")}`;
}

export function passwordMatches(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(".");
  if (!salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = scryptSync(password, Buffer.from(salt, "base64url"), 32);
  return want.length === got.length && timingSafeEqual(want, got);
}
