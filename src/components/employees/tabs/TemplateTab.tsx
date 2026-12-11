"use client";

import { useState } from "react";
import { initials, money, SG_TYPE, TEMPLATE_CALCS, templatePay, templateSum, templateTypes, type PayBasis, type PayItem, type TemplateKind, type TemplateLine } from "@server/payroll";
import type { Tone } from "@/components/employees/PersonalFields";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { AccountField } from "@/components/ui/AccountField";
import { CardHead, Dialog, Figures, Note, PartHead, Pick, Problem, SaveBar, SaveNote, Text, useForm, useOp, type TabProps } from "./kit";

type Line = Omit<TemplateLine, "value" | "units"> & { value: string; units: string };
const lineOf = (l: TemplateLine): Line => ({ ...l, value: l.value ? String(l.value) : "", units: l.units ? String(l.units) : "" });

const WORDS: Record<TemplateKind, { head: string; icon: DuoName; tone: Tone; none: string; add: string; title: string; type: string }> = {
  earn: { head: "Earnings rate", icon: "note", tone: "amber", none: "", add: "Add earnings line", title: "Add an earnings line", type: "Earnings rate" },
  ded: { head: "Deductions", icon: "minus", tone: "pink", none: "No deductions yet.", add: "Add deduction line", title: "Add a deduction line", type: "Deduction type" },
  super: { head: "Superannuation fund", icon: "coins", tone: "green", none: "", add: "Add superannuation line", title: "Add a superannuation line", type: "Contribution type" },
  reimb: { head: "Reimbursements", icon: "receipt", tone: "violet", none: "No reimbursements yet.", add: "Add reimbursement line", title: "Add a reimbursement line", type: "Reimbursement type" },
};
/** "each fortnight". */
const EACH = { weekly: "week", fortnightly: "fortnight", monthly: "month" } as const;
/** What was typed, as a figure. */
const amount = (s: string): number => Number(s.replace(/[$,%\s]/g, "")) || 0;
/** "$180.00", with whatever can't be worked out here after it: "$180.00 + 5% after tax". */
const plus = (n: number, also: string): string => (also ? (n ? `${money(n)} + ${also}` : also) : money(n));
/** A pay item's own rate, in words. */
const itemRate = (x: PayItem): string => (x.how === "multiple" ? `${x.rate} × their rate` : money(x.rate));
const isPct = (calc: string) => calc === "pre" || calc === "post" || calc === "pct";

/**
 * Pay template (as Xero's): what goes on every payslip. Ordinary hours is their real pay rate, the one pay runs
 * use: hours a week with an annual salary, or an hourly rate. Pay runs add the other lines by themselves since
 * 2026-12-11 (user request); before that they were kept on file only. Its look is the user's design image of the
 * same day: four figures, then a part per kind with what it comes to at its end.
 */
