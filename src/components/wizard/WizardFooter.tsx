"use client";

import { runEmployees, STEP_COUNT, WIZARD_STEPS } from "@server/payroll";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { back, next, selectedEmployee } from "@/state/transitions";

/** Sticky Back / Next bar shown on every wizard step. */
export function WizardFooter({ onBack }: { /** From the first step: back to the payslip. */ onBack: () => void }) {
  const { state, update, locked } = usePayroll();
  const e = selectedEmployee(state);
  const s = state.step;

  let nextLabel: string;
  if (s < STEP_COUNT) nextLabel = `Next: ${WIZARD_STEPS[s].t} ›`;
  else {
    const left = runEmployees(state).filter((x) => x.id !== e.id && !state.run?.confirmed[x.id]);
    nextLabel = left.length ? `Confirm pay & next employee (${left[0].name.split(" ")[0]}) ›` : "Confirm pay & finish pay run ›";
  }

  return (
    <div className="wizfoot">
      <div className="in px">
        <span className="info">
          <b>{e.name}</b> · Step <b>{s}</b> of {STEP_COUNT} · {WIZARD_STEPS[s - 1].t}
        </span>
        <span className="grow" />
        <button
          className="btn"
          type="button"
          onClick={() => {
            if (s === 1) onBack();
            else update(back);
            scrollToTop();
          }}
        >
          {s === 1 ? "‹ Payslip" : "‹ Back"}
        </button>
        {!(locked && s === STEP_COUNT) && (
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
