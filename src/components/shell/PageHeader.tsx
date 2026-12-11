"use client";

import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { useResetSampleData } from "@/state/useResetSampleData";
import { BusinessSwitcher } from "./BusinessSwitcher";
import { useShell } from "./ShellFrame";

/**
 * The pay run screen's page header (`.page-header.biz`): only the business chooser (user request 2026-12-08: no
 * crumbs or sub line), the run's status beside it in the step-by-step view, and the actions: Reset sample data, or
 * in that view the panel toggle and Back to the payslip.
 */
export function PageHeader({ steps: wizard = false, plain = false, onBack }: { /** The step-by-step view. */ steps?: boolean; /** One payslip: no Reset sample data. */ plain?: boolean; onBack?: () => void }) {
  const shell = useShell();
  const { state, update, focusAfter, readOnly } = usePayroll();
  const reset = useResetSampleData();

  return (
    <div className="page-header biz">
      <div className="page-header-inner px">
        <div className="ph-title">
          {shell && <BusinessSwitcher nav={shell.nav} />}
          {wizard && <span className="badge badge-grey">Draft</span>}
        </div>
        <div className="page-actions">
          {readOnly && <span className="badge badge-amber">View only · changes are not saved</span>}
          {wizard ? (
            <>
              <button
                className="btn"
                type="button"
                id="drawerBtn"
                onClick={() => {
                  update((d) => void (d.pane.open = !d.pane.open));
                  focusAfter(state.pane.open ? "drawerBtn" : "flowSw");
                }}
              >
                {state.pane.open ? "Hide calculation & flow" : "Calculation & flow"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  onBack?.();
                  scrollToTop();
                }}
              >
                Back to the payslip
              </button>
            </>
          ) : readOnly || plain ? null : (
            <button className="btn" type="button" onClick={reset.onClick}>
              {reset.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
