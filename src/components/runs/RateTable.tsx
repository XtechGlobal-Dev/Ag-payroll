"use client";

import { RATE_ROWS } from "@server/payroll";
import { NumberInput } from "@/components/ui/NumberInput";
import { usePayroll } from "@/state/PayrollProvider";
import { setRate } from "@/state/transitions";

/** Collapsible award rate table: edit the % for each hour type. */
export function RateTable() {
  const { live: state, update } = usePayroll();
  const rates = state.settings.rates;
  return (
    <details>
      <summary className="btn-link" style={{ cursor: "pointer", listStyle: "none" }}>
        Award rate table (edit percentages)
      </summary>
      <div className="table-wrap" style={{ marginTop: 10 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Hour type</th>
              <th className="r">Full / part-time %</th>
              <th className="r">Casual %</th>
            </tr>
          </thead>
          <tbody>
            {RATE_ROWS.map(([k, l]) => (
              <tr key={k}>
                <td>{l}</td>
                <td className="r">
                  <NumberInput
                    className="input input-sm num"
                    style={{ width: 84 }}
                    min={0}
                    id={`rp-${k}`}
                    value={rates.perm[k]}
                    aria-label={`${l} full or part-time percent`}
                    onValue={(v) => update((d) => setRate(d, "perm", k, v))}
                  />
                </td>
                <td className="r">
                  <NumberInput
                    className="input input-sm num"
                    style={{ width: 84 }}
                    min={0}
                    id={`rc-${k}`}
                    value={rates.cas[k]}
                    aria-label={`${l} casual percent`}
                    onValue={(v) => update((d) => setRate(d, "cas", k, v))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
