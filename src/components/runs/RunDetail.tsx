"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dayMonthYear, leaveDates, money, periodName, splitName, type Journal, type PayPerson, type RunEvent, type RunFile, type RunMark, type RunSendView } from "@server/payroll";
import { payRunAction, stpAction, superFileAction } from "@/app/employee-actions";
import { Ask, Dialog, Note, Problem, useOp } from "@/components/employees/tabs/kit";
import type { Employer } from "@/components/payslip/Slip";
import { usePrintSlips } from "@/components/payslip/usePrint";
import { FileDialog } from "@/components/stp/FileDialog";
import { ReportDialog } from "@/components/stp/ReportDialog";
import { Duo } from "@/components/ui/duo-icons";
import { saveFile } from "@/lib/csv";
import type { FormState } from "@/lib/form-state";
import { useToast } from "@/lib/use-toast";
import { MenuButton, RunBar, RunHead, RunTiles } from "./parts";
import { RunHistory } from "./RunHistory";
import { REPORT_NAMES, RunReport, type ReportKind } from "./RunReports";
import { runPill } from "./RunsList";
import { RunTable } from "./RunTable";
import { BankFileDialog, MailDialog } from "./SendDialogs";

type Open = "" | "bank" | "super" | "mail" | "report" | "file" | "revert" | "undo" | ReportKind;

/**
 * One confirmed pay run (/o/[id]/pay-runs/[runId]), laid out as Xero's (2026-12-11): the figures, everyone's payslip,
 * its history, and at the window's foot what can be done with it. It is locked; "Revert to draft" opens it again.
 */
