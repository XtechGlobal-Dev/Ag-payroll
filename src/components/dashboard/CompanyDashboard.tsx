import type { SessionUser } from "@server/auth/dal";
import type { OrgAccess } from "@server/auth/access";
import Link from "next/link";
import { hours, money, STEP_COUNT, type EmployeeSummary, type Roster, type RunSummary } from "@server/payroll";
import { ActiveEmployees } from "@/components/dashboard/ActiveEmployees";
import { DotColumns, EarningsChart, EarningsLegend, Ring, StepDots } from "@/components/dashboard/charts";
import { BigMoney, CardHead, StatTile } from "@/components/dashboard/parts";
import { AppShell, orgNote } from "@/components/shell/AppShell";
import { Avatar, StatusPill } from "@/components/ui/badges";
import { CalendarIcon, SparkIcon, WalletIcon } from "@/components/ui/icons";

const RUN_BADGE = {
  none: { cls: "badge-grey", label: "Preview, no pay run yet" },
  draft: { cls: "badge-blue", label: "Draft pay run" },
  gross: { cls: "badge-green", label: "Pay run confirmed" },
} as const;

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

/** A business's home in Payroll: this pay run at a glance. */
export function CompanyDashboard({ user, org, run, roster }: { user: SessionUser; org: OrgAccess; run: RunSummary; roster: Roster }) {
  const base = `/o/${org.id}`;
  const payrollHref = `${base}/pay-runs`;
  const { totals, employees } = run;
  const byGross = [...employees].sort((a, b) => b.gross - a.gross);
  const attention = employees.filter((e) => e.status !== "ok");
  const dotItems = (fn: (e: EmployeeSummary) => number) => employees.map((e) => ({ label: e.name, value: fn(e) }));
  const hrs = (v: number) => `${hours(v)} h`;

  return (
    <AppShell
      user={user}
      org={{ id: org.id, name: org.name }}
      active={base}
      crumbs={<>{org.name} › <b>Home</b></>}
      title={org.name}
      sub={orgNote(org)}
      actions={org.canEdit ? undefined : <span className="badge badge-amber">View only</span>}
      alerts={run.attention}
      alertsLabel="Employees need attention"
    >
      <div className="dash">
        <div className="dash-main">
          {/* Hero: gross pay + breakdown chart */}
          <section className="dcard hero">
            <div className="hero-figures">
              <div className="hero-label">
                <WalletIcon />
                Gross pay this run
              </div>
              <BigMoney value={totals.gross} />
              <div className="hero-delta">
                <span className="up">▲ {pct(totals.ote, totals.gross)}%</span> is super base (OTE)
              </div>
              <span className={`badge ${RUN_BADGE[run.runStatus].cls}`}>{RUN_BADGE[run.runStatus].label}</span>
              <dl className="hero-split">
                <div>
                  <dt>Super base (OTE)</dt>
                  <dd className="num">{money(totals.ote)}</dd>
                </div>
                <div>
                  <dt>Not OTE</dt>
                  <dd className="num">{money(totals.nonOte)}</dd>
                </div>
              </dl>
            </div>
            <div className="hero-chart">
              <div className="hero-chart-top">
                <span className="muted small">
                  {run.freqLabel} · {run.periodLabel}
                </span>
                <EarningsLegend totals={totals.parts} />
              </div>
              <EarningsChart employees={employees} />
            </div>
          </section>

          {/* Four stat tiles */}
          <div className="stat-row">
            <StatTile
              label="Employees"
              href={payrollHref}
              value={employees.length}
              note={`${run.ready} ready · ${run.attention} to review`}
              chart={<DotColumns items={dotItems((e) => e.stepsDone)} color="var(--series-1)" format={(v) => `${v} of ${STEP_COUNT} steps`} />}
            />
            <StatTile
              label="Hours worked"
              href={payrollHref}
              value={hours(totals.workedHours)}
              note={`+${hours(totals.leaveHours)} h paid leave`}
              chart={<DotColumns items={dotItems((e) => e.workedHours)} color="var(--series-2)" format={hrs} />}
            />
            <StatTile
              label="Overtime"
              href={payrollHref}
              value={`${hours(totals.otHours)} h`}
              note={`${money(totals.otAmount, 0)} overtime pay`}
              chart={<DotColumns items={dotItems((e) => e.otHours)} color="var(--series-3)" format={hrs} />}
            />
            <StatTile
              label="Super base (OTE)"
              href={payrollHref}
              value={money(totals.ote, 0)}
              note={`${pct(totals.ote, totals.gross)}% of gross`}
              tone="up"
              chart={<DotColumns items={dotItems((e) => e.ote)} color="var(--series-4)" format={(v) => money(v)} />}
            />
          </div>

          {/* Top earners + wizard progress */}
          <div className="dash-pair">
            <section className="dcard">
              <CardHead title="Top earners" href={payrollHref} />
              <ul className="dlist">
                {byGross.slice(0, 3).map((e) => (
                  <li key={e.id}>
                    <Avatar name={e.name} size={36} />
                    <span className="dlist-main">
                      <b>{e.name}</b>
                      <small>{e.title || e.typeLabel}</small>
                    </span>
                    <span className="dlist-val">
                      <b className="num">{money(e.gross)}</b>
                      <small className="num">{pct(e.gross, totals.gross)}% of gross</small>
                    </span>
                  </li>
                ))}
                {!employees.length && <li className="muted">No employees yet.</li>}
              </ul>
            </section>
            <section className="dcard">
              <CardHead title="Pay run progress" href={payrollHref} linkLabel="Open wizard" />
              <ul className="dlist">
                {employees.slice(0, 4).map((e) => (
                  <li key={e.id}>
                    <Avatar name={e.name} size={36} />
                    <span className="dlist-main">
                      <b>{e.name}</b>
                      <small>
                        {e.stepsDone} of {STEP_COUNT} steps {e.steps.includes("warn") ? "· has checks" : ""}
                      </small>
                    </span>
                    <span className="dlist-val">
                      <small className="num">{Math.round((e.stepsDone / STEP_COUNT) * 100)}%</small>
                      <StepDots steps={e.steps} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Employees table */}
          <section className="dcard">
            <CardHead title="Employees in this run" href={payrollHref} />
            <div className="table-wrap">
              <table className="table dtable">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Pay basis</th>
                    <th className="r">Hours</th>
                    <th>Status</th>
                    <th className="r">Gross</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <b>{e.name}</b>
                        <small>{e.typeLabel}</small>
                      </td>
                      <td>{e.basisLabel}</td>
                      <td className="r num">{hours(e.workedHours + e.leaveHours)}</td>
                      <td>
                        <StatusPill status={e.status} />
                      </td>
                      <td className="r num">
                        <b>{money(e.gross)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="dash-side">
          {/* Pay run check (rules, not AI) */}
          <section className="dcard">
            <CardHead
              title="Pay run check"
              icon={<SparkIcon />}
              extra={<span className={`badge ${run.attention ? "badge-amber" : "badge-green"}`}>{run.attention ? `${run.attention} to review` : "All ready"}</span>}
            />
            <p className="dcard-text">
              {employees.length === 0
                ? "Add employees to start a pay run."
                : run.attention
                  ? `${run.ready} of ${employees.length} employees are ready. ${run.attention} need${run.attention === 1 ? "s" : ""} a look before you confirm gross pay.`
                  : `All ${employees.length} employees pass the award, hours and TFN checks. You can confirm gross pay.`}
            </p>
            <div className="score">
              <div>
                <span className="muted small">Readiness score</span>
                <div className="score-v num">
                  {run.readiness}
                  <small>/100</small>
                </div>
              </div>
              <Ring value={run.readiness} label="Readiness score" />
            </div>
            <Link href={payrollHref} className="btn-soft">
              {run.hasRun ? "Open pay run →" : "Generate pay run →"}
            </Link>
          </section>

          {/* Active employees + Add employee */}
          <ActiveEmployees companyId={org.id} employeesHref={`${base}/employees`} canEdit={org.canEdit} roster={roster} hasRun={run.hasRun} />

          {/* Pay period */}
          <section className="dcard">
            <CardHead title="Pay period" icon={<CalendarIcon />} />
            <dl className="kvlist">
              <div>
                <dt>Frequency</dt>
                <dd>{run.freqLabel}</dd>
              </div>
              <div>
                <dt>Period</dt>
                <dd>{run.periodLabel}</dd>
              </div>
              <div>
                <dt>Pay date</dt>
                <dd>{run.payDateLabel}</dd>
              </div>
              <div>
                <dt>Award</dt>
                <dd>General Retail 2020</dd>
              </div>
              <div>
                <dt>PAYG tax (W2)</dt>
                <dd className="num" style={{ color: "var(--red)" }}>
                  {money(totals.tax)}
                </dd>
              </div>
              <div>
                <dt>Super (on top)</dt>
                <dd className="num" style={{ color: "var(--green)" }}>
                  {money(totals.sup)}
                </dd>
              </div>
              <div>
                <dt>Net pay</dt>
                <dd className="num">{money(totals.net)}</dd>
              </div>
            </dl>
          </section>

          {/* Needs attention */}
          <section className="dcard">
            <CardHead title="Needs attention" href={payrollHref} />
            <ul className="dlist">
              {attention.map((e) => (
                <li key={e.id}>
                  <Avatar name={e.name} size={36} />
                  <span className="dlist-main">
                    <b>{e.name}</b>
                    <small>{e.issues[0]}</small>
                  </span>
                  <span className="dlist-val">
                    <StatusPill status={e.status} />
                  </span>
                </li>
              ))}
              {!attention.length && <li className="muted small">Nothing needs attention.</li>}
            </ul>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
