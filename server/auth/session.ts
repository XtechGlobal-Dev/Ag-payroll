import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { authEnv } from "@server/config/env";
import { query } from "@server/db/client";
import { COOKIE, LIMITS } from "./constants";
import { AgUnavailable, agSessionAlive, checkIdToken, refreshTokens, type TokenSet } from "./oidc";
import { userFromClaims, type AgClaims, type SessionUser } from "./oidc-core";
import { hashToken, openToken, randomToken, sealToken } from "./tokens";

export type { SessionUser } from "./oidc-core";

/**
 * Payroll's session, tied to an Accountant Genie session.
 *
 * The browser holds only a random token (host-only cookie); the `app_sessions` row holds its hash, the
 * identity claims, and Accountant Genie's tokens, encrypted. Every request checks the row; when the access
 * token is within a minute of expiring, one request renews it with Accountant Genie. If Accountant Genie
 * refuses — its session ended, the firm's plan dropped Payroll, the person was deactivated — the Payroll
 * session ends too. Signing out of Accountant Genie also ends it at once (back-channel logout).
 */

interface SessionRow {
  id: string;
  ag_user_id: string;
  ag_sid: string;
  claims: AgClaims;
  id_token_enc: string;
  access_token_enc: string;
  refresh_token_enc: string;
  access_expires_at: string | Date;
  refreshing_until: string | Date | null;
}

/** A signed-in request: the person, plus what only the server may hold (never sent to the browser). */
export interface ActiveSession {
  user: SessionUser;
  accessToken: string;
  idToken: string;
}

function cookieOptions(expires: Date) {
  return { httpOnly: true, secure: authEnv.secureCookies, sameSite: "lax" as const, path: "/", expires };
}

const ms = (v: string | Date) => new Date(v).getTime();

/** Start a Payroll session after a successful sign-in with Accountant Genie. */
export async function createSession(tokens: TokenSet, claims: AgClaims): Promise<void> {
  await query`
    INSERT INTO app_users (ag_user_id, firm_id, email, name, last_seen_at)
    VALUES (${claims.sub}, ${claims.firm_id}, ${claims.email}, ${claims.name}, now())
    ON CONFLICT (ag_user_id) DO UPDATE SET firm_id = EXCLUDED.firm_id, email = EXCLUDED.email, name = EXCLUDED.name, last_seen_at = now()`;
  const token = randomToken();
  const expires = new Date(Date.now() + LIMITS.sessionHours * 3_600_000);
  const accessExpires = new Date(Date.now() + tokens.expires_in * 1000);
  await query`
    INSERT INTO app_sessions (id, ag_user_id, ag_sid, claims, id_token_enc, access_token_enc, refresh_token_enc, access_expires_at, expires_at)
    VALUES (${hashToken(token)}, ${claims.sub}, ${claims.sid}, ${JSON.stringify(claims)}::jsonb, ${sealToken(tokens.id_token)},
            ${sealToken(tokens.access_token)}, ${sealToken(tokens.refresh_token)}, ${accessExpires.toISOString()}, ${expires.toISOString()})`;
  await query`DELETE FROM app_sessions WHERE expires_at < now()`;
  (await cookies()).set(COOKIE.session, token, cookieOptions(expires));
}

async function loadRow(id: string): Promise<SessionRow | null> {
  const rows = await query<SessionRow>`
    SELECT id, ag_user_id, ag_sid, claims, id_token_enc, access_token_enc, refresh_token_enc, access_expires_at, refreshing_until
    FROM app_sessions WHERE id = ${id} AND expires_at > now()`;
  return rows[0] ?? null;
}

const deleteRow = (id: string) => query`DELETE FROM app_sessions WHERE id = ${id}`;

/** Another request is renewing: wait briefly for its new token rather than presenting the same refresh token twice. */
async function waitForRenewal(id: string): Promise<SessionRow | null> {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const row = await loadRow(id);
    if (!row) return null;
    if (ms(row.access_expires_at) > Date.now() + 5_000) return row;
  }
  return null;
}

/**
 * Renew the Accountant Genie tokens. A guarded update makes one request the renewer: Accountant Genie
 * rotates refresh tokens and treats a reused one as stolen, so two requests must never both present it.
 */
