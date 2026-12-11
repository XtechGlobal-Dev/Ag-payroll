"use client";

import type { ReactNode } from "react";
import { coef, money, payg, SCALE_INFO, taxScaleFor, wholeDollars as hfd, type Computation, type Employee, type Payg, type Settings, type TaxScale } from "@server/payroll";

/** "Mia" from "Mia Chen". */
export const firstName = (e: Employee): string => (e.name || "Employee").split(" ")[0];

/** "fortnight" for a fortnightly pay. */
export const periodWord = (p: Payg): string => ({ W: "week", F: "fortnight", M: "month" })[p.F];

/** x as the ATO writes it: 1,546.99 */
const xs = (w: number): string => w.toLocaleString("en-AU") + ".99";

/** The six tax scales, with the employee's one highlighted (artifact `scaleGrid`). */
export function ScaleGrid({ sc, who }: { sc: TaxScale; who?: string }) {
  return (
    <div className="scl">
      {SCALE_INFO.map(([n, t, w]) => (
        <div key={n} className={n === sc.num ? "on" : ""}>
          {n === sc.num && <em>{who || "this employee"}</em>}
          <b>Scale {n}</b>
          <span>{t}</span>
          <small>{w}</small>
        </div>
      ))}
    </div>
  );
}

/** "Tax scale from this declaration" block on step 2 (artifact `scaleBlockInner`). */
export function ScaleBlock({ e, p }: { e: Employee; p: Payg }) {
  const sc = taxScaleFor(e);
  // their Taxes tab says something other than a scale decides it (Payroll addition 2026-12-11)
  if (p.how.method !== "scale")
    return (
      <>
        <h4>
          How their tax is set: <span style={{ color: "var(--blue-dark)" }}>{p.how.name}</span>
        </h4>
        <div className="msg info">
          {p.how.why} It comes from the Taxes tab of their employee page.
        </div>
      </>
    );
  return (
    <>
      <h4>
        Tax scale from this declaration: <span style={{ color: "var(--blue-dark)" }}>Scale {sc.num}</span>
      </h4>
      <ScaleGrid sc={sc} who={firstName(e)} />
      <div className={`msg ${sc.num === 4 ? "warn" : "info"}`}>
        <b>{sc.name}.</b> {sc.why}
      </div>
    </>
  );
}

/** What comes off the tax or goes on it after the scale: an offset, a study loan, extra tax. */
export const partText = (n: number): string => (n < 0 ? `− ${money(-n)}` : `+ ${money(n)}`);

