"use client";

import { issuesFor, listEmployees, type AppState } from "@server/payroll";
import { PayrollProvider, usePayroll } from "@/state/PayrollProvider";
import { SidePanel } from "./panel/SidePanel";
import { RunsPage } from "./runs/RunsPage";
import type { ShellNav } from "./shell/nav-types";
import { PageHeader } from "./shell/PageHeader";
import { SideNav } from "./shell/SideNav";
import type { MenuUser } from "./shell/UserMenu";
import { Wizard } from "./wizard/Wizard";
import { WizardFooter } from "./wizard/WizardFooter";

/** Whose payroll this is, for the page header. */
export interface PayrollContextBar {
  companyName: string;
  /** e.g. "Client of Harbour Accountants". */
  note: string;
}

export interface PayrollAppProps {
  initialState: AppState;
  user: MenuUser;
  /** The business (Accountant Genie client id); every save goes to it. */
  companyId: string;
  /** Side bar: business switcher and pages. */
  nav: ShellNav;
  readOnly?: boolean;
  context: PayrollContextBar;
}

/** The Gross Pay Run Classic artifact screen (pay runs, wizard, calculation & flow) for one business. */
export function PayrollApp({ initialState, companyId, readOnly = false, ...props }: PayrollAppProps) {
  return (
    <PayrollProvider initialState={initialState} companyId={companyId} readOnly={readOnly}>
      <Shell {...props} />
    </PayrollProvider>
  );
}

/**
 * The side bar, then the artifact's dock: the page (header, cards, footer, Back / Next bar) beside the
 * Calculation & flow panel, which stays docked on the right.
 */
function Shell({ user, nav, context }: Omit<PayrollAppProps, "initialState" | "readOnly" | "companyId">) {
  const { state, calc } = usePayroll();
  const wizard = state.view === "wizard" && !!state.run;
  const alerts = listEmployees(state).filter((e) => issuesFor(e, calc(e.id)).length).length;
  return (
    <div className="appframe">
      <SideNav nav={nav} user={user} alerts={alerts} alertsLabel="Employees need attention" />
      <div className="appmain">
        <div className="dockwrap">
          <div className="dockmain">
            <PageHeader companyName={context.companyName} note={context.note} />
            <div className="container px">
              <div className="pagecol">{wizard ? <Wizard /> : <RunsPage />}</div>
            </div>
            <footer className="px">
              Rates follow the General Retail Industry Award 2020: span cl. 15.1, part-time overtime cl. 10.8. Casual overtime rates are defaults to check against
              Table 11. Names, IDs and TFNs are fictional; 123 456 782 is a common test TFN. PAYG tax uses the ATO Schedule 1 statement of formulas (y = a × x − b) for
              the pay date: from 1 July 2026, legislative instrument F2026L00716; 1 July 2024 – 30 June 2026, NAT 1004.
            </footer>
            {wizard && <WizardFooter />}
          </div>
          <SidePanel />
        </div>
      </div>
    </div>
  );
}
