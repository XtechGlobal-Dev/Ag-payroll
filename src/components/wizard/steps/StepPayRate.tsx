"use client";

import { money, r2, RATE_ROWS } from "@server/payroll";
import { NumberInput } from "@/components/ui/NumberInput";
import { usePayroll } from "@/state/PayrollProvider";
import { selectedEmployee, setChoice, setNumber } from "@/state/transitions";
import { PageCard } from "../parts";

export function StepPayRate() {
  const { state, update, calc } = usePayroll();
  const e = selectedEmployee(state);
  const c = calc(e.id);
  const cas = e.type === "cas";
  const R = state.settings.rates[cas ? "cas" : "perm"];

  return (
    <PageCard n={4} title="Pay rate" intro="The base hourly rate every other rate is built from.">
      <div className="two-col">
        <div>
          <div className="form-grid two">
            {cas ? (
              <div className="field">
                <span className="field-label">Pay basis</span>
                <input className="input" value="Hourly (casual)" disabled aria-label="Pay basis" />
              </div>
            ) : (
              <label className="field" htmlFor="e-basis">
                <span className="field-label">Pay basis</span>
                <select className="input" id="e-basis" value={e.basis} onChange={(ev) => update((d) => setChoice(d, "basis", ev.target.value))}>
                  <option value="salary">Annual salary</option>
                  <option value="hourly">Hourly rate</option>
                </select>
              </label>
            )}
            {!cas && e.basis === "salary" ? (
              <label className="field" htmlFor="e-salary">
                <span className="field-label">Annual salary ($)</span>
                <NumberInput className="input num" min={0} id="e-salary" value={e.salary} onValue={(v) => update((d) => setNumber(d, "salary", v))} />
              </label>
            ) : (
              <label className="field" htmlFor="e-hourly">
                <span className="field-label">{cas ? "Base hourly rate before loading ($)" : "Hourly rate ($)"}</span>
                <NumberInput className="input num" min={0} step={0.01} id="e-hourly" value={e.hourly} onValue={(v) => update((d) => setNumber(d, "hourly", v))} />
              </label>
            )}
            {cas ? (
              <div className="field">
                <span className="field-label">Ordinary hours</span>
                <input className="input" value="Paid for hours worked" disabled aria-label="Ordinary hours" />
              </div>
            ) : (
              <label className="field" htmlFor="e-hpw">
                <span className="field-label">{e.type === "ft" ? "Ordinary hours / week" : "Agreed hours / week"}</span>
                <NumberInput className="input num" min={0} max={38} step={0.25} id="e-hpw" value={e.hpw} onValue={(v) => update((d) => setNumber(d, "hpw", v))} />
              </label>
            )}
            {!cas && (
              <div className="field">
                <span className="field-label">Annual leave loading</span>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <label className="check" htmlFor="e-loadOn">
                    <input type="checkbox" id="e-loadOn" checked={e.loadOn} onChange={(ev) => update((d) => setChoice(d, "loadOn", ev.target.checked))} />
                    Eligible
                  </label>
                  <NumberInput
                    className="input num"
                    style={{ width: 84 }}
                    min={0}
                    step={0.5}
                    id="e-loadPct"
                    value={e.loadPct}
                    aria-label="Loading percent"
                    onValue={(v) => update((d) => setNumber(d, "loadPct", v))}
                  />
                  %
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="explain">
          <h4>Base rate calculation</h4>
          {c.baseRows.map((row) => (
            <div className="row" key={row.label}>
              <span>
                {row.label}
                <div className="f">{row.formula}</div>
              </span>
              <b>{row.value}</b>
            </div>
          ))}
          {c.cas && (
            <div className="row">
              <span>
                Casual weekday rate
                <div className="f">{money(c.base)} × 125%</div>
              </span>
              <b>{money(r2(c.base * 1.25))}</b>
            </div>
          )}
        </div>
      </div>
      <h4 style={{ margin: "20px 0 8px", fontSize: 14 }}>
        {cas ? "Casual" : "Full / part-time"} rates for {e.name}
      </h4>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Hour type</th>
              <th className="r">Award %</th>
              <th className="r">$ / hr</th>
              <th>Super</th>
            </tr>
          </thead>
          <tbody>
            {RATE_ROWS.map(([k, l]) => (
              <tr key={k}>
                <td>{l}</td>
                <td className="r num">{R[k]}%</td>
                <td className="r num">{money(r2((c.base * R[k]) / 100))}</td>
                <td>
                  {k.startsWith("ot") ? <span className="badge badge-amber">No super</span> : <span className="badge badge-green">Super applies</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PageCard>
  );
}
