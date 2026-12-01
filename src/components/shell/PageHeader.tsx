"use client";

import { addDays, cap, formatDate, periodEnd } from "@server/payroll";
import { CalendarIcon, CheckIcon } from "@/components/ui/icons";
import { usePayroll, scrollToTop } from "@/state/PayrollProvider";
import { confirmAll, continueRun } from "@/state/transitions";
import { useResetSampleData } from "@/state/useResetSampleData";

export function PageHeader() {
  const { state, update, focusAfter, readOnly } = usePayroll();
  const reset = useResetSampleData();
  const s = state.settings;
  const f = cap(s.freq);
  const wizard = state.view === "wizard";
  const run = state.run;
  const gross = run?.status === "gross";

  const showRuns = (ev: React.MouseEvent) => {
    ev.preventDefault();
    update((d) => void (d.view = "runs"));
    scrollToTop();
  };

  return (
    <div className="px">
      <div className="phead">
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
            {wizard || run ? (
              <>
                {f} Pay Run <span className={`badge ${gross ? "badge-green" : "badge-grey"}`}>{gross ? "Gross ready" : "Draft"}</span>
              </>
            ) : (
              "Pay runs"
            )}
          </h1>
          <div className="sub">
            <CalendarIcon />
            {formatDate(addDays(s.start, 0), true)} – {formatDate(periodEnd(s), true)}
          </div>
        </div>
        <div className="page-actions">
          {wizard ? (
            <>
              <button
                className="btn-ghost"
                type="button"
                id="drawerBtn"
                onClick={() => {
                  update((d) => void (d.pane.open = !d.pane.open));
                  focusAfter(state.pane.open ? "drawerBtn" : "flowSw");
                }}
              >
                {state.pane.open ? "Hide calculation & flow" : "Calculation & flow"}
              </button>
              <button className="btn-ghost" type="button" onClick={showRuns}>
                Pay run overview
              </button>
            </>
          ) : run ? (
            gross ? (
              <button className="btn-hero done" type="button" disabled>
                <CheckIcon />
                Gross Pay Confirmed
              </button>
            ) : (
              <>
                <button
                  className="btn-ghost"
                  type="button"
                  onClick={() => {
                    update(continueRun);
                    scrollToTop();
                  }}
                >
                  Continue pay run
                </button>
                {!readOnly && (
                  <button className="btn-hero" type="button" onClick={() => update(confirmAll)}>
                    <CheckIcon />
                    Confirm Gross Pay
                  </button>
                )}
              </>
            )
          ) : readOnly ? null : (
            <button className="btn-ghost" type="button" onClick={reset.onClick}>
              {reset.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
