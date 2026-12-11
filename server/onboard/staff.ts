import "server-only";
import { cookies } from "next/headers";
import { authEnv } from "@server/config/env";
import { COOKIE } from "@server/auth/constants";
import { sign, unsign } from "@server/auth/tokens";
import type { AppState, Employee, PortalAccess } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { keyMatches } from "./link";

/**
 * The staff portal's way in (2026-12-11): `/staff/<business>/<employee>/<secret>`. As with self-onboarding, the link's
 * secret finds the person (only its hash is kept) and the password they chose opens it in each browser. The cookie
 * (12 hours, path /staff) names the business, the employee and the link it was made for, so a new link or removed
 * access signs every browser out at once.
 */
const SESSION_HOURS = 12;

export function staffLink(orgId: string, employeeId: string, key: string): string {
  return `${authEnv.appUrl}/staff/${encodeURIComponent(orgId)}/${encodeURIComponent(employeeId)}/${encodeURIComponent(key)}`;
}

/** Whose link it is, with the business's document. Null for anything else, whatever the reason. */
export async function staffForLink(orgId: string, employeeId: string, key: string): Promise<{ state: AppState; employee: Employee; access: PortalAccess } | null> {
  if (!orgId || orgId.length > 80 || !employeeId || employeeId.length > 40) return null;
  const state = await loadState(orgId);
  const employee = state.emps.find((e) => e.id === employeeId);
  const access = employee?.rec?.portal;
  if (!employee || !access || !keyMatches(key, access.keyHash)) return null;
  return { state, employee, access };
}

/** Which link a sign-in was made with. */
const linkOf = (access: PortalAccess): string => access.keyHash.slice(0, 24);

export async function staffSignedIn(orgId: string, employeeId: string, access: PortalAccess): Promise<boolean> {
  const jar = await cookies();
  const c = unsign<{ o: string; i: string; l: string }>(jar.get(COOKIE.staff)?.value);
  return !!access.hash && c?.o === orgId && c.i === employeeId && c.l === linkOf(access);
}

export async function startStaffSession(orgId: string, employeeId: string, access: PortalAccess): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE.staff, sign({ o: orgId, i: employeeId, l: linkOf(access) }, SESSION_HOURS * 60), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/staff",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function endStaffSession(): Promise<void> {
  const jar = await cookies();
  jar.delete({ name: COOKIE.staff, path: "/staff" });
}
