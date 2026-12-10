"use client";

import {
  addDays,
  EMPLOYMENT_TYPE_NAME,
  employeeState,
  formatDate,
  hours,
  issuesFor,
  money,
  periodEnd,
  r2,
  runEmployees,
  runTotals,
  STEP_COUNT,
} from "@server/payroll";
import { useState } from "react";
import { Avatar, StatusPill, TfnPill } from "@/components/ui/badges";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { confirmAll, continueRun, discardRun, openEmployee } from "@/state/transitions";
import { useAddEmployee } from "@/state/useAddEmployee";
import { GenerateModal } from "./GenerateModal";

/**
 * The artifact's pay runs page: with a run, the summary strip (Period, Payment date, Status, Super, W1, W2,
 * Net pay), the attention notice and the employees table with tax and net pay; without one, the employees
 * on file. View-only people get no add, generate or confirm buttons.
 */
export function RunsPage() {
  const { state, update, calc, tax, focusAfter, genOpen, setGenOpen, readOnly, showToast } = usePayroll();
  const run = state.run;
  /** "Discard draft" takes two clicks, like "Reset sample data". */
  const [discarding, setDiscarding] = useState(false);
  const onAddEmployee = useAddEmployee();
  const s = state.settings;

  const buttons = readOnly ? null : (
    <div className="page-actions" style={{ padding: "8px 0" }}>
      <button className="btn" type="button" id="addEmp" onClick={onAddEmployee}>
        + Add employee
      </button>
      <button
        className="btn btn-primary"
        type="button"
        id="openGen"
        onClick={() => {
          setGenOpen(true);
          focusAfter("s-freq");
        }}
      >
        {run ? "Generate new pay run" : "Generate pay run"} ›
      </button>
    </div>
  );
  const toolbar = (
    <div className="toolbar">
      <h3 style={{ fontSize: 16, padding: "14px 0" }}>Employees</h3>
      {buttons}
    </div>
  );

  return (
    <>
      {run ? renderRun() : renderNoRunYet()}
      {genOpen && !readOnly && <GenerateModal />}
    </>
  );

  function renderRun() {
    const r = run!;
    const cs = runEmployees(state).map((e) => ({ e, c: calc(e.id), p: tax(e.id) }));
    const t = runTotals(cs);
    const hrs = (fn: (x: (typeof cs)[number]) => number) => hours(r2(cs.reduce((sum, x) => sum + fn(x), 0)));
    const conf = cs.filter((x) => r.confirmed[x.e.id]).length;
    const withIssues = cs.map((x) => ({ e: x.e, i: issuesFor(x.e, x.c) })).filter((x) => x.i.length);
    const confirmed = r.status === "gross";
    const open = (id: string) => {
      update((d) => openEmployee(d, id));
      scrollToTop();
    };

    return (
      <>
        <div className="card summary-strip s7" style={{ margin: 0 }}>
          <div>
            <span>Period</span>
            <strong>
              {formatDate(addDays(s.start, 0))} – {formatDate(periodEnd(s))}
            </strong>
          </div>
          <div>
            <span>Payment date</span>
            <strong>{formatDate(addDays(s.pay, 0))}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>
              {confirmed ? (
                <span className="badge badge-green">Confirmed</span>
              ) : (
                <span className="badge badge-blue">
                  Draft · {conf} of {cs.length} confirmed
                </span>
              )}
            </strong>
          </div>
          <div>
            <span>Super {cs[0] ? cs[0].p.superPct : 12}% (on top)</span>
            <strong className="num sup">{money(t.sup)}</strong>
          </div>
          <div className="hl">
            <span>Gross wages (W1)</span>
            <strong className="num big">{money(t.gross)}</strong>
          </div>
          <div>
            <span>PAYG tax (W2)</span>
            <strong className="num big tax">{money(t.tax)}</strong>
          </div>
          <div>
            <span>Net pay</span>
            <strong className="num big">{money(t.net)}</strong>
          </div>
        </div>

        {withIssues.length ? (
          <div className="notice notice-amber" style={{ margin: 0, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <strong style={{ flex: 1, minWidth: 220 }}>
              ⚠ {withIssues.length} employee{withIssues.length > 1 ? "s need" : " needs"} attention before you confirm gross pay.
            </strong>
            <button className="btn btn-sm" type="button" id="issuesBtn" onClick={() => update((d) => void (d.showIssues = !d.showIssues))}>
              {state.showIssues ? "Hide details" : "View details"} →
            </button>
            {state.showIssues && (
              <ul style={{ flexBasis: "100%" }}>
                {withIssues.map((x) => (
                  <li key={x.e.id}>
                    <b>{x.e.name}:</b> {x.i.join(" ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="notice notice-blue" style={{ margin: 0 }}>
            All employees are ready. Tax and net pay are worked out for each one below.
          </div>
        )}

        <div className="card">
          {toolbar}
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th className="r">Base rate</th>
                  <th className="r">Ordinary hrs</th>
                  <th className="r">Leave hrs</th>
                  <th className="r">Overtime hrs</th>
                  <th className="r">Super base</th>
                  <th className="r">Gross pay</th>
                  <th>Tax scale</th>
                  <th className="r">PAYG tax</th>
                  <th className="r">Net pay</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {cs.map(({ e, c, p }) => (
                  <tr
                    key={e.id}
                    className="emprow"
                    tabIndex={0}
                    onClick={() => open(e.id)}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        open(e.id);
                      }
                    }}
                  >
                    <td>
                      <div className="name-cell">
                        <Avatar name={e.name} />
                        <div>
                          <strong style={{ color: "var(--ink)" }}>{e.name}</strong>
                          <div className="muted small">
                            {EMPLOYMENT_TYPE_NAME[e.type]}
                            {r.confirmed[e.id] ? " · confirmed" : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="r num">{money(c.base)}</td>
                    <td className="r num">{hours(c.ordW)}</td>
                    <td className="r num">{hours(c.paidL + c.unpaidH)}</td>
                    <td className="r num">{hours(c.otH)}</td>
                    <td className="r num" style={{ color: "var(--green)" }}>
                      {money(c.ote)}
                    </td>
                    <td className="r num">
                      <strong style={{ color: "var(--ink)" }}>{money(c.gross)}</strong>
                    </td>
                    <td className="small">{p.sc.short}</td>
                    <td className="r num" style={{ color: "var(--red)" }}>
                      {p.ok ? money(p.tax) : "–"}
                    </td>
                    <td className="r num">
                      <strong style={{ color: "var(--ink)" }}>{p.ok ? money(p.net) : "–"}</strong>
                    </td>
                    <td>
                      <StatusPill status={employeeState(e, c)} />
                    </td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td>Total</td>
                  <td></td>
                  <td className="r num">{hrs((x) => x.c.ordW)}</td>
                  <td className="r num">{hrs((x) => x.c.paidL + x.c.unpaidH)}</td>
                  <td className="r num">{hrs((x) => x.c.otH)}</td>
                  <td className="r num">{money(t.ote)}</td>
                  <td className="r num">{money(t.gross)}</td>
                  <td></td>
                  <td className="r num" style={{ color: "var(--red)" }}>
                    {money(t.tax)}
                  </td>
                  <td className="r num">{money(t.net)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="card-body run-foot">
            <span className="muted small">Click an employee to open their {STEP_COUNT} steps.</span>
            {/* Payroll addition (2026-12-10): the way back from a pay run that was generated by mistake */}
            {!readOnly && !confirmed && (
              <button
                className="btn-danger-link"
                type="button"
                id="discardRun"
                onBlur={() => setDiscarding(false)}
                onClick={() => {
                  if (!discarding) {
                    setDiscarding(true);
                    return;
                  }
                  setDiscarding(false);
                  update(discardRun);
                  showToast("Draft pay run discarded. The employees and their hours are still on file.");
                }}
              >
                {discarding ? "Click again to discard" : "Discard draft"}
              </button>
            )}
            <button
              className="btn"
              type="button"
              id="continue"
              onClick={() => {
                update(continueRun);
                scrollToTop();
              }}
            >
              {confirmed ? "Open pay run" : "Continue pay run"}
            </button>
            {!readOnly && (
              <button className={`btn btn-primary${confirmed ? " done" : ""}`} type="button" id="confirmAll" disabled={confirmed} onClick={() => update(confirmAll)}>
                {confirmed ? "Pay run confirmed ✓" : "Confirm pay run"}
              </button>
            )}
          </div>
        </div>
      </>
    );
  }

  function renderNoRunYet() {
    return (
      <>
        <div className="notice notice-blue" style={{ margin: 0 }}>
          {readOnly ? (
            "No pay run yet for this business."
          ) : (
            <>
              No pay run yet. Click <b>Generate pay run</b> to choose the period and who to pay.
            </>
          )}
        </div>
        <div className="card">
          {toolbar}
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Type</th>
                  <th>Classification</th>
                  <th className="r">Base rate</th>
                  <th>TFN</th>
                </tr>
              </thead>
              <tbody>
                {state.emps.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <div className="name-cell">
                        <Avatar name={e.name} />
                        <div>
                          <strong style={{ color: "var(--ink)" }}>{e.name}</strong>
                          <div className="muted small">{e.title}</div>
                        </div>
                      </div>
                    </td>
                    <td>{EMPLOYMENT_TYPE_NAME[e.type]}</td>
                    <td>{e.cls}</td>
                    <td className="r num">{money(calc(e.id).base)}</td>
                    <td>
                      <TfnPill tfn={e.tfn} />
                    </td>
                  </tr>
                ))}
                {/* Payroll: new businesses start with no employees. */}
                {!state.emps.length && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No employees yet.{readOnly ? "" : " Click + Add employee to add your first one."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }
}
