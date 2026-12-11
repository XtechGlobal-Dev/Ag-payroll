"use client";

import Link from "next/link";
import { useState } from "react";
import { dayMonthYear, leaveDates, money, r2, superStage, type SuperRun, type SuperSetup, type SuperStage } from "@server/payroll";
import { superAction, superFileAction } from "@/app/employee-actions";
import { Ask, Dialog, Empty, Note, Problem, useOp, type RunOp } from "@/components/employees/tabs/kit";
import { Face, RowMenu } from "@/components/leave/leave-kit";
import { Duo } from "@/components/ui/duo-icons";
import { Pager } from "@/components/ui/Pager";
import { saveFile } from "@/lib/csv";
import type { FormState } from "@/lib/form-state";
import { cutPage, PAGE_SIZES, type PageSize } from "@/lib/paging";
import { useToast } from "@/lib/use-toast";

const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

type Tab = "all" | SuperStage;
const TABS: readonly (readonly [Tab, string])[] = [["all", "All"], ["due", "To pay"], ["late", "Overdue"], ["paid", "Paid"]];
const PILL: Record<SuperStage, readonly [string, string]> = { due: ["wait", "To pay"], late: ["bad", "Overdue"], paid: ["ok", "Paid"] };
const people = (n: number) => (n === 1 ? "1 employee" : `${n} employees`);
const payRuns = (n: number) => (n === 1 ? "1 pay run" : `${n} pay runs`);

/**
 * "To set up super payments" (2026-12-11, from the card at the top of Xero's Superannuation page): a row with a
 * button for each thing the super file still needs. Xero's one row connects a bank feed for its own auto super, which
 * Payroll doesn't have.
 */
