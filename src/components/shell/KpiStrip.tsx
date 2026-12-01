"use client";

import { listEmployees, money, r2, shortRange } from "@server/payroll";
import { CalculatorIcon, CalendarIcon, DollarIcon, ShieldIcon, UsersIcon } from "@/components/ui/icons";
import { usePayroll } from "@/state/PayrollProvider";

export function KpiStrip() {
  const { state, calc } = usePayroll();
  const cs = listEmployees(state).map((e) => calc(e.id));
  const total = (k: "gross" | "ote") => r2(cs.reduce((s, c) => s + c[k], 0));
  return (
    <div className="px">
      <div className="kpis">
        <div className="kpi blue">
          <div className="h">
            <span className="ic"><CalendarIcon /></span>Pay Period
          </div>
          <div className="v sm">{shortRange(state.settings)}</div>
        </div>
        <div className="kpi blue">
          <div className="h">
            <span className="ic"><UsersIcon /></span>Employees
          </div>
          <div className="v">{cs.length}</div>
        </div>
        <div className="kpi green">
          <div className="h">
            <span className="ic"><DollarIcon /></span>Gross Pay
          </div>
          <div className="v num">{money(total("gross"))}</div>
        </div>
        <div className="kpi amber">
          <div className="h">
            <span className="ic"><ShieldIcon /></span>Super base (OTE)
          </div>
          <div className="v num">{money(total("ote"))}</div>
        </div>
        <div className="kpi red">
          <div className="h">
            <span className="ic"><CalculatorIcon /></span>Tax
          </div>
          <div className="v">
            Next step <small>PAYG</small>
          </div>
        </div>
      </div>
    </div>
  );
}
