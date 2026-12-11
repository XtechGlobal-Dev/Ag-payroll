"use client";

import { hours, TFN_WEIGHTS, tfnCheck, tfnDigits, tfnWeightedSum, type MedicareExemption } from "@server/payroll";
import { ScaleBlock } from "@/components/tax/TaxParts";
import { usePayroll } from "@/state/PayrollProvider";
import { selectedEmployee, setChoice, setMedicare, setText } from "@/state/transitions";
import { PageCard } from "../parts";

const yesNo = (v: boolean) => (v ? "true" : "false");

export function StepTfn() {
  const { state, update, tax } = usePayroll();
  const e = selectedEmployee(state);
  const t = tfnCheck(e.tfn);
  const d = tfnDigits(e.tfn);
  const sum = d.length === 9 ? tfnWeightedSum(d) : 0;

  return (
    <PageCard n={2} title="TFN declaration" intro="From the employee's TFN declaration. It doesn't change gross pay. It decides PAYG withholding in the tax step.">
      <div className="two-col">
        <div className="form-grid two">
          <label className="field" htmlFor="e-tfn">
            <span className="field-label">Tax file number</span>
            <input
              className="input"
              id="e-tfn"
              inputMode="numeric"
              autoComplete="off"
              placeholder="9 digits"
              value={e.tfn}
              onChange={(ev) => update((dr) => setText(dr, "tfn", ev.target.value))}
            />
            <span className={t.s === "ok" ? "tfn-ok" : t.s === "none" ? "tfn-warn" : "tfn-bad"}>{t.l}</span>
          </label>
          <label className="field" htmlFor="e-res">
            <span className="field-label">Australian resident for tax</span>
            <select className="input" id="e-res" value={yesNo(e.resident)} onChange={(ev) => update((dr) => setChoice(dr, "resident", ev.target.value === "true"))}>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>
          <label className="field" htmlFor="e-tft">
            <span className="field-label">Claims tax-free threshold</span>
            <select className="input" id="e-tft" value={yesNo(e.tft)} onChange={(ev) => update((dr) => setChoice(dr, "tft", ev.target.value === "true"))}>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
            <span className="field-hint">Only from one employer at a time</span>
          </label>
          <label className="field" htmlFor="e-help">
            <span className="field-label">HELP / study loan</span>
            <select className="input" id="e-help" value={yesNo(e.help)} onChange={(ev) => update((dr) => setChoice(dr, "help", ev.target.value === "true"))}>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>
          <label className="field" htmlFor="e-medicare">
            <span className="field-label">Medicare levy exemption</span>
            <select className="input" id="e-medicare" value={e.medicare || "none"} onChange={(ev) => update((dr) => setMedicare(dr, ev.target.value as MedicareExemption))}>
              <option value="none">None</option>
              <option value="full">Full exemption</option>
              <option value="half">Half exemption</option>
            </select>
            <span className="field-hint">From a Medicare levy variation declaration. Full = Scale 5, half = Scale 6 (with the tax-free threshold)</span>
          </label>
        </div>
        <div className="explain">
          <h4>Check-digit test</h4>
          <p className="muted small" style={{ margin: 0 }}>
            Multiply each digit by its weight and add them up. A valid TFN&apos;s total divides evenly by 11.
          </p>
          {d.length === 9 ? (
            <>
              <div className="tfngrid">
                {d.split("").map((x, i) => (
                  <div key={i}>
                    {x}
                    <small>
                      ×{TFN_WEIGHTS[i]} = {Number(x) * TFN_WEIGHTS[i]}
                    </small>
                  </div>
                ))}
              </div>
              <div className="row"><span>Weighted sum</span><b>{sum}</b></div>
              <div className="row"><span>÷ 11</span><b>{hours(sum / 11)}</b></div>
            </>
          ) : (
            <p className="muted small">Enter a 9-digit TFN to see the check-digit test.</p>
          )}
          <div className={`msg ${t.s === "ok" ? "ok" : t.s === "none" ? "warn" : "bad"}`}>{t.n}</div>
        </div>
      </div>
      <div className="explain" id="scaleblk" style={{ marginTop: 16 }}>
        <ScaleBlock e={e} p={tax(e.id)} />
      </div>
    </PageCard>
  );
}
