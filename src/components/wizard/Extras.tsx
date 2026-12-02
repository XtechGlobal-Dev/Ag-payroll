"use client";

import {
  ALLOWANCE_TYPES,
  allowanceRate,
  BONUS_TYPES,
  money,
  type AllowanceType,
  type BonusField,
  type BonusType,
  type Computation,
  type Employee,
} from "@server/payroll";
import { stripeClass, SuperBadge } from "@/components/ui/badges";
import { BlankableNumberInput, NumberInput } from "@/components/ui/NumberInput";
import { usePayroll } from "@/state/PayrollProvider";
import {
  addBonus,
  removeBonus,
  setAllowanceApplies,
  setAllowanceRate,
  setAllowanceUnits,
  setBonusChoice,
  setBonusField,
} from "@/state/transitions";

/** Step 5, below the earnings lines: allowances and bonuses (Classic artifact, `extrasHtml`). */
export function Extras({ e, c }: { e: Employee; c: Computation }) {
  return (
    <>
      <h4 className="ex-h">Allowances</h4>
      <p className="muted small ex-p">
        Example rates. Award allowances change every 1 July, so check the Fair Work pay guide. Skill and condition allowances get super; expense
        allowances don&apos;t.
      </p>
      <div className="table-wrap">
        <table className="table earn">
          <thead>
            <tr>
              <th>Allowance</th>
              <th className="r">Rate</th>
              <th className="r">Units</th>
              <th className="r">Amount</th>
              <th>Super</th>
            </tr>
          </thead>
          <tbody>
            {ALLOWANCE_TYPES.map((a) => (
              <AllowanceRow key={a.k} a={a} e={e} c={c} />
            ))}
          </tbody>
        </table>
      </div>
      <Bonuses e={e} c={c} />
    </>
  );
}

function AllowanceRow({ a, e, c }: { a: AllowanceType; e: Employee; c: Computation }) {
  const { state, update } = usePayroll();
  const u = +(e.allow?.[a.k] || 0);
  const L = c.allows.find((x) => x.k === "al-" + a.k);
  const cls = a.ap ? (c.ap.on ? "s-ote" : "s-zero") : L ? stripeClass(L) : "s-zero";

  return (
    <tr className={`line ${cls}`} id={`alr-${a.k}`}>
      <td className="lab">
        <b>
          {a.l}
          {a.ap ? (
            <>
              {" "}
              <span className="badge badge-blue">all-purpose</span>
            </>
          ) : null}
        </b>
        <small>{a.h}</small>
      </td>
      <td className="r">
        <NumberInput
          className="input input-sm num"
          min={0}
          step={0.01}
          id={`alrate-${a.k}`}
          value={allowanceRate(state.settings, a.k)}
          aria-label={`${a.l} rate in dollars`}
          style={{ width: 76 }}
          onValue={(v) => update((d) => setAllowanceRate(d, a.k, v))}
        />
        <small className="muted"> /{a.per}</small>
      </td>
      <td className="r">
        {a.ap ? (
          <label className="check" htmlFor={`al-${a.k}`} style={{ justifyContent: "flex-end" }}>
            <input type="checkbox" id={`al-${a.k}`} checked={u > 0} onChange={(ev) => update((d) => setAllowanceApplies(d, a.k, ev.target.checked))} />
            Applies
          </label>
        ) : (
          <>
            <BlankableNumberInput
              className="input input-sm num"
              min={0}
              step={0.01}
              id={`al-${a.k}`}
              value={u || ""}
              placeholder="0"
              aria-label={`${a.l} ${a.u}`}
              style={{ width: 84 }}
              onValue={(v) => update((d) => setAllowanceUnits(d, a.k, v === "" ? 0 : v))}
            />
            <small className="muted"> {a.u}</small>
          </>
        )}
      </td>
      <td className="r num">
        {a.ap ? (
          c.ap.on ? (
            <>
              <span className="small">+{money(c.ap.amt)}/hr in every rate</span>
              <div className="muted small">≈ {money(c.lhPaid)} this period</div>
            </>
          ) : (
            <strong>{money(0)}</strong>
          )
        ) : (
          <strong>{money(L ? L.amt : 0)}</strong>
        )}
      </td>
      <td>{a.ap ? c.ap.on ? <span className="badge badge-green">Super applies</span> : null : L ? <SuperBadge line={L} /> : null}</td>
    </tr>
  );
}

