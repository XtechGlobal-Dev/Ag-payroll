"use client";

import { runEmployees, WIZARD_STEPS } from "@server/payroll";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { back, next, selectedEmployee } from "@/state/transitions";

/** Sticky Back / Next bar shown on every wizard step. */
export function WizardFooter() {
  const { state, update, readOnly } = usePayroll();
  const e = selectedEmployee(state);
  const s = state.step;

  let nextLabel: string;
  if (s < 7) nextLabel = `Next: ${WIZARD_STEPS[s].t} ›`;
  else {
    const left = runEmployees(state).filter((x) => x.id !== e.id && !state.run?.confirmed[x.id]);
    nextLabel = left.length ? `Confirm gross & next employee (${left[0].name.split(" ")[0]}) ›` : "Confirm gross & finish pay run ›";
  }

  return (
    <div className="wizfoot">
      <div className="in px">
        <span className="info">
          <b>{e.name}</b> · Step <b>{s}</b> of 7 · {WIZARD_STEPS[s - 1].t}
        </span>
        <span className="grow" />
        <button
          className="btn"
          type="button"
          onClick={() => {
            update(back);
            if (s > 1) scrollToTop();
          }}
        >
          {s === 1 ? "‹ Pay run overview" : "‹ Back"}
        </button>
        {!(readOnly && s === 7) && (
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              update(next);
              scrollToTop();
            }}
          >
            {nextLabel}
          </button>
        )}
      </div>
    </div>
  );
}
