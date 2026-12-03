import "server-only";
import { createRemoteJWKSet, type JWTVerifyGetKey } from "jose";
import { agEnv } from "@server/config/env";
import { verifyIdToken, verifyLogoutToken, type AgClaims } from "./oidc-core";

/**
 * Talking to Accountant Genie: its discovery document, its public keys, the token endpoint and its API.
 * Everything here runs on Payroll's server; the browser only ever carries Payroll's own session cookie.
 */

interface Discovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri: string;
  end_session_endpoint: string;
}

const DISCOVERY_TTL_MS = 10 * 60_000;
let discovery: { at: number; doc: Discovery } | null = null;
let jwks: { uri: string; keys: JWTVerifyGetKey } | null = null;

export class AgUnavailable extends Error {
  constructor(detail: string) {
    super(`Accountant Genie could not be reached (${detail}).`);
    this.name = "AgUnavailable";
  }
}

/** Accountant Genie's endpoints, from its discovery document (cached for ten minutes). Checks the issuer matches. */
export async function agEndpoints(): Promise<Discovery> {
  if (discovery && Date.now() - discovery.at < DISCOVERY_TTL_MS) return discovery.doc;
  const url = `${agEnv.issuer}/.well-known/openid-configuration`;
  let doc: Discovery;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (!res.ok) throw new AgUnavailable(`discovery answered ${res.status}`);
    doc = (await res.json()) as Discovery;
  } catch (error) {
    if (error instanceof AgUnavailable) throw error;
    throw new AgUnavailable(`${url}: ${(error as Error).message}`);
  }
  if (doc.issuer.replace(/\/+$/, "") !== agEnv.issuer) throw new AgUnavailable(`issuer is ${doc.issuer}, expected ${agEnv.issuer}`);
  discovery = { at: Date.now(), doc };
  return doc;
}

async function keys(): Promise<JWTVerifyGetKey> {
  const { jwks_uri } = await agEndpoints();
  if (!jwks || jwks.uri !== jwks_uri) jwks = { uri: jwks_uri, keys: createRemoteJWKSet(new URL(jwks_uri)) };
  return jwks.keys;
}

export async function checkIdToken(token: string, nonce?: string): Promise<AgClaims | null> {
  return verifyIdToken(token, await keys(), { issuer: agEnv.issuer, clientId: agEnv.clientId, nonce });
}

export async function checkLogoutToken(token: string): Promise<string | null> {
  return verifyLogoutToken(token, await keys(), { issuer: agEnv.issuer, clientId: agEnv.clientId });
}

export interface TokenSet {
  access_token: string;
  id_token: string;
  refresh_token: string;
  expires_in: number;
  scope: string;
}

export type TokenResult = { ok: true; tokens: TokenSet } | { ok: false; error: string; status: number };

async function tokenRequest(params: Record<string, string>): Promise<TokenResult> {
  const { token_endpoint } = await agEndpoints();
  const basic = Buffer.from(`${encodeURIComponent(agEnv.clientId)}:${encodeURIComponent(agEnv.clientSecret)}`).toString("base64");
  let res: Response;
  try {
    res = await fetch(token_endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", authorization: `Basic ${basic}` },
      body: new URLSearchParams(params).toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new AgUnavailable(`token endpoint: ${(error as Error).message}`);
  }
  const body = (await res.json().catch(() => ({}))) as Partial<TokenSet> & { error?: string };
  if (res.status >= 500) throw new AgUnavailable(`token endpoint answered ${res.status}`);
  if (!res.ok || !body.access_token || !body.id_token || !body.refresh_token) {
    return { ok: false, error: body.error ?? `http_${res.status}`, status: res.status };
  }
  return { ok: true, tokens: body as TokenSet };
}

export const exchangeCode = (code: string, verifier: string) =>
  tokenRequest({ grant_type: "authorization_code", code, redirect_uri: agEnv.redirectUri, code_verifier: verifier });

export const refreshTokens = (refreshToken: string) => tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

/**
 * Is the Accountant Genie session behind this access token still alive? Asked by the background status
 * check (session.ts, `liveStatus`): Accountant Genie answers from the session itself, so a sign-out,
 * password change, deactivation, suspension or idle timeout there shows here within seconds. It never
 * renews anything and never counts as activity.
 */
export async function agSessionAlive(accessToken: string): Promise<"alive" | "ended" | "unknown"> {
  try {
    const { userinfo_endpoint } = await agEndpoints();
    const res = await fetch(userinfo_endpoint, {
      headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (res.ok) return "alive";
    return res.status === 401 ? "ended" : "unknown";
  } catch {
    return "unknown";
  }
}

/* ---------- Accountant Genie's API, as the signed-in person ---------- */

export class AgApiError extends Error {
  constructor(
    public readonly status: number,
    path: string,
  ) {
    super(`Accountant Genie ${path} answered ${status}`);
    this.name = "AgApiError";
  }
}

/** GET from Accountant Genie's `/api/v1` with the person's access token. The firm is always theirs: Accountant Genie takes it from the token. */
export async function agGet<T>(accessToken: string, path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${agEnv.apiBaseUrl}/api/v1${path}`, {
      headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new AgUnavailable(`${path}: ${(error as Error).message}`);
  }
  if (!res.ok) throw new AgApiError(res.status, path);
  return (await res.json()) as T;
}