/** The scale's rows of the tax table, with the employee's row highlighted (artifact `rateTable`). */
export function TaxRateTable({ p }: { p: Payg }) {
  const rows = p.rows;
  if (!rows) return null;
  return (
    <div className="table-wrap">
      <table className="table ratetbl">
        <thead>
          <tr>
            <th>Weekly earnings</th>
            <th className="r">a</th>
            <th className="r">b</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const lo = i ? rows[i - 1][0] : null;
            return (
              <tr key={i} className={i === p.band ? "hit" : ""}>
                <td>{r[0] === null ? `${hfd(lo ?? 0)} and over` : `Less than ${hfd(r[0])}`}</td>
                <td className="r num">{r[1] === null ? "–" : coef(r[1])}</td>
                <td className="r num">{r[1] === null || r[2] === null ? "–" : coef(r[2])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const C = ({ k, v, f, cls = "" }: { k: ReactNode; v: ReactNode; f?: ReactNode; cls?: string }) => (
  <div className={`fxb-c ${cls}`}>
    <span>
      {k}
      {f ? <small>{f}</small> : null}
    </span>
    <span>{v}</span>
  </div>
);
const S = ({ n, t }: { n: number; t: ReactNode }) => (
  <div className="fxb-s">
    <i>{n}</i>
    {t}
  </div>
);

/**
 * Formula breakdown for the side panel: the scale, x, the a and b row, and every line of y = a × x − b
 * (artifact `formulaBox`). Nothing when there is no tax table for the payment date.
 */
export function FormulaBox({ e, c, p, settings }: { e: Employee; c: Computation; p: Payg; settings: Settings }) {
  if (!p.ok) return null;
  const first = firstName(e);
  const per = periodWord(p);
  const back = (n: number) =>
    p.F === "W" ? null : (
      <>
        <S n={n} t={`Turn it into a ${per}ly amount`} />
        <C
          k={p.F === "F" ? `${hfd(p.weekly)} × 2 weeks` : `${hfd(p.weekly)} × 13 ÷ 3`}
          v={hfd(p.baseTax)}
          f={p.F === "M" ? `= $${((p.weekly * 13) / 3).toFixed(2)}, to the nearest dollar` : undefined}
        />
      </>
    );

  const parts = p.parts.map((x) => <C key={x.k} k={x.l} v={partText(x.amt)} f={x.expr} />);
  let how: ReactNode;
  if (p.flat) {
    how = (
      <>
        <div className="fxb-h">How {first}&apos;s tax is worked out</div>
        {p.rate ? (
          <>
            <div className="fxb-eq">tax = {p.rate}% × earnings</div>
            <C k={`Taxable pay ${money(p.taxable)}`} v={hfd(p.whole ?? 0)} f={p.convText} />
            <C k={p.formulaText} v={hfd(p.baseTax)} />
          </>
        ) : (
          <C k="Nothing to withhold" v={hfd(0)} />
        )}
        {parts}
        <C k={`PAYG tax this ${per}`} v={money(p.tax)} cls="fxb-res" />
      </>
    );
  } else if (p.code4) {
    const alt = payg({ ...e, tfn: "123456782" }, c, settings);
    how = (
      <>
        <div className="fxb-h">How {first}&apos;s tax is worked out</div>
        <div className="fxb-eq">tax = {p.rate}% × earnings</div>
        <div className="fxb-leg">
          <div>
            No valid TFN, so the ATO formula (with a and b) is <b>not</b> used. Every dollar of this {per}&apos;s pay is taxed at the top rate of {p.rate}%, with
            the cents ignored in the pay and in the tax.
          </div>
        </div>
        <S n={1} t={`Earnings this ${per}`} />
        <C k={`Taxable pay ${money(p.taxable)}`} v={hfd(p.whole ?? 0)} f={p.convText} />
        <S n={2} t={`Take ${p.rate}%`} />
        <C k={`${p.rate}% × ${hfd(p.whole ?? 0)}`} v={`$${(((p.whole ?? 0) * (p.rate ?? 0)) / 100).toFixed(2)}`} />
        <C k="Drop the cents" v={hfd(p.baseTax)} />
        {parts}
        <C k={`PAYG tax this ${per}`} v={money(p.tax)} cls="fxb-res" />
        {alt.ok && !alt.code4 && (
          <div className="fxb-note">
            <b>With a valid TFN</b> ({alt.sc.short}) the formula would be used: x = {xs(alt.wk)}, a = {alt.nil ? "–" : coef(alt.a ?? 0)}, b ={" "}
            {alt.nil ? "–" : coef(alt.b ?? 0)} →{" "}
            {alt.nil ? "no tax" : `${coef(alt.a ?? 0)} × ${xs(alt.wk)} − ${coef(alt.b ?? 0)} = ${(alt.y ?? 0).toFixed(4)} → ${hfd(alt.weekly)} a week`} →{" "}
            <b>{money(alt.tax)}</b> tax instead of {money(p.tax)}.
          </div>
        )}
      </>
    );
  } else {
    const b = p.b ?? 0;
    const sign = b < 0 ? "+" : "−";
    how = (
      <>
        <div className="fxb-h">How {first}&apos;s tax is worked out</div>
        <div className="fxb-eq">y = a × x − b</div>
        <div className="fxb-leg">
          <div>
            <b>x</b> weekly earnings, cents dropped, plus 99 cents
          </div>
          <div>
            <b>a</b> the tax rate for {first}&apos;s earnings row
          </div>
          <div>
            <b>b</b> an amount taken off, so the lower dollars are taxed less
          </div>
          <div>
            <b>y</b> the tax for one week
          </div>
        </div>
        <S n={1} t="Find x" />
        <C k={`Taxable pay ${money(p.taxable)}`} v={hfd(p.wk)} f={p.convText} />
        <C k={`${hfd(p.wk)} + 99 cents`} v={`x = ${xs(p.wk)}`} />
        <S n={2} t={`Find a and b · ${p.how.short}`} />
        <TaxRateTable p={p} />
        {p.nil ? (
          <C k={`${hfd(p.wk)} a week is under ${hfd(p.rows?.[0][0] ?? 0)}`} v="no tax" />
        ) : (
          <>
            <div className="fxb-ab">
              <div>
                <small>x</small>
                <b>{xs(p.wk)}</b>
              </div>
              <div>
                <small>a</small>
                <b>{coef(p.a ?? 0)}</b>
              </div>
              <div>
                <small>b</small>
                <b>{coef(b)}</b>
              </div>
            </div>
            <S n={3} t="Put the numbers in" />
            <C k="y = a × x − b" v={`${coef(p.a ?? 0)} × ${xs(p.wk)} ${sign} ${coef(Math.abs(b))}`} />
            <C k="a × x" v={(p.ax ?? 0).toFixed(4)} f={`${coef(p.a ?? 0)} × ${xs(p.wk)}`} />
            <C k={b < 0 ? "+ b" : "− b"} v={(p.y ?? 0).toFixed(4)} f={`${(p.ax ?? 0).toFixed(4)} ${sign} ${coef(Math.abs(b))}`} />
            <C k="Round to the nearest dollar" v={`${hfd(p.weekly)} a week`} f={`${(p.y ?? 0).toFixed(4)} → ${hfd(p.weekly)}`} />
          </>
        )}
        {back(p.nil ? 3 : 4)}
        {parts}
        <C k={`PAYG tax this ${per}`} v={money(p.tax)} cls="fxb-res" />
      </>
    );
  }

  return (
    <>
      <div className="fxb">
        {p.how.method === "scale" ? (
          <>
            <div className="fxb-h">
              Which tax scale?{" "}
              <span>
                {first} is on Scale {p.sc.num}
              </span>
            </div>
            <ScaleGrid sc={p.sc} who={first} />
          </>
        ) : (
          <div className="fxb-h">
            How is it taxed? <span>{p.how.name}</span>
          </div>
        )}
        <div className="fxb-leg">
          <div>{p.how.why}</div>
          {p.missing && <div>{p.missing}</div>}
        </div>
      </div>
      <div className="fxb">{how}</div>
    </>
  );
}