function SetUp({ companyId, setup }: { companyId: string; setup: SuperSetup }) {
  const [all, setAll] = useState(false);
  const base = `/o/${companyId}`;
  const rows: { title: string; line: string; href: string; button: string; out?: true }[] = [
    ...(setup.account ? [{ title: "Choose the account super is paid from", line: "Its BSB and number go in the super file, so your clearing house knows where the money comes from.", href: `${base}/settings`, button: "Add account" }] : []),
    ...(setup.contact ? [{ title: "Add a contact person", line: "Their name, phone and email go in the super file, in case a fund has a question.", href: `${base}/stp?tab=setup`, button: "Add contact" }] : []),
    ...(setup.abn && AG_URL ? [{ title: "Add the business's ABN", line: "Every fund asks for it. It comes from the business's details in Accountant Genie.", href: `${AG_URL}/clients/${encodeURIComponent(companyId)}/details`, button: "Add ABN", out: true as const }] : []),
    ...setup.people.map((p) => ({ title: `Complete ${p.name}'s super details`, line: `Still needed: ${p.needs.join(", ")}.`, href: `${base}/employees/${encodeURIComponent(p.id)}?tab=employment`, button: "Complete" })),
  ];
  if (!rows.length) return null;
  return (
    <section className="prx-setup" aria-labelledby="su-setup">
      <h3 id="su-setup">To set up super payments</h3>
      <ul>
        {(all ? rows : rows.slice(0, 3)).map((r) => (
          <li key={r.title}>
            <span>
              <b>{r.title}</b>
              <small>{r.line}</small>
            </span>
            {r.out ? (
              <a className="bbtn primary" href={r.href} target="_blank" rel="noreferrer">
                {r.button}
              </a>
            ) : (
              <Link className="bbtn primary" href={r.href}>
                {r.button}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {rows.length > 3 && (
        <button type="button" className="inv-link" onClick={() => setAll(!all)}>
          {all ? "Show less" : `Show ${rows.length - 3} more`}
        </button>
      )}
    </section>
  );
}

/**
 * Superannuation (/o/[id]/super; user request 2026-12-11: the Payroll menu as Xero's, which has it between Pay
 * employees and Single Touch Payroll). Each confirmed pay run's super and the day the funds must have it. Payroll
 * pays nothing itself: a pay run is marked as paid by hand.
 */
export function SuperPage({ companyId, runs, setup, today, canEdit, run }: { companyId: string; runs: readonly SuperRun[]; /** What is left to set up. */ setup: SuperSetup; today: string; canEdit: boolean; run?: RunOp }) {
  const [tab, setTab] = useState<Tab>("all");
  const [at, setAt] = useState(1);
  const [per, setPer] = useState<PageSize>(PAGE_SIZES[0]);
  const [open, setOpen] = useState<SuperRun | null>(null);
  const [paying, setPaying] = useState<readonly SuperRun[] | null>(null);
  const { say, node: toast } = useToast();
  const op = useOp(run ?? ((name, data) => superAction(companyId, name, data)), say);

  const of = (t: Tab) => runs.filter((r) => t === "all" || superStage(r, today) === t);
  const sum = (list: readonly SuperRun[]) => r2(list.reduce((n, r) => n + r.amount, 0));
  const owed = runs.filter((r) => !r.paid);
  const late = of("late");
  const next = of("due").map((r) => r.due).sort()[0];
  const list = of(tab);
  const cut = cutPage(list.length, at, per);
  const figures = [
    ["To pay", money(sum(owed)), owed.length ? `From ${payRuns(owed.length)}` : "Nothing to pay"],
    ["Overdue", money(sum(late)), late.length ? payRuns(late.length) : "Nothing is overdue"],
    ["Next due", next ? dayMonthYear(next) : "None", next ? money(sum(of("due").filter((r) => r.due === next))) : "No payment is coming up"],
  ] as const;

  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="su-title" aria-busy={op.busy}>
        <div className="emp-bar">
          <h2 id="su-title">Superannuation</h2>
        </div>
        {canEdit && <SetUp companyId={companyId} setup={setup} />}
        <div className="stp-body">
          <Note tone="warn">Payroll isn&apos;t connected to a super clearing house, so nothing is paid from this page. Open a pay period, download its super file and upload it to your clearing house, then mark it as paid here.</Note>
          {!paying && <Problem error={op.error} />}
        </div>
        <dl className="stp-figs">
          {figures.map(([k, v, line], i) => (
            <div key={k} className={i === 1 && late.length ? "late" : undefined}>
              <dt>{k}</dt>
              <dd className="num">{v}</dd>
              <dd className="l">{line}</dd>
            </div>
          ))}
        </dl>
        <div className="lt-tools su-tools">
          <div className="lv-chips" role="group" aria-label="Status">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => (setTab(k), setAt(1))}>
                {label}
                <span className="num">{of(k).length}</span>
              </button>
            ))}
          </div>
          {canEdit && owed.length > 1 && (
            <button type="button" className="bbtn" onClick={() => setPaying(owed)}>
              Mark all {owed.length} as paid
            </button>
          )}
        </div>
        {list.length ? (
          <div className="et-scroll pr-scroll">
            <table className="et-table pr-table">
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Payment date</th>
                  <th scope="col">Super due</th>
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
                {list.slice(cut.from, cut.to).map((r) => {
                  const stage = superStage(r, today);
                  return (
                    <tr key={r.id}>
                      <td>
                        <button type="button" className="et-open" onClick={() => setOpen(r)}>
                          {leaveDates(r.start, r.end)}
                        </button>
                        <small>
                          {r.freq}, {people(r.lines.length)}
                        </small>
                      </td>
                      <td>{dayMonthYear(r.pay)}</td>
                      <td>{dayMonthYear(r.due)}</td>
                      <td className="r num">{money(r.amount)}</td>
                      <td>
                        <span className={`emp-pill lv-pill ${PILL[stage][0]}`}>{PILL[stage][1]}</span>
                        {r.paid && (
                          <small>
                            {dayMonthYear(r.paid.on)}, {r.paid.by}
                          </small>
                        )}
                      </td>
                      <td className="c-do">
                        {canEdit &&
                          (r.paid ? (
                            <RowMenu
                              label={`More for the pay run ${leaveDates(r.start, r.end)}`}
                              items={[
                                ["View", () => setOpen(r)],
                                ["Mark as not paid", () => op.send("unpaid", { run: r.id })],
                              ]}
                            />
                          ) : (
                            <button type="button" className="bbtn" disabled={op.busy} onClick={() => setPaying([r])}>
                              Mark as paid
                            </button>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="lt-body none">
            {runs.length ? (
              <Empty title="Nothing here" text="A pay run appears here when it reaches this stage." />
            ) : (
              <Empty icon={<Duo name="coins" size={26} line />} title="No super yet" text="A pay run's super appears here when the pay run is confirmed.">
                <Link className="bbtn" href={`/o/${companyId}/pay-runs/all`}>
                  Go to Pay employees
                </Link>
              </Empty>
            )}
          </div>
        )}
        {list.length ? (
          <Pager total={list.length} cut={cut} per={per} nouns={["pay run", "pay runs"]} onPage={setAt} onPer={(n) => (setPer(n), setAt(1))} />
        ) : (
          <p className="emp-foot">Showing 0 pay runs.</p>
        )}
      </section>

      {open && <Who companyId={companyId} run={open} canEdit={canEdit} say={say} onClose={() => setOpen(null)} />}
      {paying && (
        <Ask
          calm
          title={paying.length === 1 ? "Mark this super as paid?" : `Mark the super for ${payRuns(paying.length)} as paid?`}
          text={`${money(sum(paying))}${paying.length === 1 ? ` for ${leaveDates(paying[0].start, paying[0].end)}` : ""}. This only keeps track of it: pay the funds first.`}
          yes={op.busy ? "Saving…" : "Mark as paid"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("paid", { runs: paying.map((r) => r.id) }, () => setPaying(null))}
          onClose={() => (op.clear(), setPaying(null))}
        />
      )}
      {toast}
    </div>
  );
}

/** Who one pay run's super is for, and which fund it goes to. */
function Who({ companyId, run, canEdit, say, onClose }: { companyId: string; run: SuperRun; canEdit: boolean; say: (msg: string) => void; onClose: () => void }) {
  const none = run.lines.filter((l) => !l.fund).length;
  const [left, setLeft] = useState<FormState["left"]>();
  const file = useOp(async () => {
    const answer = await superFileAction(companyId, run.id);
    if (answer.file) saveFile(answer.file);
    setLeft(answer.left);
    return answer;
  }, say);
  return (
    <Dialog
      wide
      title={`Super for ${leaveDates(run.start, run.end)}`}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" onClick={onClose}>
            Close
          </button>
          {canEdit && (
            <button type="button" className="bbtn primary" disabled={file.busy} onClick={() => file.send("file", {})}>
              <Duo name="download" size={16} line />
              {file.busy ? "Making the file…" : "Download super file"}
            </button>
          )}
        </>
      }
    >
      <Problem error={file.error} />
      {left && left.length > 0 && (
        <Note tone="warn">
          Not in the file, because their details aren&apos;t complete:{" "}
          {left.map((x, i) => (
            <span key={x.id}>
              {i > 0 && "; "}
              <Link href={`/o/${companyId}/employees/${encodeURIComponent(x.id)}`}>{x.name}</Link> needs {x.needs.join(", ")}
            </span>
          ))}
          .
        </Note>
      )}
      {canEdit && <p className="su-file">The super file is in the standard format clearing houses take (SAFF). Tax file numbers aren&apos;t in it: add any your clearing house asks for there.</p>}
      {none > 0 && <Note tone="warn">{people(none)} had no super fund on file when this pay run was confirmed.</Note>}
      <div className="et-scroll">
        <table className="et-table pr-table su-who">
          <thead>
            <tr>
              <th scope="col">Employee</th>
              <th scope="col">Super fund</th>
              <th scope="col">Member number</th>
              <th scope="col" className="r">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {run.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <span className="pr-who">
                    <Face name={l.name} photo={l.photo} />
                    <b>{l.name}</b>
                  </span>
                </td>
                <td>{l.fund || "No fund"}</td>
                <td className="num">{l.member || "None"}</td>
                <td className="r num">{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>Total, due {dayMonthYear(run.due)}</td>
              <td className="r num">{money(run.amount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Dialog>
  );
}
