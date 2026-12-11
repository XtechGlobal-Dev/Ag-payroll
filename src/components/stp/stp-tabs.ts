/** The Single Touch Payroll page's tabs. Apart from the page itself, so the server can read them too. */
export type StpTab = "overview" | "final" | "setup";
export const STP_TABS: readonly (readonly [StpTab, string])[] = [["overview", "Overview"], ["final", "Finalisation"], ["setup", "Setup"]];
