/**
 * Password hashing with Node's built-in scrypt (no native modules).
 * Plain Node module on purpose (no "server-only", no path aliases): the db scripts import it too.
 * Stored format: scrypt$N$r$p$<salt base64>$<hash base64>, so the cost can be raised later without breaking old hashes.
 */
import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

// OWASP scrypt option: N=2^15, r=8, p=3 (32 MiB per hash).
const N = 2 ** 15;
const R = 8;
const P = 3;
const KEY_LEN = 64;
const MAX_MEM = 128 * 1024 * 1024;

function derive(password: string, salt: Buffer, n: number, r: number, p: number, keyLen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, keyLen, { N: n, r, p, maxmem: MAX_MEM }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P, KEY_LEN);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  const key = await derive(password, Buffer.from(saltB64, "base64"), Number(n), Number(r), Number(p), expected.length);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

let dummyHash: Promise<string> | undefined;
/** Hash work for an unknown email, so a login takes the same time whether or not the account exists. */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword("taxup-timing-dummy-password");
  await verifyPassword(password, await dummyHash);
}

export const PASSWORD_MIN = 10;

/** What is wrong with a new password, in words a user can act on. Empty when it is fine. */
export function passwordProblems(password: string): string[] {
  const out: string[] = [];
  if (password.length < PASSWORD_MIN) out.push(`At least ${PASSWORD_MIN} characters.`);
  if (password.length > 128) out.push("No more than 128 characters.");
  if (!/[A-Za-z]/.test(password)) out.push("At least one letter.");
  if (!/[0-9]/.test(password)) out.push("At least one number.");
  return out;
}

// No 0/O, 1/l/I so it can be read out of an email or over the phone.
const TEMP_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** A one-time temporary password such as "hQ7k-Mx3p-Ta9w". */
export function generateTempPassword(): string {
  for (;;) {
    const groups = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join(""));
    const pw = groups.join("-");
    if (passwordProblems(pw).length === 0) return pw;
  }
}
