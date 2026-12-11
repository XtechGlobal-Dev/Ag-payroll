"use client";

import { Fragment, useState } from "react";
import { dayMonthYear, fyStartOf, money, OPENING_KINDS, openingAdvice, openingTypes, SG_TYPE, SUPER_TYPES, type OpeningKind } from "@server/payroll";
import type { Tone } from "@/components/employees/PersonalFields";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { CardHead, Check, Day, Dialog, Empty, Figures, PartHead, Pick, Problem, SaveBar, SaveNote, Text, useForm, useOp, type TabProps } from "./kit";

type Line = { key: string; kind: OpeningKind; type: string; amount: string; contrib: string };
/** Each kind's icon (the same as the Pay template tab's), and what it says while there are none. */
const KIND: Record<OpeningKind, { icon: DuoName; tone: Tone; none: string }> = {
  earn: { icon: "note", tone: "amber", none: "No earnings added. Add what the previous system paid this financial year." },
  leave: { icon: "sun", tone: "sky", none: "No paid leave added." },
  ded: { icon: "minus", tone: "pink", none: "No deductions added." },
  reimb: { icon: "receipt", tone: "violet", none: "No reimbursements added." },
  super: { icon: "coins", tone: "green", none: "No super added." },
};
const dollars = (s: string): number => Number(s.replace(/[$,\s]/g, "")) || 0;

/**
 * Opening balances (as Xero's): what they were paid this tax year before Payroll, from a start date. Their
 * earnings and paid leave count towards Earnings YTD. It waits for their start date (Employment), as Xero's does.
 * Its look is the user's design image of 2026-12-11: the start date beside four figures, then a part per kind with
 * what it comes to at its end.
 */
export function OpeningTab({ file, run, canEdit, today, say, onDirty, history, openEmployment }: TabProps & { openEmployment: () => void }) {
  const { opening, supers, employment, items, leave } = file.tabs;
  const first = file.entry.first || file.entry.name;
  const form = useForm(
    { date: opening?.date ?? "", tax: opening?.tax ? String(opening.tax) : "", lines: (opening?.lines ?? []).map((l, i): Line => ({ key: `s${i}`, kind: l.kind, type: l.type, amount: String(l.amount), contrib: l.contrib ?? SG_TYPE })) },
    onDirty,
  );
  const v = form.value;
  const op = useOp(run, say);
  const [n, setN] = useState(0);
  const [tool, setTool] = useState(false);
  const sum = (kind: OpeningKind) => v.lines.reduce((t, l) => (l.kind === kind ? t + dollars(l.amount) : t), 0);
  const set = (key: string, part: Partial<Line>) => form.set({ lines: v.lines.map((l) => (l.key === key ? { ...l, ...part } : l)) });

  if (!employment.started && !opening)
    return (
      <>
        <div className="edt-card">
          <CardHead title="Opening balances" icon="note" tone="green" />
          <Empty icon={<Duo name="case" size={26} line />} title="Employment information is required before setting up opening balances" text={`Add ${first}'s start date first.`}>
            <button type="button" className="bbtn primary" onClick={openEmployment}>
              Go to Employment
            </button>
          </Empty>
        </div>
        {history}
      </>
    );

  return (
    <>
      <div className="edt-card" ref={op.root} aria-busy={op.busy}>
        <CardHead title="Opening balances" icon="note" tone="green" dirty={canEdit ? form.dirty : undefined} />
        <Problem error={op.error} />
        <div className="et-intro">
          <div className="et-ob-lead">
            <p>Add opening balances if you&apos;re switching payroll software during the tax year. The decision tool can help you check if it&apos;s required for this employee.</p>
            <button type="button" className="bbtn" onClick={() => setTool(true)}>
              <Duo name="wand" size={16} line />
              Opening balances decision tool
            </button>
          </div>
          <div className="et-ob-top">
            <fieldset className="et-part" disabled={!canEdit}>
              <legend className="sr">Start date</legend>
              <Day label={`${first}'s opening balances start date`} value={v.date} onChange={(date) => form.set({ date })} today={today} disabled={!canEdit} error={op.errors.date} hint="The last payment date in the previous payroll system" />
            </fieldset>
            <Figures items={[["Earnings", money(sum("earn"))], ["Tax", money(dollars(v.tax))], ["Paid leave", money(sum("leave"))], ["Super", money(sum("super"))]]} />
          </div>
        </div>
        <fieldset className="et-lines" disabled={!canEdit}>
          <legend className="sr">Opening balances</legend>
          {OPENING_KINDS.map(([kind, title, label]) => {
            const { none, ...tile } = KIND[kind];
            const lines = v.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.kind === kind);
            const types = openingTypes(kind, supers.map((s) => s.name), items, leave.kinds);
            return (
              <Fragment key={kind}>
                <section>
                  <PartHead {...tile} title={title} total={money(sum(kind))} />
                  {lines.map(({ l, i }) => (
                    <div className="et-item" key={l.key}>
                      <Pick className="bare wide" label={label} none={`Find ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`} options={[...new Set([...types, l.type].filter(Boolean))].map((t) => [t, t] as const)} value={l.type} onChange={(type) => set(l.key, { type })} error={op.errors[`type_${i}`]} />
                      {kind === "super" && <Pick className="bare wide" label="Contribution type" options={SUPER_TYPES.map((t) => [t, t] as const)} value={l.contrib} onChange={(contrib) => set(l.key, { contrib })} />}
                      <Text className="bare" label={`Amount of ${l.type || title.toLowerCase()}`} unit="$" inputMode="decimal" value={l.amount} onChange={(amount) => set(l.key, { amount })} placeholder="0.00" error={op.errors[`amount_${i}`]} />
                      {canEdit && (
                        <button type="button" className="et-icon red" aria-label={`Remove ${l.type || `this ${label.toLowerCase()}`}`} onClick={() => (form.set({ lines: v.lines.filter((x) => x !== l) }), op.clear())}>
                          <Duo name="x" size={17} stroke={2} />
                        </button>
                      )}
                    </div>
                  ))}
                  {!lines.length && <p className="et-nothing">{none}</p>}
                  {canEdit && (
                    <button type="button" className="et-add" onClick={() => (form.set({ lines: [...v.lines, { key: `n${n}`, kind, type: "", amount: "", contrib: SG_TYPE }] }), setN(n + 1))}>
                      <Duo name="plus" size={16} stroke={2.2} />
                      {title}
                    </button>
                  )}
                </section>
                {kind === "ded" && (
                  <section>
                    <PartHead icon="percent" tone="blue" title="Tax" total={money(dollars(v.tax))} />
                    <div className="et-item">
                      <div className="et-item-t">
                        <b>Total tax</b>
                        <small>PAYG withheld this financial year</small>
                      </div>
                      <Text className="bare" label="Total tax" unit="$" inputMode="decimal" value={v.tax} onChange={(tax) => form.set({ tax })} placeholder="0.00" error={op.errors.tax} />
                      {canEdit && <span className="et-icon-gap" />}
                    </div>
                  </section>
                )}
              </Fragment>
            );
          })}
        </fieldset>
      </div>

      {history}

      {canEdit && (
        <SaveBar
          busy={op.busy}
          dirty={form.dirty}
          onCancel={() => (form.reset(), op.clear())}
          onSave={() => op.send("opening", v, form.saved)}
          left={<SaveNote errors={op.errors} dirty={form.dirty} rest={opening ? `Paid up to ${dayMonthYear(opening.date)} in the previous payroll system` : "No opening balances"} />}
        />
      )}
      {tool && <ToolDialog first={first} today={today} onClose={() => setTool(false)} />}
    </>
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
