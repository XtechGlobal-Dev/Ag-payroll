"use client";

import Link from "next/link";
import { useState } from "react";
import { ageOn, dayMonthYear, END_REASONS, formatAbnDigits, NO_FINAL, initials, money, PAYEE_INCOME, PAYS_PER_YEAR, SUPER_FUNDS, suggestFinal, templatePay, type PayFrequency, type SuperMembership } from "@server/payroll";
import { Duo } from "@/components/ui/duo-icons";
import { Ask, CardHead, Cards, Check, Day, Dialog, Locked, Note, Out, Pick, Problem, SaveBar, Section, Text, useForm, useOp, type TabProps } from "./kit";

const ATO_WHO = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/employee-or-independent-contractor";
const ATO_INCOME = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/single-touch-payroll/reporting-the-amounts-you-have-paid/income-types";
const BASES = [["ft", "Full-time"], ["pt", "Part-time"], ["cas", "Casual"]] as const;
const OTHER = "other";
const PERIOD: Record<PayFrequency, string> = { weekly: "week", fortnightly: "fortnight", monthly: "month" };

/**
 * Employment (as Xero's): employee or contractor, the income type and basis, when they started and how they are
 * grouped, who approves their leave and timesheets, their super funds, and End employment. The pay rate is on
 * the Pay template tab. The pay frequency is one of the business's (Payroll settings, 2026-12-11).
 */