const METHODS: ReadonlyArray<readonly [string, string]> = [
  ["amt", "Fixed amount"],
  ["pct", "% of salary"],
  ["comm", "Commission on sales"],
];

function Bonuses({ e, c }: { e: Employee; c: Computation }) {
  const { update, focusAfter } = usePayroll();
  const bons = e.bons || [];

  return (
    <>
      <h4 className="ex-h">Bonuses</h4>
      <p className="muted small ex-p">The amount is approved by HR or the manager; payroll adds it to gross. Months under 12 pro-rates it.</p>
      <div className="table-wrap">
        <table className="table earn">
          <thead>
            <tr>
              <th>Type</th>
              <th>Method</th>
              <th>Inputs</th>
              <th className="r">Amount</th>
              <th>Super</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {bons.length ? (
              bons.map((b, i) => {
                const L = c.bonuses.find((x) => x.k === "bon" + i);
                const T = BONUS_TYPES[b.t] || BONUS_TYPES.perf;
                const fld = (f: BonusField, lab: string, w: number, step = 0.01) => (
                  <label className="bn-f" htmlFor={`bn-${i}-${f}`} key={f}>
                    <small>{lab}</small>
                    <BlankableNumberInput
                      className="input input-sm num"
                      min={0}
                      step={step}
                      id={`bn-${i}-${f}`}
                      value={b[f] ?? ""}
                      style={{ width: w }}
                      onValue={(v) => update((d) => setBonusField(d, i, f, v))}
                    />
                  </label>
                );
                const inputs =
                  b.how === "comm"
                    ? [fld("sales", "Sales $", 104), fld("thr", "Threshold $", 96), fld("pct", "%", 60)]
                    : b.how === "pct"
                      ? [fld("pct", "% of salary", 80), fld("mon", "Months", 64, 1)]
                      : [fld("amt", "Amount $", 104), fld("mon", "Months", 64, 1)];
                return (
                  <tr key={i} className={`line ${L ? stripeClass(L) : "s-zero"}`} id={`bnr-${i}`}>
                    <td className="lab">
                      <select
                        className="input input-sm"
                        id={`bn-${i}-t`}
                        aria-label="Bonus type"
                        value={b.t}
                        onChange={(ev) => update((d) => setBonusChoice(d, i, "t", ev.target.value))}
                      >
                        {(Object.keys(BONUS_TYPES) as BonusType[]).map((k) => (
                          <option key={k} value={k}>
                            {BONUS_TYPES[k].l}
                          </option>
                        ))}
                      </select>
                      <small>{T.w}</small>
                    </td>
                    <td>
                      <select
                        className="input input-sm"
                        id={`bn-${i}-how`}
                        aria-label="How the bonus is worked out"
                        value={b.how}
                        onChange={(ev) => update((d) => setBonusChoice(d, i, "how", ev.target.value))}
                      >
                        {METHODS.map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="bn-in">{inputs}</div>
                      <small className="muted bn-e">{L ? L.expr : ""}</small>
                    </td>
                    <td className="r num">
                      <strong>{money(L ? L.amt : 0)}</strong>
                    </td>
                    <td>{L ? <SuperBadge line={L} /> : null}</td>
                    <td className="r">
                      <button className="icon-btn" type="button" title="Remove bonus" aria-label={`Remove bonus ${i + 1}`} onClick={() => update((d) => removeBonus(d, i))}>
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="muted">
                  No bonus this period.
                </td>
              </tr>
            )}
            <tr>
              <td colSpan={6}>
                <button
                  className="btn btn-sm"
                  type="button"
                  onClick={() => {
                    update((d) => {
                      addBonus(d);
                    });
                    focusAfter(`bn-${bons.length}-amt`);
                  }}
                >
                  + Add bonus
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
