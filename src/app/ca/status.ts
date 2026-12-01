import type { CompanyListItem } from "@server/auth/users";

/** Badge for a company's sign-in status, shared by the CA dashboard and the Companies page. */
export const COMPANY_STATUS: Record<CompanyListItem["status"], { label: string; cls: string }> = {
  active: { label: "Active", cls: "badge-green" },
  invited: { label: "Invite sent", cls: "badge-blue" },
  invite_expired: { label: "Invite expired", cls: "badge-amber" },
  suspended: { label: "Suspended", cls: "badge-red" },
};
