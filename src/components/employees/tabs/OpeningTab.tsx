"use client";

import { Fragment, useState } from "react";
import { fyStartOf, money, OPENING_KINDS, openingAdvice, openingTypes, type OpeningKind } from "@server/payroll";
import { Duo } from "@/components/ui/duo-icons";
import { Check, Day, Dialog, Empty, Pick, Problem, SaveBar, Text, useForm, useOp, type TabProps } from "./kit";

type Line = { key: string; kind: OpeningKind; type: string; amount: string };
const dollars = (s: string): number => Number(s.replace(/[$,\s]/g, "")) || 0;

/**
 * Opening balances (as Xero's): what they were paid this tax year before Payroll, from a start date. Their
 * earnings and paid leave count towards Earnings YTD. It waits for their start date (Employment), as Xero's does.
 */
export function OpeningTab({ file, run, canEdit, today, say, onDirty, openEmployment }: TabProps & { openEmployment: () => void }) {
  const { opening, supers, employment } = file.tabs;
  const first = file.entry.first || file.entry.name;
  const form = useForm(
    { date: opening?.date ?? "", tax: opening?.tax ? String(opening.tax) : "", lines: (opening?.lines ?? []).map((l, i): Line => ({ key: `s${i}`, kind: l.kind, type: l.type, amount: String(l.amount) })) },
    onDirty,
  );
  const v = form.value;
  const op = useOp(run, say);
  const [n, setN] = useState(0);
  const [tool, setTool] = useState(false);
  const set = (key: string, part: Partial<Line>) => form.set({ lines: v.lines.map((l) => (l.key === key ? { ...l, ...part } : l)) });

  if (!employment.started && !opening)
    return (
      <div className="edt-card">
        <h3 className="edt-card-h">Opening balances</h3>
        <Empty icon={<Duo name="case" size={26} line />} title="Employment information is required before setting up opening balances" text={`Add ${first}'s start date first.`}>
          <button type="button" className="bbtn primary" onClick={openEmployment}>
            Go to Employment
          </button>
        </Empty>
      </div>
    );

  return (
    <div className="edt-card" ref={op.root} aria-busy={op.busy}>
      <h3 className="edt-card-h">Opening balances</h3>
      <Problem error={op.error} />
      <div className="et-band">
        <p>
          Add opening balances if you&apos;re switching payroll software during the tax year. The <b>decision tool</b> can help you check if it&apos;s required for this employee.
        </p>
        <button type="button" className="bbtn" onClick={() => setTool(true)}>
          <Duo name="sliders" size={16} line />
          Opening balances decision tool
        </button>
      </div>
      <fieldset className="et-ob" disabled={!canEdit}>
        <legend className="sr">Opening balances</legend>
        <div className="et-ob-date">
          <Day label={`${first}'s opening balances start date`} value={v.date} onChange={(date) => form.set({ date })} today={today} error={op.errors.date} hint="The last payment date in the previous payroll system" />
        </div>
        {OPENING_KINDS.map(([kind, title, label]) => {
          const lines = v.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.kind === kind);
          const types = openingTypes(kind, supers.map((s) => s.name));
          return (
            <Fragment key={kind}>
              <section>
                <h4>{title}</h4>
                {lines.map(({ l, i }) => (
                  <div className="et-ob-row" key={l.key}>
                    <Pick label={label} none={`Find a ${label.toLowerCase()}`} options={[...new Set([...types, l.type].filter(Boolean))].map((t) => [t, t] as const)} value={l.type} onChange={(type) => set(l.key, { type })} error={op.errors[`type_${i}`]} />
                    <Text label="Amount" unit="$" inputMode="decimal" value={l.amount} onChange={(amount) => set(l.key, { amount })} placeholder="0.00" error={op.errors[`amount_${i}`]} />
                    {canEdit && (
                      <button type="button" className="et-icon" aria-label={`Remove this ${label.toLowerCase()}`} onClick={() => (form.set({ lines: v.lines.filter((x) => x !== l) }), op.clear())}>
                        <Duo name="x" size={17} stroke={2} />
                      </button>
                    )}
                  </div>
                ))}
                {lines.length > 0 && (
                  <div className="et-ob-total">
                    <span>Total {title.toLowerCase()}</span>
                    <b className="num">{money(lines.reduce((s, { l }) => s + dollars(l.amount), 0))}</b>
                  </div>
                )}
                {canEdit && (
                  <button type="button" className="et-add" onClick={() => (form.set({ lines: [...v.lines, { key: `n${n}`, kind, type: "", amount: "" }] }), setN(n + 1))}>
                    <Duo name="plus" size={16} stroke={2.2} />
                    {title}
                  </button>
                )}
                {!canEdit && !lines.length && <span className="emp-none">None</span>}
              </section>
              {kind === "ded" && (
                <section>
                  <h4>Tax</h4>
                  <div className="et-ob-row">
                    <span className="et-ob-tax">Total tax</span>
                    <Text label="Amount" unit="$" inputMode="decimal" value={v.tax} onChange={(tax) => form.set({ tax })} placeholder="0.00" error={op.errors.tax} />
                    {canEdit && <span className="et-icon-gap" />}
                  </div>
                </section>
              )}
            </Fragment>
          );
        })}
      </fieldset>
      {canEdit && <SaveBar busy={op.busy} dirty={form.dirty} onCancel={() => (form.reset(), op.clear())} onSave={() => op.send("opening", v, form.saved)} />}
      {tool && <ToolDialog first={first} today={today} onClose={() => setTool(false)} />}
    </div>
  );
}

/** "Opening balances decision tool". It saves nothing. */
function ToolDialog({ first, today, onClose }: { first: string; today: string; onClose: () => void }) {
  const y = +fyStartOf(today).slice(0, 4);
  const years = [[y + 1, "Next tax year"], [y, "This tax year"], [y - 1, "Past tax year"]] as const;
  const [year, setYear] = useState("");
  const [paid, setPaid] = useState("");
  const [isNew, setIsNew] = useState(false);
  const advice = year && (isNew || paid) ? openingAdvice(`${year}-07-01`, paid, isNew, first) : null;
  return (
    <Dialog
      title="Opening balances decision tool"
      onClose={onClose}
      foot={
        <button type="button" className="bbtn primary" onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="et-form">
        <Pick label={`In which tax year do you start paying ${first} in Payroll?`} none="Please select a tax year" options={years.map(([n, l]) => [String(n), `${l} (${n}/${String(n + 1).slice(2)})`] as const)} value={year} onChange={setYear} />
        {year && (
          <>
            <Day label={`When was ${first}'s last payment date (in the previous payroll software)?`} value={isNew ? "" : paid} onChange={setPaid} today={today} disabled={isNew} />
            <Check label={`Not applicable, ${first} is a new employee`} checked={isNew} onChange={setIsNew} />
          </>
        )}
        {advice && (
          <div className="et-advice" role="status">
            <b>{advice.title}</b>
            <p>{advice.text}</p>
          </div>
        )}
        <p className="inv-hint">This tool doesn&apos;t save the result or the information entered.</p>
      </div>
    </Dialog>
  );
}
