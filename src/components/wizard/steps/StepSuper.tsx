"use client";

import { hours, money } from "@server/payroll";
import { SuperYesNo } from "@/components/ui/badges";
import { usePayroll } from "@/state/PayrollProvider";
import { selectedEmployee } from "@/state/transitions";
import { PageCard } from "../parts";

/** Step 3: where super applies. No fund details here; super itself is calculated later. */
export function StepSuper() {
  const { state, calc } = usePayroll();
  const e = selectedEmployee(state);
  const c = calc(e.id);
  const cas = e.type === "cas";

  const rules: Array<[string, string, boolean]> = [
    ["Weekday ordinary hours", "Normal hours", true],
    ["Penalty rates: evening, Saturday, Sunday, public holiday", "Ordinary hours at unsociable times", true],
    ...(cas ? ([["Casual loading (25%)", "Built into every casual rate", true]] as Array<[string, string, boolean]>) : []),
    ...(cas
      ? []
      : ([
          ["Paid leave: annual, personal, compassionate, long service, public holiday not worked", "Counts as ordinary hours", true],
          ["Annual leave loading", "Unless it only makes up for lost overtime", true],
        ] as Array<[string, string, boolean]>)),
    ["Special leave (FDV)", "Paid at the ordinary rate", true],
    ["Bonus / commission for normal work", "Part of ordinary time earnings", true],
    ["Overtime (all types)", "Hours beyond ordinary hours", false],
    ["Bonus paid only for overtime", "Follows the overtime", false],
    ["Skill / condition allowances: leading hand, first aid, cold work", "Paid for ordinary work", true],
    ["Expense allowances: overtime meal, laundry, vehicle", "Cover a cost, not ordinary hours", false],
    ["Unpaid leave", "$0, so nothing to apply super to", false],
  ];

  return (
    <PageCard
      n={3}
      title="Super: where it applies"
      intro="Super is calculated later (12% of ordinary time earnings, OTE). For now this step only shows which pay gets super and which doesn't."
    >
      <div className="two-col">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Type of pay</th>
                <th>Why</th>
                <th>Super</th>
              </tr>
            </thead>
            <tbody>
              {rules.map(([a, b, o]) => (
                <tr key={a}>
                  <td><strong>{a}</strong></td>
                  <td className="muted small">{b}</td>
                  <td><SuperYesNo ote={o} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="explain">
          <h4>{e.name} this period</h4>
          {c.all.length ? (
            c.all.map((L) => (
              <div className="row" key={L.k}>
                <span>
                  {L.l}
                  {L.h ? ` · ${hours(L.h)} hrs` : ""}
                </span>
                <b>
                  {money(L.amt)} {L.amt === 0 ? <span className="badge badge-grey">$0</span> : <SuperYesNo ote={L.ote} />}
                </b>
              </div>
            ))
          ) : (
            <p className="muted small" style={{ margin: 0 }}>
              No hours yet. Add them in steps 5 and 6 and the split appears here and in step 7.
            </p>
          )}
          <div className="row" style={{ borderTop: "2px solid var(--line)", marginTop: 4, paddingTop: 8 }}>
            <span><b style={{ color: "var(--green)" }}>Super applies on (OTE)</b></span>
            <b style={{ color: "var(--green)" }}>{money(c.ote)}</b>
          </div>
          <div className="row">
            <span><b style={{ color: "var(--amber)" }}>No super</b></span>
            <b style={{ color: "var(--amber)" }}>{money(c.nonOte)}</b>
          </div>
          <div className="msg info">Super amount (12%) is worked out in the next module.</div>
        </div>
      </div>
    </PageCard>
  );
}
