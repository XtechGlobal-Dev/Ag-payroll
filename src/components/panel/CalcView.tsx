import type { ReactNode } from "react";
import { formatDate, hours, isFinalLine, money, r2, sumAmounts, type Computation, type Employee, type PayLine, type PayFrequency, type Payg, type Settings } from "@server/payroll";
import { FormulaBox } from "@/components/tax/TaxParts";

/** Calculation view: eight plain steps, always open (steps 6–8: tax, net pay and super). */
export function CalcView({ e, c, p, settings }: { e: Employee; c: Computation; p: Payg; settings: Settings }) {
  const first = (e.name || "Employee").split(" ")[0];
  const freq = settings.freq;

  return (
    <div className="cx">
      <RateStep e={e} c={c} first={first} />
      <HoursStep e={e} c={c} freq={freq} />
      <Step n={3} t="Price each line" d="Hours × rate for every line. The tag shows whether super will apply.">
        <div className="cx-box">
          {c.all.length ? (
            c.all.map((L) => (
              <Row key={L.k} k={<>{L.l}<Tag L={L} /></>} f={L.expr} v={money(L.amt)} cls={L.ote ? "" : L.amt ? "no" : ""} />
            ))
          ) : (
            <div className="cx-r">
              <span className="k muted">No hours yet. Add them in steps 5 and 6.</span>
            </div>
          )}
        </div>
      </Step>
      <GrossStep c={c} />
      <Step n={5} t="Split for super" d="Super is calculated later, on ordinary time earnings (OTE) only. Overtime is left out.">
        <div className="cx-box">
          <Row k="Gross pay" v={money(c.gross)} />
          <Row k="Less: no super" f={c.nonOte ? "overtime, expense allowances, overtime-only bonus" : "nothing this period"} v={"− " + money(c.nonOte)} cls="no" />
          <Row k="Super applies on (OTE)" f={`${money(c.gross)} − ${money(c.nonOte)}`} v={money(c.ote)} cls="res yes" />
        </div>
      </Step>
      <TaxSteps e={e} c={c} p={p} settings={settings} first={first} />
    </div>
  );
}

/** Steps 6–8 after the super split: scale and taxable pay, the PAYG formula, net pay and super (artifact `taxCalcSteps`). */
function TaxSteps({ e, c, p, settings, first }: { e: Employee; c: Computation; p: Payg; settings: Settings; first: string }) {
  if (!p.ok) return <Step n={6} t="PAYG tax" d="No ATO tax table for this payment date. Choose one on or after 1 July 2024." />;
  return (
    <>
      <Step n={6} t="Pick the scale and taxable pay" d={p.how.method === "scale" ? `From ${first}'s TFN declaration: ${p.sc.name}.` : `From ${first}'s employee page: ${p.how.name}.`}>
        <div className="cx-box">
          <Row k="Gross pay" v={money(c.gross)} />
          {p.noWh.map((L) => (
            <Row key={L.k} k={"Less: " + L.l} f={isFinalLine(L.k) ? "taxed on its own, with the final pay" : "no tax withheld (ATO limit)"} v={"− " + money(L.amt)} cls="no" />
          ))}
          {p.adds.filter((x) => x.kind === "pre").map((x, i) => (
            <Row key={i} k={"Less: " + x.l} f={x.expr} v={"− " + money(x.amt)} cls="no" />
          ))}
          <Row k="Taxable pay" v={money(p.taxable)} cls="res" />
        </div>
        <div className={`cx-note ${p.code4 ? "warn" : "info"}`}>{p.how.why}</div>
        {p.missing && <div className="cx-note warn">{p.missing}</div>}
      </Step>
      <Step n={7} t="Work out the PAYG tax" d={p.flat ? `${p.how.name}.` : p.code4 ? `No valid TFN, so ${p.rate}% of the pay, cents ignored.` : "ATO Schedule 1 formula on the weekly earnings: y = a × x − b."}>
        <FormulaBox e={e} c={c} p={p} settings={settings} />
      </Step>
      <Step n={8} t="Net pay and super" d={`What ${first} takes home, and what the employer pays on top.`}>
        <div className="cx-box">
          <Row k="Gross pay" v={money(c.gross)} />
          <Row k="Less: PAYG tax" v={"− " + money(p.tax)} cls="no" />
          {p.adds.filter((x) => x.kind !== "super").map((x, i) => (
            <Row key={i} k={(x.kind === "reimb" ? "Plus: " : "Less: ") + x.l} f={x.expr} v={`${x.kind === "reimb" ? "+" : "−"} ${money(x.amt)}`} cls={x.kind === "reimb" ? "" : "no"} />
          ))}
          <Row k="Net pay" f={p.pre || p.post || p.reimb ? undefined : `${money(c.gross)} − ${money(p.tax)}`} v={money(p.net)} cls="res" />
        </div>
        <div className="cx-box" style={{ marginTop: 8 }}>
          <Row k={`Super ${p.superPct}% of OTE`} f={`${money(p.superBase)} × ${p.superPct}% · due ${formatDate(p.superDue)}`} v={money(p.sup)} cls="yes" />
          {p.adds.filter((x) => x.fund).map((x, i) => (
            <Row key={i} k={x.l} f={x.expr} v={money(x.amt)} cls="yes" />
          ))}
          <Row k="Cost to the employer" f={p.adds.length ? undefined : `${money(c.gross)} + ${money(p.sup)}`} v={money(p.cost)} />
        </div>
      </Step>
    </>
  );
}

