import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { authEnv } from "@server/config/env";
import { findInvite, type AppState, type Invite } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";

/**
 * The invited person's link (self-onboarding, 2026-12-09). They have no sign-in, so the link itself is the key:
 * `/onboard/<business>/<invite>/<secret>`, where the secret is 32 random bytes. Only its SHA-256 is kept on the
 * invite, so reading the saved document never gives anyone a working link; the link is shown once, when it is made.
 */

/** A new secret and the hash to keep. */
export function newInviteKey(): { key: string; keyHash: string } {
  const key = randomBytes(32).toString("base64url");
  return { key, keyHash: hashKey(key) };
}

const hashKey = (key: string): string => createHash("sha256").update(key).digest("hex");

/** The whole link, on Payroll's own public address (never the request's host). */
export function inviteLink(orgId: string, inviteId: string, key: string): string {
  return `${authEnv.appUrl}/onboard/${encodeURIComponent(orgId)}/${encodeURIComponent(inviteId)}/${encodeURIComponent(key)}`;
}

export function keyMatches(key: string, keyHash: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(keyHash) || !/^[A-Za-z0-9_-]{20,100}$/.test(key)) return false;
  return timingSafeEqual(Buffer.from(hashKey(key), "hex"), Buffer.from(keyHash, "hex"));
}

/**
 * The invite a link opens, with its business's document. Null for anything else (an unknown business or invite, a
 * wrong or replaced secret, an invite already reviewed or deleted): the caller answers all of those the same way.
 */
export async function inviteForLink(orgId: string, inviteId: string, key: string): Promise<{ state: AppState; invite: Invite } | null> {
  if (!orgId || orgId.length > 80 || !inviteId || inviteId.length > 80) return null;
  const state = await loadState(orgId);
  const invite = findInvite(state, inviteId);
  if (!invite || !keyMatches(key, invite.keyHash)) return null;
  return { state, invite };
}
