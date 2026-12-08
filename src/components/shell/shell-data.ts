import "server-only";
import { cookies } from "next/headers";
import type { SessionUser } from "@server/auth/dal";
import { listFirmOrganisations } from "@server/store/org-store";
import { formatAbn } from "@server/payroll";
import { businessLook, businessMeta, businessTags } from "@/components/dashboard/business-rows";
import { SIDE_COOKIE, type ShellNav } from "./nav-types";

/**
 * The side bar's data for a signed-in page: the firm's businesses for the switcher (from the `organisations`
 * cache; it doesn't call Accountant Genie), the open business if there is one, and whether the person keeps the
 * side bar folded.
 */
export async function shellNav(user: SessionUser, active: string, org?: { id: string; name: string }): Promise<ShellNav> {
  const [items, jar] = await Promise.all([
    listFirmOrganisations(user.firmId).catch((error) => {
      console.error("[payroll] business list for the switcher failed", error);
      return [];
    }),
    cookies(),
  ]);
  return {
    org,
    businesses: items.map((o) => ({ id: o.id, name: o.name, archived: o.archived, meta: businessMeta(o), ...businessLook(o), abn: formatAbn(o.abn), tags: businessTags(o) })),
    staff: user.staff,
    active,
    rail: jar.get(SIDE_COOKIE)?.value === "rail",
  };
}
