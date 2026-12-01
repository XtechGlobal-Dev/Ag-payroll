import "server-only";
import { db, isUniqueViolation, query } from "@server/db/client";
import { LIMITS, type Role } from "./constants";

/** Full row, for the auth code only. Never send it to the browser (it holds the password hash). */
export interface UserRow {
  id: string;
  role: Role;
  name: string;
  email: string;
  password_hash: string;
  firm_name: string | null;
  company_id: string | null;
  email_verified: boolean;
  must_change_password: boolean;
  temp_password_expired: boolean;
  status: "active" | "suspended";
  locked: boolean;
}

const USER_COLUMNS = `
  id, role, name, email, password_hash, firm_name, company_id, status, must_change_password,
  email_verified_at IS NOT NULL AS email_verified,
  COALESCE(temp_password_expires_at < now(), false) AS temp_password_expired,
  COALESCE(locked_until > now(), false) AS locked`;

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const rows = (await db().query(`SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = lower($1)`, [email])) as UserRow[];
  return rows[0] ?? null;
}

export async function findUserById(id: string): Promise<UserRow | null> {
  const rows = (await db().query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id])) as UserRow[];
  return rows[0] ?? null;
}

/** New CA from the sign up page; email not verified yet. Null when the email is already used. */
export async function createCa(input: { name: string; firmName: string; email: string; passwordHash: string }): Promise<string | null> {
  try {
    const rows = await query<{ id: string }>`
      INSERT INTO users (role, name, firm_name, email, password_hash)
      VALUES ('ca', ${input.name}, ${input.firmName}, ${input.email}, ${input.passwordHash})
      RETURNING id`;
    return rows[0].id;
  } catch (err) {
    if (isUniqueViolation(err)) return null;
    throw err;
  }
}

/** Counts a wrong password; the account locks for a while after too many in a row. */
export async function recordFailedLogin(userId: string): Promise<void> {
  await query`
    UPDATE users SET
      failed_logins = failed_logins + 1,
      locked_until = CASE WHEN failed_logins + 1 >= ${LIMITS.maxFailedLogins}::int
                          THEN now() + make_interval(mins => ${LIMITS.lockMinutes}::int) ELSE locked_until END,
      updated_at = now()
    WHERE id = ${userId}`;
}

export async function clearFailedLogins(userId: string): Promise<void> {
  await query`UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ${userId} AND (failed_logins > 0 OR locked_until IS NOT NULL)`;
}

export async function markEmailVerified(userId: string): Promise<void> {
  await query`UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = ${userId}`;
}

/**
 * Saves a password the user chose, clears the temporary-password flag and the lock,
 * and signs the user out everywhere (in one transaction).
 */
export async function setOwnPassword(userId: string, passwordHash: string): Promise<void> {
  const sql = db();
  await sql.transaction([
    sql`UPDATE users SET password_hash = ${passwordHash}, must_change_password = false, temp_password_expires_at = NULL,
          failed_logins = 0, locked_until = NULL, updated_at = now() WHERE id = ${userId}`,
    sql`DELETE FROM sessions WHERE user_id = ${userId}`,
  ]);
}

/** A company and its first login, created together. Null when the email is already used. */
export async function createCompanyWithUser(input: {
  caId: string;
  companyName: string;
  abn: string | null;
  contactName: string;
  email: string;
  passwordHash: string;
}): Promise<{ companyId: string; userId: string } | null> {
  try {
    const rows = await query<{ company_id: string; user_id: string }>`
      WITH c AS (
        INSERT INTO companies (ca_id, name, abn) VALUES (${input.caId}, ${input.companyName}, ${input.abn}) RETURNING id
      )
      INSERT INTO users (role, name, email, password_hash, company_id, email_verified_at, must_change_password, temp_password_expires_at)
      SELECT 'company', ${input.contactName}, ${input.email}, ${input.passwordHash}, c.id, NULL, true,
             now() + make_interval(days => ${LIMITS.tempPasswordDays}::int)
      FROM c
      RETURNING company_id, id AS user_id`;
    return { companyId: rows[0].company_id, userId: rows[0].user_id };
  } catch (err) {
    if (isUniqueViolation(err)) return null;
    throw err;
  }
}

/**
 * New temporary password for a company user who has not signed in yet. Only works for the CA that owns the company.
 * Returns the login's email and name, or null when there is nothing to resend.
 */
export async function resetCompanyTempPassword(caId: string, companyId: string, passwordHash: string): Promise<{ email: string; name: string; companyName: string } | null> {
  const sql = db();
  const [rows] = await sql.transaction([
    sql`UPDATE users u SET password_hash = ${passwordHash},
          temp_password_expires_at = now() + make_interval(days => ${LIMITS.tempPasswordDays}::int),
          failed_logins = 0, locked_until = NULL, updated_at = now()
        FROM companies c
        WHERE u.company_id = c.id AND c.id = ${companyId} AND c.ca_id = ${caId} AND u.must_change_password
        RETURNING u.email, u.name, c.name AS company_name`,
    sql`DELETE FROM sessions s USING users u, companies c
        WHERE s.user_id = u.id AND u.company_id = c.id AND c.id = ${companyId} AND c.ca_id = ${caId} AND u.must_change_password`,
  ]);
  const row = (rows as { email: string; name: string; company_name: string }[])[0];
  return row ? { email: row.email, name: row.name, companyName: row.company_name } : null;
}

export interface CompanyListItem {
  id: string;
  name: string;
  abn: string | null;
  contact_name: string;
  contact_email: string;
  status: "invited" | "invite_expired" | "active" | "suspended";
  created_at: string;
}

/** Companies owned by one CA. The CA id always comes from the session, never from the browser. */
export async function listCompaniesForCa(caId: string): Promise<CompanyListItem[]> {
  return query<CompanyListItem>`
    SELECT c.id, c.name, c.abn, u.name AS contact_name, u.email AS contact_email, c.created_at::text,
      CASE WHEN u.status = 'suspended' THEN 'suspended'
           WHEN u.must_change_password AND u.temp_password_expires_at < now() THEN 'invite_expired'
           WHEN u.must_change_password THEN 'invited'
           ELSE 'active' END AS status
    FROM companies c JOIN users u ON u.company_id = c.id
    WHERE c.ca_id = ${caId}
    ORDER BY c.created_at DESC`;
}

export interface CaListItem {
  id: string;
  name: string;
  firm_name: string | null;
  email: string;
  email_verified: boolean;
  status: "active" | "suspended";
  companies: number;
  created_at: string;
}

export async function listCas(): Promise<CaListItem[]> {
  return query<CaListItem>`
    SELECT u.id, u.name, u.firm_name, u.email, u.email_verified_at IS NOT NULL AS email_verified, u.status, u.created_at::text,
           (SELECT count(*)::int FROM companies c WHERE c.ca_id = u.id) AS companies
    FROM users u WHERE u.role = 'ca'
    ORDER BY u.created_at DESC`;
}

export interface CompanyWithCa {
  id: string;
  name: string;
  abn: string | null;
  ca_name: string;
  firm_name: string | null;
  contact_email: string;
  created_at: string;
}

export async function listAllCompanies(): Promise<CompanyWithCa[]> {
  return query<CompanyWithCa>`
    SELECT c.id, c.name, c.abn, ca.name AS ca_name, ca.firm_name, u.email AS contact_email, c.created_at::text
    FROM companies c JOIN users ca ON ca.id = c.ca_id JOIN users u ON u.company_id = c.id
    ORDER BY c.created_at DESC`;
}
