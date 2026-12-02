"use client";

import { hours, money, visibleTypes } from "@server/payroll";
import { usePayroll } from "@/state/PayrollProvider";
import { selectedEmployee } from "@/state/transitions";
import { Extras } from "../Extras";
import { AddLineRow, LeaveRule, LineRow, PageCard } from "../parts";

export function StepTimesheet() {
  const { state, calc } = usePayroll();
  const e = selectedEmployee(state);
  const c = calc(e.id);
  const earn = visibleTypes(e).filter((x) => x.sec === "earn");

  return (
    <PageCard
      n={5}
      title="Timesheet"
      intro="Hours worked this period. Ordinary hours at unsociable times get penalty rates (super applies). Hours beyond ordinary hours are overtime (no super)."
    >
      <LeaveRule c={c} where="timesheet" />
      <div className="legend">
        <span className="badge badge-green">Super applies</span>OTE<span className="badge badge-amber">No super</span>overtime
      </div>
      <div className="table-wrap">
        <table className="table earn">
          <thead>
            <tr>
              <th>Earnings rate</th>
              <th className="r">Rate</th>
              <th className="r">Hours</th>
              <th className="r">Amount</th>
              <th>Super</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {earn.map((t) => (
              <LineRow key={t.k} e={e} c={c} t={t} />
            ))}
            <AddLineRow e={e} sec="earn" />
          </tbody>
        </table>
      </div>
      <Extras e={e} c={c} />
      <div className="foot-totals">
        <div>
          <span>Ordinary + paid leave hrs</span>
          <strong className="num">
            {hours(c.ordW + c.paidL)}
            {c.cas ? "" : ` / ${hours(c.expected ?? 0)}`}
          </strong>
        </div>
        <div>
          <span>Overtime hrs</span>
          <strong className="num">{hours(c.otH)}</strong>
        </div>
        <div>
          <span>Super applies on</span>
          <strong className="num" style={{ color: "var(--green)" }}>{money(c.ote)}</strong>
        </div>
        <div>
          <span>No super</span>
          <strong className="num" style={{ color: "var(--amber)" }}>{money(c.nonOte)}</strong>
        </div>
        <div className="g">
          <span>Gross pay</span>
          <strong className="num">{money(c.gross)}</strong>
        </div>
      </div>
    </PageCard>
  );
}