function RateStep({ e, c, first }: { e: Employee; c: Computation; first: string }) {
  // Leading hand (all-purpose) comes on top of the rate found here; the rows below use the rate before it.
  const leadingHand = c.ap.on ? (
    <div className="cx-box" style={{ marginTop: 8 }}>
      <Row k="+ Leading hand (all-purpose)" f={`${money(c.ap.rate)} a week ÷ 38 hrs`} v={"+ " + money(c.ap.amt)} />
      <Row k="Rate used for every line" f={`${money(c.base0)} + ${money(c.ap.amt)}`} v={money(c.base)} cls="res" />
    </div>
  ) : null;
  if (c.salaried) {
    const salary = +e.salary || 0;
    const wk = r2(salary / 52);
    return (
      <Step n={1} t="Find the hourly rate" d={`${first} is on a yearly salary, so we turn it into an hourly rate.`}>
        <div className="cx-box">
          <Row k="Yearly salary" v={money(salary)} />
          <Row k="Per week" f={`${money(salary)} ÷ 52 weeks`} v={money(wk)} />
          <Row k="Per hour" f={`${money(wk)} ÷ ${hours(c.hpw)} hours`} v={money(c.base0)} cls="res" />
        </div>
        {leadingHand}
      </Step>
    );
  }
  if (c.cas) {
    return (
      <Step n={1} t="Find the hourly rate" d={`${first} is casual: the award base rate plus 25% casual loading.`}>
        <div className="cx-box">
          <Row k="Base rate" f="from the award level" v={money(c.base0)} />
          <Row k="Casual weekday rate" f={`${money(c.base0)} × 125%`} v={money(r2(c.base0 * 1.25))} cls="res" />
        </div>
        {leadingHand}
      </Step>
    );
  }
  return (
    <Step n={1} t="Find the hourly rate" d={`${first} is paid by the hour, so the rate comes straight from the award or contract.`}>
      <div className="cx-box">
        <Row k="Hourly rate" f="award level or contract" v={money(c.base0)} cls="res" />
      </div>
      {leadingHand}
    </Step>
  );
}

