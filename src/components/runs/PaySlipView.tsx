"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { hours, leaveDates, money, payInto, periodName, r2, type PayAdd, type PayInto, type RunFile, type RunSendView } from "@server/payroll";
import type { Employer } from "@/components/payslip/Slip";
import { usePrintSlips } from "@/components/payslip/usePrint";
import { useToast } from "@/lib/use-toast";
import { RunBar, RunHead, RunTiles, SlipCard, SlipLine, SlipNone } from "./parts";
import { SlipPayment, SlipWho } from "./PaySlipEditor";
import { MailDialog } from "./SendDialogs";

/** One person's payslip of a confirmed pay run (/o/[id]/pay-runs/[runId]/[employeeId]; 2026-12-11, from Xero's). It can't be changed. */
export function PaySlipView({ companyId, file, id, into, employer, mail }: {
  companyId: string;
  file: RunFile;
  id: string;
  /** Their accounts now, masked. */
  into: readonly PayInto[];
  employer: Employer;
  /** For people who may edit. */
  mail?: RunSendView["mail"];
}) {
  const router = useRouter();
  const { say, node: toast } = useToast();
  const { print, node: printed } = usePrintSlips(employer);
  const [mailing, setMailing] = useState(false);
  const { row, pays } = file;
  const run = `/o/${companyId}/pay-runs/${encodeURIComponent(row.id)}`;
  const person = `/o/${companyId}/employees/${encodeURIComponent(id)}`;
  const open = (x: string) => router.push(`${run}/${encodeURIComponent(x)}`);
  const at = pays.findIndex((p) => p.id === id);
  const { slip: s, name } = pays[at];
  const adds = (...kinds: PayAdd["kind"][]) => (s.adds ?? []).filter((a) => kinds.includes(a.kind));
  const sum = (list: readonly PayAdd[]) => r2(list.reduce((n, a) => n + a.amt, 0));
  // what they put into super themselves is under Superannuation, as on Xero's
  const deds = adds("pre", "post").filter((a) => !a.fund);
  const supers = (s.adds ?? []).filter((a) => a.fund || a.kind === "super");
  const reimb = adds("reimb");

  return (
    <div className="inv2 ts prx prx-slip">
      <RunHead back={{ href: run, label: "Back to the pay run" }} crumbs={[{ text: "Pay employees", href: `/o/${companyId}/pay-runs/all` }, { text: leaveDates(row.start, row.end), href: run }, { text: name }]} title={periodName(row.every, row.end)}>
        <span className="emp-pill lv-pill ok">Confirmed</span>
        {row.extra && <span className="emp-pill lv-pill off">Unscheduled</span>}
      </RunHead>
      <RunTiles
        label="Summary"
        items={[
          ["Earnings", money(s.gross)],
          ["Taxes", money(s.tax)],
          ["Superannuation", money(r2(s.sup + sum(adds("super"))))],
          ["Reimbursements", money(sum(reimb))],
          ["Net pay", money(r2(s.net - sum(reimb)))],
          ["Total payment", money(s.net)],
        ]}
      />
      <SlipWho id={id} name={name} line={[s.typeLabel, s.cls].filter(Boolean).join(", ")} net={money(s.net)} team={pays} before={pays[at - 1]?.id} after={pays[at + 1]?.id} open={open} file={person} />
      <div className="prx-cards">
        <SlipCard icon="coins" title="Earnings" cols={["Hours", "Rate", "Total"]} total={money(s.gross)}>
          {s.lines.length ? s.lines.map((l, i) => <SlipLine key={i} name={l.l} hours={l.h ? hours(l.h) : ""} rate={l.h && l.rate ? money(l.rate) : ""} total={money(l.amt)} />) : <SlipNone>No earnings in this pay.</SlipNone>}
        </SlipCard>
        <SlipCard icon="receipt" title="Deductions" total={money(sum(deds))}>
          {deds.length ? deds.map((a, i) => <SlipLine key={i} name={a.l} note={a.expr} total={money(a.amt)} />) : <SlipNone>No deductions in this pay.</SlipNone>}
        </SlipCard>
        <SlipCard icon="percent" title="Tax" total={money(s.tax)}>
          <SlipLine name="PAYG tax" total={money(r2(s.tax - (s.final?.tax ?? 0)))} />
          {s.final && s.final.tax > 0 && <SlipLine name="Tax on the final pay" total={money(s.final.tax)} />}
        </SlipCard>
        <SlipCard icon="shield" title="Superannuation" total={money(r2(s.sup + sum(supers)))}>
          <SlipLine name="Superannuation guarantee" note={[s.fund || "Fund details pending", s.member && `member ${s.member}`].filter(Boolean).join(", ")} total={money(s.sup)} />
          {supers.map((a, i) => (
            <SlipLine key={i} name={a.l} note={a.expr} total={money(a.amt)} />
          ))}
        </SlipCard>
        <SlipCard icon="wallet" title="Reimbursements" total={money(sum(reimb))}>
          {reimb.length ? reimb.map((a, i) => <SlipLine key={i} name={a.l} note={a.expr} total={money(a.amt)} />) : <SlipNone>Nothing is paid back in this pay.</SlipNone>}
        </SlipCard>
        <SlipPayment into={payInto(into, s.net)} net={s.net} file={person} />
        <SlipCard icon="cal" title="Leave" cols={s.balances?.length ? ["Built up", "Taken", "Balance"] : undefined}>
          {s.balances?.length ? s.balances.map((b) => <SlipLine key={b.l} name={b.l} hours={hours(b.built)} rate={hours(b.took)} total={hours(b.left)} />) : <SlipNone>No leave balances on this payslip.</SlipNone>}
        </SlipCard>
      </div>
      <RunBar>
        <button type="button" className="bbtn" onClick={() => print([{ s, name }])}>
          Print
        </button>
        {mail && (
          <button type="button" className="bbtn" onClick={() => setMailing(true)}>
            Email payslip
          </button>
        )}
        <button type="button" className="bbtn primary" onClick={() => router.push(run)}>
          Close
        </button>
      </RunBar>
      {mailing && mail && <MailDialog companyId={companyId} runId={row.id} mail={mail} only={id} say={say} onClose={() => setMailing(false)} />}
      {printed}
      {toast}
    </div>
  );
}
