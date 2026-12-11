"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { dayMonthYear, leaveDates, money, stpReportName, stpReportRows, type RunRow, type StpReport } from "@server/payroll";
import { stpReportAction } from "@/app/employee-actions";
import { Check, Dialog, Note, Problem, useOp, type RunOp } from "@/components/employees/tabs/kit";
import { Duo } from "@/components/ui/duo-icons";
import { saveCsv } from "@/lib/csv";

/**
 * A pay run's report to the ATO (2026-12-11, from Xero's filing): what is in it, what still needs fixing, and the
 * declaration. Nothing is sent: it is saved as ready and downloaded, then lodged some other way.
 */
export function ReportDialog({ companyId, pay, canEdit, run, say, onClose, onSetup }: { companyId: string; pay: RunRow; canEdit: boolean; run: RunOp; say: (msg: string) => void; onClose: () => void; /** Already on the page whose Setup tab it is. */ onSetup?: () => void }) {
  const op = useOp(run, say);
  const [report, setReport] = useState<StpReport | "gone" | null>(null);
  const [declared, setDeclared] = useState(false);
  useEffect(() => {
    let on = true;
    stpReportAction(companyId, pay.id).then((r) => on && setReport(r ?? "gone"), () => on && setReport("gone"));
    return () => {
      on = false;
    };
  }, [companyId, pay.id]);

  const r = report && report !== "gone" ? report : null;
  const open = canEdit && !pay.filed && !pay.ready;
  const fixes = r ? [...new Map(r.problems.map((p) => [p.id, r.problems.filter((x) => x.id === p.id)])).values()] : [];
  return (
    <Dialog
      title={`ATO report, ${leaveDates(pay.start, pay.end)}`}
      wide
      busy={op.busy}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            {open ? "Cancel" : "Close"}
          </button>
          <button type="button" className={open ? "bbtn" : "bbtn primary"} disabled={!r} onClick={() => r && saveCsv(stpReportName(r), stpReportRows(r))}>
            <Duo name="download" size={16} line />
            Download report
          </button>
          {open && (
            <button type="button" className="bbtn primary" disabled={op.busy || !r || r.problems.length > 0 || !declared} onClick={() => op.send("ready", { run: pay.id, declared }, onClose)}>
              {op.busy ? "Saving…" : "Save as ready to lodge"}
            </button>
          )}
        </>
      }
    >
      <div className="et-form stp-report" ref={op.root} aria-busy={!report}>
        <Problem error={report === "gone" ? "The report couldn't be opened. Close this and try again." : op.error} />
        {!report && <p className="stp-wait">Putting the report together…</p>}
        {r && (
          <>
            <Note tone="warn">Payroll isn&apos;t connected to the ATO, so nothing is sent from here. Check the report, download it and lodge it with your STP software.</Note>
            <div className="et-total">
              {(
                [
                  [`Paid ${dayMonthYear(pay.pay)}`, pay.people === 1 ? "1 employee" : `${pay.people} employees`],
                  ["Gross wages (W1)", money(r.w1)],
                  ["PAYG tax (W2)", money(r.w2)],
                  ["Super", money(pay.sup)],
                ] as const
              ).map(([k, v]) => (
                <div className="et-line" key={k}>
                  <span>{k}</span>
                  <span className="num">{v}</span>
                </div>
              ))}
            </div>
            {fixes.length > 0 && (
              <div className="stp-fix" role="group" aria-label="Fix these first">
                <h4>
                  <Duo name="alert" size={17} />
                  Fix {r.problems.length === 1 ? "this" : `these ${r.problems.length}`} before you lodge
                </h4>
                <ul>
                  {fixes.map((list) => {
                    const [{ id, name, tab }] = list;
                    const label = id ? `Open ${name}'s file` : "Open Setup";
                    return (
                      <li key={id}>
                        <span>
                          <b>{name}</b>
                          {list.map((x) => x.text).join(". ")}.
                        </span>
                        {id ? (
                          <Link href={`/o/${companyId}/employees/${encodeURIComponent(id)}?tab=${tab}`}>{label}</Link>
                        ) : list.some((x) => x.tab === "setup") ? (
                          onSetup ? (
                            <button type="button" className="inv-link" onClick={onSetup}>
                              {label}
                            </button>
                          ) : (
                            <Link href={`/o/${companyId}/stp?tab=setup`}>{label}</Link>
                          )
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div className="stp-people">
              <h4>The year so far, for each employee</h4>
              {r.payees.map((p) => (
                <details key={p.id}>
                  <summary>
                    <b>{p.name}</b>
                    <span className="num">{money(p.ytdGross)}</span>
                  </summary>
                  <dl>
                    {(
                      [
                        ["Tax file number", p.tfn],
                        ...(p.treatment ? ([["Tax treatment", p.treatment]] as const) : []),
                        ...(p.ended ? ([["Last day", `${dayMonthYear(p.ended)}${p.cessation ? ` (${p.cessation})` : ""}`]] as const) : []),
                        ...p.parts.map((x) => [x.label, money(x.amt)] as const),
                        ["PAYG tax", money(p.ytdTax)],
                        ["Qualifying earnings", money(p.ytdOte)],
                        ["Super", money(p.ytdSuper)],
                        ...(p.ytdResc ? ([["Reportable super (RESC)", money(p.ytdResc)]] as const) : []),
                      ] as readonly (readonly [string, string])[]
                    ).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd className="num">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ))}
            </div>
            {open && !r.problems.length && <Check label="I declare this report is true and correct, and that I'm authorised to lodge it." checked={declared} onChange={setDeclared} box />}
          </>
        )}
      </div>
    </Dialog>
  );
}
