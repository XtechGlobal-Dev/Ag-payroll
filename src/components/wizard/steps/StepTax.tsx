"use client";

import type { ReactNode } from "react";
import {
  addDays,
  doneCount,
  formatDate,
  issuesFor,
  maskTfn,
  money,
  NO_WITHHOLDING,
  runEmployees,
  STEP_COUNT,
  stepStates,
  wholeDollars as hfd,
  isFinalLine,
} from "@server/payroll";
import { firstName, partText, periodWord, ScaleGrid, TaxRateTable } from "@/components/tax/TaxParts";
import { Avatar } from "@/components/ui/badges";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { goToStep, selectedEmployee } from "@/state/transitions";
import { PageCard } from "../parts";

/** One numbered step of "How {name}'s tax is worked out" (artifact `.tstep`). */
const TStep = ({ n, t, children }: { n: number; t: ReactNode; children: ReactNode }) => (
  <div className="tstep">
    <h5>
      <i>{n}</i>
      {t}
    </h5>
    {children}
  </div>
);

/** Step 8: PAYG tax (ATO Schedule 1), super on top, net pay. Confirming the employee happens from here. */
export function StepTax() {
  const { state, update, calc, tax } = usePayroll();
  const e = selectedEmployee(state);
  const c = calc(e.id);
  const p = tax(e.id);
  const first = firstName(e);
  const conf = state.run?.confirmed[e.id];
  const per = periodWord(p);

  if (!p.ok)
    return (
      <PageCard n={8} title="Tax & net pay" intro="PAYG tax needs the ATO tax table for the payment date.">
        <div className="notice notice-amber" style={{ margin: 0 }}>
          No tax table for a payment date of {formatDate(addDays(state.settings.pay, 0), true)}. Choose a payment date on or after 1 July 2024.
        </div>
      </PageCard>
    );

  const toStep2 = () => {
    update((d) => goToStep(d, 2));
    scrollToTop();
  };
  const pick = (id: string) => update((d) => void (d.sel = id));
  const issues = issuesFor(e, c);

  return (
    <div className="pagecol">
      <div className="card">
        <div className="card-body">
          <div className="page-title" style={{ marginBottom: 16 }}>
            <div>
              <h2>Step 8 · Tax &amp; net pay</h2>
              <p>
                PAYG tax on {first}&apos;s pay, worked out with the ATO&apos;s Schedule 1 formula. The TFN declaration from step 2 picks the scale. Super is paid on top and
                doesn&apos;t come out of the pay.
              </p>
            </div>
            {conf ? <span className="badge badge-green">Confirmed</span> : <span className="badge badge-grey">Not confirmed</span>}
          </div>
          <div className="two-col">
            <div className="explain">
              <h4>How {first}&apos;s tax is worked out</h4>
              <TStep n={1} t={p.how.method === "scale" ? `Pick the tax scale (1–6): ${first} is on Scale ${p.sc.num}` : `How ${first} is taxed: ${p.how.short}`}>
                {p.how.method === "scale" && <ScaleGrid sc={p.sc} who={first} />}
                <div className="row">
                  <span>
                    {p.how.name}
                    <div className="f">
                      TFN {maskTfn(e.tfn)} · {e.resident ? "resident" : "foreign resident"} · tax-free threshold {e.tft ? "claimed" : "not claimed"}
                    </div>
                  </span>
                  <b>
                    <button className="btn-link" type="button" onClick={toStep2}>
                      Change in step 2
                    </button>
                  </b>
                </div>
                <div className={`msg ${p.code4 ? "warn" : "info"}`}>{p.how.why}</div>
                {p.missing && <div className="msg warn">{p.missing}</div>}
              </TStep>
              <TStep n={2} t="Work out the taxable pay">
                <div className="row">
                  <span>Gross pay (step 7)</span>
                  <b>{money(c.gross)}</b>
                </div>
                {p.noWh.map((L) => (
                  <div className="row" key={L.k}>
                    <span>
                      Less: {L.l}
                      <div className="f">{isFinalLine(L.k) ? "final pay: taxed on its own below" : `${NO_WITHHOLDING[L.k] ?? "the pay item is set to no tax"}: no tax withheld`}</div>
                    </span>
                    <b>− {money(L.amt)}</b>
                  </div>
                ))}
                {p.adds
                  .filter((x) => x.kind === "pre")
                  .map((x, i) => (
                    <div className="row" key={i}>
                      <span>
                        Less: {x.l}
                        <div className="f">{x.expr}</div>
                      </span>
                      <b>− {money(x.amt)}</b>
                    </div>
                  ))}
                <div className="row">
                  <span>
                    <b style={{ color: "var(--ink)" }}>Taxable pay</b>
                  </span>
                  <b>{money(p.taxable)}</b>
                </div>
                {p.before && (
                  <>
                    <div className="row">
                      <span>
                        Already paid for this pay period
                        <div className="f">everything paid for one period is taxed together</div>
                      </span>
                      <b>+ {money(p.before.taxable)}</b>
                    </div>
                    <div className="row">
                      <span>
                        <b style={{ color: "var(--ink)" }}>Taxed together</b>
                      </span>
                      <b>{money(p.taxable + p.before.taxable)}</b>
                    </div>
                  </>
                )}
              </TStep>
              {p.code4 || p.flat ? (
                <TStep n={3} t={`Take the ${per}'s earnings in whole dollars`}>
                  <div className="fx">
                    {p.convText} → <b>{hfd(p.whole ?? 0)}</b>
                  </div>
                </TStep>
              ) : (
                <TStep n={3} t="Turn it into weekly earnings">
                  <div className="fx">
                    {p.convText} → <b>{hfd(p.wk)}</b> → add 99 cents → <b>x = {p.wk}.99</b>
                  </div>
                </TStep>
              )}
              {p.flat ? (
                <TStep n={4} t={p.rate ? `Take ${p.rate}%` : "Nothing to withhold"}>
                  <div className="fx">
                    <b>{p.formulaText}</b>
                    {p.rate ? ` this ${per}` : ""}
                  </div>
                </TStep>
              ) : p.code4 ? (
                <TStep n={4} t={`No TFN: take ${p.rate}% of every dollar`}>
                  <div className="fx">
                    <b>{p.formulaText}</b> this {per}
                  </div>
                  <p className="muted small" style={{ margin: 0 }}>
                    No tax-free threshold and no formula until a valid TFN is given. The ATO applies the rate to the pay itself, ignoring cents in the pay and in the tax.
                  </p>
                </TStep>
              ) : (
                <>
                  <TStep n={4} t={`Find the row for ${hfd(p.wk)} a week`}>
                    <TaxRateTable p={p} />
                    <p className="muted small" style={{ margin: 0 }}>
                      {p.tbl?.name} · {p.src}
                    </p>
                  </TStep>
                  <TStep n={5} t={p.nil ? "Nothing to withhold" : "Apply y = a × x − b"}>
                    <div className="fx">
                      <b>{p.formulaText}</b>
                      {p.nil ? "" : " a week"}
                    </div>
                  </TStep>
                </>
              )}
              {p.F !== "W" && !p.code4 && !p.flat && (
                <TStep n={6} t={`Turn it back into a ${per}ly amount`}>
                  <div className="fx">
                    <b>{p.backText}</b>
                  </div>
                </TStep>
              )}
              {p.parts.length > 0 && (
                <TStep n={p.code4 || p.flat ? 5 : p.F === "W" ? 6 : 7} t={p.final ? "Then, the rest of their tax" : "Then, from their Taxes tab"}>
                  {p.parts.map((x) => (
                    <div className="row" key={x.k}>
                      <span>
                        {x.l}
                        <div className="f">{x.expr}</div>
                      </span>
                      <b>{partText(x.amt)}</b>
                    </div>
                  ))}
                  <div className="row">
                    <span>
                      <b style={{ color: "var(--ink)" }}>PAYG tax</b>
                    </span>
                    <b>{money(p.tax)}</b>
                  </div>
                </TStep>
              )}
              {p.before && (
                <TStep n={(p.code4 || p.flat ? 5 : p.F === "W" ? 6 : 7) + (p.parts.length ? 1 : 0)} t="Take off the tax already withheld for this pay period">
                  <div className="fx">
                    less {money(p.before.tax)} = <b>{money(p.tax)}</b>
                  </div>
                </TStep>
              )}
            </div>
            <div className="explain">
              <h4>Payslip</h4>
              <div className="row">
                <span>Gross pay</span>
                <b>{money(c.gross)}</b>
              </div>
              <div className="row">
                <span>PAYG tax withheld</span>
                <b style={{ color: "var(--red)" }}>− {money(p.tax)}</b>
              </div>
              {p.adds
                .filter((x) => x.kind !== "super")
                .map((x, i) => (
                  <div className="row" key={i}>
                    <span>
                      {x.l}
                      <div className="f">{x.expr}</div>
                    </span>
                    <b style={x.kind === "reimb" ? undefined : { color: "var(--red)" }}>
                      {x.kind === "reimb" ? "+" : "−"} {money(x.amt)}
                    </b>
                  </div>
                ))}
              <div className="row" style={{ borderTop: "2px solid var(--ink)", paddingTop: 8 }}>
                <span>
                  <b style={{ color: "var(--ink)" }}>Net pay to {first}</b>
                  <div className="f">
                    {money(c.gross)}
                    {p.pre > 0 && ` − ${money(p.pre)}`} − {money(p.tax)}
                    {p.post > 0 && ` − ${money(p.post)}`}
                    {p.reimb > 0 && ` + ${money(p.reimb)}`}
                  </div>
                </span>
                <b style={{ fontSize: 17 }}>{money(p.net)}</b>
              </div>
              <div className="row">
                <span>Tax as a share of gross</span>
                <b>{p.share}%</b>
              </div>
              <h4 style={{ marginTop: 10 }}>Paid by the employer on top</h4>
              <div className="row">
                <span>
                  Super {p.superPct}% of OTE
                  <div className="f">
                    {p.superBase !== c.ote && `(${money(c.ote)} − ${money(c.ote - p.superBase)} deducted) = `}
                    {money(p.superBase)} × {p.superPct}%
                  </div>
                </span>
                <b style={{ color: "var(--green)" }}>{money(p.sup)}</b>
              </div>
              {p.adds
                .filter((x) => x.kind === "super")
                .map((x, i) => (
                  <div className="row" key={i}>
                    <span>
                      {x.l}
                      <div className="f">{x.expr}</div>
                    </span>
                    <b style={{ color: "var(--green)" }}>{money(x.amt)}</b>
                  </div>
                ))}
              <div className="row">
                <span>Super due to the fund</span>
                <b>{formatDate(p.superDue, true)}</b>
              </div>
              <div className="row">
                <span>
                  Cost to the employer
                  <div className="f">
                    gross {money(c.gross)} + super {money(p.sup)}
                    {p.reimb > 0 && ` + costs ${money(p.reimb)}`}
                    {p.adds.some((x) => x.kind === "super") && " + extra super"}
                  </div>
                </span>
                <b>{money(p.cost)}</b>
              </div>
              {!state.settings.back && (
                <>
              <h4 style={{ marginTop: 10 }}>If every pay this year were like this one</h4>
              <div className="row">
                <span>
                  Tax for the year
                  <div className="f">
                    {money(p.tax)} × {c.ppy} pays
                  </div>
                </span>
                <b>{money(p.yearTax)}</b>
              </div>
              <div className="row">
                <span>
                  Gross for the year
                  <div className="f">
                    {money(c.gross)} × {c.ppy} pays
                  </div>
                </span>
                <b>{money(p.yearGross)}</b>
              </div>
                </>
              )}
              {c.bonuses.length > 0 && <div className="msg info">The bonus is added to this pay and taxed with it. The ATO&apos;s Schedule 5 methods for bonuses are not used here.</div>}
              <div className="msg info">Withholding is a prepayment. {first}&apos;s real tax is settled in their tax return after 30 June.</div>
            </div>
          </div>
        </div>
        <div className="slipsum">
          <div className="g">
            <span>Gross pay</span>
            <strong className="num">{money(c.gross)}</strong>
          </div>
          <div className="t">
            <span>PAYG tax</span>
            <strong className="num">{money(p.tax)}</strong>
          </div>
          <div className="s">
            <span>Net pay</span>
            <strong className="num">{money(p.net)}</strong>
          </div>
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
        <div className="notice notice-blue" style={{ margin: 0 }}>
          All checks passed for this employee.
        </div>
      )}
      <div className="card">
        <div className="card-body" style={{ paddingBottom: 6 }}>
          <h3 style={{ fontSize: 15 }}>Pay run: tax for each employee</h3>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Employee</th>
                <th className="r">Steps</th>
                <th className="r">Gross</th>
                <th>Tax scale</th>
                <th className="r">PAYG tax</th>
                <th className="r">Net pay</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {runEmployees(state).map((x) => {
                const cx = calc(x.id);
                const px = tax(x.id);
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
                    <td className="r num">
                      {doneCount(stepStates(x, cx, state.run))}/{STEP_COUNT}
                    </td>
                    <td className="r num">{money(cx.gross)}</td>
                    <td className="small">{px.how.short}</td>
                    <td className="r num" style={{ color: "var(--red)" }}>
                      {money(px.tax)}
                    </td>
                    <td className="r num">{money(px.net)}</td>
                    <td>{state.run?.confirmed[x.id] ? <span className="badge badge-green">Confirmed</span> : <span className="badge badge-grey">In progress</span>}</td>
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
