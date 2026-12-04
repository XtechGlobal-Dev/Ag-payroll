"use client";

import { doneCount, STEP_COUNT, stepStates, WIZARD_STEPS } from "@server/payroll";
import { usePayroll } from "@/state/PayrollProvider";
import { goToStep, selectedEmployee } from "@/state/transitions";
import { StepDetails } from "./steps/StepDetails";
import { StepGross } from "./steps/StepGross";
import { StepLeave } from "./steps/StepLeave";
import { StepPayRate } from "./steps/StepPayRate";
import { StepSuper } from "./steps/StepSuper";
import { StepTax } from "./steps/StepTax";
import { StepTfn } from "./steps/StepTfn";
import { StepTimesheet } from "./steps/StepTimesheet";

export function Wizard() {
  const { state, readOnly } = usePayroll();
  return (
    <>
      <StepScale />
      {/* View only (super admin): every input and button inside the step is disabled. */}
      <fieldset className="ro-fieldset" disabled={readOnly}>
        {renderStep(state.step)}
      </fieldset>
    </>
  );
}

function renderStep(step: number) {
  switch (step) {
    case 1: return <StepDetails />;
    case 2: return <StepTfn />;
    case 3: return <StepSuper />;
    case 4: return <StepPayRate />;
    case 5: return <StepTimesheet />;
    case 6: return <StepLeave />;
    case 7: return <StepGross />;
    default: return <StepTax />;
  }
}

function StepScale() {
  const { state, update, calc } = usePayroll();
  const e = selectedEmployee(state);
  const s = stepStates(e, calc(e.id), state.run);
  const cur = state.step;
  const dn = doneCount(s);
  return (
    <div className="scale">
      <div className="scale-top">
        <div>
          <b>{e.name}</b> <small>· {dn} of {STEP_COUNT} steps complete</small>
        </div>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${Math.round((dn / STEP_COUNT) * 100)}%` }} />
        </div>
      </div>
      <ol>
        {WIZARD_STEPS.map((x, i) => {
          const n = i + 1;
          return (
            <li key={n} className={`${s[i]} ${n === cur ? "cur" : ""}`}>
              <button
                type="button"
                aria-current={n === cur ? "step" : "false"}
                onClick={() => {
                  update((d) => goToStep(d, n));
                  window.scrollTo(0, 0);
                }}
              >
                <span className="nd">{s[i] === "done" && n !== cur ? "✓" : s[i] === "warn" && n !== cur ? "!" : n}</span>
                <span className="lb">{x.t}</span>
                <span className="sl">{x.d}</span>
              </button>
            </li>
          );
        })}
        <span className="fill" style={{ width: `calc((100% - 100%/${STEP_COUNT}) * ${(cur - 1) / (STEP_COUNT - 1)})` }} />
      </ol>
    </div>
  );
}
