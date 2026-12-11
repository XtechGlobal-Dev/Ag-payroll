import { formatAbn, hours, leaveDates, money, dayMonthYear, type Payslip } from "@server/payroll";

/** The business as it is written on a payslip, and what it has its payslips show (Payroll settings, Organisation). */
export interface Employer {
  name: string;
  abn: string | null;
  /** "NSW": whose long service leave rules apply (the Leave tab). */
  state?: string | null;
  logo: string;
  salary: boolean;
  basis: boolean;
}

/** One payslip, as it is shown and printed. */
export function Slip({ s, name, employer }: { s: Payslip; name: string; employer: Employer }) {
  const adds = (kind: "pre" | "post" | "reimb") => s.adds?.filter((a) => a.kind === kind) ?? [];
  const facts: readonly (readonly [string, string])[] = [
    ["Employee", name],
    ["Pay period", leaveDates(s.start, s.end)],
    ...(employer.basis ? ([["Employment", s.typeLabel]] as const) : []),
    ["Classification", s.cls || "–"],
    ...(employer.salary && s.salary ? ([["Annual salary", money(s.salary)]] as const) : []),
  ];
  return (
    <article className="et-slip">
      <header>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL */}
          {employer.logo && <img src={employer.logo} alt="" />}
          <h3>{employer.name}</h3>
          {employer.abn && <p>ABN {formatAbn(employer.abn)}</p>}
        </div>
        <div className="r">
          <b>Payslip</b>
          <p>Paid {dayMonthYear(s.pay)}</p>
        </div>
      </header>
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <table>
        <thead>
          <tr>
            <th scope="col">Earnings</th>
            <th scope="col">Hours</th>
            <th scope="col">Rate</th>
            <th scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {s.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.l}</td>
              <td>{l.h ? hours(l.h) : ""}</td>
              <td>{l.h && l.rate ? money(l.rate, 4).replace(/0{1,2}$/, "") : ""}</td>
              <td>{money(l.amt)}</td>
            </tr>
          ))}
          <tr className="sum">
            <td colSpan={3}>Gross pay</td>
            <td>{money(s.gross)}</td>
          </tr>
          {adds("pre").map((a, i) => (
            <tr key={`p${i}`}>
              <td colSpan={3}>{a.l} (before tax)</td>
              <td>{money(-a.amt)}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={3}>PAYG tax</td>
            <td>{money(-s.tax)}</td>
          </tr>
          {adds("post").map((a, i) => (
            <tr key={`d${i}`}>
              <td colSpan={3}>{a.l}</td>
              <td>{money(-a.amt)}</td>
            </tr>
          ))}
          {adds("reimb").map((a, i) => (
            <tr key={`r${i}`}>
              <td colSpan={3}>{a.l}</td>
              <td>{money(a.amt)}</td>
            </tr>
          ))}
          <tr className="sum net">
            <td colSpan={3}>Net pay</td>
            <td>{money(s.net)}</td>
          </tr>
        </tbody>
      </table>
      {s.balances && s.balances.length > 0 && (
        <table className="et-slip-leave">
          <thead>
            <tr>
              <th scope="col">Leave, in hours</th>
              <th scope="col">Built up</th>
              <th scope="col">Taken</th>
              <th scope="col">Balance</th>
            </tr>
          </thead>
          <tbody>
            {s.balances.map((b) => (
              <tr key={b.l}>
                <td>{b.l}</td>
                <td>{hours(b.built)}</td>
                <td>{hours(b.took)}</td>
                <td>{hours(b.left)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="et-slip-super">
        <span>
          Superannuation{s.fund ? `, ${s.fund}` : ", fund details pending"}
          {s.member && ` (member ${s.member})`}
        </span>
        <b>{money(s.sup)}</b>
      </p>
    </article>
  );
}