async function renew(row: SessionRow): Promise<SessionRow | null> {
  const stillValid = ms(row.access_expires_at) > Date.now() + 5_000;
  const won = await query<{ id: string }>`
    UPDATE app_sessions SET refreshing_until = now() + make_interval(secs => ${LIMITS.refreshLockSeconds}::int)
    WHERE id = ${row.id} AND (refreshing_until IS NULL OR refreshing_until < now())
    RETURNING id`;
  if (won.length === 0) return stillValid ? row : waitForRenewal(row.id);

  const refreshToken = openToken(row.refresh_token_enc);
  if (!refreshToken) {
    await deleteRow(row.id);
    return null;
  }
  let result;
  try {
    result = await refreshTokens(refreshToken);
  } catch (error) {
    // Accountant Genie is unreachable: keep going on the current token while it lasts; try again next request.
    await query`UPDATE app_sessions SET refreshing_until = NULL WHERE id = ${row.id}`;
    if (error instanceof AgUnavailable) return stillValid ? row : null;
    throw error;
  }
  if (!result.ok) {
    // Accountant Genie said no: its session ended, Payroll left the plan, or the person lost access.
    await deleteRow(row.id);
    return null;
  }
  const claims = await checkIdToken(result.tokens.id_token);
  if (!claims || claims.sub !== row.ag_user_id || claims.sid !== row.ag_sid) {
    await deleteRow(row.id);
    return null;
  }
  const accessExpires = new Date(Date.now() + result.tokens.expires_in * 1000);
  const updated = await query<SessionRow>`
    UPDATE app_sessions SET
      claims = ${JSON.stringify(claims)}::jsonb,
      id_token_enc = ${sealToken(result.tokens.id_token)},
      access_token_enc = ${sealToken(result.tokens.access_token)},
      refresh_token_enc = ${sealToken(result.tokens.refresh_token)},
      access_expires_at = ${accessExpires.toISOString()},
      refreshing_until = NULL
    WHERE id = ${row.id}
    RETURNING id, ag_user_id, ag_sid, claims, id_token_enc, access_token_enc, refresh_token_enc, access_expires_at, refreshing_until`;
  return updated[0] ?? null;
}

/** The signed-in session, renewed when due. Null when signed out, ended at Accountant Genie, or expired. Once per request. */
export const getSession = cache(async (): Promise<ActiveSession | null> => {
  const token = (await cookies()).get(COOKIE.session)?.value;
  if (!token) return null;
  let row = await loadRow(hashToken(token));
  if (!row) return null;
  if (ms(row.access_expires_at) - Date.now() < LIMITS.refreshEarlySeconds * 1000) {
    row = await renew(row);
    if (!row) return null;
  }
  const accessToken = openToken(row.access_token_enc);
  const idToken = openToken(row.id_token_enc);
  if (!accessToken || !idToken) {
    await deleteRow(row.id);
    return null;
  }
  return { user: userFromClaims(row.claims), accessToken, idToken };
});

export async function getSessionUser(): Promise<SessionUser | null> {
  return (await getSession())?.user ?? null;
}

/**
 * The background status check behind every open tab's real-time sign-in status (GET /auth/status).
 * Signed out when the Payroll session is gone (signed out here, or ended by Accountant Genie's back-channel
 * logout) or when Accountant Genie says the session behind it has ended. It never renews tokens: an open
 * tab left alone must not keep the person signed in. When the access token has run out it says "still
 * signed in" and the next real request renews (or ends) the session.
 */
export async function liveStatus(): Promise<{ signedIn: boolean; userId: string | null }> {
  const token = (await cookies()).get(COOKIE.session)?.value;
  if (!token) return { signedIn: false, userId: null };
  const id = hashToken(token);
  const rows = await query<{ ag_user_id: string; access_token_enc: string; access_expires_at: string | Date }>`
    SELECT ag_user_id, access_token_enc, access_expires_at FROM app_sessions WHERE id = ${id} AND expires_at > now()`;
  const row = rows[0];
  if (!row) return { signedIn: false, userId: null };
  const accessToken = ms(row.access_expires_at) > Date.now() + 5_000 ? openToken(row.access_token_enc) : null;
  if (accessToken && (await agSessionAlive(accessToken)) === "ended") {
    await deleteRow(id);
    return { signedIn: false, userId: null };
  }
  return { signedIn: true, userId: row.ag_user_id };
}

/** End this browser's Payroll session. Returns its id_token (for Accountant Genie's sign-out), when there was one. */
export async function deleteSession(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(COOKIE.session)?.value;
  let idToken: string | null = null;
  if (token) {
    const rows = await query<{ id_token_enc: string }>`DELETE FROM app_sessions WHERE id = ${hashToken(token)} RETURNING id_token_enc`;
    idToken = rows[0] ? openToken(rows[0].id_token_enc) : null;
  }
  store.delete(COOKIE.session);
  return idToken;
}

/** Back-channel logout: Accountant Genie says this session of theirs ended. Returns how many Payroll sessions ended with it. */
export async function endSessionsForAgSid(agSid: string): Promise<number> {
  const rows = await query<{ id: string }>`DELETE FROM app_sessions WHERE ag_sid = ${agSid} RETURNING id`;
  return rows.length;
}
