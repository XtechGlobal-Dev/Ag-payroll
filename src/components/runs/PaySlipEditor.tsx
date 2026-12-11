"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  accruedInPay, ALLOWANCE_TYPES, allowanceRate, BONUS_TYPES, DEDUCTION_TYPES, EMPLOYMENT_TYPE_NAME, finalDue, gone, HOUR_TYPES, hours, issuesFor, leaveDates, money, payInputsOf, payInto, periodEnd, r2, REIMBURSEMENT_TYPES, runEmployees, SG_TYPE, SUPER_TYPES, TEMPLATE_CALCS, visibleTypes,
  type AllowKey, type BonusField, type BonusMethod, type BonusType, type Employee, type HourType, type LineKey, type PayPerson, type TemplateKind, type TemplateLine,
} from "@server/payroll";
import { Ask, Note } from "@/components/employees/tabs/kit";
import { Svg, ARROW_LEFT } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { BlankableNumberInput, NumberInput } from "@/components/ui/NumberInput";
import { useSetHours } from "@/components/wizard/parts";
import { usePayroll } from "@/state/PayrollProvider";
import { addBonus, addLine, addOnce, dropLine, putLineBack, removeBonus, removeLine, resetPayslip, setAllowanceApplies, setAllowanceUnits, setBonusChoice, setBonusField, setLeaveHours, setOnce, setTaxMore } from "@/state/transitions";
import { isoDay, RunBar, RunHead, RunTiles, SlipCard, SlipLine, SlipNone } from "./parts";

/** A line's name on a payslip: family violence leave is never named (its own type says "Special leave"). */
const lineName = (t: HourType): string => (t.k === "fdv" ? "Special leave" : t.l);
const METHODS: readonly (readonly [BonusMethod, string])[] = [["amt", "Fixed amount"], ["pct", "% of salary"], ["comm", "Commission on sales"]];

/** "x", at a line's end. */
function Drop({ what, go }: { what: string; go: () => void }) {
  return (
    <button type="button" className="prx-x" aria-label={`Remove ${what}`} title="Remove" onClick={go}>
      <Duo name="x" size={16} stroke={2} />
    </button>
  );
}

/** "+ Add …": the lines there are to add, in groups. */
function Add({ label, groups, pick }: { label: string; groups: readonly (readonly [string, readonly (readonly [string, string])[]])[]; pick: (v: string) => void }) {
  const some = groups.filter(([, list]) => list.length);
  if (!some.length) return null;
  return (
    <select className="prx-add" aria-label={label} value="" onChange={(ev) => ev.target.value && pick(ev.target.value)}>
      <option value="">+ {label}</option>
      {some.map(([g, list]) =>
        g ? (
          <optgroup key={g} label={g}>
            {list.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </optgroup>
        ) : (
          list.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))
        ),
      )}
    </select>
  );
}

