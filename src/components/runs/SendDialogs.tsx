"use client";

import Link from "next/link";
import { useState } from "react";
import { dayMonthYear, money, type RunSendView } from "@server/payroll";
import { bankFileAction, payslipMailAction } from "@/app/employee-actions";
import { Ask, Day, Dialog, Note, Problem, useOp } from "@/components/employees/tabs/kit";
import { saveFile } from "@/lib/csv";

const payslips = (n: number) => (n === 1 ? "1 payslip" : `${n} payslips`);

/** "Download bank file": the file that pays a confirmed pay run's wages (2026-12-11, from Xero's Make payment). */
export function BankFileDialog({ companyId, runId, pay, today, bank, say, onClose }: { companyId: string; runId: string; /** The pay day. */ pay: string; today: string; bank: RunSendView["bank"]; say: (msg: string) => void; onClose: () => void }) {
  const [day, setDay] = useState(pay > today ? pay : today);
  const op = useOp(async (_name, data) => {
    const answer = await bankFileAction(companyId, runId, (data as { day: string }).day);
    if (answer.file) saveFile(answer.file);
    return answer;
  }, say);
  const ready = bank.payments > 0 && !!bank.from;
  return (
    <Dialog
      title="Download bank file"
      busy={op.busy}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            {ready ? "Cancel" : "Close"}
          </button>
          {ready && (
            <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => op.send("bank", { day }, onClose)}>
              {op.busy ? "Making the file…" : "Download"}
            </button>
          )}
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        {!bank.from && (
          <Note tone="warn">
            Payroll doesn&apos;t know which account you pay wages from. <Link href={`/o/${companyId}/settings`}>Add it in Payroll settings</Link>.
          </Note>
        )}
        {!bank.payments && <Note tone="warn">Nobody in this pay run can be paid by bank file yet.</Note>}
        {ready &&
          (bank.made ? (
            <Note tone="warn">
              A bank file for this pay run was downloaded on {dayMonthYear(bank.made.on)} by {bank.made.by}. Uploading both would pay everyone twice.
            </Note>
          ) : (
            <Note>Payroll doesn&apos;t move any money. Upload the file to your bank and approve it there. It holds everyone&apos;s account numbers, so delete it when you&apos;re done.</Note>
          ))}
        {bank.out.length > 0 && (
          <Note tone="warn">
            Not in the bank file, so pay them another way:{" "}
            {bank.out.map((x, i) => (
              <span key={x.id}>
                {i > 0 && "; "}
                <Link href={`/o/${companyId}/employees/${encodeURIComponent(x.id)}?tab=bank`}>{x.name}</Link>, {money(x.amount)} ({x.why.charAt(0).toLowerCase() + x.why.slice(1)})
              </span>
            ))}
            .
          </Note>
        )}
        {ready && (
          <>
            <div className="et-total">
              {(
                [
                  ["From", bank.from],
                  ["Payments", String(bank.payments)],
                  ["Total", money(bank.total)],
                ] as const
              ).map(([k, v]) => (
                <div className="et-line" key={k}>
                  <span>{k}</span>
                  <span className="num">{v}</span>
                </div>
              ))}
            </div>
            <Day label="Payment date" value={day} onChange={setDay} today={today} min={today} error={op.errors.day} hint={pay < today ? `The pay day, ${dayMonthYear(pay)}, has passed` : undefined} />
          </>
        )}
      </div>
    </Dialog>
  );
}

/** "Email payslips": each person gets their own. With `only`, one person's. */
export function MailDialog({ companyId, runId, mail, only, say, onClose }: { companyId: string; runId: string; mail: RunSendView["mail"]; only?: string; say: (msg: string) => void; onClose: () => void }) {
  const op = useOp((_name, data) => payslipMailAction(companyId, runId, (data as { ids: string[] }).ids), say);
  const people = mail.people.filter((p) => !only || p.id === only);
  const ready = people.filter((p) => p.ok);
  // the ones who haven't had it yet, or everyone again
  const unsent = ready.filter((p) => !p.sent);
  const to = unsent.length ? unsent : ready;
  const without = people.filter((p) => !p.ok).map((p) => p.name);
  const why = !mail.on ? "Email isn't set up for Payroll yet, so payslips can't be sent from here. Print them, or use the staff portal." : !ready.length ? (only ? `${people[0]?.name ?? "This person"} has no email address on file.` : "Nobody in this pay run has an email address on file.") : "";
  if (why)
    return (
      <Dialog
        title="Email payslips"
        onClose={onClose}
        foot={
          <button type="button" className="bbtn primary" onClick={onClose}>
            Close
          </button>
        }
      >
        <Note tone="warn">{why}</Note>
      </Dialog>
    );
  return (
    <Ask
      calm
      title={`Email ${payslips(to.length)}?`}
      text={`${unsent.length ? "" : only ? "It has been emailed already. " : "They have all been emailed already. "}${only ? `It goes to ${to[0].name}'s own email address.` : "Each goes to that person's own email address."}${without.length ? ` ${without.join(", ")} ${without.length === 1 ? "has" : "have"} none.` : ""}`}
      yes={op.busy ? "Sending…" : "Send"}
      busy={op.busy}
      error={op.error}
      onYes={() => op.send("mail", { ids: to.map((p) => p.id) }, onClose)}
      onClose={onClose}
    />
  );
}
