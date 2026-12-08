"use client";

import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { useResetSampleData } from "@/state/useResetSampleData";
import { BusinessSwitcher } from "./BusinessSwitcher";
import type { ShellNav } from "./nav-types";

/**
 * The pay run screen's page header (`.page-header.biz`): only the business chooser (user request 2026-12-08: no
 * crumbs or sub line), the run's status beside it in the wizard, and the actions. Pay runs: Reset sample data.
 * Wizard: the panel toggle and Back to pay runs.
 */
export function PageHeader({ nav }: { nav: ShellNav }) {
  const { state, update, focusAfter, readOnly } = usePayroll();
  const reset = useResetSampleData();
  const wizard = state.view === "wizard" && !!state.run;
  const confirmed = state.run?.status === "gross";

  const showRuns = (ev: React.MouseEvent) => {
    ev.preventDefault();
    update((d) => void (d.view = "runs"));
    scrollToTop();
  };

  return (
    <div className="page-header biz">
      <div className="page-header-inner px">
        <div className="ph-title">
          <BusinessSwitcher nav={nav} />
          {wizard && <span className={`badge ${confirmed ? "badge-green" : "badge-grey"}`}>{confirmed ? "Confirmed" : "Draft"}</span>}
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
              <button className="btn" type="button" onClick={showRuns}>
                Back to pay runs
              </button>
            </>
          ) : readOnly ? null : (
            <button className="btn" type="button" onClick={reset.onClick}>
              {reset.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
