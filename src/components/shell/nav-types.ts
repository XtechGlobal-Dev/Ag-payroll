/**
 * What the top bar needs to draw the business switcher and tabs. A plain module (not "use client"), so server
 * pages can build it and pass it to the client top bar.
 */
export interface SwitchItem {
  id: string;
  name: string;
  archived: boolean;
}

export interface ShellNav {
  /** The business being worked on; none on the firm's home and admin pages. */
  org?: { id: string; name: string };
  /** The firm's businesses, for the switcher. */
  businesses: SwitchItem[];
  /** Accountant Genie staff: the switcher also offers Admin. */
  staff: boolean;
  /** Href of the current page (highlights the tab). */
  active: string;
}
