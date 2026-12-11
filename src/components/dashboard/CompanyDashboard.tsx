import type { SessionUser } from "@server/auth/dal";
import type { OrgAccess } from "@server/auth/access";
import Link from "next/link";
import { dayMonth, dayMonthYear, money, type Overview, type PaySchedule, type RunSummary, type Setup, type WaitingItem } from "@server/payroll";
import { OverviewTasks } from "@/components/dashboard/OverviewTasks";
import { PayCalendar } from "@/components/dashboard/PayCalendar";
import { Face } from "@/components/leave/leave-kit";
import { SetupNote } from "@/components/setup/SetupPage";
import { AppShell } from "@/components/shell/AppShell";
import { Duo, type DuoName } from "@/components/ui/duo-icons";

interface Kpi {
  label: string;
  value: string;
  note: string;
  icon: DuoName;
  /** Tile colour: the shared glossy gradients (`.g0` blue, `.g3` green, `.g4` amber) or `.g-red`. */
  tile: string;
  tone?: "late" | "warn" | "ok";
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const SHOWN = 4;
/** The most a tall window shows: the cards grow to the foot of the window, and take more rows as they do. */
const MOST = 12;
/** The first few things waiting for approval; each opens where it is approved. How many show beyond `SHOWN` is up to the room left in the card (the `.ov-wait` rules). */
function Waiting({ items, more, hrefOf }: { items: WaitingItem[]; more: string; hrefOf: (id: string) => string }) {
  const row = (x: WaitingItem, cls?: string) => (
    <li key={x.id} className={cls}>
      <Link href={hrefOf(x.id)}>
        <Face name={x.name} photo={x.photo} />
        <span>
          <b>{x.name}</b>
          <small>{x.line}</small>
        </span>
        <Duo name="next" size={16} stroke={2} />
      </Link>
    </li>
  );
  const extra = items.slice(SHOWN, MOST);
  // the last one of all needs no "N more" under it
  const whole = items.length <= MOST;
  return (
    <>
      <ul className="ov-wait">{items.slice(0, SHOWN).map((x) => row(x))}</ul>
      {extra.length > 0 && (
        <div className="ov-wait-more">
          <ul className="ov-wait">
            {extra.map((x, i) => row(x, `r${i + 1}${whole && i === extra.length - 1 ? " last" : ""}`))}
            {/* a line for each number of rows there may be room for; the styles show the right one */}
            {Array.from({ length: extra.length + 1 }, (_, i) => i)
              .filter((i) => items.length > SHOWN + i)
              .map((i) => (
                <li key={i} className={`more m${i}${whole && i === extra.length - 1 ? " tail" : ""}`}>
                  <Link href={more}>{items.length - SHOWN - i} more</Link>
                </li>
              ))}
          </ul>
        </div>
      )}
    </>
  );
}

/**
 * A business's Overview in Payroll (user request 2026-12-08, from the design file's "Payroll overview (one
 * business)" board, filling the page's width): a blue masthead with the figures strip lifted over its edge, then
 * the pay run, leave and timesheet panels beside the payroll calendar. Every figure is real: the one saved pay
 * run and its settings, and the leave requests and timesheets waiting for approval.
 */
export function CompanyDashboard({ user, org, run, schedule, overview, waiting, setup }: { user: SessionUser; org: OrgAccess; run: RunSummary; schedule: PaySchedule; overview: Overview; waiting: { leave: WaitingItem[]; sheets: WaitingItem[] }; setup: Setup }) {
  const base = `/o/${org.id}`;
  const payRunsHref = `${base}/pay-runs`;
  const o = overview;
  const due = dayMonth(o.payDate);

  const next = o.next;
  const nextDue = dayMonth(next.pay);
  const nextRun: Kpi =
    next.stage === "gross"
      ? { label: "Next pay run", value: nextDue, note: "Confirmed", icon: "cal", tile: "g3", tone: "ok" }
      : next.stage === "draft"
        ? { label: "Next pay run", value: nextDue, note: next.daysLate ? `In draft, ${plural(next.daysLate, "day", "days")} late` : "In draft", icon: "cal", tile: "g4", tone: "warn" }
        : next.daysLate
          ? { label: "Next pay run", value: nextDue, note: `${plural(next.daysLate, "day", "days")} late`, icon: "cal", tile: "g-red", tone: "late" }
          : { label: "Next pay run", value: nextDue, note: next.daysToPay === 0 ? "Due today" : `In ${plural(next.daysToPay, "day", "days")}`, icon: "cal", tile: "g0" };

  const nLeave = waiting.leave.length;
  const nSheets = waiting.sheets.length;
  const kpis: Kpi[] = [
    { label: "Payroll last month", value: money(o.lastMonth.amount), note: o.lastMonth.label, icon: "note", tile: "g0" },
    { label: "Payroll this year to date", value: money(o.yearToDate.amount), note: `From ${dayMonthYear(o.yearToDate.from)}`, icon: "trend", tile: "g3" },
    nextRun,
    { label: "Waiting for approval", value: String(nLeave + nSheets), note: nLeave + nSheets ? [nLeave && `${nLeave} leave`, nSheets && plural(nSheets, "timesheet", "timesheets")].filter(Boolean).join(", ") : "Nothing waiting", icon: "clip", tile: "g4", tone: nLeave + nSheets ? "warn" : undefined },
  ];

  return (
    <AppShell
      user={user}
      org={{ id: org.id, name: org.name }}
      active={base}
      actions={org.canEdit ? undefined : <span className="badge badge-amber">View only</span>}
      alerts={run.attention}
      alertsLabel="Employees need attention"
    >
      <div className="ov">
        <section className="ov-mast" aria-labelledby="ov-title">
          <div className="ov-mast-bg" aria-hidden="true">
            <svg viewBox="0 0 1416 140" preserveAspectRatio="none">
              <path d="M0 110C150 60 310 54 470 86s330 50 520 8S1290 30 1416 52v88H0z" fill="#fff" fillOpacity="0.08" />
            </svg>
          </div>
          <div className="ov-mast-in">
            <div className="ov-mast-text">
              <h2 id="ov-title">Overview</h2>
              <p>
                {run.freqLabel} pay · this period {run.periodLabel}
              </p>
            </div>
            {org.canEdit && <OverviewTasks companyId={org.id} payRunsHref={payRunsHref} hasRun={run.hasRun} />}
          </div>
          <div className="ov-kpis">
            {kpis.map((k) => (
              <div key={k.label} className="ov-kpi">
                <span className={`ov-tile ${k.tile}`} aria-hidden="true">
                  <Duo name={k.icon} size={23} stroke={1.8} />
                </span>
                <div className="ov-kpi-text">
                  <div className="ov-kpi-label">{k.label}</div>
                  <div className="ov-kpi-row">
                    <span className="ov-kpi-v num">{k.value}</span>
                    <span className={`ov-kpi-note${k.tone ? ` ${k.tone}` : ""}`}>{k.note}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* until the first pay: an ordinary business has no banner */}
        {org.canEdit && !setup.started && <SetupNote companyId={org.id} setup={setup} />}
        <div className="ov-body">
          <div className="ov-main">
            <section className="ov-card" aria-labelledby="ov-runs">
              <div className="ov-head">
                <h2 id="ov-runs">
                  <span className="ov-h-ic blue">
                    <Duo name="note" size={20} />
                  </span>
                  Pay runs
                </h2>
                <Link href={`${payRunsHref}/all`} className="ov-link">
                  View all
                </Link>
              </div>
              {o.stage === "none" ? (
                <div className={`ov-due${o.daysLate ? " late" : ""}`}>
                  <span className={`ov-tile big ${o.daysLate ? "g-red" : "g0"}`} aria-hidden="true">
                    <Duo name="cal" size={28} stroke={1.7} />
                  </span>
                  <div className="ov-due-text">
                    <h3>The {due} pay run hasn&apos;t started</h3>
                    <p>
                      {o.daysLate
                        ? `It was due ${plural(o.daysLate, "day", "days")} ago.`
                        : o.daysToPay === 0
                          ? "It's due today."
                          : `It's due in ${plural(o.daysToPay, "day", "days")}.`}
                      {!o.paidBefore && " There are no other pay runs yet."}
                    </p>
                  </div>
                  {org.canEdit && (
                    <Link href={`${payRunsHref}?new=1`} className="bbtn primary ov-due-btn">
                      <Duo name="plus" size={17} stroke={2.4} />
                      New pay run
                    </Link>
                  )}
                </div>
              ) : (
                <div className="ov-run">
                  <div className="ov-run-row ov-run-head" aria-hidden="true">
                    <span>Pay period</span>
                    <span>Payment date</span>
                    <span>Gross pay</span>
                    <span>Status</span>
                    <span />
                  </div>
                  <div className="ov-run-row">
                    <b>Ending {dayMonthYear(o.periodEnd)}</b>
                    <span>
                      <span className="ov-mlab">Payment date </span>
                      {dayMonthYear(o.payDate)}
                    </span>
                    <span className="num">
                      <span className="ov-mlab">Gross pay </span>
                      {money(run.totals.gross)}
                    </span>
                    <span>
                      <span className={`ov-pill ${o.stage === "gross" ? "ok" : "warn"}`}>{o.stage === "gross" ? "Confirmed" : "Draft"}</span>
                    </span>
                    <span className="ov-run-act">
                      <Link href={payRunsHref} className={`bbtn ${org.canEdit && o.stage === "draft" ? "primary" : "soft"}`}>
                        {!org.canEdit ? "View" : o.stage === "draft" ? "Continue" : "Open"}
                      </Link>
                    </span>
                  </div>
                </div>
              )}
            </section>

            <div className="ov-pair">
              <section className="ov-card ov-col" aria-labelledby="ov-leave">
                <div className="ov-head">
                  <h2 id="ov-leave">
                    <span className="ov-h-ic amber">
                      <Duo name="sun" size={20} />
                    </span>
                    Leave to approve
                  </h2>
                  <Link href={`${base}/leave`} className="ov-link">
                    View all
                  </Link>
                </div>
                {nLeave ? (
                  <Waiting items={waiting.leave} more={`${base}/leave`} hrefOf={() => `${base}/leave`} />
                ) : (
                  <div className="ov-empty">
                    <span className="ov-empty-ic amber" aria-hidden="true">
                      <Duo name="sun" size={24} stroke={1.8} />
                    </span>
                    <b>No leave to approve</b>
                    <span>Leave saved for review appears here.</span>
                  </div>
                )}
              </section>
              <section className="ov-card ov-col" aria-labelledby="ov-times">
                <div className="ov-head">
                  <h2 id="ov-times">
                    <span className="ov-h-ic green">
                      <Duo name="clock" size={20} />
                    </span>
                    Timesheets to approve
                  </h2>
                  <Link href={`${base}/timesheets`} className="ov-link">
                    View all
                  </Link>
                </div>
                {nSheets ? (
                  <Waiting items={waiting.sheets} more={`${base}/timesheets`} hrefOf={(id) => `${base}/timesheets/${id}`} />
                ) : (
                  <div className="ov-empty">
                    <span className="ov-empty-ic green" aria-hidden="true">
                      <Duo name="clock" size={24} stroke={1.8} />
                    </span>
                    <b>No timesheets waiting</b>
                    <span>Timesheets submitted for approval appear here.</span>
                  </div>
                )}
              </section>
            </div>
          </div>

          <PayCalendar schedule={schedule} today={o.today} />
        </div>
      </div>
    </AppShell>
  );
}