export function TemplateTab({ companyId, file, run, canEdit, say, onDirty, history }: TabProps & { /** For the list of accounts. */ companyId: string }) {
  const { pay, template, supers, superPct, schedule, items, employment } = file.tabs;
  const contractor = employment.payee === "contractor";
  const casual = pay.type === "cas";
  const form = useForm(
    { basis: casual ? "hourly" : (pay.basis as string), salary: pay.salary ? String(pay.salary) : "", hourly: pay.hourly ? String(pay.hourly) : "", hpw: pay.hpw ? String(pay.hpw) : "", lines: template.map(lineOf) },
    onDirty,
  );
  const v = form.value;
  const op = useOp(run, say);
  /** The line being added, or the one being changed. */
  const [adding, setAdding] = useState<{ kind: TemplateKind; line?: Line } | null>(null);
  const salaried = v.basis === "salary";
  const set = (id: string, part: Partial<Line>) => form.set({ lines: v.lines.map((l) => (l.id === id ? { ...l, ...part } : l)) });


  const each = EACH[schedule.freq];
  const now = templatePay({ type: pay.type, basis: v.basis as PayBasis, salary: amount(v.salary), hourly: amount(v.hourly), hpw: amount(v.hpw) }, schedule.freq);
  const gross = now.amount;
  const kinds = v.lines.map((l) => ({ ...l, value: amount(l.value), units: amount(l.units) }));
  const of = (kind: TemplateKind) => templateSum(kinds, kind, gross, items);
  const [earn, ded, extra, reimb] = [of("earn"), of("ded"), of("super"), of("reimb")];
  const sg = contractor ? 0 : gross === null ? null : Math.round(gross * superPct) / 100;
  /** What the pay run works from, in words. */
  const perPay = !now.rate ? "No pay rate yet" : gross === null ? `${money(now.rate)} an hour${contractor ? "" : ", plus casual loading"}` : `${money(gross)} each ${each}`;

  /** A part's lines, or what it says when it has none, and its "Add" button. */
  const lines = (kind: TemplateKind) => {
    const mine = v.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.kind === kind);
    return (
      <>
        {mine.map(({ l, i }) => {
          const named = kind === "earn" ? "" : "bare";
          const item = l.item ? items.find((x) => x.id === l.item) : undefined;
          const small = [l.desc, kind === "ded" || kind === "super" ? TEMPLATE_CALCS[kind].find(([k]) => k === l.calc)?.[1] : "", l.account && `Account ${l.account}`, l.liability && `Liability ${l.liability}`].filter(Boolean).join(", ");
          return (
            <div className="et-item" key={l.id}>
              <div className="et-item-t">
                <b>{l.type}</b>
                <small>{small}</small>
              </div>
              {kind === "earn" && item?.how !== "fixed" && <Text className="narrow" label="Hours each pay" unit="h" inputMode="decimal" value={l.units} onChange={(units) => set(l.id, { units })} error={op.errors[`units_${i}`]} />}
              {l.calc === "award" || l.calc === "sg" ? (
                <div className="inv-field">
                  <div className="edt-lab">
                    <label>{item?.how === "fixed" ? "Amount" : "Rate"}</label>
                  </div>
                  <span className="et-balance">{l.calc === "sg" ? `${superPct}% of ordinary pay` : item ? itemRate(item) : "Award rate"}</span>
                </div>
              ) : (
                <Text className={named} label={kind === "earn" ? "Rate" : `${isPct(l.calc) ? "Percentage" : "Amount"} of ${l.type}`} unit={isPct(l.calc) ? "%" : "$"} inputMode="decimal" value={l.value} onChange={(value) => set(l.id, { value })} error={op.errors[`value_${i}`]} />
              )}
              {canEdit && (
                <button type="button" className="et-icon edit" aria-label={`Edit ${l.type}`} onClick={() => setAdding({ kind, line: l })}>
                  <Duo name="pencil" size={16} line />
                </button>
              )}
              {canEdit && (
                <button type="button" className="et-icon red" aria-label={`Remove ${l.type}`} onClick={() => (form.set({ lines: v.lines.filter((x) => x !== l) }), op.clear())}>
                  <Duo name="x" size={17} stroke={2} />
                </button>
              )}
            </div>
          );
        })}
        {!mine.length && WORDS[kind].none && <p className="et-nothing">{WORDS[kind].none}</p>}
        {canEdit && (
          <button type="button" className="et-add" onClick={() => setAdding({ kind })}>
            <Duo name="plus" size={16} stroke={2.2} />
            {WORDS[kind].add}
          </button>
        )}
      </>
    );
  };
  const part = (kind: TemplateKind, total: string) => <PartHead icon={WORDS[kind].icon} tone={WORDS[kind].tone} title={WORDS[kind].head} total={total} />;

  return (
    <>
      <div className="edt-card" ref={op.root} aria-busy={op.busy}>
        <CardHead title="Pay template" icon="receipt" dirty={canEdit ? form.dirty : undefined} />
        <Problem error={op.error} />
        <div className="et-intro">
          <Figures
            items={[
              [`Gross each ${each}`, gross === null ? "Varies" : money(gross), gross === null ? "From the hours they work" : "From ordinary hours"],
              ["Earnings lines", money(earn.amount), earn.also ? `Plus ${earn.also}` : "On top of ordinary hours"],
              ["Deductions", money(ded.amount), ded.also ? `Plus ${ded.also}` : "Each pay"],
              ["Super guarantee", sg === null ? `${superPct}%` : money(sg), contractor ? "None for a contractor" : sg === null ? "Of ordinary pay" : `${superPct}% of ordinary pay`],
            ]}
          />
        </div>
        <fieldset className="et-lines" disabled={!canEdit}>
          <legend className="sr">Pay template</legend>
          <section>
            {part("earn", gross === null ? plus(earn.amount, earn.also) : plus(gross + earn.amount, earn.also))}
            <div className="et-item tint">
              <div className="et-item-t">
                <b>Ordinary hours</b>
                <small>{salaried && now.rate ? `About ${money(now.rate)} an hour, ${perPay}` : perPay}</small>
              </div>
              {!casual && <Pick label="Paid by" options={[["salary", "Annual salary"], ["hourly", "Hourly rate"]]} value={v.basis} onChange={(basis) => form.set({ basis })} />}
              {!casual && <Text className="narrow" label="Hours per week" unit="h" inputMode="decimal" value={v.hpw} onChange={(hpw) => form.set({ hpw })} error={op.errors.hpw} />}
              {salaried ? (
                <Text label="Annual salary" unit="$" inputMode="decimal" value={v.salary} onChange={(salary) => form.set({ salary })} error={op.errors.salary} />
              ) : (
                <Text label="Hourly rate" unit="$" inputMode="decimal" value={v.hourly} onChange={(hourly) => form.set({ hourly })} error={op.errors.hourly} />
              )}
            </div>
            {lines("earn")}
          </section>
          <section>
            {part("ded", plus(ded.amount, ded.also))}
            {lines("ded")}
          </section>
          <section>
            {part("super", sg === null ? plus(extra.amount, [`${superPct}% of ordinary pay`, extra.also].filter(Boolean).join(" + ")) : plus(sg + extra.amount, extra.also))}
            <div className="et-item">
              <span className="et-fund-av" aria-hidden="true">
                {supers[0] ? initials(supers[0].name.replace(/([a-z])([A-Z])/g, "$1 $2")) : "?"}
              </span>
              <div className="et-item-t">
                <b>{supers[0]?.name ?? "Fund details pending"}</b>
                <small>Superannuation guarantee (SG)</small>
              </div>
              <div className="et-item-t end">
                <b>{contractor ? "Not paid to a contractor" : `Statutory rate (${superPct}%)`}</b>
                {!contractor && sg !== null && (
                  <small>
                    {money(sg)} each {each}
                  </small>
                )}
              </div>
            </div>
            {lines("super")}
          </section>
          <section>
            {part("reimb", plus(reimb.amount, reimb.also))}
            {lines("reimb")}
          </section>
        </fieldset>
      </div>

      {history}

      {canEdit && (
        <SaveBar
          busy={op.busy}
          dirty={form.dirty}
          onCancel={() => (form.reset(), op.clear())}
          onSave={() => op.send("template", v, form.saved)}
          left={<SaveNote errors={op.errors} dirty={form.dirty} rest={!file.entry.active ? "Left out of pay runs" : now.rate ? `Pay runs use ${perPay}${v.lines.length ? ", with the lines added here" : ""}` : perPay} />}
        />
      )}
      {adding && (
        <LineDialog
          companyId={companyId}
          kind={adding.kind}
          old={adding.line}
          items={items}
          contractor={contractor}
          onClose={() => setAdding(null)}
          onAdd={(l) => (form.set({ lines: adding.line ? v.lines.map((x) => (x.id === l.id ? l : x)) : [...v.lines, l] }), op.clear(), setAdding(null))}
        />
      )}
    </>
  );
}

