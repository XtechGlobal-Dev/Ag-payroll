"use client";

import { useState } from "react";
import { dayMonthYear, leaveDates, money, r2, type RunRow } from "@server/payroll";
import { Dialog, Note, Problem, Text, useOp, type RunOp } from "@/components/employees/tabs/kit";

/** "Mark as reported": Payroll isn't connected to the ATO, so it keeps a note that the pay run was reported some other way. */
export function FileDialog({ runs, run, say, onClose }: { runs: readonly RunRow[]; run: RunOp; say: (msg: string) => void; onClose: () => void }) {
  const op = useOp(run, say);
  const [ref, setRef] = useState("");
  const sum = (k: "wages" | "tax" | "sup") => money(r2(runs.reduce((n, r) => n + r[k], 0)));
  return (
    <Dialog
      title={runs.length === 1 ? "Mark as reported to the ATO" : `Mark ${runs.length} pay runs as reported`}
      busy={op.busy}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => op.send("file", { runs: runs.map((r) => r.id), ref }, onClose)}>
            {op.busy ? "Saving…" : "Mark as reported"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Note tone="warn">Payroll isn&apos;t connected to the ATO, so nothing is sent from here. Report the pay run with your STP software first, then mark it here.</Note>
        <div className="et-total">
          {runs.length === 1 && (
            <div className="et-line">
              <span>{leaveDates(runs[0].start, runs[0].end)}</span>
              <span>Paid {dayMonthYear(runs[0].pay)}</span>
            </div>
          )}
          {([["Gross wages", "wages"], ["PAYG tax", "tax"], ["Super", "sup"]] as const).map(([label, k]) => (
            <div className="et-line" key={k}>
              <span>{label}</span>
              <span className="num">{sum(k)}</span>
            </div>
          ))}
        </div>
        <Text label="Receipt number" optional value={ref} onChange={setRef} maxLength={60} hint="From your STP software, so you can find it again" />
      </div>
    </Dialog>
  );
}