/** Dollars that may be below zero. */
function SignedInput({ value, onValue, label }: { value: number; onValue: (v: number) => void; label: string }) {
  const [text, setText] = useState(value ? String(value) : "");
  useEffect(() => {
    if ((parseFloat(text) || 0) !== value) setText(value ? String(value) : "");
    // only when it changes from elsewhere
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      className="inv-input num prx-in"
      inputMode="text"
      aria-label={label}
      placeholder="0.00"
      value={text}
      onChange={(ev) => {
        const t = ev.target.value.replace(/[^0-9.-]/g, "");
        setText(t);
        onValue(parseFloat(t) || 0);
      }}
      onBlur={() => setText(value ? String(value) : "")}
    />
  );
}

/**
 * One payslip of a draft pay run (2026-12-11, from Xero's payslip page): the figures across the top, then a card for
 * each part of the pay, with its lines to type in, add and take off. Every change is saved as it is made. What is
 * added or taken off here is for this pay alone; the pay template stays as it is.
 */
export function PaySlipEditor({ e, person, period, open, close, steps }: {
  e: Employee;
  /** Their own file's part in it. */
  person?: PayPerson;
  /** "Fortnight ending 28 Nov 2026". */
  period: string;
  /** Another employee's payslip. */
  open: (id: string) => void;
  /** Back to the pay run. */
  close: () => void;
  /** The step-by-step view. */
  steps: () => void;
}) {
  const { state, update, calc, tax, companyId, locked, focusAfter, showToast } = usePayroll();
  const setHrs = useSetHours(e);
  const [asking, setAsking] = useState(false);
  /** Allowances added here with nothing typed yet. */
  const [shown, setShown] = useState<readonly AllowKey[]>([]);
  const s = state.settings;
  const c = calc(e.id);
  const p = tax(e.id);
  const inp = payInputsOf(e);
  const extra = !!s.back;
  const left = gone(inp.final, s);
  const team = runEmployees(state);
  const at = team.findIndex((x) => x.id === e.id);
  const [before, after] = [team[at - 1], team[at + 1]];
  const issues = issuesFor(e, c);
  const once = e.once ?? [];
  const kept = extra || left ? [] : inp.lines;
  const own = (kind: TemplateKind): { l: TemplateLine; once: boolean }[] => [...kept.map((l) => ({ l, once: false })), ...once.map((l) => ({ l, once: true }))].filter((x) => x.l.kind === kind);
  const addOf = (l: TemplateLine) => p.adds.find((a) => a.id === l.id);
  const items = (kind: "earn" | "ded" | "reimb") => (s.items ?? []).filter((x) => x.kind === kind && !x.off).map((x) => [`item:${x.id}`, x.name] as const);
  const itemOf = (l: TemplateLine) => s.items?.find((x) => x.id === l.item);
  const name = (l: TemplateLine) => (l.desc && l.desc !== l.type ? `${l.type}, ${l.desc}` : l.type);
  const add = (kind: TemplateKind) => (v: string) => {
    const id = v.startsWith("item:") ? v.slice(5) : "";
    update((d) => addOnce(d, kind, id ? (s.items?.find((x) => x.id === id)?.name ?? "") : v, id));
  };
  const sumOf = (...kinds: string[]) => r2(p.adds.filter((a) => kinds.includes(a.kind) && (a.kind === "super" || !a.fund)).reduce((n, a) => n + a.amt, 0));
  const superIn = r2(p.sup + sumOf("super"));
  /** Super out of their own pay: salary sacrifice and after-tax contributions. */
  const ownSuper = r2(p.adds.filter((a) => a.fund && a.kind !== "super").reduce((n, a) => n + a.amt, 0));
  const file = `/o/${companyId}/employees/${encodeURIComponent(e.id)}`;

  /** The end of a pay template's or an added line: take it off, or put it back. */
  const end = (l: TemplateLine, isOnce: boolean): ReactNode =>
    locked ? null : !isOnce && e.skip?.includes(l.id) ? (
      <button type="button" className="inv-link" onClick={() => update((d) => putLineBack(d, l.id))}>
        Put back
      </button>
    ) : (
      <Drop what={name(l)} go={() => update((d) => dropLine(d, l.id))} />
    );
  const note = (l: TemplateLine, isOnce: boolean, more?: string) => (e.skip?.includes(l.id) && !isOnce ? "Left out of this pay" : [isOnce ? "This pay only" : "From their pay template", more].filter(Boolean).join(", "));

  /* ---- earnings ---- */
  const vis = visibleTypes(e);
  const earnTypes = vis.filter((t) => t.sec === "earn");
  const first = earnTypes.length || extra ? earnTypes : HOUR_TYPES.filter((t) => t.k === "ord");
  const hourRow = (t: HourType) => {
    const L = c.lines.find((x) => x.k === t.k)!;
    const isLeave = t.sec === "leave";
    return (
      <SlipLine
        key={t.k}
        name={lineName(t)}
        note={isLeave ? "Leave" : L.pct && L.pct !== 100 ? `${L.pct}% of the base rate` : undefined}
        hours={<NumberInput className="inv-input num prx-in" min={0} step={0.25} id={`ps-${t.k}`} value={e.hrs[t.k] || 0} aria-label={`${lineName(t)} hours`} onValue={(v) => setHrs(t, v)} />}
        rate={money(L.rate)}
        total={money(L.amt)}
        end={!locked && <Drop what={lineName(t)} go={() => setHrs(t, 0, true)} />}
      />
    );
  };
  const allows = ALLOWANCE_TYPES.filter((a) => +(e.allow?.[a.k] || 0) > 0 || shown.includes(a.k));
  const bons = e.bons ?? [];
  const tplKeys = new Set(own("earn").map((x) => "tpl-" + x.l.id));
  const others = c.items.filter((x) => !tplKeys.has(x.k) && x.amt > 0);
  const cas = e.type === "cas";
  const free = HOUR_TYPES.filter((t) => !vis.includes(t) && !first.includes(t) && !(cas && t.cas === "no"));
  const opts = (grp: string) => free.filter((t) => t.grp === grp).map((t) => [`hrs:${t.k}`, lineName(t)] as const);
  const addEarning = (v: string) => {
    const [kind, k] = [v.slice(0, v.indexOf(":")), v.slice(v.indexOf(":") + 1)];
    if (kind === "hrs") {
      update((d) => addLine(d, k as LineKey));
      focusAfter(`ps-${k}`, true);
    } else if (kind === "al") {
      setShown([...shown, k as AllowKey]);
      if (ALLOWANCE_TYPES.find((a) => a.k === k)?.ap) update((d) => setAllowanceApplies(d, k as AllowKey, true));
      // its line is only drawn on this screen so far, so nothing else moves the focus to it
      else setTimeout(() => document.getElementById(`ps-al-${k}`)?.focus(), 0);
    } else if (kind === "bon") {
      update((d) => void addBonus(d));
      focusAfter(`ps-bn-${bons.length}`);
    } else add("earn")(v);
  };
  const bonusFields: Record<BonusMethod, readonly (readonly [BonusField, string])[]> = { amt: [["amt", "Amount $"], ["mon", "Months"]], pct: [["pct", "% of salary"], ["mon", "Months"]], comm: [["sales", "Sales $"], ["thr", "Over $"], ["pct", "%"]] };

  /* ---- deductions, super, reimbursements ---- */
  const moneyLine = (l: TemplateLine, isOnce: boolean, calcs: readonly (readonly [string, string])[]) => {
    const a = addOf(l);
    const off = !isOnce && !!e.skip?.includes(l.id);
    const pct = l.calc !== "fixed";
    const said = l.calc === "pre" ? "% of their pay" : l.calc === "post" ? "% of their pay after tax" : l.calc === "pct" ? "% of their earnings" : l.calc === "sg" ? "at the statutory rate" : "";
    return (
      <SlipLine
        key={l.id}
        off={off}
        name={name(l)}
        note={
          isOnce ? (
            <span className="prx-calc">
              {calcs.length > 1 && (
                <select className="inv-input inv-select" aria-label={`How ${name(l)} is worked out`} value={l.calc} onChange={(ev) => update((d) => setOnce(d, l.id, { calc: ev.target.value }))}>
                  {calcs.map(([v, text]) => (
                    <option key={v} value={v}>
                      {text}
                    </option>
                  ))}
                </select>
              )}
              {l.calc !== "sg" && (
                <span className={`et-unit${pct ? "" : " before"}`}>
                  <em aria-hidden="true">{pct ? "%" : "$"}</em>
                  <BlankableNumberInput className="inv-input num prx-in" min={0} step={0.01} aria-label={`${name(l)} ${pct ? "percent" : "amount"}`} value={l.value || ""} onValue={(v) => update((d) => setOnce(d, l.id, { value: v || 0 }))} />
                </span>
              )}
              <span>This pay only</span>
            </span>
          ) : (
            note(l, false, said && `${l.calc === "sg" ? "" : l.value}${said.startsWith("%") ? "" : " "}${said}`.trim())
          )
        }
        total={off ? "–" : l.type === SG_TYPE ? "Above" : money(a?.amt ?? 0)}
        end={end(l, isOnce)}
      />
    );
  };
  const deds = own("ded");
  const supers = own("super");
  const reimbs = own("reimb");
  const typedTax = p.parts.find((x) => x.k === "typed")?.amt ?? 0;
  const more = +(e.taxMore ?? 0) || 0;
  const into = payInto(person?.into ?? [], p.net);
  const ordinary = Math.min(c.ordW + c.paidL, c.expected ?? Infinity);
  const builds = (person?.leave ?? []).map((t) => [t.label, extra && t.method !== "ordinary" ? 0 : accruedInPay(t, e, ordinary, c.ppy)] as const).filter(([, h]) => h > 0);

  return (
    <div className="inv2 ts prx prx-slip">
      <RunHead back={{ go: close, label: "Back to the pay run" }} crumbs={[{ text: "Pay employees", href: `/o/${companyId}/pay-runs/all` }, { text: leaveDates(s.start, isoDay(periodEnd(s))), go: close }, { text: e.name }]} title={period}>
        <span className="emp-pill lv-pill draft">Draft</span>
        {extra && <span className="emp-pill lv-pill off">Unscheduled</span>}
      </RunHead>

      <RunTiles
        label="Summary"
        items={[
          ["Earnings", money(c.gross)],
          ["Taxes", money(p.tax)],
          ["Superannuation", money(superIn), ownSuper ? `+ ${money(ownSuper)} from their own pay` : undefined],
          ["Reimbursements", money(p.reimb)],
          ["Net pay", money(r2(p.net - p.reimb))],
          ["Total payment", money(p.net)],
        ]}
      />

      <SlipWho name={e.name} line={[EMPLOYMENT_TYPE_NAME[e.type], e.cls].filter(Boolean).join(", ")} net={money(p.net)} id={e.id} team={team} before={before?.id} after={after?.id} open={open} file={file} />

      {issues.length > 0 && (
        <div className="prx-look" role="status">
          <Duo name="alert" size={18} />
          <div>
            {issues.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </div>
        </div>
      )}
      {inp.final && finalDue(inp.final, s) && <Note>Their final pay is in this pay. Its amounts come from End employment on <Link href={file}>their page</Link>.</Note>}

      <fieldset className="prx-cards" disabled={locked}>
        <legend className="sr">Payslip</legend>
        <SlipCard
          icon="coins"
          title="Earnings"
          cols={["Hours", "Rate", "Total"]}
          total={money(c.gross)}
          add={
            !locked && (
              <Add
                label="Add earnings line"
                pick={addEarning}
                groups={[
                  ...["Ordinary hours", "Penalty rates", "Overtime", "Paid leave", "Unpaid leave"].map((g) => [g, opts(g)] as const),
                  ["Allowances", ALLOWANCE_TYPES.filter((a) => !allows.includes(a)).map((a) => [`al:${a.k}`, a.l] as const)],
                  ["Bonuses", [["bon:", "Bonus or commission"]]],
                  ["Pay items", items("earn")],
                ]}
              />
            )
          }
        >
          {[...first, ...vis.filter((t) => t.sec === "leave")].map(hourRow)}
          {c.loading && <SlipLine name={c.loading.l} note={c.loading.expr} hours="" rate="" total={money(c.loading.amt)} />}
          {own("earn").map(({ l, once: isOnce }) => {
            const L = c.items.find((x) => x.k === "tpl-" + l.id);
            const off = !isOnce && !!e.skip?.includes(l.id);
            const fixed = itemOf(l)?.how === "fixed";
            const typed = l.calc === "rate" && l.value > 0 ? l.value : "";
            return (
              <SlipLine
                key={l.id}
                off={off}
                name={name(l)}
                note={note(l, isOnce)}
                hours={isOnce && !fixed ? <NumberInput className="inv-input num prx-in" min={0} step={0.25} value={l.units} aria-label={`${name(l)} units`} onValue={(v) => update((d) => setOnce(d, l.id, { units: v }))} /> : off || fixed ? "" : hours(l.units)}
                rate={isOnce ? <BlankableNumberInput className="inv-input num prx-in" min={0} step={0.01} value={typed} placeholder={L?.rate ? String(L.rate) : itemOf(l)?.rate ? String(itemOf(l)!.rate) : "0.00"} aria-label={`${name(l)} ${fixed ? "amount" : "rate"}`} onValue={(v) => update((d) => setOnce(d, l.id, { calc: v ? "rate" : "award", value: v || 0 }))} /> : off || !L?.rate ? "" : money(L.rate)}
                total={off ? "–" : money(L?.amt ?? 0)}
                end={end(l, isOnce)}
              />
            );
          })}
          {allows.map((a) => {
            const L = c.allows.find((x) => x.k === "al-" + a.k);
            const u = +(e.allow?.[a.k] || 0);
            const drop = () => (setShown(shown.filter((k) => k !== a.k)), update((d) => setAllowanceUnits(d, a.k, 0)));
            return a.ap ? (
              <SlipLine key={a.k} name={a.l} note={`All-purpose: ${money(c.ap.amt)} an hour, already in every rate above`} hours="" rate={`+${money(c.ap.amt)}`} total={<span className="prx-in-rates">{money(c.lhPaid)}</span>} end={!locked && <Drop what={a.l} go={drop} />} />
            ) : (
              <SlipLine
                key={a.k}
                name={`${a.l} allowance`}
                note={a.u === "hrs" ? "Hours" : `Number of ${a.u.replace("(s)", "s")}`}
                hours={<BlankableNumberInput className="inv-input num prx-in" min={0} step={0.01} id={`ps-al-${a.k}`} value={u || ""} placeholder="0" aria-label={`${a.l} ${a.u}`} onValue={(v) => update((d) => setAllowanceUnits(d, a.k, v || 0))} />}
                rate={money(allowanceRate(s, a.k))}
                total={money(L?.amt ?? 0)}
                end={!locked && <Drop what={a.l} go={drop} />}
              />
            );
          })}
          {bons.map((b, i) => {
            const L = c.bonuses.find((x) => x.k === "bon" + i);
            const what = BONUS_TYPES[b.t]?.l ?? "Bonus";
            return (
              <SlipLine
                key={`b${i}`}
                name={
                  <select className="inv-input inv-select prx-kind" aria-label="Bonus type" value={b.t} onChange={(ev) => update((d) => setBonusChoice(d, i, "t", ev.target.value))}>
                    {(Object.keys(BONUS_TYPES) as BonusType[]).map((k) => (
                      <option key={k} value={k}>
                        {BONUS_TYPES[k].l}
                      </option>
                    ))}
                  </select>
                }
                note={
                  <span className="prx-calc">
                    <select className="inv-input inv-select" aria-label={`How ${what} is worked out`} value={b.how} onChange={(ev) => update((d) => setBonusChoice(d, i, "how", ev.target.value))}>
                      {METHODS.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                    {bonusFields[b.how].map(([f, label], j) => (
                      <label key={f}>
                        {label}
                        <BlankableNumberInput className="inv-input num prx-in" min={0} step={f === "mon" ? 1 : 0.01} id={j ? undefined : `ps-bn-${i}`} value={b[f] ?? ""} onValue={(v) => update((d) => setBonusField(d, i, f, v))} />
                      </label>
                    ))}
                  </span>
                }
                total={money(L?.amt ?? 0)}
                end={!locked && <Drop what={what} go={() => update((d) => removeBonus(d, i))} />}
              />
            );
          })}
          {others.map((x) => (
            <SlipLine key={x.k} name={x.l} note={x.expr} hours={x.h ? hours(x.h) : ""} rate={x.h && x.rate ? money(x.rate) : ""} total={money(x.amt)} />
          ))}
          {!first.length && !vis.length && !own("earn").length && !allows.length && !bons.length && !others.length && <SlipNone>Nothing yet. Add what this extra pay is for.</SlipNone>}
        </SlipCard>

        <SlipCard icon="receipt" title="Deductions" total={money(sumOf("pre", "post"))} add={!locked && <Add label="Add deduction" pick={add("ded")} groups={[["", DEDUCTION_TYPES.map((t) => [t, t] as const)], ["Pay items", items("ded")]]} />}>
          {deds.length ? deds.map((x) => moneyLine(x.l, x.once, TEMPLATE_CALCS.ded)) : <SlipNone>No deductions in this pay.</SlipNone>}
        </SlipCard>

        <SlipCard icon="percent" title="Tax" total={money(p.tax)}>
          <SlipLine name="PAYG tax" note={p.ok ? p.how.short : "There is no tax table for this payment date"} total={money(p.baseTax)} />
          {p.parts
            .filter((x) => x.k !== "typed")
            .map((x) => (
              <SlipLine key={x.k} name={x.l} note={x.expr} total={money(x.amt)} />
            ))}
          {p.before && <SlipLine name="Already taken for this pay period" note="It is taxed together with their other pay" total={money(-p.before.tax)} />}
          {(!locked || more !== 0) && (
            <SlipLine
              name="Tax adjustment"
              note={more && typedTax !== more ? `Only ${money(typedTax)} of it can be used` : "Dollars more tax, or less with a minus"}
              total={<SignedInput value={more} label="Tax adjustment in dollars" onValue={(v) => update((d) => setTaxMore(d, v))} />}
              end={!locked && more !== 0 && <Drop what="tax adjustment" go={() => update((d) => setTaxMore(d, 0))} />}
            />
          )}
          {p.missing && <SlipNone>{p.missing}</SlipNone>}
        </SlipCard>

        <SlipCard
          icon="shield"
          title="Superannuation"
          total={money(r2(superIn + ownSuper))}
          add={!locked && <Add label="Add super line" pick={add("super")} groups={[["", SUPER_TYPES.filter((t) => t !== SG_TYPE).map((t) => [t, t] as const)]]} />}
        >
          <SlipLine name="Superannuation guarantee" note={[p.sup ? `${p.superPct}% of ${money(p.superBase)}` : "No super on this pay", e.fund || "No super fund on file"].join(", ")} total={money(p.sup)} />
          {supers.map((x) => moneyLine(x.l, x.once, TEMPLATE_CALCS.super.filter(([k]) => k !== "sg")))}
        </SlipCard>

        <SlipCard icon="wallet" title="Reimbursements" total={money(p.reimb)} add={!locked && <Add label="Add reimbursement" pick={add("reimb")} groups={[["", REIMBURSEMENT_TYPES.map((t) => [t, t] as const)], ["Pay items", items("reimb")]]} />}>
          {reimbs.length ? reimbs.map((x) => moneyLine(x.l, x.once, TEMPLATE_CALCS.reimb)) : <SlipNone>Nothing is paid back in this pay.</SlipNone>}
        </SlipCard>

        <SlipPayment into={into} net={p.net} file={file} />

        <SlipCard icon="cal" title="Leave built up" total={undefined}>
          {builds.length ? builds.map(([l, h]) => <SlipLine key={l} name={l} total={`${hours(h)} hrs`} />) : <SlipNone>No leave builds up in this pay.</SlipNone>}
        </SlipCard>
      </fieldset>

      <RunBar
        left={
          !locked && (
            <button type="button" className="bbtn" onClick={() => setAsking(true)}>
              Reset payslip
            </button>
          )
        }
      >
        <button type="button" className="bbtn" onClick={steps}>
          Step by step
        </button>
        <button type="button" className="bbtn" onClick={close}>
          Close
        </button>
        {!locked && (
          <button type="button" className="bbtn primary" onClick={() => (after ? open(after.id) : close())}>
            {after ? "Save & next" : "Save & close"}
          </button>
        )}
      </RunBar>
      {asking && (
        <Ask
          title={`Reset ${e.name}'s payslip?`}
          text="What was typed on it goes, and it starts again from their usual pay, with any leave and timesheet approved for the period."
          yes="Reset payslip"
          onYes={() => {
            setAsking(false);
            setShown([]);
            update((d) => resetPayslip(d, e.id));
            showToast("Payslip reset to their usual pay.");
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}

/** Whose payslip it is: a list of everyone in the run, the one before and after, and what they are paid. */
export function SlipWho({ id, name, line, net, team, before, after, open, file }: { id: string; name: string; line: string; net: string; team: readonly { id: string; name: string }[]; before?: string; after?: string; open: (id: string) => void; file: string }) {
  return (
    <section className="edt-card prx-who" aria-label="Employee">
      <div className="prx-who-pick">
        <label htmlFor="ps-who">Employee</label>
        <select id="ps-who" className="inv-input inv-select" value={id} onChange={(ev) => open(ev.target.value)}>
          {team.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <button type="button" className="lt-step" aria-label="Previous employee" disabled={!before} onClick={() => before && open(before)}>
          <Svg d={ARROW_LEFT} size={16} />
        </button>
        <button type="button" className="lt-step prev" aria-label="Next employee" disabled={!after} onClick={() => after && open(after)}>
          <Svg d={ARROW_LEFT} size={16} />
        </button>
      </div>
      <div className="prx-who-name">
        <b>{name}</b>
        <span>
          {line && `${line} · `}
          <Link className="inv-link" href={file}>
            Open their page
          </Link>
        </span>
      </div>
      <div className="prx-who-net">
        <span>{name.split(" ")[0]}&apos;s total payment</span>
        <b className="num">{net}</b>
      </div>
    </section>
  );
}

/** Where the pay goes: the accounts, with their numbers masked. */
export function SlipPayment({ into, net, file }: { into: readonly { name: string; bsb: string; account: string; amount: number }[]; net: number; file: string }) {
  return (
    <SlipCard icon="bank" title="Payment" total={money(net)}>
      {into.length ? (
        into.map((x, i) => <SlipLine key={i} name={x.name || "Bank account"} note={[x.bsb, x.account].filter(Boolean).join("  ")} total={money(x.amount)} />)
      ) : net > 0 ? (
        <SlipNone>
          No bank account on file, so the bank file leaves this pay out. <Link href={`${file}?tab=bank`}>Add one</Link>
        </SlipNone>
      ) : (
        <SlipNone>Nothing is paid.</SlipNone>
      )}
    </SlipCard>
  );
}