function HoursStep({ e, c, freq }: { e: Employee; c: Computation; freq: PayFrequency }) {
  if (c.cas) {
    return (
      <Step n={2} t="Check the hours" d="Casuals have no fixed hours. They're paid for every hour worked (at least 3 hours a shift).">
        <div className="cx-box">
          <Row k="Hours worked" v={hours(c.ordW) + " hrs"} cls="res" />
          {c.otH ? <Row k="Overtime (extra)" v={hours(c.otH) + " hrs"} cls="no" /> : null}
        </div>
      </Step>
    );
  }
  const expected = c.expected ?? 0;
  const ok = Math.abs(c.counted - expected) < 0.01;
  const d = r2(c.counted - expected);
  return (
    <Step
      n={2}
      t="Check the hours"
      d={`${e.type === "ft" ? "Full-time" : "Part-time"} hours this ${freq.replace("ly", "")} must add up to ${hours(expected)}. Paid and unpaid leave count towards them.`}
    >
      <div className="cx-box">
        <Row k="Expected ordinary hours" f={`${hours(c.hpw)} hrs × ${hours(r2(c.weeks))} week${c.weeks === 1 ? "" : "s"}`} v={hours(expected) + " hrs"} />
        <Row k="Worked" v={hours(c.ordW) + " hrs"} />
        <Row k="Paid leave" v={hours(c.paidL) + " hrs"} />
        <Row k="Unpaid leave" v={hours(c.unpaidH) + " hrs"} />
        <Row k="Total" f={`${hours(c.ordW)} + ${hours(c.paidL)} + ${hours(c.unpaidH)}`} v={hours(c.counted) + " hrs"} cls="res" />
      </div>
      <div className={`cx-note ${ok ? "ok" : "warn"}`}>
        {ok
          ? `✓ Matches the ${hours(expected)} expected hours.`
          : d > 0
            ? `! ${hours(d)} hrs too many. Extra hours should be entered as overtime.`
            : `! ${hours(-d)} hrs short. Add unpaid leave or check the timesheet.`}
      </div>
      {c.otH ? <div className="cx-note info">Plus {hours(c.otH)} hrs of overtime, on top of the ordinary hours.</div> : null}
    </Step>
  );
}

function GrossStep({ c }: { c: Computation }) {
  const work = c.lines.filter((L) => L.kind === "work" && L.h > 0);
  const ot = c.lines.filter((L) => L.kind === "ot" && L.h > 0);
  const lv = c.lines.filter((L) => L.kind === "leave" && L.h > 0);
  const parts = (
    [
      ["Ordinary hours + penalties", sumAmounts(work)],
      ["Overtime", sumAmounts(ot)],
      ["Paid leave", sumAmounts(lv)],
      ["Leave loading", c.loading ? c.loading.amt : 0],
      ["Bonuses", sumAmounts(c.bonuses)],
      ["Allowances", sumAmounts(c.allows)],
      ["Pay template, leave cashed out and final pay", sumAmounts(c.items)],
    ] as Array<[string, number]>
  ).filter((x) => x[1] > 0);
  return (
    <Step n={4} t="Add up gross pay" d="Everything earned this period, before tax.">
      <div className="cx-box">
        {parts.map(([k, v]) => (
          <Row key={k} k={k} v={money(v)} cls={k === "Overtime" ? "no" : ""} />
        ))}
        <Row k="Gross pay" f={parts.map((x) => money(x[1])).join(" + ")} v={money(c.gross)} cls="res" />
      </div>
    </Step>
  );
}

function Step({ n, t, d, children }: { n: number; t: string; d: string; children?: ReactNode }) {
  return (
    <div className="cx-step">
      <span className="cx-n">{n}</span>
      <div style={{ minWidth: 0 }}>
        <div className="cx-t">{t}</div>
        <div className="cx-d">{d}</div>
        {children}
      </div>
    </div>
  );
}

function Row({ k, f, v, cls = "" }: { k: ReactNode; f?: string; v: string; cls?: string }) {
  return (
    <div className={`cx-r ${cls}`}>
      <span className="k">
        {k}
        {f ? <small>{f}</small> : null}
      </span>
      <span className="v">{v}</span>
    </div>
  );
}

function Tag({ L }: { L: PayLine }) {
  if (L.amt === 0) return <span className="cx-tag z">$0</span>;
  return L.ote ? <span className="cx-tag y">super</span> : <span className="cx-tag n">no super</span>;
}
