"use client";

import Link from "next/link";
import { useState } from "react";
import { AU_STATES, dayMonthYear, END_REASONS, formatAbnDigits, money, PAYEE_INCOME, STATE_NAME, SUPER_FUNDS, type SuperMembership } from "@server/payroll";
import { Duo } from "@/components/ui/duo-icons";
import { Ask, Cards, Check, Day, Dialog, Note, Out, Pick, Problem, SaveBar, Section, Text, useForm, useOp, type TabProps } from "./kit";

const ATO_WHO = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/employee-or-independent-contractor";
const ATO_INCOME = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/single-touch-payroll/reporting-the-amounts-you-have-paid/income-types";
const BASES = [["ft", "Full-time"], ["pt", "Part-time"], ["cas", "Casual"]] as const;
const OTHER = "other";

/**
 * Employment (as Xero's): employee or contractor, the income type and basis, when they started and how they are
 * grouped, who approves their leave and timesheets, their super funds, and End employment. The pay rate is on
 * the Pay template tab. One pay frequency covers the whole business, so it is shown, not chosen.
 */
export function EmploymentTab({ file, run, canEdit, today, say, onDirty, freqLabel, me, payrollHref, openTemplate }: TabProps & { freqLabel: string; /** The signed-in person, who can approve. */ me: string; payrollHref: string; openTemplate: () => void }) {
  const { employment, supers, groups, approvers, ended, pay } = file.tabs;
  const e = file.entry;
  const form = useForm({ ...employment, hpw: employment.hpw ? String(employment.hpw) : "" }, onDirty);
  const v = form.value;
  const op = useOp(run, say);
  const quick = useOp(run, say);
  const [ending, setEnding] = useState(false);
  const [editing, setEditing] = useState<SuperMembership | "new" | null>(null);
  const [removing, setRemoving] = useState<SuperMembership | null>(null);
  const contractor = v.payee === "contractor";
  const first = e.first || e.name;
  // someone already chosen stays in the list, even when they can't approve any more
  const people = (list: readonly string[], chosen: string) => [...new Set([me, ...list, chosen].filter(Boolean))].map((n) => [n, n] as const);

  return (
    <div className="edt-card" ref={op.root} aria-busy={op.busy}>
      <h3 className="edt-card-h">Employment information</h3>
      <Problem error={op.error ?? quick.error} />
      {!e.active && (
        <div className="et-banner">
          <Note tone="warn">
            <b>{ended ? `Employment ended on ${dayMonthYear(ended.on)}` : "Left out of pay runs"}</b>
            {ended ? ` (${ended.reason}). ` : ". "}
            {canEdit && !contractor && (
              <button type="button" className="inv-link" disabled={quick.busy} onClick={() => quick.send("rejoin", {})}>
                Include in pay runs again
              </button>
            )}
          </Note>
        </div>
      )}

      <Section
        title="Employment type"
        lead={
          <>
            The type you select affects your tax obligations. <Out href={ATO_WHO}>Check if your payee is an employee or contractor</Out>
          </>
        }
        disabled={!canEdit}
      >
        <Cards
          name="Employment type"
          value={v.payee}
          onChange={(payee) => form.set({ payee, income: payee === employment.payee ? employment.income : "" })}
          options={[
            ["employee", "Employee", "An employee works in your business and is part of your business"],
            ["contractor", "Contractor", "A contractor runs their own business"],
          ]}
        />
      </Section>

      <Section
        title="Income type"
        lead={
          <>
            The type you select affects how their pay is reported. <Out href={ATO_INCOME}>Learn more about income types</Out>
          </>
        }
        disabled={!canEdit}
      >
        <Pick label="Income type" none="Select type" options={PAYEE_INCOME[v.payee]} value={v.income} onChange={(income) => form.set({ income })} error={op.errors.income} />
        {contractor ? (
          <Pick label="Employment basis" none="Select type" options={v.income ? [["x", v.income === "LAB" ? "Labour hire" : "Non-employee"]] : []} value={v.income ? "x" : ""} onChange={() => {}} disabled />
        ) : (
          <Pick label="Employment basis" options={BASES} value={v.basis} onChange={(b) => form.set({ basis: b as typeof v.basis })} error={op.errors.basis} />
        )}
        {v.income === "WHM" && <Text label="Payee's country of origin" value={v.country} onChange={(country) => form.set({ country })} error={op.errors.country} hint="Used when another tax jurisdiction applies to their income" />}
        {v.income === "NON" && <Text label="Australian Business Number (ABN)" value={v.abn} onChange={(abn) => form.set({ abn })} inputMode="numeric" maxLength={14} error={op.errors.abn} hint="Your contractor's ABN" />}
        {!contractor && v.basis !== "cas" && <Text label="Ordinary hours a week" value={v.hpw} onChange={(hpw) => form.set({ hpw })} inputMode="decimal" error={op.errors.hpw} hint={v.basis === "pt" ? "Their agreed hours, under 38" : "Up to 38"} />}
        {v.income === "LAB" && (
          <Note>
            <b>Labour hire</b> only applies to payments by a business to a contractor. Employees of labour hire businesses should be reported with the relevant income type, such as salary and wages.
          </Note>
        )}
        {v.income === "NON" && (
          <Note>
            <b>Non-employee</b> is used to report superannuation liabilities for contractors and can&apos;t have associated payment types.
          </Note>
        )}
        {contractor && <Note tone="warn">Pay runs here pay employees only. Saving leaves {first} out of pay runs.</Note>}
        {v.income === "WHM" && <Note tone="warn">Pay runs don&apos;t use the working holiday maker tax rates yet. Check {first}&apos;s tax before you pay them.</Note>}
      </Section>

      <Section title="Employment details" disabled={!canEdit}>
        <Day label="Start date" value={v.started} onChange={(started) => form.set({ started })} today={today} error={op.errors.started} hint="The day they started paid work" />
        <Text label="Classification" optional tip="Employees under an award scheme are covered by a modern award classification" value={v.cls} onChange={(cls) => form.set({ cls })} placeholder="Enter award classification" maxLength={80} />
        <Pick label="Pay frequency" options={[["x", freqLabel]]} value="x" onChange={() => {}} disabled hint="One for the whole business, set when you generate a pay run" />
        <GroupField groups={groups} value={v.group} onChange={(group) => form.set({ group })} />
        <Pick
          label="Holiday group"
          optional
          tip="Whose public holidays they get"
          none={contractor ? "Not applicable for this income type" : "None"}
          options={AU_STATES.map((s) => [s, STATE_NAME[s]] as const)}
          value={contractor ? "" : v.holiday}
          onChange={(holiday) => form.set({ holiday, ...(holiday ? {} : { holidays: false }) })}
          disabled={contractor}
          error={op.errors.holiday}
        />
        <div className="et-under">
          <Check label="Include holidays in payslips" tip="Kept on file. Public holiday hours are still entered in each pay run." checked={v.holidays && !contractor} disabled={contractor || !v.holiday} onChange={(holidays) => form.set({ holidays })} />
        </div>
      </Section>

      <Section title="Ordinary earnings rate">
        <Pick label="Ordinary earnings rate" options={[["x", contractor ? "Not applicable for this employment type" : "Ordinary hours"]]} value="x" onChange={() => {}} disabled />
        {!contractor && (
          <div className="et-rate">
            <span className="num">{e.rate > 0 ? `${money(e.rate)} ${pay.basis === "salary" ? "a year" : "an hour"}` : "No pay rate yet"}</span>
            <button type="button" className="inv-link" onClick={openTemplate}>
              {canEdit ? "Set it on the Pay template tab" : "See the Pay template tab"}
            </button>
          </div>
        )}
      </Section>

      <Section title="Permissions" lead="What they can do for other employees. The staff portal isn't available yet; these are ready for when it is." disabled={!canEdit} plain>
        <div className="et-stack">
          <Check label="Can approve leave" checked={v.approveLeave} onChange={(approveLeave) => form.set({ approveLeave })} />
          <Check label="Can approve timesheets" checked={v.approveTimes} onChange={(approveTimes) => form.set({ approveTimes })} />
        </div>
      </Section>

      <Section title="Default approvers" lead={`${first}'s approver will be chosen already when they send something in. They can still choose a different one.`} disabled={!canEdit}>
        <Pick label="Default timesheet approver" optional none="Select approver" options={people(approvers.times, v.timesBy)} value={v.timesBy} onChange={(timesBy) => form.set({ timesBy })} />
        <Pick label="Default leave approver" optional none="Select approver" options={people(approvers.leave, v.leaveBy)} value={v.leaveBy} onChange={(leaveBy) => form.set({ leaveBy })} />
      </Section>

      <Section title="Superannuation memberships" plain>
        {supers.length > 0 && (
          <ul className="et-rows">
            {supers.map((m, i) => (
              <li key={m.id}>
                <span className="et-row-text">
                  <b>{m.name}</b>
                  <small>
                    {m.member ? `Member number ${m.member}` : "No member number"}
                    {m.usi && ` · USI ${m.usi}`}
                    {m.abn && ` · ABN ${formatAbnDigits(m.abn)}`}
                  </small>
                </span>
                {i === 0 && supers.length > 1 && <span className="emp-pill plain et-tag">Used in pay runs</span>}
                {canEdit && (
                  <>
                    <button type="button" className="et-icon" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}>
                      <Duo name="pencil" size={17} line />
                    </button>
                    <button type="button" className="et-icon" aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m)}>
                      <Duo name="trash" size={17} line />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <button type="button" className="et-add" onClick={() => setEditing("new")}>
            <Duo name="plus" size={16} stroke={2.2} />
            Add a superannuation membership
          </button>
        )}
        {!supers.length && (
          <Note>
            <b>Add super membership</b>
            <br />
            With no super membership, their super has no fund to go to.
          </Note>
        )}
      </Section>

      {canEdit && (
        <SaveBar
          busy={op.busy}
          dirty={form.dirty}
          onCancel={() => (form.reset(), op.clear())}
          onSave={() => op.send("employment", v, form.saved)}
          left={
            e.active ? (
              <button type="button" className="bbtn danger" disabled={op.busy} onClick={() => setEnding(true)}>
                End employment
              </button>
            ) : undefined
          }
        />
      )}

      {ending && <EndDialog file={file} run={run} say={say} today={today} payrollHref={payrollHref} onClose={() => setEnding(false)} />}
      {editing && <SuperDialog member={editing === "new" ? null : editing} run={run} say={say} onClose={() => setEditing(null)} />}
      {removing && (
        <Ask
          title={`Remove ${removing.name}?`}
          text={supers.length > 1 ? "The membership comes off their file. You can add it again at any time." : "This is their only super fund. Until you add another, their super has no fund to go to."}
          yes={quick.busy ? "Removing…" : "Remove"}
          busy={quick.busy}
          error={quick.error}
          onYes={() => quick.send("super-remove", { id: removing.id }, () => setRemoving(null))}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  );
}

/** Employee group: the groups already used, or a new one typed. */
function GroupField({ groups, value, onChange }: { groups: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <>
      <Text label="Employee group" optional tip="Lets you list employees by group. Type a new one, or choose one already used." value={value} onChange={onChange} placeholder="None" maxLength={60} list="et-groups" />
      <datalist id="et-groups">
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
    </>
  );
}

function EndDialog({ file, run, say, today, payrollHref, onClose }: Pick<TabProps, "file" | "run" | "say" | "today"> & { payrollHref: string; onClose: () => void }) {
  const op = useOp(run, say);
  const [on, setOn] = useState(today);
  const [reason, setReason] = useState("");
  const name = file.entry.name;
  return (
    <Dialog
      title="End employment"
      onClose={onClose}
      busy={op.busy}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn danger solid" disabled={op.busy} onClick={() => op.send("end", { on, reason }, onClose)}>
            {op.busy ? "Ending…" : "End employment"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <p className="et-lead">{name} moves to Past employees and is left out of new pay runs. You can include them again later.</p>
        <Day label="Last day" value={on} onChange={setOn} today={today} error={op.errors.on} />
        <Pick label="Reason" none="Select a reason" options={END_REASONS.map((r) => [r, r] as const)} value={reason} onChange={setReason} error={op.errors.reason} />
        <Note tone="warn">
          This doesn&apos;t work out a final pay: unused leave, notice and redundancy aren&apos;t added for you.
          {file.entry.inRun && (
            <>
              {" "}
              They are still in the open pay run. <Link href={payrollHref}>Open the pay run</Link>
            </>
          )}
        </Note>
      </div>
    </Dialog>
  );
}

function SuperDialog({ member, run, say, onClose }: Pick<TabProps, "run" | "say"> & { member: SuperMembership | null; onClose: () => void }) {
  const op = useOp(run, say);
  const listed = SUPER_FUNDS.find((f) => f.name === member?.name);
  const [usi, setUsi] = useState(listed?.usi ?? (member ? OTHER : ""));
  const [name, setName] = useState(listed ? "" : (member?.name ?? ""));
  const [number, setNumber] = useState(member?.member ?? "");
  const save = () => op.send("super", { id: member?.id ?? "", usi: usi === OTHER ? "" : usi, name: usi === OTHER ? name : "", member: number }, onClose);
  return (
    <Dialog
      title={member ? "Edit superannuation membership" : "Add a superannuation membership"}
      onClose={onClose}
      busy={op.busy}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={op.busy} onClick={save}>
            {op.busy ? "Saving…" : member ? "Save" : "Add"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Pick label="Superannuation fund" none="Select fund" options={[...SUPER_FUNDS.map((f) => [f.usi, f.name] as const), [OTHER, "Another fund"] as const]} value={usi} onChange={setUsi} error={usi === OTHER ? undefined : op.errors.fund} />
        {usi === OTHER && <Text label="Fund name" value={name} onChange={setName} maxLength={80} error={op.errors.fund} />}
        <Text label="Member number" value={number} onChange={setNumber} maxLength={20} error={op.errors.member} hint="The member number given to them by the super fund, up to 20 characters" />
      </div>
    </Dialog>
  );
}
