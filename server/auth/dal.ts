import "server-only";
import { redirect } from "next/navigation";
import { HOME_FOR, type Role } from "./constants";
import { getSessionUser, type SessionUser } from "./session";

export { getSessionUser } from "./session";
export type { SessionUser } from "./session";

/**
 * The one place pages, server actions and route handlers check access.
 * - Not signed in → /login
 * - Signed in with a temporary password → /change-password (unless the caller is that page)
 * - Wrong role → that user's own home page
 */
export async function requireUser(roles?: Role[], opts: { allowTempPassword?: boolean } = {}): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowTempPassword) redirect("/change-password");
  if (roles && !roles.includes(user.role)) redirect(HOME_FOR[user.role]);
  return user;
}

/** For route handlers: a status code instead of a redirect. */
export async function userForApi(roles: Role[]): Promise<{ user: SessionUser } | { status: 401 | 403 }> {
  const user = await getSessionUser();
  if (!user) return { status: 401 };
  if (user.mustChangePassword || !roles.includes(user.role)) return { status: 403 };
  return { user };
}
