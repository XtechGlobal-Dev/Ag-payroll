"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { dayMonthYear, formatAbn, leaveDates, money, r2, taxYearLabel, type RunRow, type StpPage as StpData, type StpRow } from "@server/payroll";
import { stpAction } from "@/app/employee-actions";
import { Ask, Check, Dialog, Empty, Note, Problem, Text, useOp, type RunOp } from "@/components/employees/tabs/kit";
import { Face, RowMenu } from "@/components/leave/leave-kit";
import { usePrint } from "@/components/payslip/usePrint";
import { isLate } from "@/components/runs/RunsList";
import { Duo } from "@/components/ui/duo-icons";
import { Tip } from "@/components/ui/Tip";
import { saveCsv } from "@/lib/csv";
import { useToast } from "@/lib/use-toast";
import { FileDialog } from "./FileDialog";
import { ReportDialog } from "./ReportDialog";
import { StpSetup } from "./StpSetup";
import { STP_TABS, type StpTab } from "./stp-tabs";

interface Payer {
  name: string;
  abn: string | null;
}

function saveYear(year: string, rows: readonly StpRow[]) {
  saveCsv(`stp-finalisation-${+year - 1}-${year.slice(2)}`, [
    ["Employee", "Gross payments", "PAYG tax", "Super", "Reportable employer super (RESC)", "Reportable fringe benefits (RFBA)", "Finalised"],
    ...rows.map((r) => [r.name, r.gross, r.tax, r.sup, r.resc, r.rfba, r.final ? dayMonthYear(r.final.on) : "No"]),
  ]);
}

