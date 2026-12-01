"use client";

import { money, visibleTypes } from "@server/payroll";
import { SuperBadge } from "@/components/ui/badges";
import { usePayroll } from "@/state/PayrollProvider";
import { selectedEmployee } from "@/state/transitions";
import { AddLineRow, HoursCheck, LeaveRule, LineRow, PageCard } from "../parts";

export function StepLeave() {
  const { state, calc } = usePayroll();
  const e = selectedEmployee(state);
  const c = calc(e.id);
  const cas = e.type === "cas";
  const leave = visibleTypes(e).filter((x) => x.sec === "leave");

  return (
    <PageCard
      n={6}
      title="Leave"
      intro="Paid leave is paid at the base rate and counts as ordinary hours (super applies). Unpaid leave is $0. Then the ordinary hours check runs."
    >
      <LeaveRule c={c} where="leave" />
      <div className="table-wrap">
        <table className="table earn">
          <thead>
            <tr>
              <th>Leave type</th>
              <th className="r">Rate</th>
              <th className="r">Hours</th>
              <th className="r">Amount</th>
              <th>Super</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {leave.length ? (
              leave.map((t) => <LineRow key={t.k} e={e} c={c} t={t} />)
            ) : (
              <tr>
                <td colSpan={6} className="muted">
                  No leave this period. Add a line below if needed.
                </td>
              </tr>
            )}
            {!cas && (
              <tr className={`line ${c.loading ? "s-ote" : "s-zero"}`}>
                <td className="lab">
                  <b>Annual leave loading</b>
                  <small>{e.loadOn ? `${e.loadPct}% of annual leave pay · automatic` : "Not eligible (set in step 4)"}</small>
                </td>
                <td className="r muted">{e.loadOn ? `${e.loadPct}%` : "–"}</td>
                <td className="r muted">–</td>
                <td className="r num"><strong>{money(c.loading ? c.loading.amt : 0)}</strong></td>
                <td>{c.loading && <SuperBadge line={c.loading} />}</td>
                <td></td>
              </tr>
            )}
            <AddLineRow e={e} sec="leave" />
          </tbody>
        </table>
      </div>
      <div className="explain" style={{ marginTop: 16 }}>
        <HoursCheck c={c} />
      </div>
    </PageCard>
  );
}
