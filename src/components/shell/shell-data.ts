import "server-only";
import type { SessionUser } from "@server/auth/dal";
import { listFirmOrganisations } from "@server/store/org-store";
import type { ShellNav } from "./nav-types";

/**
 * The top bar's data for a signed-in page: the firm's businesses for the switcher (from the `organisations`
 * cache; it doesn't call Accountant Genie), and the open business if there is one.
 */
export async function shellNav(user: SessionUser, active: string, org?: { id: string; name: string }): Promise<ShellNav> {
  const items = await listFirmOrganisations(user.firmId).catch((error) => {
    console.error("[payroll] business list for the switcher failed", error);
    return [];
  });
  return {
    org,
    businesses: items.map((o) => ({ id: o.id, name: o.name, archived: o.archived })),
    staff: user.staff,
    active,
  };
}