/** One person's year on a page, to keep or hand over. Not a tax document: theirs is the income statement in myGov. */
function Summary({ row, year, payer }: { row: StpRow; year: string; payer: Payer }) {
  return (
    <article className="et-slip">
      <header>
        <div>
          <h3>{payer.name}</h3>
          {payer.abn && <p>ABN {formatAbn(payer.abn)}</p>}
        </div>
        <div className="r">
          <b>Payment summary</b>
          <p>
            1 July {+year - 1} to 30 June {year}
          </p>
        </div>
      </header>
      <dl>
        <div>
          <dt>Employee</dt>
          <dd>{row.name}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{row.final ? `Finalised ${dayMonthYear(row.final.on)}` : "Not finalised"}</dd>
        </div>
      </dl>
      <table>
        <tbody>
          {(
            [
              ["Gross payments", row.gross],
              ["PAYG tax withheld", row.tax],
              ["Super", row.sup],
              ["Reportable employer super contributions", row.resc],
              ["Reportable fringe benefits amount", row.rfba],
            ] as const
          ).map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{money(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="et-slip-super">
        <span>For your records. For a tax return, use the income statement in myGov.</span>
      </p>
    </article>
  );
}

/**
 * Single Touch Payroll (/o/[id]/stp; 2026-12-11, from Xero's). Overview: the year's confirmed pay runs and whether
 * each has been reported to the ATO. Finalisation: each person's year, with their reportable amounts, declared
 * final. Payroll isn't connected to the ATO, so nothing is sent from here and the page says so.
 */
export function StpPage({ companyId, page, employer, today, canEdit, first, run }: { companyId: string; page: StpData; employer: Payer; today: string; canEdit: boolean; first: StpTab; run?: RunOp }) {
  const router = useRouter();
  const [tab, setTab] = useState<StpTab>(first);
  const [filing, setFiling] = useState<RunRow[] | null>(null);
  const [report, setReport] = useState<RunRow | null>(null);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const [editing, setEditing] = useState<StpRow | null>(null);
  const [declaring, setDeclaring] = useState<StpRow[] | null>(null);
  const [undoing, setUndoing] = useState<StpRow[] | null>(null);
  const { say, node: toast } = useToast();
  const send: RunOp = run ?? ((name, data) => stpAction(companyId, name, data));
  const op = useOp(send, say);
  const { print, node: printed } = usePrint();

  const { year, rows, runs } = page;
  const label = taxYearLabel(year);
  const waiting = runs.filter((r) => !r.filed);
  const ready = waiting.filter((r) => r.ready).length;
  const late = waiting.filter((r) => isLate(r, today));
  const chosen = rows.filter((r) => ticked.includes(r.id));
  const undo = chosen.filter((r) => r.final);
  const done = rows.filter((r) => r.final && !r.changed).length;
  const summaries = (list: readonly StpRow[]) => print(list.map((r) => <Summary key={r.id} row={r} year={year} payer={employer} />));
  const sum = (k: "gross" | "tax" | "sup" | "resc" | "rfba") => money(r2(rows.reduce((n, r) => n + r[k], 0)));
  // the address keeps the tab and the year, so a reload and a shared link open the same one
  const go = (t: StpTab, y = year) => {
    setTab(t);
    setTicked([]);
    op.clear();
    const to = `/o/${companyId}/stp?tab=${t}&year=${y}`;
    if (y !== year) router.push(to);
    else window.history.replaceState(null, "", to);
  };
  const tick = (id: string) => setTicked(ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id]);
  const figures: readonly (readonly [string, string, string])[] = [
    ["Not reported", String(waiting.length), late.length || ready ? [late.length && `${late.length} overdue`, ready && `${ready} ready to lodge`].filter(Boolean).join(", ") : waiting.length ? "Due on or before pay day" : "All pay runs are reported"],
    ["Reported", String(runs.length - waiting.length), `of ${runs.length === 1 ? "1 pay run" : `${runs.length} pay runs`} in ${label}`],
    ["Finalised", String(done), `of ${rows.length === 1 ? "1 employee" : `${rows.length} employees`}, due 14 July ${year}`],
  ];

  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="stp-title" aria-busy={op.busy}>
        <div className="emp-bar">
          <h2 id="stp-title">Single Touch Payroll</h2>
          <div className="seg" role="group" aria-label="Single Touch Payroll">
            {STP_TABS.map(([k, name]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => go(k)}>
                {name}
              </button>
            ))}
          </div>
          <span className="grow" />
          <select className="inv-input inv-select stp-year" aria-label="Tax year" value={year} onChange={(e) => go(tab, e.target.value)}>
            {page.years.map((y) => (
              <option key={y.id} value={y.id}>
                Tax year {y.label}
              </option>
            ))}
          </select>
        </div>

        <div className="stp-body">
          <Note tone="warn">Payroll isn&apos;t connected to the ATO, so nothing is sent from this page. Check each pay run&apos;s report, lodge it with your STP software, then mark it as reported.</Note>
          {!filing && !report && !editing && !declaring && !undoing && <Problem error={op.error} />}
        </div>

        {tab === "setup" ? (
          <StpSetup payer={page.payer} abn={employer.abn} canEdit={canEdit} run={send} say={say} />
        ) : tab === "overview" ? (
          <>
            <dl className="stp-figs">
              {figures.map(([k, v, line], i) => (
                <div key={k} className={!i && late.length ? "late" : undefined}>
                  <dt>{k}</dt>
                  <dd className="num">{v}</dd>
                  <dd className="l">{line}</dd>
                </div>
              ))}
            </dl>
            <div className="stp-h">
              <h3>Pay runs in {label}</h3>
              {canEdit && waiting.length > 1 && (
                <button type="button" className="bbtn" onClick={() => setFiling(waiting)}>
                  Mark all {waiting.length} as reported
                </button>
              )}
            </div>
            {runs.length ? (
              <div className="et-scroll pr-scroll">
                <table className="et-table pr-table">
                  <thead>
                    <tr>
                      <th scope="col">Period</th>
                      <th scope="col">Payment date</th>
                      <th scope="col" className="r">
                        Wages
                      </th>
                      <th scope="col" className="r">
                        Tax
                      </th>
                      <th scope="col" className="r">
                        Super
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col" className="c-do">
                        <span className="sr">What to do</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((r) => {
                      const overdue = isLate(r, today);
                      return (
                        <tr key={r.id}>
                          <td>
                            <button type="button" className="et-open" onClick={() => router.push(`/o/${companyId}/pay-runs/${encodeURIComponent(r.id)}`)}>
                              {leaveDates(r.start, r.end)}
                            </button>
                            <small>
                              {r.extra ? "Unscheduled" : r.freq}, {r.people === 1 ? "1 employee" : `${r.people} employees`}
                            </small>
                          </td>
                          <td>{dayMonthYear(r.pay)}</td>
                          <td className="r num">{money(r.wages)}</td>
                          <td className="r num">{money(r.tax)}</td>
                          <td className="r num">{money(r.sup)}</td>
                          <td>
                            <span className={`emp-pill lv-pill ${r.filed ? "ok" : overdue ? "bad" : r.ready ? "ok" : "wait"}`}>{r.filed ? "Reported" : overdue ? "Overdue" : r.ready ? "Ready to lodge" : "Not reported"}</span>
                            {overdue && r.ready && <small>Ready to lodge</small>}
                            {r.filed && (
                              <small>
                                {dayMonthYear(r.filed.on)}, {r.filed.by}
                                {r.filed.ref && `, receipt ${r.filed.ref}`}
                              </small>
                            )}
                          </td>
                          <td className="c-do">
                            <div>
                              {!r.filed && canEdit && (
                                <button type="button" className="bbtn" onClick={() => (r.ready ? setFiling([r]) : setReport(r))}>
                                  {r.ready ? "Mark as reported" : "Prepare report"}
                                </button>
                              )}
                              <RowMenu
                                label={`More for the pay run ${leaveDates(r.start, r.end)}`}
                                items={[
                                  ["View report", () => setReport(r)] as const,
                                  ...(!canEdit ? [] : r.filed ? ([["Mark as not reported", () => op.send("unfile", { run: r.id })]] as const) : r.ready ? ([["Mark as not ready", () => op.send("unready", { run: r.id })]] as const) : ([["Mark as reported", () => setFiling([r])]] as const)),
                                ]}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="lt-body none">
                <Empty icon={<Duo name="note" size={26} line />} title={`No pay runs in ${label}`} text="A pay run appears here when it is confirmed." />
              </div>
            )}
          </>
        ) : (
          <>
            <div className="stp-h">
              <h3>Finalisation for {label}</h3>
              {rows.length > 0 && (
                <span className="stp-do">
                  <button type="button" className="bbtn" onClick={() => saveYear(year, rows)}>
                    <Duo name="download" size={16} line />
                    Export CSV
                  </button>
                  <button type="button" className="bbtn" onClick={() => summaries(chosen.length ? chosen : rows)}>
                    Payment summaries
                  </button>
                  {canEdit && undo.length > 0 && (
                    <button type="button" className="bbtn" onClick={() => setUndoing(undo)}>
                      Undo
                    </button>
                  )}
                  {canEdit && (
                    <button type="button" className="bbtn primary" disabled={!chosen.length} onClick={() => setDeclaring(chosen)}>
                      {chosen.length ? `Finalise ${chosen.length}` : "Finalise"}
                    </button>
                  )}
                </span>
              )}
            </div>
            <p className="ps-lead stp-lead">
              Tick the employees whose year you have checked, then finalise by 14 July {year}. The figures come from confirmed pay runs and opening balances.
            </p>
            {rows.length ? (
              <div className="et-scroll pr-scroll">
                <table className="et-table pr-table">
                  <thead>
                    <tr>
                      {canEdit && (
                        <th scope="col" className="c-tick">
                          <input type="checkbox" aria-label="Choose everyone" checked={chosen.length === rows.length} onChange={(e) => setTicked(e.target.checked ? rows.map((r) => r.id) : [])} />
                        </th>
                      )}
                      <th scope="col">Employee</th>
                      <th scope="col" className="r">
                        Gross
                      </th>
                      <th scope="col" className="r">
                        Tax
                      </th>
                      <th scope="col" className="r">
                        Super
                      </th>
                      <th scope="col" className="r">
                        <span className="pr-th">
                          RESC <Tip text="Reportable employer super contributions: super above what the law asks for, such as salary sacrifice." />
                        </span>
                      </th>
                      <th scope="col" className="r">
                        <span className="pr-th">
                          RFBA <Tip text="Reportable fringe benefits amount: the grossed-up value of benefits such as a car." />
                        </span>
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col" className="c-do">
                        <span className="sr">More</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        {canEdit && (
                          <td className="c-tick">
                            <input type="checkbox" aria-label={`Choose ${r.name}`} checked={ticked.includes(r.id)} onChange={() => tick(r.id)} />
                          </td>
                        )}
                        <td>
                          <span className="pr-who">
                            <Face name={r.name} photo={r.photo} />
                            <b>{r.name}</b>
                          </span>
                        </td>
                        <td className="r num">{money(r.gross)}</td>
                        <td className="r num">{money(r.tax)}</td>
                        <td className="r num">{money(r.sup)}</td>
                        <td className="r num">{money(r.resc)}</td>
                        <td className="r num">{money(r.rfba)}</td>
                        <td>
                          <span className={`emp-pill lv-pill ${r.changed ? "bad" : r.final ? "ok" : "wait"}`}>{r.changed ? "Changed since" : r.final ? "Finalised" : "Not finalised"}</span>
                          {r.final && (
                            <small>
                              {dayMonthYear(r.final.on)}, {r.final.by}
                            </small>
                          )}
                        </td>
                        <td className="c-do">
                          <RowMenu
                            label={`More for ${r.name}`}
                            items={[
                              ...(canEdit ? ([["Edit RESC and RFBA", () => setEditing(r)]] as const) : []),
                              ["Payment summary", () => summaries([r])] as const,
                              ["View payslips", () => router.push(`/o/${companyId}/employees/${encodeURIComponent(r.id)}?tab=payslips`)] as const,
                              ...(canEdit && r.final ? ([["Undo finalisation", () => setUndoing([r])]] as const) : []),
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      {canEdit && <td />}
                      <td>Total</td>
                      {(["gross", "tax", "sup", "resc", "rfba"] as const).map((k) => (
                        <td key={k} className="r num">
                          {sum(k)}
                        </td>
                      ))}
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="lt-body none">
                <Empty icon={<Duo name="users" size={26} line />} title={`Nobody was paid in ${label}`} text="Employees appear here once they have a confirmed pay run or an opening balance." />
              </div>
            )}
          </>
        )}
      </section>

      {filing && <FileDialog runs={filing} run={send} say={say} onClose={() => setFiling(null)} />}
      {report && <ReportDialog companyId={companyId} pay={report} canEdit={canEdit} run={send} say={say} onClose={() => setReport(null)} onSetup={() => (setReport(null), go("setup"))} />}
      {editing && <Amounts row={editing} year={year} run={send} say={say} onClose={() => setEditing(null)} />}
      {declaring && <Declare rows={declaring} year={year} employer={employer} run={send} say={say} onClose={() => setDeclaring(null)} onDone={() => (setDeclaring(null), setTicked([]))} />}
      {undoing && (
        <Ask
          title="Undo finalisation?"
          text={`${undoing.length === 1 ? undoing[0].name : `${undoing.length} employees`} will show as not finalised for ${label}. If the ATO already has it, undo it there too.`}
          yes={op.busy ? "Undoing…" : "Undo"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("undo", { year, ids: undoing.map((r) => r.id) }, () => (setUndoing(null), setTicked([])))}
          onClose={() => (op.clear(), setUndoing(null))}
        />
      )}
      {printed}
      {toast}
    </div>
  );
}

/** The two figures the payslips can't give, or not all of. */
function Amounts({ row, year, run, say, onClose }: { row: StpRow; year: string; run: RunOp; say: (msg: string) => void; onClose: () => void }) {
  const op = useOp(run, say);
  const [resc, setResc] = useState(row.resc ? row.resc.toFixed(2) : "");
  const [rfba, setRfba] = useState(row.rfba ? row.rfba.toFixed(2) : "");
  return (
    <Dialog
      title={`${row.name}'s reportable amounts`}
      busy={op.busy}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => op.send("amounts", { year, id: row.id, resc, rfba }, onClose)}>
            {op.busy ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Text label="Reportable employer super (RESC)" optional unit="$" inputMode="decimal" value={resc} onChange={setResc} error={op.errors.resc} hint="Filled from the payslips. Change it if some was paid outside Payroll." />
        <Text label="Reportable fringe benefits (RFBA)" optional unit="$" inputMode="decimal" value={rfba} onChange={setRfba} error={op.errors.rfba} hint={`The grossed-up amount for the FBT year to 31 March ${year}`} />
      </div>
    </Dialog>
  );
}

function Declare({ rows, year, employer, run, say, onClose, onDone }: { rows: readonly StpRow[]; year: string; employer: Payer; run: RunOp; say: (msg: string) => void; onClose: () => void; onDone: () => void }) {
  const op = useOp(run, say);
  const [declared, setDeclared] = useState(false);
  return (
    <Dialog
      title={`Finalise ${rows.length === 1 ? rows[0].name : `${rows.length} employees`} for ${taxYearLabel(year)}`}
      busy={op.busy}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={op.busy || !declared} onClick={() => op.send("finalise", { year, ids: rows.map((r) => r.id), declared }, onDone)}>
            {op.busy ? "Finalising…" : "Finalise"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Note>This keeps the year&apos;s figures and who declared them. It isn&apos;t sent to the ATO: finalise in your STP software too.</Note>
        <div className="et-total">
          {([["Gross payments", "gross"], ["PAYG tax", "tax"], ["Super", "sup"]] as const).map(([name, k]) => (
            <div className="et-line" key={k}>
              <span>{name}</span>
              <span className="num">{money(r2(rows.reduce((n, r) => n + r[k], 0)))}</span>
            </div>
          ))}
        </div>
        <Check label={`I declare these figures are true and correct, and that I'm authorised to finalise them for ${employer.name}.`} checked={declared} onChange={setDeclared} box />
      </div>
    </Dialog>
  );
}
