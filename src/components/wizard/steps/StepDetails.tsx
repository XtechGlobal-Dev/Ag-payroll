"use client";

import { useState } from "react";
import { EMPLOYMENT_TYPE_NAME, runEmployees } from "@server/payroll";
import { usePayroll } from "@/state/PayrollProvider";
import { removeFromRun, selectedEmployee, setChoice, setText } from "@/state/transitions";
import { PageCard } from "../parts";

const TYPE_FACTS = {
  ft: [
    ["Ordinary hours", "38 a week (average)"],
    ["Paid leave", "Annual, personal, public holidays"],
    ["Hours above ordinary", "Overtime"],
  ],
  pt: [
    ["Ordinary hours", "Agreed hours each day, under 38/wk"],
    ["Paid leave", "Yes, pro rata"],
    ["Hours beyond agreed hours", "Overtime (cl. 10.8)"],
  ],
  cas: [
    ["Ordinary hours", "Paid for hours worked"],
    ["Casual loading", "25% on every hour"],
    ["Paid annual / personal leave", "No (loading replaces it)"],
    ["Minimum shift", "3 hours"],
  ],
} as const;

export function StepDetails() {
  const { state, update } = usePayroll();
  const e = selectedEmployee(state);
  const [delLabel, setDelLabel] = useState<string | null>(null);

  const onRemove = () => {
    if (runEmployees(state).length <= 1) {
      setDelLabel("Keep at least one employee");
      return;
    }
    if (delLabel !== "Click again to remove from this pay run") {
      setDelLabel("Click again to remove from this pay run");
      return;
    }
    setDelLabel(null);
    update(removeFromRun);
  };

  return (
    <PageCard n={1} title="Employee details" intro="Who the employee is and how they're employed. The employment type decides which rates and leave apply.">
      <div className="form-grid">
        <label className="field" htmlFor="e-name">
          <span className="field-label">Full name</span>
          <input className="input" id="e-name" value={e.name} onChange={(ev) => update((d) => setText(d, "name", ev.target.value))} />
        </label>
        <label className="field" htmlFor="e-title">
          <span className="field-label">Job title</span>
          <input className="input" id="e-title" value={e.title} onChange={(ev) => update((d) => setText(d, "title", ev.target.value))} />
        </label>
        <div className="field">
          <span className="field-label">Employee ID</span>
          <input className="input" value={e.id} disabled aria-label="Employee ID" />
        </div>
        <label className="field" htmlFor="e-type">
          <span className="field-label">Employment type</span>
          <select className="input" id="e-type" value={e.type} onChange={(ev) => update((d) => setChoice(d, "type", ev.target.value))}>
            <option value="ft">Full-time</option>
            <option value="pt">Part-time</option>
            <option value="cas">Casual</option>
          </select>
        </label>
        <label className="field" htmlFor="e-cls">
          <span className="field-label">Award classification</span>
          <input className="input" id="e-cls" value={e.cls} onChange={(ev) => update((d) => setText(d, "cls", ev.target.value))} />
          <span className="field-hint">Sets the minimum rate under the award</span>
        </label>
        <div className="field">
          <span className="field-label">Award</span>
          <input className="input" value="General Retail Industry Award 2020" disabled aria-label="Award" />
        </div>
      </div>
      <div className="explain" style={{ marginTop: 16 }}>
        <h4>What {EMPLOYMENT_TYPE_NAME[e.type].toLowerCase()} means for pay</h4>
        {TYPE_FACTS[e.type].map(([k, v]) => (
          <div className="row" key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 14, display: "flex", justifyContent: "flex-end" }}>
        <button className="btn-danger-link" type="button" onClick={onRemove}>
          {delLabel ?? "Remove from pay run"}
        </button>
      </div>
    </PageCard>
  );
}
