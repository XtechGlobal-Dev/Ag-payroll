"use client";

import { useState } from "react";
import { money, TEMPLATE_CALCS, templateTypes, type TemplateKind, type TemplateLine } from "@server/payroll";
import { Duo } from "@/components/ui/duo-icons";
import { Dialog, Note, Pick, Problem, SaveBar, Text, useForm, useOp, type TabProps } from "./kit";

type Line = Omit<TemplateLine, "value" | "units"> & { value: string; units: string };
const lineOf = (l: TemplateLine): Line => ({ ...l, value: l.value ? String(l.value) : "", units: l.units ? String(l.units) : "" });

const WORDS: Record<TemplateKind, { head: string; add: string; title: string; type: string }> = {
  earn: { head: "Earnings rate", add: "Add earnings line", title: "Add an earnings line", type: "Earnings rate" },
  ded: { head: "Deductions", add: "Add deduction line", title: "Add a deduction line", type: "Deduction type" },
  super: { head: "Superannuation fund", add: "Add superannuation line", title: "Add a superannuation line", type: "Contribution type" },
  reimb: { head: "Reimbursements", add: "Add reimbursement line", title: "Add a reimbursement line", type: "Reimbursement type" },
};
const isPct = (calc: string) => calc === "pre" || calc === "post" || calc === "pct";

/**
 * Pay template (as Xero's): what goes on every payslip. Ordinary hours is their real pay rate, the one pay runs
 * use: hours a week with an annual salary, or an hourly rate. The other lines are kept on file only, because the
 * pay run has no deductions, extra super or reimbursements yet; the note says so while there are any.
 */
export function TemplateTab({ file, run, canEdit, say, onDirty }: TabProps) {
  const { pay, template, supers, superPct } = file.tabs;
  const casual = pay.type === "cas";
  const form = useForm(
    { basis: casual ? "hourly" : (pay.basis as string), salary: pay.salary ? String(pay.salary) : "", hourly: pay.hourly ? String(pay.hourly) : "", hpw: pay.hpw ? String(pay.hpw) : "", lines: template.map(lineOf) },
    onDirty,
  );
  const v = form.value;
  const op = useOp(run, say);
  const [adding, setAdding] = useState<TemplateKind | null>(null);
  const salaried = v.basis === "salary";
  const set = (id: string, part: Partial<Line>) => form.set({ lines: v.lines.map((l) => (l.id === id ? { ...l, ...part } : l)) });

  const block = (kind: TemplateKind) => {
    const lines = v.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.kind === kind);
    if (!lines.length) return null;
    return lines.map(({ l, i }) => (
      <div className="et-pt-row" key={l.id}>
        <div className="et-pt-name">
          <b>{l.type}</b>
          <small>{l.desc || (kind === "ded" || kind === "super" ? TEMPLATE_CALCS[kind].find(([k]) => k === l.calc)?.[1] : "")}</small>
        </div>
        {kind === "earn" && <Text label="Hours each pay" inputMode="decimal" value={l.units} onChange={(units) => set(l.id, { units })} error={op.errors[`units_${i}`]} />}
        {l.calc === "award" ? (
          <div className="inv-field">
            <div className="edt-lab">
              <label>Rate</label>
            </div>
            <span className="et-balance">Award rate</span>
          </div>
        ) : (
          <Text label={kind === "earn" ? "Rate" : isPct(l.calc) ? "Percentage" : "Amount"} unit={isPct(l.calc) ? "%" : "$"} inputMode="decimal" value={l.value} onChange={(value) => set(l.id, { value })} error={op.errors[`value_${i}`]} />
        )}
        {canEdit && (
          <button type="button" className="et-icon" aria-label={`Remove ${l.type}`} onClick={() => (form.set({ lines: v.lines.filter((x) => x !== l) }), op.clear())}>
            <Duo name="x" size={17} stroke={2} />
          </button>
        )}
      </div>
    ));
  };
  const addButton = (kind: TemplateKind) =>
    canEdit && (
      <button type="button" className="et-add" onClick={() => setAdding(kind)}>
        <Duo name="plus" size={16} stroke={2.2} />
        {WORDS[kind].add}
      </button>
    );

  return (
    <div className="edt-card" ref={op.root} aria-busy={op.busy}>
      <h3 className="edt-card-h">Pay template</h3>
      <Problem error={op.error} />
      {v.lines.length > 0 && (
        <div className="et-banner">
          <Note tone="warn">
            <b>Only ordinary hours goes into pay runs.</b> The other lines here are kept on file: pay runs don&apos;t add them yet, so enter them yourself when you pay {file.entry.first || file.entry.name}.
          </Note>
        </div>
      )}
      <fieldset className="et-pt" disabled={!canEdit}>
        <legend className="sr">Pay template</legend>
        <section>
          <h4>{WORDS.earn.head}</h4>
          <div className="et-pt-row">
            <div className="et-pt-name">
              <b>Ordinary hours</b>
              <small>Their pay rate in pay runs</small>
            </div>
            {!casual && <Pick label="Paid by" options={[["salary", "Annual salary"], ["hourly", "Hourly rate"]]} value={v.basis} onChange={(basis) => form.set({ basis })} />}
            {!casual && <Text label="Hours per week" inputMode="decimal" value={v.hpw} onChange={(hpw) => form.set({ hpw })} error={op.errors.hpw} />}
            {salaried ? (
              <Text label="Annual salary" unit="$" inputMode="decimal" value={v.salary} onChange={(salary) => form.set({ salary })} error={op.errors.salary} />
            ) : (
              <Text label="Hourly rate" unit="$" inputMode="decimal" value={v.hourly} onChange={(hourly) => form.set({ hourly })} error={op.errors.hourly} />
            )}
            {canEdit && <span className="et-icon-gap" />}
          </div>
          {block("earn")}
          {addButton("earn")}
        </section>
        <section>
          <h4>{WORDS.ded.head}</h4>
          {block("ded")}
          {addButton("ded")}
        </section>
        <section>
          <h4>{WORDS.super.head}</h4>
          <div className="et-pt-row">
            <div className="et-pt-name">
              <b>{supers[0]?.name ?? "Fund details pending"}</b>
              <small>Superannuation guarantee (SGC)</small>
            </div>
            <div className="inv-field">
              <div className="edt-lab">
                <label>Percentage</label>
              </div>
              <span className="et-balance">Statutory rate ({superPct}%)</span>
            </div>
            {canEdit && <span className="et-icon-gap" />}
          </div>
          {block("super")}
          {addButton("super")}
        </section>
        <section>
          <h4>{WORDS.reimb.head}</h4>
          {block("reimb")}
          {addButton("reimb")}
        </section>
      </fieldset>
      {canEdit && <SaveBar busy={op.busy} dirty={form.dirty} onCancel={() => (form.reset(), op.clear())} onSave={() => op.send("template", v, form.saved)} />}
      {adding && <LineDialog kind={adding} onClose={() => setAdding(null)} onAdd={(l) => (form.set({ lines: [...v.lines, l] }), setAdding(null))} />}
    </div>
  );
}

