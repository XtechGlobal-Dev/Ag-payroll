"use client";

import { useEffect, useState } from "react";
import { calendarOf, calendarsOf, cap, dayMonthYear, compute, EMPLOYMENT_TYPE_NAME, extraPeriods, finalDue, formatDate, leaveDates, money, nextDates, openCalendarId, payInputsOf, PAY_FREQUENCIES, periodEnd, reportedFor, todayIso, type Employee, type PayFrequency } from "@server/payroll";
import { Face } from "@/components/leave/leave-kit";
import { TfnPill } from "@/components/ui/badges";
import { DatePicker } from "@/components/ui/DatePicker";
import { CalendarIcon } from "@/components/ui/icons";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { generateExtra, generateFor, setIncluded } from "@/state/transitions";
import { RateTable } from "./RateTable";

/**
 * "Generate pay run" pop-up: period, who to pay, and the award rate table. With several pay calendars (Payroll
 * settings, 2026-12-11) it asks which one first, and lists the people paid on it. The dates are the pop-up's own
 * until Generate, so the last run and its payslips stay as they are; after a confirmed run they start on the next
 * pay period.
 *
 * "Unscheduled" (2026-12-11, from Xero's) is an extra pay for one of the calendar's periods, with its own payment
 * date; nobody is ticked until chosen.
 */
