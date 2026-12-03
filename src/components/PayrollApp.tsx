"use client";

import Link from "next/link";
import type { AppState } from "@server/payroll";
import { PayrollProvider, usePayroll } from "@/state/PayrollProvider";
import { SidePanel } from "./panel/SidePanel";
import { RunsPage } from "./runs/RunsPage";
import { KpiStrip } from "./shell/KpiStrip";
import { PageHeader } from "./shell/PageHeader";
import { SessionWatch } from "./shell/SessionWatch";
import { Sidebar } from "./shell/Sidebar";
import { TopLine } from "./shell/TopLine";
import type { MenuUser } from "./shell/UserMenu";
import { Wizard } from "./wizard/Wizard";
import { WizardFooter } from "./wizard/WizardFooter";

/** Whose payroll this is: the business, shown above the artifact screen. */
export interface PayrollContextBar {
  companyName: string;
  /** Short line under the business name, e.g. "Client of Harbour Accountants". */
  note: string;
  backHref: string;
  backLabel: string;
  /** The business's Employees page, linked from the bar. */
  employeesHref?: string;
}

export interface PayrollAppProps {
  initialState: AppState;
  user: MenuUser;
  /** The business (Accountant Genie client id); every save goes to it. */
  companyId: string;
  /** Accountant Genie staff: the sidebar shows Admin. */
  staff?: boolean;
  /** Sidebar item to highlight (/o/[id]/pay-runs). */
  active: string;
  readOnly?: boolean;
  context?: PayrollContextBar;
}

/** The Gross Pay Run artifact screen (pay runs, wizard, calculation & flow) for one business. */
export function PayrollApp({ initialState, companyId, readOnly = false, ...props }: PayrollAppProps) {
  return (
    <PayrollProvider initialState={initialState} companyId={companyId} readOnly={readOnly}>
      <Shell companyId={companyId} {...props} />
    </PayrollProvider>
  );
}

function Shell({ user, companyId, staff = false, active, context }: Omit<PayrollAppProps, "initialState" | "readOnly">) {
  const { state, readOnly } = usePayroll();
  const wizard = state.view === "wizard" && !!state.run;
  // Same layout rule as the dashboards: white nav | top bar over a grey work area with a main column
  // and a right-hand card column (here the artifact's Calculation & flow panel, still draggable and collapsible).
  return (
    <div className="shell two">
      <Sidebar orgId={companyId} staff={staff} active={active} />
      <div className="mainwrap">
        <TopLine user={user} title={context ? `Pay runs · ${context.companyName}` : "Pay runs"} />
        {context && (
          <div className={`ctxbar px${readOnly ? " ro" : ""}`}>
            <Link href={context.backHref} className="ctxbar-back">
              ← {context.backLabel}
            </Link>
            <span className="ctxbar-who">
              <b>{context.companyName}</b>
              <small>{context.note}</small>
            </span>
            <span className="grow" />
            {context.employeesHref && (
              <Link href={context.employeesHref} className="btn btn-sm">
                Employees
              </Link>
            )}
            {readOnly ? (
              <span className="badge badge-amber">View only · changes are not saved</span>
            ) : (
              <span className="badge badge-green">You can run payroll for this company</span>
            )}
          </div>
        )}
        <div className={`paywork${wizard ? " has-foot" : ""}${context ? " has-ctx" : ""}`}>
          <div className="paymain">
            <PageHeader />
            <KpiStrip />
            <div className="container px">
              <div className="pagecol">{wizard ? <Wizard /> : <RunsPage />}</div>
            </div>
            <footer className="px">
              Rates follow the General Retail Industry Award 2020: span cl. 15.1, part-time overtime cl. 10.8. Casual overtime rates are defaults to check
              against Table 11. Names, IDs and TFNs are fictional; 123 456 782 is a common test TFN.
            </footer>
          </div>
          <SidePanel />
        </div>
        {wizard && <WizardFooter />}
      </div>
      <SessionWatch userId={user.id} />
    </div>
  );
}