export function RunDetail({ companyId, file, people, journal, send, mark, log, employer, today, canEdit }: {
  companyId: string;
  file: RunFile;
  people: Readonly<Record<string, PayPerson>>;
  journal: Journal;
  /** For people who may edit. */
  send?: RunSendView;
  mark?: RunMark;
  log: readonly RunEvent[];
  employer: Employer;
  today: string;
  canEdit: boolean;
}) {
  const { row, pays } = file;
  const base = `/o/${companyId}/pay-runs`;
  const here = `${base}/${encodeURIComponent(row.id)}`;
  const router = useRouter();
  const { say, node: toast } = useToast();
  const [open, setOpen] = useState<Open>("");
  const stp = useOp((name, data) => stpAction(companyId, name, data), say);
  const op = useOp((name, data) => payRunAction(companyId, name, data), say);
  const { print, node: printed } = usePrintSlips(employer);
  const [left, setLeft] = useState<FormState["left"]>();
  const superFile = useOp(async () => {
    const answer = await superFileAction(companyId, row.id);
    if (answer.file) saveFile(answer.file);
    setLeft(answer.left);
    return answer;
  }, say);
  const shut = () => (op.clear(), setOpen(""));
  const period = periodName(row.every, row.end);
  const [tone, status] = runPill(row, today);
  const reports: readonly ReportKind[] = ["summary", "activity", "journal", "bank"];
  const mailed = (id: string) => send?.mail.people.find((p) => p.id === id)?.sent;
  const marks = [mark?.sup && "its super is marked as paid", mark?.books && "its journal is marked as entered", send?.bank.made && "its bank file has been downloaded"].filter(Boolean).join(", and ");

  return (
    <div className="inv2 ts prx" aria-busy={op.busy || stp.busy || superFile.busy}>
      <RunHead back={{ href: `${base}/all`, label: "Back to Pay employees" }} crumbs={[{ text: "Pay employees", href: `${base}/all` }, { text: leaveDates(row.start, row.end) }]} title={period}>
        {row.extra && <span className="emp-pill lv-pill off">Unscheduled</span>}
      </RunHead>

      <Problem error={stp.error ?? superFile.error} />
      {left && left.length > 0 && (
        <Note tone="warn">
          Not in the super file, because their details aren&apos;t complete:{" "}
          {left.map((x, i) => (
            <span key={x.id}>
              {i > 0 && "; "}
              <Link href={`/o/${companyId}/employees/${encodeURIComponent(x.id)}`}>{x.name}</Link> needs {x.needs.join(", ")}
            </span>
          ))}
          .
        </Note>
      )}
      <RunTiles
        label="Summary"
        items={[
          ["Earnings", money(row.wages)],
          ["Taxes", money(row.tax)],
          ["Superannuation", money(row.sup)],
          ["Net pay", money(row.net)],
          ["Status", <span key="s" className={`emp-pill lv-pill ${tone}`}>{status}</span>, row.filed ? `${dayMonthYear(row.filed.on)}, ${row.filed.by}` : undefined],
          ["Payment date", dayMonthYear(row.pay)],
        ]}
      />

      <section className="edt-card pr-card prx-people" aria-label="Payslips">
        <header>
          <h3>{row.people === 1 ? "1 employee included" : `${row.people} employees included`}</h3>
        </header>
        <RunTable
          slips
          href={(id) => `${here}/${encodeURIComponent(id)}`}
          onOpen={(id) => router.push(`${here}/${encodeURIComponent(id)}`)}
          rows={pays.map((p) => ({
            id: p.id, ...splitName(p.name), name: p.name, photo: p.photo, group: people[p.id]?.group ?? "", edited: p.slip.edited ?? "",
            earn: p.slip.gross, tax: p.slip.tax, sup: p.slip.sup, net: p.slip.net,
            slip: send ? mailed(p.id) ? (
              <span className="prx-mailed">
                <Duo name="mail" size={16} line />
                {dayMonthYear(mailed(p.id)!)}
              </span>
            ) : (
              <span className="emp-none">Not emailed</span>
            ) : (
              <span className="emp-none">–</span>
            ),
          }))}
        />
      </section>

      <RunHistory runId={row.id} events={log} say={say} run={canEdit ? (name, data) => payRunAction(companyId, name, data) : undefined} />

      <RunBar
        left={
          canEdit &&
          (row.open ? (
            <button type="button" className="bbtn" onClick={() => setOpen("revert")}>
              Revert to draft
            </button>
          ) : (
            row.extra &&
            !row.filed && (
              <button type="button" className="bbtn" onClick={() => setOpen("undo")}>
                Take back
              </button>
            )
          ))
        }
      >
        <MenuButton
          up
          label="View reports"
          items={[{ text: "Payslips", go: () => print(pays.map((p) => ({ s: p.slip, name: p.name }))) }, ...reports.map((k) => ({ text: REPORT_NAMES[k], go: () => setOpen(k) }))]}
        />
        {send && (
          <>
            <button type="button" className="bbtn" onClick={() => setOpen("mail")}>
              Email payslips
            </button>
            <MenuButton
              up
              label="Make payment"
              items={[
                { text: "Pay wages", line: send.bank.made ? `Bank file downloaded ${dayMonthYear(send.bank.made.on)}` : "Download the bank file for your bank", go: () => setOpen("bank") },
                { text: "Pay super", line: mark?.sup ? "Marked as paid" : "Download the file for your clearing house", go: () => superFile.send("file", {}) },
                { text: "Superannuation", line: "When it is due, and marking it as paid", go: () => router.push(`/o/${companyId}/super`) },
              ]}
            />
          </>
        )}
        <MenuButton
          up
          className={row.filed ? "bbtn" : "bbtn primary"}
          label={row.filed ? "Reported" : "Report to ATO"}
          items={[
            { text: "ATO report", line: "Check it, declare it and download it", go: () => setOpen("report") },
            ...(canEdit ? [row.filed ? { text: "Mark as not reported", go: () => stp.send("unfile", { run: row.id }) } : { text: "Mark as reported", line: "Once it has been lodged", go: () => setOpen("file") }] : []),
          ]}
        />
        <Link className="bbtn" href={`${base}/all`}>
          Close
        </Link>
      </RunBar>

      {reports.map((k) => open === k && <RunReport key={k} kind={k} companyId={companyId} runId={row.id} period={period} pays={pays} into={Object.fromEntries(Object.entries(people).map(([id, x]) => [id, x.into]))} journal={journal} canEdit={canEdit} say={say} onClose={shut} />)}
      {open === "bank" && send && <BankFileDialog companyId={companyId} runId={row.id} pay={row.pay} today={today} bank={send.bank} say={say} onClose={shut} />}
      {open === "mail" && send && <MailDialog companyId={companyId} runId={row.id} mail={send.mail} say={say} onClose={shut} />}
      {open === "file" && <FileDialog runs={[row]} run={(name, data) => stpAction(companyId, name, data)} say={say} onClose={shut} />}
      {open === "report" && <ReportDialog companyId={companyId} pay={row} canEdit={canEdit} run={(name, data) => stpAction(companyId, name, data)} say={say} onClose={shut} />}
      {open === "revert" &&
        (row.filed ? (
          <Dialog
            title="This pay run is reported to the ATO"
            onClose={shut}
            foot={
              <>
                <button type="button" className="bbtn" onClick={shut}>
                  Close
                </button>
                <Link className="bbtn primary" href={`${base}?new=extra`}>
                  New unscheduled pay run
                </Link>
              </>
            }
          >
            <p>It can&apos;t go back to draft, because the ATO has been told what it paid. If someone was paid too little, pay the difference in an unscheduled pay run.</p>
            <Note>
              Marked as reported by mistake? <b>Report to ATO</b> at the foot of this page has <b>Mark as not reported</b>.
            </Note>
          </Dialog>
        ) : (
          <Ask
            title="Revert this pay run to draft?"
            text={`Its ${pays.length === 1 ? "payslip is" : `${pays.length} payslips are`} taken back until you confirm it again.${marks ? ` Careful: ${marks}. Check that again afterwards.` : ""}`}
            yes={op.busy ? "Reverting…" : "Revert to draft"}
            busy={op.busy}
            error={op.error}
            onYes={() => op.send("revert", { run: row.id }, () => router.push(base))}
            onClose={shut}
          />
        ))}
      {open === "undo" && (
        <Ask
          title="Take back this pay run?"
          text="Its payslips are removed from everyone in it. Do this only if the money wasn't paid."
          yes={op.busy ? "Taking back…" : "Take back"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("undo", { run: row.id }, () => router.push(`${base}/all`))}
          onClose={shut}
        />
      )}
      {printed}
      {toast}
    </div>
  );
}