export function EmploymentTab({ file, run, canEdit, today, say, onDirty, history, me, payrollHref, settingsHref, openTemplate }: TabProps & { settingsHref: string; /** The signed-in person, who can approve. */ me: string; payrollHref: string; openTemplate: () => void }) {
  const { employment, supers, groups, approvers, ended, final, finalPaid, pay, calendars, holidayGroups, funds, schedule: { freq } } = file.tabs;
  const e = file.entry;
  const form = useForm({ ...employment, hpw: employment.hpw ? String(employment.hpw) : "", cal: file.tabs.cal }, onDirty);
  const v = form.value;
  const op = useOp(run, say);
  const quick = useOp(run, say);
  const [ending, setEnding] = useState<"" | "end" | "final">("");
  const [editing, setEditing] = useState<SuperMembership | "new" | null>(null);
  const [removing, setRemoving] = useState<SuperMembership | null>(null);
  const contractor = v.payee === "contractor";
  const first = e.first || e.name;
  /** "Here 7 years", once they have been here a year. */
  const years = ageOn(v.started, today) ?? 0;
  /** What their rate comes to in one pay; a casual has no set hours to work it out from. */
  const eachPay = pay.basis === "salary" ? e.rate / PAYS_PER_YEAR[freq] : employment.basis === "cas" ? 0 : (e.rate * (employment.hpw || 0) * 52) / PAYS_PER_YEAR[freq];
  // someone already chosen stays in the list, even when they can't approve any more
  const people = (list: readonly string[], chosen: string) => [...new Set([me, ...list, chosen].filter(Boolean))].map((n) => [n, n] as const);

  return (
    <>
      <div className="edt-card" ref={op.root} aria-busy={op.busy}>
        <CardHead title="Employment information" dirty={canEdit ? form.dirty : undefined} />
        <Problem error={op.error ?? quick.error} />
        {!e.active && (
          <div className="et-banner">
            <Note tone="warn">
              <b>{ended ? `Employment ended on ${dayMonthYear(ended.on)}` : "Left out of pay runs"}</b>
              {ended ? ` (${ended.reason}). ` : ". "}
              {canEdit && (
                <button type="button" className="inv-link" disabled={quick.busy} onClick={() => quick.send("rejoin", {})}>
                  Include in pay runs again
                </button>
              )}
              {ended && employment.payee !== "contractor" && !NO_FINAL.includes(ended.reason) && (
                <span className="et-final">
                  {!final ? "No final pay. " : finalPaid ? "Their final pay has been paid. " : `Final pay of ${money(finalSum(file, final))} before tax, in their next pay run. `}
                  {canEdit && (
                    <>
                      <button type="button" className="inv-link" disabled={quick.busy} onClick={() => setEnding("final")}>
                        {!final ? "Add a final pay" : finalPaid ? "Add another" : "Change"}
                      </button>
                      {final && !finalPaid && (
                        <button type="button" className="inv-link" disabled={quick.busy} onClick={() => quick.send("final-remove", {})}>
                          Remove
                        </button>
                      )}
                    </>
                  )}
                </span>
              )}
            </Note>
          </div>
        )}

        <Section
          icon="case"
          tone="blue"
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
              ["employee", "Employee", "Works in your business and is part of your business", "case"],
              ["contractor", "Contractor", "Runs their own business", "shop"],
            ]}
          />
        </Section>

        <Section
          icon="card"
          tone="violet"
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
          {!contractor && v.basis !== "cas" && <Text label="Ordinary hours a week" unit="hours" value={v.hpw} onChange={(hpw) => form.set({ hpw })} inputMode="decimal" error={op.errors.hpw} hint={v.basis === "pt" ? "Their agreed hours, under 38" : "Up to 38"} />}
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
          {contractor && (
            <Note>
              Pay runs pay {first} at their pay rate. {v.income === "NON" ? "No tax is withheld" : "Tax is withheld as for an employee"}, and super is paid only when their pay template has a line for it.
            </Note>
          )}
          {v.income === "WHM" && <Note>Pay runs use the working holiday maker tax rates (15% of the first $45,000 a year), for a business that is registered with the ATO to employ them.</Note>}
        </Section>

        <Section icon="cal" tone="green" title="Employment details" disabled={!canEdit}>
          <Day label="Start date" value={v.started} onChange={(started) => form.set({ started })} today={today} error={op.errors.started} hint={`The day they started paid work${years > 0 ? `. Here ${years} ${years === 1 ? "year" : "years"}.` : ""}`} />
          <Text label="Classification" optional tip="Employees under an award scheme are covered by a modern award classification" value={v.cls} onChange={(cls) => form.set({ cls })} placeholder="Enter award classification" maxLength={80} />
          {calendars.length > 1 ? (
            <Pick label="Pay frequency" options={calendars.map((c) => [c.id, c.name] as const)} value={v.cal} onChange={(cal) => form.set({ cal })} error={op.errors.cal} />
          ) : (
            <Locked
              label="Pay frequency"
              value={calendars[0]?.name ?? ""}
              hint={
                canEdit ? (
                  <>
                    Add another under{" "}
                    <Link className="inv-link" href={settingsHref}>
                      Payroll settings
                    </Link>
                  </>
                ) : undefined
              }
            />
          )}
          <GroupField groups={groups} value={v.group} onChange={(group) => form.set({ group })} />
          <Pick
            label="Holiday group"
            optional
            tip="Whose public holidays they get"
            none={contractor ? "Not applicable for this income type" : "None"}
            options={holidayGroups}
            value={contractor ? "" : v.holiday}
            onChange={(holiday) => form.set({ holiday, ...(holiday ? {} : { holidays: false }) })}
            disabled={contractor}
            error={op.errors.holiday}
          />
          <div className="et-under">
            <Check box label="Include holidays in payslips" tip="Public holidays in a pay period go on their pay by themselves, in place of ordinary hours" checked={v.holidays && !contractor} disabled={contractor || !v.holiday} onChange={(holidays) => form.set({ holidays })} />
          </div>
        </Section>

        <Section icon="note" tone="amber" title="Ordinary earnings rate">
          <Locked label="Ordinary earnings rate" value="Ordinary hours" />
          <div className="et-rate">
            {e.rate > 0 ? (
              <span className="et-rate-text">
                <b>
                  <span className="num">{money(e.rate)}</span> <em>{pay.basis === "salary" ? "a year" : "an hour"}</em>
                </b>
                {eachPay > 0 && (
                  <small>
                    About {money(eachPay)} each {PERIOD[freq]}
                  </small>
                )}
              </span>
            ) : (
              <span className="et-rate-text">
                <b>No pay rate yet</b>
              </span>
            )}
            <button type="button" className="inv-link" onClick={openTemplate}>
              {canEdit ? "Set it on the Pay template tab" : "See the Pay template tab"}
            </button>
          </div>
        </Section>

        <Section icon="shield" tone="sky" title="Permissions" lead="What they can do for other employees in the staff portal. Invite them to it on their Details tab." disabled={!canEdit}>
          <Check box label="Can approve leave" line="Approve or decline leave requests" checked={v.approveLeave} onChange={(approveLeave) => form.set({ approveLeave })} />
          <Check box label="Can approve timesheets" line="Approve hours before a pay run" checked={v.approveTimes} onChange={(approveTimes) => form.set({ approveTimes })} />
        </Section>

        <Section icon="users" tone="pink" title="Default approvers" lead={`${first}'s leave and timesheets go to them in the staff portal. With no approver chosen, anyone who can approve sees them.`} disabled={!canEdit}>
          <Pick label="Default timesheet approver" optional none="Select approver" options={people(approvers.times, v.timesBy)} value={v.timesBy} onChange={(timesBy) => form.set({ timesBy })} />
          <Pick label="Default leave approver" optional none="Select approver" options={people(approvers.leave, v.leaveBy)} value={v.leaveBy} onChange={(leaveBy) => form.set({ leaveBy })} />
        </Section>

        <Section icon="coins" tone="green" title="Superannuation memberships" plain>
          {supers.length > 0 && (
            <ul className="et-rows et-funds">
              {supers.map((m, i) => (
                <li key={m.id}>
                  <span className="et-fund-av" aria-hidden="true">
                    {initials(m.name)}
                  </span>
                  <span className="et-row-text">
                    <b>
                      {m.name}
                      {/* the first one is the fund their pay run super goes to */}
                      {i === 0 && <span className="emp-pill ok et-tag">Default fund</span>}
                    </b>
                    <small>
                      <span>{m.member ? <>Member number <b className="num">{m.member}</b></> : "No member number"}</span>
                      {m.usi && (
                        <span>
                          USI <b className="num">{m.usi}</b>
                        </span>
                      )}
                      {m.abn && (
                        <span>
                          ABN <b className="num">{formatAbnDigits(m.abn)}</b>
                        </span>
                      )}
                    </small>
                  </span>
                  {canEdit && (
                    <>
                      <button type="button" className="et-icon" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}>
                        <Duo name="pencil" size={17} line />
                      </button>
                      <button type="button" className="et-icon red" aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m)}>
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
      </div>

      {history}

      {canEdit && (
        <SaveBar
          busy={op.busy}
          dirty={form.dirty}
          onCancel={() => (form.reset(), op.clear())}
          onSave={() => op.send("employment", v, form.saved)}
          left={
            e.active ? (
              <button type="button" className="bbtn danger" disabled={op.busy} onClick={() => setEnding("end")}>
                End employment
              </button>
            ) : undefined
          }
        />
      )}

      {ending && <EndDialog file={file} run={run} say={say} today={today} payrollHref={payrollHref} again={ending === "final"} onClose={() => setEnding("")} />}
      {editing && <SuperDialog funds={funds} member={editing === "new" ? null : editing} run={run} say={say} onClose={() => setEditing(null)} />}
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
    </>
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

type Final = NonNullable<TabProps["file"]["tabs"]["final"]>;
/** What a final pay comes to before tax. */
function finalSum(file: TabProps["file"], f: Pick<Final, "al" | "load" | "lsl" | "notice" | "red">): number {
  const { pay, schedule } = file.tabs;
  const { rate } = templatePay(pay, schedule.freq);
  const of = (h: number) => Math.round(h * rate * 100) / 100;
  return of(f.al) + (f.load ? Math.round(of(f.al) * file.tabs.loadPct) / 100 : 0) + of(f.lsl) + of(f.notice) + of(f.red);
}

/**
 * End employment, with what they are paid for leaving (2026-12-11, from Xero's final pay): suggested from their leave
 * balances and length of service, and all of it can be changed. `again`: someone who has already left.
 */
function EndDialog({ file, run, say, today, payrollHref, again, onClose }: Pick<TabProps, "file" | "run" | "say" | "today"> & { payrollHref: string; again: boolean; onClose: () => void }) {
  const op = useOp(run, say);
  const t = file.tabs;
  const saved = again && !t.finalPaid ? t.final : null;
  const casual = t.employment.basis === "cas";
  const week = casual ? 0 : t.pay.hpw || (t.pay.type === "ft" ? 38 : 0);
  const [on, setOn] = useState(again && t.ended ? t.ended.on : today);
  const [reason, setReason] = useState(again && t.ended ? t.ended.reason : "");
  const weeks = (h: number) => (week ? String(Math.round((h / week) * 100) / 100) : "");
  const [typed, setTyped] = useState<Partial<Record<"al" | "lsl" | "notice" | "red", string>>>(saved ? { al: String(saved.al), lsl: String(saved.lsl), notice: weeks(saved.notice), red: weeks(saved.red) } : {});
  const [load, setLoad] = useState(saved ? saved.load : t.tax.loadOn);
  const [genuine, setGenuine] = useState<boolean | null>(saved ? saved.genuine : null);
  const name = file.entry.name;
  const none = t.employment.payee === "contractor" || NO_FINAL.includes(reason);
  // a page open on a half-typed date suggests nothing yet
  const hint = suggestFinal({ e: t.pay, on: on || today, reason, started: t.employment.started, dob: t.dob, types: t.leave.types, requests: t.leave.requests, slips: t.slips });
  const at = (k: keyof typeof hint) => typed[k] ?? (hint[k] ? String(hint[k]) : "");
  const n = (k: keyof typeof hint) => Number(at(k)) || 0;
  const redundant = reason === "Redundancy";
  const total = none || !reason ? 0 : finalSum(file, { al: n("al"), load: load && t.tax.loadOn && !casual, lsl: n("lsl"), notice: n("notice") * week, red: redundant ? n("red") * week : 0 });
  const set = (k: keyof typeof hint) => (v: string) => setTyped({ ...typed, [k]: v });
  const invalidity = reason === "Ill health";
  const isGenuine = genuine ?? redundant;
  const send = () =>
    op.send(again ? "final" : "end", { on, reason, ...(none ? {} : { al: at("al"), lsl: at("lsl"), notice: at("notice"), red: redundant ? at("red") : "", load: load && !casual, genuine: (redundant || invalidity) && isGenuine }) }, onClose);
  return (
    <Dialog
      title={again ? "Final pay" : "End employment"}
      onClose={onClose}
      busy={op.busy}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={`bbtn ${again ? "primary" : "danger solid"}`} disabled={op.busy} onClick={send}>
            {again ? (op.busy ? "Saving…" : "Save") : op.busy ? "Ending…" : "End employment"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        {!again && (
          <>
            <p className="et-lead">{name} moves to Past employees and is left out of new pay runs. You can include them again later.</p>
            <Day label="Last day" value={on} onChange={setOn} today={today} error={op.errors.on} />
            <Pick label="Reason" none="Select a reason" options={END_REASONS.map((r) => [r, r] as const)} value={reason} onChange={setReason} error={op.errors.reason} />
          </>
        )}
        {reason && none && <Note tone="warn">{t.employment.payee === "contractor" ? "A contractor has no final pay to work out." : "The final pay of someone who has died is taxed differently, and isn't worked out here."}</Note>}
        {reason && !none && (
          <>
            {!again && <h3 className="et-final-h">Final pay</h3>}
            <p className="et-lead">Paid on top of their ordinary pay, in their next pay run. Check what is suggested and change what isn&apos;t right.</p>
            <Text label="Unused annual leave" unit="hours" inputMode="decimal" value={at("al")} onChange={set("al")} error={op.errors.al} hint={casual ? "Casuals don't build up annual leave" : "Their balance on their last day"} />
            {t.tax.loadOn && !casual && n("al") > 0 && <Check box label="Pay leave loading on it" line="They get what they would have been paid on leave" checked={load} onChange={setLoad} />}
            <Text label="Unused long service leave" unit="hours" inputMode="decimal" value={at("lsl")} onChange={set("lsl")} error={op.errors.lsl} hint="Suggested only when their Leave tab says it is paid out. The rules differ between states." />
            {!casual && <Text label="Notice paid out" unit="weeks" inputMode="decimal" value={at("notice")} onChange={set("notice")} error={op.errors.notice} hint="Notice they won't work. The suggestion is the legal minimum; their award or contract may say more." />}
            {redundant && !casual && <Text label="Redundancy pay" unit="weeks" inputMode="decimal" value={at("red")} onChange={set("red")} error={op.errors.red} hint="The legal minimum for their length of service. A business with fewer than 15 employees usually doesn't have to pay it." />}
            {(redundant || invalidity) && (
              <Check box label={redundant ? "It is a genuine redundancy" : "They can't work again because of it"} line={redundant ? "Their job is gone and nobody is taking it over. Part of it is tax free." : "Their unused leave is taxed at 32%"} checked={isGenuine} onChange={setGenuine} />
            )}
            <div className="et-final-sum">
              <span>Final pay before tax</span>
              <b className="num">{money(total)}</b>
            </div>
          </>
        )}
        {file.entry.inRun && (
          <Note tone="warn">
            They are in the open pay run. Pay only the hours up to their last day. <Link href={payrollHref}>Open the pay run</Link>
          </Note>
        )}
      </div>
    </Dialog>
  );
}

function SuperDialog({ member, funds, run, say, onClose }: Pick<TabProps, "run" | "say"> & { funds: readonly { id: string; name: string }[]; member: SuperMembership | null; onClose: () => void }) {
  const op = useOp(run, say);
  // the business's own funds (Payroll settings), then the ones Payroll knows
  const own = funds.find((f) => f.name === member?.name);
  const more = SUPER_FUNDS.filter((f) => !funds.some((x) => x.name === f.name));
  const listed = own ?? more.find((f) => f.name === member?.name);
  const [usi, setUsi] = useState(own?.id ?? more.find((f) => f.name === member?.name)?.usi ?? (member ? OTHER : ""));
  const [name, setName] = useState(listed ? "" : (member?.name ?? ""));
  const [number, setNumber] = useState(member?.member ?? "");
  const save = () => op.send("super", { id: member?.id ?? "", fund: usi, usi: usi === OTHER ? "" : usi, name: usi === OTHER ? name : "", member: number }, onClose);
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
        <Pick label="Superannuation fund" none="Select fund" options={[...funds.map((f) => [f.id, f.name] as const), ...more.map((f) => [f.usi, f.name] as const), [OTHER, "Another fund"] as const]} value={usi} onChange={setUsi} error={usi === OTHER ? undefined : op.errors.fund} />
        {usi === OTHER && <Text label="Fund name" value={name} onChange={setName} maxLength={80} error={op.errors.fund} />}
        <Text label="Member number" value={number} onChange={setNumber} maxLength={20} error={op.errors.member} hint="The member number given to them by the super fund, up to 20 characters" />
      </div>
    </Dialog>
  );
}
