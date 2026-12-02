"use client";

import { EMPLOYMENT_TYPE_NAME, employeeState, hours, issuesFor, money, r2, runEmployees } from "@server/payroll";
import { Avatar, StatusPill, TfnPill } from "@/components/ui/badges";
import { CalendarIcon, OkCircleIcon, UsersIcon, WarnIcon } from "@/components/ui/icons";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { openEmployee } from "@/state/transitions";
import { useAddEmployee } from "@/state/useAddEmployee";
import { GenerateModal } from "./GenerateModal";

export function RunsPage() {
  const { state, update, calc, focusAfter, genOpen, setGenOpen, readOnly } = usePayroll();
  const run = state.run;

  const onAddEmployee = useAddEmployee();

  const genButton = (
    <button
      className="btn-hero sm"
      type="button"
      id="openGen"
      onClick={() => {
        setGenOpen(true);
        focusAfter("s-freq");
      }}
    >
      <CalendarIcon />
      {run ? "Generate new pay run" : "Generate pay run"}
    </button>
  );

  const actions = readOnly ? null : (
    <div className="page-actions">
      <button className="btn-ghost" type="button" onClick={onAddEmployee}>
        + Add Employee
      </button>
      {genButton}
    </div>
  );

  return (
    <>
      {run ? renderRunTable(actions) : renderNoRunYet(actions)}
      {genOpen && !readOnly && <GenerateModal />}
    </>
  );

  function renderRunTable(actions: React.ReactNode) {
    const cs = runEmployees(state).map((e) => ({ e, c: calc(e.id) }));
    const total = (k: "gross" | "ote") => r2(cs.reduce((s, x) => s + x.c[k], 0));
    const totalHours = (fn: (c: (typeof cs)[number]["c"]) => number) => hours(cs.reduce((s, x) => s + fn(x.c), 0));
    const withIssues = cs.map((x) => ({ e: x.e, i: issuesFor(x.e, x.c) })).filter((x) => x.i.length);
    const open = (id: string) => {
      update((d) => openEmployee(d, id));
      scrollToTop();
    };

    return (
      <>
        {withIssues.length ? (
          <div className="alert">
            <WarnIcon />
            <span className="msg1">
              {withIssues.length} employee{withIssues.length > 1 ? "s need" : " needs"} attention before you confirm gross pay.
            </span>
            <button className="btn-ghost" type="button" onClick={() => update((d) => void (d.showIssues = !d.showIssues))}>
              {state.showIssues ? "Hide details" : "View details"} →
            </button>
            {state.showIssues && (
              <ul>
                {withIssues.map((x) => (
                  <li key={x.e.id}>
                    <b>{x.e.name}:</b> {x.i.join(" ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="alert ok">
            <OkCircleIcon />
            <span className="msg1">All employees are ready. Confirm gross pay to move on to super and tax.</span>
          </div>
        )}
        <div className="card">
          <div className="cardhead">
            <h3>
              <UsersIcon />
              Employees
            </h3>
            {actions}
          </div>
          <div className="table-wrap">
            <table className="table big-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th className="r">Base Rate</th>
                  <th className="r">Ordinary Hrs</th>
                  <th className="r">Leave Hrs</th>
                  <th className="r">Overtime Hrs</th>
                  <th className="r">Super base</th>
                  <th className="r">Gross Pay</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {cs.map(({ e, c }) => (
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
                        <Avatar name={e.name} size={42} />
                        <div>
                          <div className="nm">{e.name}</div>
                          <div className="ty">
                            {EMPLOYMENT_TYPE_NAME[e.type]}
                            {run!.confirmed[e.id] ? " · confirmed" : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="r num">{money(c.base)}</td>
                    <td className="r num">{hours(c.ordW)}</td>
                    <td className="r num">{hours(c.paidL + c.unpaidH)}</td>
                    <td className="r num">{hours(c.otH)}</td>
                    <td className="r num" style={{ color: "var(--green)" }}>{money(c.ote)}</td>
                    <td className="r num"><strong>{money(c.gross)}</strong></td>
                    <td><StatusPill status={employeeState(e, c)} /></td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td>Total</td>
                  <td></td>
                  <td className="r num">{totalHours((c) => c.ordW)}</td>
                  <td className="r num">{totalHours((c) => c.paidL + c.unpaidH)}</td>
                  <td className="r num">{totalHours((c) => c.otH)}</td>
                  <td className="r num">{money(total("ote"))}</td>
                  <td className="r num">{money(total("gross"))}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  function renderNoRunYet(actions: React.ReactNode) {
    return (
      <>
        <div className="alert info">
          <CalendarIcon />
          <span className="msg1">
            {readOnly ? (
              "No pay run yet for this company."
            ) : (
              <>
                No pay run yet. Click <b>Generate pay run</b> to choose the period and who to pay.
              </>
            )}
          </span>
        </div>
        <div className="card">
          <div className="cardhead">
            <h3>
              <UsersIcon />
              Employees
            </h3>
            {actions}
          </div>
          <div className="table-wrap">
            <table className="table big-table">
              <thead>
                <tr>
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
                      <div className="name-cell">
                        <Avatar name={e.name} size={42} />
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
                {/* Payroll: new companies start with no employees. */}
                {!state.emps.length && (
                  <tr>
                    <td colSpan={4} className="muted">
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
