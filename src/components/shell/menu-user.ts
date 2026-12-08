/**
 * What the side bar shows about the signed-in person (from their Accountant Genie account). A plain module,
 * not "use client", so server pages can build it; the menu itself is UserMenu.tsx.
 */
export interface MenuUser {
  /** Accountant Genie user id: the tab reloads when someone else signs in (SessionWatch). */
  id: string;
  name: string;
  email: string;
  roleLabel: string;
  /** Their Accountant Genie firm. */
  org: string | null;
  /** View only (Accountant Genie viewer, or a read-only "sign in as"). */
  readOnly: boolean;
  /** An Accountant Genie admin viewing this firm as its owner. */
  impersonated: boolean;
}

/** Only the fields the menu needs, so nothing else of the session is sent to the browser. */
export function menuUser(u: { id: string; name: string; email: string; roleLabel: string; firmName: string; readOnly: boolean; impersonated: boolean }): MenuUser {
  return { id: u.id, name: u.name, email: u.email, roleLabel: u.roleLabel, org: u.firmName || null, readOnly: u.readOnly, impersonated: u.impersonated };
}
