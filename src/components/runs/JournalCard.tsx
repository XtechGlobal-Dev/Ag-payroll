"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { dayMonthYear, journalRows, money, type Journal } from "@server/payroll";
import { accountsAction, journalAction } from "@/app/employee-actions";
import { Problem, useOp } from "@/components/employees/tabs/kit";
import { Duo } from "@/components/ui/duo-icons";
import { saveCsv } from "@/lib/csv";

/**
 * A confirmed pay run as a ledger journal. Accountant Genie can't take one from Payroll yet, so it is downloaded
 * or typed in there by hand, then marked as entered.
 */
export function JournalCard({ companyId, runId, journal, canEdit, say }: { companyId: string; runId: string; journal: Journal; canEdit: boolean; say: (msg: string) => void }) {
  const op = useOp((name, data) => journalAction(companyId, name, data), say);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let on = true;
    accountsAction(companyId).then((list) => on && setNames(new Map(list.map((a) => [a.code, a.name]))), () => {});
    return () => {
      on = false;
    };
  }, [companyId]);
  const nameOf = (code: string) => names.get(code) ?? "";
  const settings = journal.missing.filter((m) => !m.own).map((m) => m.what);
  const own = journal.missing.filter((m) => m.own).map((m) => m.what);
  return (
    <section className="edt-card pr-card" aria-labelledby="jn-title" aria-busy={op.busy}>
      <header className="jn-head">
        <div>
          <h3 id="jn-title">Ledger journal</h3>
          <p>{journal.entered ? `Marked as entered in Accountant Genie on ${dayMonthYear(journal.entered.on)} by ${journal.entered.by}.` : "Payroll can't post to Accountant Genie yet. Enter this journal there, then mark it as entered."}</p>
        </div>
        <div className="stp-do">
          <button type="button" className="bbtn" onClick={() => saveCsv(`payroll-journal-${journal.date}`, journalRows(journal, nameOf))}>
            <Duo name="download" size={16} line />
            Download CSV
          </button>
          {canEdit && (
            <button type="button" className="bbtn" disabled={op.busy} onClick={() => op.send(journal.entered ? "unenter" : "enter", { run: runId })}>
              {journal.entered ? "Mark as not entered" : "Mark as entered"}
            </button>
          )}
        </div>
      </header>
      <div className="jn-notes">
        <Problem error={op.error} />
        {settings.length > 0 && (
          <p className="jn-miss">
            <Duo name="alert" size={17} />
            <span>
              No account yet for {settings.join(", ")}. {canEdit && <Link href={`/o/${companyId}/settings`}>Choose them in Payroll settings</Link>}
            </span>
          </p>
        )}
        {own.length > 0 && (
          <p className="jn-miss">
            <Duo name="alert" size={17} />
            <span>No account yet for {own.join(", ")}. Choose one on its pay item, or on the employee&apos;s pay template, and the next pay run will have it.</span>
          </p>
        )}
      </div>
      <div className="et-scroll pr-scroll">
        <table className="et-table pr-table jn-table">
          <thead>
            <tr>
              <th scope="col">Account</th>
              <th scope="col">Description</th>
              <th scope="col" className="r">
                Debit
              </th>
              <th scope="col" className="r">
                Credit
              </th>
            </tr>
          </thead>
          <tbody>
            {journal.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.code ? [l.code, nameOf(l.code)].filter(Boolean).join(" ") : <span className="pr-late">Not set</span>}</td>
                <td>{l.what}</td>
                <td className="r num">{l.debit ? money(l.debit) : ""}</td>
                <td className="r num">{l.credit ? money(l.credit) : ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>Total</td>
              <td className="r num">{money(journal.total)}</td>
              <td className="r num">{money(journal.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
