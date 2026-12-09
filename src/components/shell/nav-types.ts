import type { BusinessIcon } from "@/components/dashboard/business-rows";

/**
 * What the side bar needs to draw the business switcher and the pages. A plain module (not "use client"), so server
 * pages can build it and pass it to the client side bar.
 */
export interface SwitchItem {
  id: string;
  name: string;
  archived: boolean;
  /** The small line under its name in the chooser: entity type and state, or "Archived". Can be empty. */
  meta: string;
  /** Its tile's picture and colour, the same as on the businesses page. */
  icon: BusinessIcon;
  tone: number;
  /** The page header's details for the open business: ABN (formatted, "" when not recorded) and tags. */
  abn: string;
  tags: string[];
}

export interface ShellNav {
  /** The business being worked on; none on the firm's home and admin pages. */
  org?: { id: string; name: string };
  /** The firm's businesses, for the switcher. */
  businesses: SwitchItem[];
  /** Accountant Genie staff: the side bar also offers Admin. */
  staff: boolean;
  /** Href of the current page (highlights its link). */
  active: string;
  /** The person folded the side bar to icons (read from the cookie, so the first paint is already right). */
  rail: boolean;
}

/** Cookie that remembers the side bar folded ("rail") or wide. Only a display preference. */
export const SIDE_COOKIE = "agp_side";

/**
 * Cookie that remembers the business last opened in this browser (its Accountant Genie client id), so opening
 * Payroll goes straight back to it, as Vercel or Render reopen the last project. Only a preference: `/` checks it
 * against the person's own businesses before using it.
 */
export const LAST_ORG_COOKIE = "agp_last_org";
