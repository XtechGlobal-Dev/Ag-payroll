/**
 * Signing in with Accountant Genie (OpenID Connect), the pure parts. No I/O and no `server-only`, so
 * `tests/oidc.test.ts` runs them directly. The network side is in oidc.ts.
 *
 * Accountant Genie is the identity provider, as login.xero.com is for Xero's apps: Payroll sends the person
 * there with a PKCE challenge, gets a code back, swaps it for tokens, and checks the id_token here.
 */
import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { roleLabel } from "./constants";

export const LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";

/** What Payroll asks Accountant Genie for: who you are, and to read your firm's businesses and accounts. */
export const SCOPE = "openid profile email clients:read accounts:read";

const b64url = (bytes: Buffer) => bytes.toString("base64url");

/** A fresh state, nonce and PKCE verifier/challenge (S256) for one trip to Accountant Genie. */
export function newAuthRequest(): { state: string; nonce: string; verifier: string; challenge: string } {
  const verifier = b64url(randomBytes(32));
  return {
    state: b64url(randomBytes(24)),
    nonce: b64url(randomBytes(24)),
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

export function authorizeUrl(
  endpoint: string,
  args: { clientId: string; redirectUri: string; state: string; nonce: string; challenge: string; scope?: string },
): string {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: args.clientId,
    redirect_uri: args.redirectUri,
    scope: args.scope ?? SCOPE,
    state: args.state,
    nonce: args.nonce,
    code_challenge: args.challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

export function endSessionUrl(endpoint: string, args: { idTokenHint: string; postLogoutRedirectUri: string; state?: string }): string {
  const url = new URL(endpoint);
  url.searchParams.set("id_token_hint", args.idTokenHint);
  url.searchParams.set("post_logout_redirect_uri", args.postLogoutRedirectUri);
  if (args.state) url.searchParams.set("state", args.state);
  return url.toString();
}

/**
 * Where to go after signing in: a path on this app only. Anything that could leave the site (another host,
 * `//host`, a backslash, a control character) falls back to the home page.
 */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || value.length > 2000 || !value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return "/";
  if (value.startsWith("/auth/")) return "/";
  try {
    const url = new URL(value, "https://payroll.invalid");
    return url.origin === "https://payroll.invalid" ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

/** The identity claims Accountant Genie puts in its id_token (and /oauth/userinfo). */
export interface AgClaims {
  sub: string;
  email: string;
  name: string;
  firm_id: string;
  firm_name: string;
  role: string;
  platform_role: string | null;
  impersonated: boolean;
  read_only: boolean;
  apps: string[];
  sid: string;
}

/** The claims, or null when any is missing or the wrong type (never half a person). */
export function claimsFrom(payload: JWTPayload): AgClaims | null {
  const p = payload as Record<string, unknown>;
  const str = (k: string) => (typeof p[k] === "string" && (p[k] as string).length > 0 ? (p[k] as string) : null);
  const sub = str("sub");
  const email = str("email");
  const firmId = str("firm_id");
  const role = str("role");
  const sid = str("sid");
  if (!sub || !email || !firmId || !role || !sid) return null;
  return {
    sub,
    email,
    name: str("name") ?? email,
    firm_id: firmId,
    firm_name: typeof p.firm_name === "string" ? p.firm_name : "",
    role,
    platform_role: str("platform_role"),
    impersonated: p.impersonated === true,
    read_only: p.read_only === true,
    apps: Array.isArray(p.apps) ? p.apps.filter((a): a is string => typeof a === "string") : [],
    sid,
  };
}

/**
 * View only: an Accountant Genie viewer, or Accountant Genie staff looking at a firm through a read-only
 * "sign in as". Everyone else in the firm runs payroll, as they post journals in Accountant Genie.
 */
export const isReadOnly = (c: Pick<AgClaims, "role" | "read_only">): boolean => c.read_only || c.role === "VIEWER";

/** What the app may know about the signed-in person. Safe to pass to the browser (no tokens). */
export interface SessionUser {
  /** Accountant Genie user id. */
  id: string;
  name: string;
  email: string;
  firmId: string;
  firmName: string;
  /** Accountant Genie firm role (OWNER, ADMIN, ACCOUNTANT, BOOKKEEPER, STAFF, VIEWER). */
  role: string;
  roleLabel: string;
  platformRole: string | null;
  /** Accountant Genie staff: may look at any firm's payroll here, view only. */
  staff: boolean;
  /** May look but not change anything (see `isReadOnly`). */
  readOnly: boolean;
  /** An Accountant Genie admin signed in as this firm's owner ("sign in as"). */
  impersonated: boolean;
  apps: string[];
}

export function userFromClaims(c: AgClaims): SessionUser {
  return {
    id: c.sub,
    name: c.name,
    email: c.email,
    firmId: c.firm_id,
    firmName: c.firm_name,
    role: c.role,
    roleLabel: roleLabel(c.role),
    platformRole: c.platform_role,
    staff: c.platform_role !== null,
    readOnly: isReadOnly(c),
    impersonated: c.impersonated,
    apps: c.apps,
  };
}

/** Check an id_token: Accountant Genie signed it (ES256), for this app, still in date, and for this sign-in (nonce). */
export async function verifyIdToken(
  token: string,
  keys: JWTVerifyGetKey,
  expect: { issuer: string; clientId: string; nonce?: string },
): Promise<AgClaims | null> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: expect.issuer, audience: expect.clientId, algorithms: ["ES256"] });
    if (expect.nonce !== undefined && payload.nonce !== expect.nonce) return null;
    return claimsFrom(payload);
  } catch {
    return null;
  }
}

/**
 * Check a back-channel logout token (OpenID Connect Back-Channel Logout 1.0, §2.6): signed by Accountant
 * Genie for this app, carries the logout event and a session id, and has no nonce. Returns the Accountant
 * Genie session id to end, or null.
 */
export async function verifyLogoutToken(token: string, keys: JWTVerifyGetKey, expect: { issuer: string; clientId: string }): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: expect.issuer, audience: expect.clientId, algorithms: ["ES256"], typ: "logout+jwt" });
    const events = payload.events as Record<string, unknown> | undefined;
    if (!events || typeof events !== "object" || !(LOGOUT_EVENT in events)) return null;
    if ("nonce" in payload) return null;
    return typeof payload.sid === "string" && payload.sid ? payload.sid : null;
  } catch {
    return null;
  }
}
