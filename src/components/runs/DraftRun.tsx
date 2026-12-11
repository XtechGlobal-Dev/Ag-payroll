"use client";

import Link from "next/link";
import { useState } from "react";
import {
  calendarOf, dayMonthYear, emptyPay, finalDue, issuesFor, leaveDates, money, openCalendarId, payInputsOf, payslipFor, periodEnd, r2, runEmployees, splitName,
  type PayPerson, type RunEvent,
} from "@server/payroll";
import { payRunAction } from "@/app/employee-actions";
import { Ask } from "@/components/employees/tabs/kit";
import { Duo } from "@/components/ui/duo-icons";
import { usePayroll } from "@/state/PayrollProvider";
import { confirmAll, discardRun, resetPayslip, setInRun } from "@/state/transitions";
import { isoDay, MenuButton, RunBar, RunHead, RunTiles } from "./parts";
import { RunHistory } from "./RunHistory";
import { REPORT_NAMES, RunReport, type ReportKind } from "./RunReports";
import { RunTable } from "./RunTable";

/**
 * A draft pay run (/o/[id]/pay-runs), laid out as Xero's (2026-12-11): its figures, everyone it can pay with a tick
 * for who it does, and at the window's foot Delete, Reset payslips, the reports and Confirm. A press on someone
 * opens their payslip.
 */
