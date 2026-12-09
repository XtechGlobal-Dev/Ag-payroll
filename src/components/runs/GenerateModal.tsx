"use client";

import { useEffect, useState } from "react";
import { cap, EMPLOYMENT_TYPE_NAME, formatDate, money, PAY_FREQUENCIES, periodEnd } from "@server/payroll";
import { Avatar, TfnPill } from "@/components/ui/badges";
import { DatePicker } from "@/components/ui/DatePicker";
import { CalendarIcon } from "@/components/ui/icons";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { generateRun, includedIds, setIncluded, setSetting } from "@/state/transitions";
import { RateTable } from "./RateTable";

/** "Generate pay run" pop-up: period, who to pay, and the award rate table. */
export function GenerateModal() {
  const { state, update, calc, setGenOpen, focusAfter } = usePayroll();
  const [error, setError] = useState<string | null>(null);
  const s = state.settings;
  const run = state.run;

  const close = () => {
    setGenOpen(false);
    focusAfter("openGen");
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setGenOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setGenOpen]);

  const generate = () => {
    const ids = includedIds(state);
    if (!ids.length) {
      setError("Include at least one employee");
      return;
    }
    update((d) => generateRun(d, ids));
    setGenOpen(false);
    scrollToTop();
  };

  return (
    <div
      className="gen-backdrop"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) setGenOpen(false);
      }}
    >
      <div className="gen-modal" role="dialog" aria-modal="true" aria-labelledby="genTitle">
        <div className="cardhead">
          <h3 id="genTitle">
            <CalendarIcon />
            {run ? "Generate a new pay run" : "Generate a pay run"}
          </h3>
          <button className="icon-btn" type="button" aria-label="Close" onClick={close}>
            ✕
          </button>
        </div>
        <div className="gen-body">
          <div className="card-body">
            <p className="muted" style={{ margin: "0 0 14px" }}>
              Choose the pay period and who to pay. Then work through 7 steps for each employee, up to gross pay.
            </p>
            {run && (
              <div className="notice notice-amber" style={{ margin: "0 0 14px" }}>
                Generating again replaces the current draft pay run.
              </div>
            )}
            <div className="form-grid">
              <label className="field" htmlFor="s-freq">
                <span className="field-label">Pay frequency</span>
                <select className="input" id="s-freq" value={s.freq} onChange={(ev) => update((d) => setSetting(d, "freq", ev.target.value))}>
                  {PAY_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {cap(f)}
                    </option>
                  ))}
                </select>
                <span className="field-hint">52 · 26 · 12 pays a year</span>
              </label>
              {/* not a <label> around the field: a press on the calendar would count as a press on the label */}
              <div className="field">
                <label className="field-label" htmlFor="s-start">
                  Period start
                </label>
                <DatePicker className="input" id="s-start" value={s.start} onChange={(day) => update((d) => setSetting(d, "start", day))} />
                <span className="field-hint">Ends {formatDate(periodEnd(s), true)}</span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="s-pay">
                  Payment date
                </label>
                <DatePicker className="input" id="s-pay" value={s.pay} onChange={(day) => update((d) => setSetting(d, "pay", day))} />
                <span className="field-hint">Payslips within 1 working day</span>
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table big-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th style={{ width: 44 }}>
                    <span className="sr">Include</span>
                  </th>
                  <th>Employee</th>
                  <th>Classification</th>
                  <th className="r">Base Rate</th>
                  <th>TFN</th>
                </tr>
              </thead>
              <tbody>
                {state.emps.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <input
                        type="checkbox"
                        className="incl"
                        id={`inc-${e.id}`}
                        checked={e.inc !== false}
                        aria-label={`Include ${e.name}`}
                        onChange={(ev) => {
                          setError(null);
                          update((d) => setIncluded(d, e.id, ev.target.checked));
                        }}
                      />
                    </td>
                    <td>
                      <div className="name-cell">
                        <Avatar name={e.name} size={40} />
                        <div>
                          <div className="nm">{e.name}</div>
                          <div className="ty">{EMPLOYMENT_TYPE_NAME[e.type]}</div>
                        </div>
                      </div>
                    </td>
                    <td>{e.cls}</td>
                    <td className="r num">{money(calc(e.id).base)}</td>
                    <td><TfnPill tfn={e.tfn} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-body">
            <RateTable />
          </div>
        </div>
        <div className="gen-foot">
          <button className="btn-ghost" type="button" onClick={close}>
            Cancel
          </button>
          <button className="btn-hero" type="button" onClick={generate}>
            {error ?? "Generate pay run ›"}
          </button>
        </div>
      </div>
    </div>
  );
}
