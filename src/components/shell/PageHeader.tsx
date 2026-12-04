"use client";

import { addDays, cap, formatDate, periodEnd } from "@server/payroll";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { useResetSampleData } from "@/state/useResetSampleData";

/**
 * The artifact's page header (`.page-header`): crumbs, the title with the run's status, the sub line and the
 * actions. Pay runs: Reset sample data. Wizard: the panel toggle and Back to pay runs.
 */
export function PageHeader({ companyName, note }: { companyName: string; note: string }) {
  const { state, update, focusAfter, readOnly } = usePayroll();
  const reset = useResetSampleData();
  const s = state.settings;
  const f = cap(s.freq);
  const wizard = state.view === "wizard" && !!state.run;
  const confirmed = state.run?.status === "gross";

  const showRuns = (ev: React.MouseEvent) => {
    ev.preventDefault();
    update((d) => void (d.view = "runs"));
    scrollToTop();
  };

  return (
    <div className="page-header">
      <div className="page-header-inner px">
        <div>
          <div className="crumbs">
            {wizard ? (
              <>
                Payroll ›{" "}
                <a href="#" onClick={showRuns}>
                  Pay runs
                </a>{" "}
                › <b>{f} pay run</b>
              </>
            ) : (
              <>
                Payroll › <b>Pay runs</b>
              </>
            )}
          </div>
          <h1>
            {wizard ? (
              <>
                {f} pay run <span className={`badge ${confirmed ? "badge-green" : "badge-grey"}`}>{confirmed ? "Confirmed" : "Draft"}</span>
              </>
            ) : (
              "Pay runs"
            )}
          </h1>
          <div className="page-sub">
            {wizard
              ? `${formatDate(addDays(s.start, 0), true)} – ${formatDate(periodEnd(s), true)} · paid ${formatDate(addDays(s.pay, 0), true)}`
              : `${companyName} · ${note} · General Retail Industry Award 2020`}
          </div>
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