/** "Add a … line", or changing one (`old`): it joins the template, which is saved with the rest. */
function LineDialog({ companyId, kind, old, items, contractor, onClose, onAdd }: { companyId: string; kind: TemplateKind; old?: Line; items: readonly PayItem[]; contractor: boolean; onClose: () => void; onAdd: (l: Line) => void }) {
  const own = items.filter((x) => x.kind === kind && (!x.off || x.id === old?.item));
  /** The type's name, or the id of one of the firm's own pay items. */
  const [type, setType] = useState(old?.item ?? old?.type ?? "");
  const item = own.find((x) => x.id === type);
  const [calc, setCalc] = useState(old?.calc ?? TEMPLATE_CALCS[kind][0][0]);
  const [value, setValue] = useState(old?.value ?? "");
  const [units, setUnits] = useState(old?.units ?? "");
  const [desc, setDesc] = useState(old?.desc ?? "");
  const [account, setAccount] = useState(old?.account ?? "");
  const [liability, setLiability] = useState(old?.liability ?? "");
  const [tried, setTried] = useState(false);
  const words = WORDS[kind];
  // the statutory rate is for the super guarantee alone; a pay item's own rate takes the award rate's place
  const calcs = TEMPLATE_CALCS[kind].filter(([k]) => k !== "sg" || type === SG_TYPE).map(([k, label]) => [k, k === "award" && item ? `Use the pay item's rate, ${itemRate(item)}` : label] as const);
  const how = calcs.some(([k]) => k === calc) ? calc : calcs[0][0];
  const set = how === "award" || how === "sg";
  const badValue = !set && !(amount(value) > 0 && (!isPct(how) || amount(value) <= 100));
  const fixed = item?.how === "fixed";
  const badUnits = kind === "earn" && !fixed && !(amount(units) > 0);
  const choose = (t: string) => {
    setType(t);
    const x = own.find((y) => y.id === t);
    if (x?.account && !account) setAccount(x.account);
    if (kind === "super") setCalc(t === SG_TYPE ? "sg" : "fixed");
  };
  const add = () => {
    setTried(true);
    if (!type || badValue || badUnits) return;
    onAdd({ id: old?.id ?? `n${Date.now().toString(36)}`, kind, type: item?.name ?? type, calc: how, value: set ? "" : value, units: fixed ? "1" : units, desc, account: account.trim(), ...(kind === "super" ? { liability: liability.trim() } : {}), ...(item ? { item: item.id } : {}) });
  };
  return (
    <Dialog
      title={old ? `Edit ${old.type}` : words.title}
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
        <Pick label={words.type} none="Please select" options={[...templateTypes(kind).map((t) => [t, t] as const), ...own.map((x) => [x.id, x.name] as const)]} value={type} onChange={choose} error={tried && !type ? ["Choose from the list."] : undefined} />
        {kind === "super" && type === SG_TYPE && !contractor && <Note>The statutory rate is paid already. Add a line only to pay more than it: pay runs never go below the statutory rate.</Note>}
        {calcs.length > 1 && (
          <fieldset className="inv-set et-radios">
            <legend>Calculation type</legend>
            {calcs.map(([k, label]) => (
              <label key={k}>
                <input type="radio" name="calc" checked={how === k} onChange={() => setCalc(k)} />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        {kind === "earn" && !fixed && <Text label="Hours each pay" inputMode="decimal" value={units} onChange={setUnits} error={tried && badUnits ? ["Enter the hours."] : undefined} />}
        {!set && (
          <Text
            label={kind === "earn" && !fixed ? "Hourly rate" : isPct(how) ? "Percentage" : "Amount each pay"}
            unit={isPct(how) ? "%" : "$"}
            inputMode="decimal"
            value={value}
            onChange={setValue}
            error={tried && badValue ? [isPct(how) ? "Enter a percentage, up to 100." : "Enter an amount."] : undefined}
            hint={value && amount(value) > 0 && !isPct(how) ? money(amount(value)) : undefined}
          />
        )}
        {kind === "reimb" && <Text label="Description" optional value={desc} onChange={setDesc} maxLength={80} />}
        <AccountField companyId={companyId} label={kind === "ded" ? "Liability account" : "Expense account"} value={account} onChange={setAccount} />
        {kind === "super" && <AccountField companyId={companyId} label="Liability account" value={liability} onChange={setLiability} />}
      </div>
    </Dialog>
  );
}