/** "Add a … line": it joins the template, which is saved with the rest. */
function LineDialog({ kind, onClose, onAdd }: { kind: TemplateKind; onClose: () => void; onAdd: (l: Line) => void }) {
  const calcs = TEMPLATE_CALCS[kind];
  const [type, setType] = useState("");
  const [calc, setCalc] = useState(calcs[0][0]);
  const [value, setValue] = useState("");
  const [units, setUnits] = useState("");
  const [desc, setDesc] = useState("");
  const [tried, setTried] = useState(false);
  const words = WORDS[kind];
  const amount = (s: string) => Number(s.replace(/[$,%\s]/g, ""));
  const badValue = calc !== "award" && !(amount(value) > 0 && (!isPct(calc) || amount(value) <= 100));
  const badUnits = kind === "earn" && !(amount(units) > 0);
  const add = () => {
    setTried(true);
    if (!type || badValue || badUnits) return;
    onAdd({ id: `n${Date.now().toString(36)}`, kind, type, calc, value, units, desc });
  };
  return (
    <Dialog
      title={words.title}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" onClick={add}>
            OK
          </button>
        </>
      }
    >
      <div className="et-form">
        <Pick label={words.type} none="Please select" options={templateTypes(kind).map((t) => [t, t] as const)} value={type} onChange={setType} error={tried && !type ? ["Choose from the list."] : undefined} />
        {calcs.length > 1 && (
          <fieldset className="inv-set et-radios">
            <legend>Calculation type</legend>
            {calcs.map(([k, label]) => (
              <label key={k}>
                <input type="radio" name="calc" checked={calc === k} onChange={() => setCalc(k)} />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        {kind === "earn" && <Text label="Hours each pay" inputMode="decimal" value={units} onChange={setUnits} error={tried && badUnits ? ["Enter the hours."] : undefined} />}
        {calc !== "award" && (
          <Text
            label={kind === "earn" ? "Hourly rate" : isPct(calc) ? "Percentage" : "Amount each pay"}
            unit={isPct(calc) ? "%" : "$"}
            inputMode="decimal"
            value={value}
            onChange={setValue}
            error={tried && badValue ? [isPct(calc) ? "Enter a percentage, up to 100." : "Enter an amount."] : undefined}
            hint={value && amount(value) > 0 && !isPct(calc) ? money(amount(value)) : undefined}
          />
        )}
        {kind === "reimb" && <Text label="Description" optional value={desc} onChange={setDesc} maxLength={80} />}
      </div>
    </Dialog>
  );
}
