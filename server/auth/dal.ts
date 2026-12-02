import "server-only";
import { notFound, redirect } from "next/navigation";
import { orgAccess, type OrgAccess } from "./access";
import { getSession, getSessionUser, type SessionUser } from "./session";

export { getSession, getSessionUser } from "./session";
export type { ActiveSession, SessionUser } from "./session";

/**
 * The one place pages and server actions check who is signed in. Not signed in (or the Accountant Genie
 * session behind it has ended) → /auth/login, which comes straight back when Accountant Genie still has them.
 * `from` is where to return afterwards (a path on this app).
 */
export async function requireUser(from = "/"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/auth/login?returnTo=${encodeURIComponent(from)}`);
  return user;
}

/** Accountant Genie staff only (the /admin pages). Anyone else gets a 404, never "forbidden". */
export async function requireStaff(from = "/admin"): Promise<SessionUser> {
  const user = await requireUser(from);
  if (!user.staff) notFound();
  return user;
}

/** For route handlers: a status code instead of a redirect. */
export async function sessionForApi() {
  const session = await getSession();
  return session ?? null;
}

/**
 * A business page: the signed-in person and the business they may open, or a 404 (another firm's business,
 * or one that does not exist, look the same). Pages pass their own path to come back to after sign-in.
 */
export async function requireOrg(clientId: string, from: string): Promise<{ user: SessionUser; access: OrgAccess }> {
  const user = await requireUser(from);
  const session = await getSession();
  const access = session ? await orgAccess(session, clientId) : null;
  if (!access) notFound();
  return { user, access };
}
