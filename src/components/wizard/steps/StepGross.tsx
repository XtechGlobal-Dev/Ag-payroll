"use client";

import { doneCount, hours, issuesFor, money, runEmployees, STEP_COUNT, stepStates } from "@server/payroll";
import { Avatar, SuperBadge } from "@/components/ui/badges";
import { usePayroll } from "@/state/PayrollProvider";
import { selectedEmployee } from "@/state/transitions";

export function StepGross() {
  const { state, update, calc } = usePayroll();
  const e = selectedEmployee(state);
  const c = calc(e.id);
  const conf = state.run?.confirmed[e.id];
  const issues = issuesFor(e, c);

  const pick = (id: string) =>
    update((d) => {
      d.sel = id;
      if (d.view === "wizard") d.step = 1;
    });

  return (
    <div className="pagecol">
      <div className="card">
        <div className="card-body">
          <div className="page-title">
            <div>
              <h2>Step 7 · Gross pay</h2>
              <p>Every line for {e.name} this period. Check the super column, then go on to step 8 for tax and net pay.</p>
            </div>
            {conf ? <span className="badge badge-green">Confirmed</span> : <span className="badge badge-grey">Not confirmed</span>}
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Line</th>
                <th>Calculation</th>
                <th className="r">Amount</th>
                <th>Super</th>
              </tr>
            </thead>
            <tbody>
              {c.all.length ? (
                c.all.map((L) => (
                  <tr key={L.k}>
                    <td>
                      <strong>{L.l}</strong>
                      {L.h ? <div className="muted small">{hours(L.h)} hrs</div> : null}
                    </td>
                    <td className="num muted">{L.expr}</td>
                    <td className="r num"><strong>{money(L.amt)}</strong></td>
                    <td><SuperBadge line={L} /></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="muted">No lines yet. Go back to steps 5 and 6.</td>
                </tr>
              )}
              <tr className="total-row">
                <td>Gross pay</td>
                <td></td>
                <td className="r num">{money(c.gross)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="slipsum">
          <div className="g"><span>Gross pay</span><strong className="num">{money(c.gross)}</strong></div>
          <div className="s"><span>Super applies on (OTE)</span><strong className="num">{money(c.ote)}</strong></div>
          <div className="n"><span>No super</span><strong className="num">{money(c.nonOte)}</strong></div>
        </div>
      </div>
      {issues.length ? (
        <div className="notice notice-amber" style={{ margin: 0 }}>
          <strong>Check before confirming</strong>
          <ul>
            {issues.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="notice notice-blue" style={{ margin: 0 }}>All checks passed for this employee.</div>
      )}
      <div className="card">
        <div className="card-body" style={{ paddingBottom: 6 }}>
          <h3 style={{ fontSize: 15 }}>Pay run progress</h3>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Employee</th>
                <th className="r">Steps</th>
                <th className="r">Gross</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {runEmployees(state).map((x) => {
                const cx = calc(x.id);
                return (
                  <tr
                    key={x.id}
                    className={`emprow ${x.id === e.id ? "sel" : ""}`}
                    tabIndex={0}
                    onClick={() => pick(x.id)}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        pick(x.id);
                      }
                    }}
                  >
                    <td>
                      <div className="name-cell">
                        <Avatar name={x.name} size={26} />
                        {x.name}
                      </div>
                    </td>
                    <td className="r num">{doneCount(stepStates(x, cx, state.run))}/{STEP_COUNT}</td>
                    <td className="r num">{money(cx.gross)}</td>
                    <td>
                      {state.run?.confirmed[x.id] ? <span className="badge badge-green">Confirmed</span> : <span className="badge badge-grey">In progress</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