export function GenerateModal({ extra: startExtra = false }: { /** It opens on an unscheduled one. */ extra?: boolean }) {
  const { live: state, update, setGenOpen, focusAfter } = usePayroll();
  const [error, setError] = useState<string | null>(null);
  const run = state.run;
  const calendars = calendarsOf(state);
  const [cal, setCal] = useState(() => openCalendarId(state));
  const open = cal === openCalendarId(state);
  // an unscheduled run on the screen has nothing to do with the ordinary one's dates
  const paid = run?.status === "gross" && !run.extra;
  const [extra, setExtra] = useState(startExtra);
  const [extraStart, setExtraStart] = useState<string | null>(null);
  const [extraPay, setExtraPay] = useState(() => todayIso());
  const [extraIds, setExtraIds] = useState<ReadonlySet<string>>(new Set());
  const [typed, setTyped] = useState<Record<string, { freq?: PayFrequency; start?: string; pay?: string }>>({});
  // the chosen calendar's dates, with what is typed here
  const at = calendars.find((c) => c.id === cal) ?? calendars[0];
  const s = { freq: at.freq, start: at.start, pay: at.pay, ...(open ? nextDates(state) : {}), ...typed[cal] };
  // an unscheduled one: the period just paid, else the one due next
  const own = { freq: at.freq, start: at.start, pay: at.pay, ...(open ? nextDates(state) : {}) };
  const periods = extraPeriods(own);
  const period = periods.find((p) => p.start === extraStart) ?? periods[open && paid ? 3 : 2];
  const put = (part: { freq?: PayFrequency; start?: string; pay?: string }) => setTyped({ ...typed, [cal]: { ...typed[cal], ...part } });
  const people = state.emps.filter((e) => calendarOf(state, e).id === cal);

  /** Someone who left and hasn't had their final pay: in the next run whatever the tick says. The confirmed run on the screen may have just paid it. */
  const last = (e: Employee) => {
    const f = payInputsOf(e).final;
    return f && !(run?.status === "gross" && run.ids.includes(e.id) && finalDue(f, state.settings)) ? f : undefined;
  };

  const close = () => {
    setGenOpen(false);
    focusAfter("openGen");
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setGenOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setGenOpen]);

  const choose = (kind: boolean) => (setError(null), setExtra(kind));
  const picked = people.filter((e) => extraIds.has(e.id)).map((e) => e.id);
  /** A draft this one takes the place of, or puts aside. */
  const draft = run && run.status !== "gross" ? (open && extra === !!run.extra ? "replaces" : "aside") : "";
  const waiting = !!state.parked?.[extra ? `x:${cal}` : cal] && draft !== "replaces";
  // paying a reported period again would change what the ATO was told
  const reported = !extra && !!reportedFor(state, s.start, people.map((e) => e.id));
  const draftNote = [
    reported && "This pay period is paid and reported to the ATO, so it can't be paid again. Choose the next period, or an unscheduled pay run.",
    draft === "replaces" && "Generating again replaces the current draft pay run.",
    draft === "aside" && "The current draft is put aside: find it under Pay employees.",
    waiting && `The ${extra ? "unscheduled draft" : "draft"} waiting there for this pay frequency is replaced.`,
    !extra && !reported && !draft && run && !waiting && (open && paid && s.start === state.settings.start ? "This pay period has been paid. Generating it again replaces its payslips." : "The confirmed pay run makes way for this one. Its payslips stay on each employee's page."),
  ].filter(Boolean);

  const generate = () => {
    if (extra) {
      if (!period || !extraPay) return setError(period ? "Choose the payment date" : "Set the pay frequency's dates first");
      if (!picked.length) return setError("Choose at least one employee");
      update((d) => generateExtra(d, cal, picked, { start: period.start, pay: extraPay }));
      setGenOpen(false);
      scrollToTop();
      return;
    }
    if (reported) return setError("This pay period is reported to the ATO");
    if (!people.some((e) => e.inc !== false || last(e))) {
      setError("Include at least one employee");
      return;
    }
    if (!s.start || !s.pay) {
      setError("Choose both dates");
      return;
    }
    update((d) => generateFor(d, cal, { freq: s.freq, start: s.start, pay: s.pay }));
    setGenOpen(false);
    scrollToTop();
  };

  return (
    <div
      className="gen-backdrop"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) setGenOpen(false);
      }}
    >
      <div className="gen-modal prx-gen" role="dialog" aria-modal="true" aria-labelledby="genTitle">
        <div className="cardhead">
          <h3 id="genTitle">
            <CalendarIcon />
            {run ? "Generate a new pay run" : "Generate a pay run"}
          </h3>
          <button className="icon-btn" type="button" aria-label="Close" onClick={close}>
            ✕
          </button>
        </div>
        <div className="gen-body">
          <div className="card-body">
            <div className="gen-kind" role="radiogroup" aria-label="Kind of pay run">
              {([[false, "Regular pay run", "Everyone's usual pay for the next pay period"], [true, "Unscheduled pay run", "An extra pay, like a bonus or pay that was missed"]] as const).map(([k, label, line]) => (
                <label key={label} className={extra === k ? "on" : undefined}>
                  <input type="radio" name="gen-kind" checked={extra === k} onChange={() => choose(k)} />
                  <b>{label}</b>
                  <span>{line}</span>
                </label>
              ))}
            </div>
            <p className="muted" style={{ margin: "0 0 14px" }}>
              {extra
                ? "Choose the pay period it is for and who to pay. Payslips start empty: only what you enter is paid, and it is taxed together with their other pay for that period."
                : "Choose the pay period and who to pay. Each person gets a draft payslip for you to check before you confirm the pay run."}
            </p>
            {draftNote.length > 0 && (
              <div className="notice notice-amber" style={{ margin: "0 0 14px" }}>
                {draftNote.join(" ")}
              </div>
            )}
            <div className="form-grid">
              <label className="field" htmlFor="s-freq">
                <span className="field-label">Pay frequency</span>
                {calendars.length > 1 ? (
                  <select className="input" id="s-freq" value={cal} onChange={(ev) => (setError(null), setCal(ev.target.value))}>
                    {calendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select className="input" id="s-freq" value={s.freq} disabled={extra} onChange={(ev) => put({ freq: ev.target.value as PayFrequency })}>
                    {PAY_FREQUENCIES.map((f) => (
                      <option key={f} value={f}>
                        {cap(f)}
                      </option>
                    ))}
                  </select>
                )}
                <span className="field-hint">{calendars.length > 1 ? `Paid ${s.freq}` : "52 · 26 · 12 pays a year"}</span>
              </label>
              {/* not a <label> around the field: a press on the calendar would count as a press on the label */}
              <div className="field">
                <label className="field-label" htmlFor={extra ? "x-start" : "s-start"}>
                  {extra ? "Pay period" : "Period start"}
                </label>
                {extra ? (
                  <select className="input" id="x-start" value={period?.start ?? ""} onChange={(ev) => (setError(null), setExtraStart(ev.target.value))}>
                    {periods.map((p) => (
                      <option key={p.start} value={p.start}>
                        {leaveDates(p.start, p.end)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <DatePicker className="input" id="s-start" value={s.start} onChange={(start) => (setError(null), put({ start }))} />
                )}
                <span className="field-hint">{extra ? "Only periods close to the next pay" : `Ends ${formatDate(periodEnd(s), true)}`}</span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor={extra ? "x-pay" : "s-pay"}>
                  Payment date
                </label>
                {extra ? (
                  <DatePicker className="input" id="x-pay" value={extraPay} onChange={(pay) => (setError(null), setExtraPay(pay))} />
                ) : (
                  <DatePicker className="input" id="s-pay" value={s.pay} onChange={(pay) => (setError(null), put({ pay }))} />
                )}
                <span className="field-hint">Payslips within 1 working day</span>
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table big-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th style={{ width: 44 }}>
                    <span className="sr">Include</span>
                  </th>
                  <th>Employee</th>
                  <th>Classification</th>
                  <th className="r">Base Rate</th>
                  <th>TFN</th>
                </tr>
              </thead>
              <tbody>
                {people.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <input
                        type="checkbox"
                        className="incl"
                        id={`inc-${e.id}`}
                        checked={extra ? extraIds.has(e.id) : e.inc !== false || !!last(e)}
                        disabled={!extra && e.inc === false && !!last(e)}
                        aria-label={`Include ${e.name}`}
                        onChange={(ev) => {
                          setError(null);
                          if (extra) {
                            const ids = new Set(extraIds);
                            if (ev.target.checked) ids.add(e.id);
                            else ids.delete(e.id);
                            return setExtraIds(ids);
                          }
                          update((d) => setIncluded(d, e.id, ev.target.checked));
                        }}
                      />
                    </td>
                    <td>
                      <div className="name-cell">
                        <Face name={e.name} photo={e.photo ?? ""} />
                        <div>
                          <div className="nm">{e.name}</div>
                          <div className="ty">{last(e) ? `Final pay, last day ${dayMonthYear(last(e)!.on)}` : EMPLOYMENT_TYPE_NAME[e.type]}</div>
                        </div>
                      </div>
                    </td>
                    <td>{e.cls}</td>
                    <td className="r num">{money(compute(e, state.settings).base)}</td>
                    <td><TfnPill tfn={e.tfn} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-body">
            <RateTable />
          </div>
        </div>
        <div className="gen-foot">
          {error && (
            <p role="alert">{error}</p>
          )}
          <button className="bbtn" type="button" onClick={close}>
            Cancel
          </button>
          <button className="bbtn primary" type="button" onClick={generate}>
            {extra ? "Generate unscheduled pay run" : "Generate pay run"}
          </button>
        </div>
      </div>
    </div>
  );
}