export function DraftRun({ people, log, period, open }: { people: Readonly<Record<string, PayPerson>>; log: readonly RunEvent[]; period: string; open: (id: string) => void }) {
  const { state, update, calc, tax, companyId, readOnly, showToast } = usePayroll();
  const [ask, setAsk] = useState<"" | "confirm" | "delete" | "reset" | ReportKind>("");
  const [more, setMore] = useState(false);
  const run = state.run!;
  const s = state.settings;
  const base = `/o/${companyId}/pay-runs`;
  const end = isoDay(periodEnd(s));
  const done = run.status === "gross";
  const off = readOnly || done;

  const cal = openCalendarId(state);
  // everyone paid on this pay frequency, and anyone in the run already
  const list = state.emps.filter((e) => {
    if (run.ids.includes(e.id)) return true;
    const { final } = payInputsOf(e);
    return calendarOf(state, e).id === cal && (e.inc !== false || (!!final && finalDue(final, s)));
  });
  const inRun = runEmployees(state);
  const superOf = (id: string) => r2(tax(id).sup + tax(id).adds.reduce((n, a) => n + (a.kind === "super" ? a.amt : 0), 0));
  const sum = (f: (id: string) => number) => money(r2(inRun.reduce((n, e) => n + f(e.id), 0)));
  const look = inRun.map((e) => ({ e, why: issuesFor(e, calc(e.id)) })).filter((x) => x.why.length);
  const net = sum((id) => tax(id).net);
  const pays = () => inRun.map((e) => ({ id: e.id, name: e.name, slip: payslipFor(e, s, run.id ?? "", run.brought?.[e.id]) }));
  const many = inRun.length === 1 ? "1 employee" : `${inRun.length} employees`;

  return (
    <div className="inv2 ts prx">
      <RunHead back={{ href: `${base}/all`, label: "Back to Pay employees" }} crumbs={[{ text: "Pay employees", href: `${base}/all` }, { text: leaveDates(s.start, end) }]} title={period}>
        {run.extra && <span className="emp-pill lv-pill off">Unscheduled</span>}
      </RunHead>
      <RunTiles
        label="Summary"
        items={[
          ["Earnings", sum((id) => calc(id).gross)],
          ["Taxes", sum((id) => tax(id).tax)],
          ["Superannuation", sum(superOf)],
          ["Net pay", net],
          ["Status", <span key="s" className={`emp-pill lv-pill ${done ? "ok" : "draft"}`}>{done ? "Confirmed" : "Draft"}</span>],
          ["Payment date", dayMonthYear(s.pay)],
        ]}
      />

      {look.length > 0 && !done && (
        <div className="prx-look" role="status">
          <Duo name="alert" size={18} />
          <div>
            <p>
              <b>{look.length === 1 ? "1 payslip needs a look" : `${look.length} payslips need a look`} before you confirm.</b>
              <button type="button" className="inv-link" aria-expanded={more} onClick={() => setMore(!more)}>
                {more ? "Hide details" : "View details"}
              </button>
            </p>
            {more && (
              <ul>
                {look.map(({ e, why }) => (
                  <li key={e.id}>
                    <button type="button" className="inv-link" onClick={() => open(e.id)}>
                      {e.name}
                    </button>{" "}
                    {why.join(" ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <section className="edt-card pr-card prx-people" aria-label="Payslips">
        <header>
          <h3>{many} included</h3>
          {!off && (
            <Link className="bbtn" href={`/o/${companyId}/employees/new`}>
              <Duo name="plus" size={15} stroke={2.2} />
              Add employee
            </Link>
          )}
        </header>
        <RunTable
          onOpen={open}
          include={{ disabled: off, set: (ids, on) => update((d) => ids.forEach((id) => setInRun(d, id, on))) }}
          rows={list.map((e) => {
            const p = tax(e.id);
            const gross = calc(e.id).gross;
            return {
              id: e.id, ...splitName(e.name), name: e.name || "Unnamed employee", photo: e.photo ?? "", group: people[e.id]?.group ?? "", edited: run.edited?.[e.id] ?? "",
              earn: gross, tax: p.tax, sup: superOf(e.id), net: p.net, on: run.ids.includes(e.id), empty: emptyPay(gross, p.net),
              warn: look.find((x) => x.e.id === e.id)?.why.join(" "),
            };
          })}
        />
      </section>

      <RunHistory runId={run.id ?? ""} events={log} say={showToast} run={off || !run.id ? undefined : (name, data) => payRunAction(companyId, name, data)} />

      <RunBar
        left={
          !off && (
            <button type="button" className="bbtn danger" onClick={() => setAsk("delete")}>
              Delete
            </button>
          )
        }
      >
        {!off && (
          <button type="button" className="bbtn" onClick={() => setAsk("reset")} disabled={!inRun.length}>
            Reset payslips
          </button>
        )}
        <MenuButton up label="View reports" items={(["summary", "activity", "bank"] as const).map((k) => ({ text: REPORT_NAMES[k], go: () => setAsk(k) }))} />
        <Link className="bbtn" href={`${base}/all`}>
          Close
        </Link>
        {!off && (
          <button type="button" className="bbtn primary" id="confirmAll" disabled={!inRun.length} onClick={() => setAsk("confirm")}>
            Confirm pay run
          </button>
        )}
      </RunBar>

      {(ask === "summary" || ask === "activity" || ask === "bank") && <RunReport kind={ask} companyId={companyId} runId={run.id ?? ""} period={period} pays={pays()} into={Object.fromEntries(Object.entries(people).map(([id, x]) => [id, x.into]))} canEdit={false} say={showToast} onClose={() => setAsk("")} />}
      {ask === "confirm" && (
        <Ask
          calm
          title="Confirm this pay run?"
          text={`${many} ${inRun.length === 1 ? "is" : "are"} paid ${net} on ${dayMonthYear(s.pay)}. ${inRun.length === 1 ? "The payslip is" : "Their payslips are"} made and the pay run is locked.${look.length ? ` ${look.length === 1 ? "1 payslip still needs" : `${look.length} payslips still need`} a look.` : ""} No money moves yet.`}
          yes="Confirm pay run"
          onYes={() => (setAsk(""), update(confirmAll))}
          onClose={() => setAsk("")}
        />
      )}
      {ask === "delete" && (
        <Ask
          title="Delete this draft pay run?"
          text="The pay run goes. The employees, and the hours typed for them, stay on file."
          yes="Delete"
          onYes={() => {
            setAsk("");
            update(discardRun);
            showToast("Draft pay run deleted.");
          }}
          onClose={() => setAsk("")}
        />
      )}
      {ask === "reset" && (
        <Ask
          title="Reset every payslip?"
          text="What was typed on them goes, and each one starts again from that person's usual pay, with any leave and timesheet approved for the period."
          yes="Reset payslips"
          onYes={() => {
            setAsk("");
            const ids = run.ids;
            update((d) => ids.forEach((id) => resetPayslip(d, id)));
            showToast("Payslips reset to their usual pay.");
          }}
          onClose={() => setAsk("")}
        />
      )}
    </div>
  );
}
