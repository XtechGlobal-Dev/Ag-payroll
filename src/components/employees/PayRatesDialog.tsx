"use client";

import { useActionState, useEffect, useId } from "react";
import { money, type RosterEntry } from "@server/payroll";
import { updatePayRatesAction } from "@/app/employee-actions";
import { FormMessage, SubmitButton } from "@/components/ui/fields";
import { Duo } from "@/components/ui/duo-icons";
import { EMPTY_FORM } from "@/lib/form-state";

/** What an employee is paid now, in the words the list uses: "$63,232 a year" or "$30.00 an hour". */
export const rateText = (e: Pick<RosterEntry, "basis" | "rate">): string => (e.basis === "salary" ? `${money(e.rate, 0)} a year` : `${money(e.rate)} an hour`);

/**
 * "Update pay rates" (Employees page): a new annual salary or hourly rate for each employee listed, saved in one
 * go. A blank keeps the rate they have. Mount it afresh each time it opens (it keeps its own form state).
 */
export function PayRatesDialog({ companyId, employees, onClose, onSaved }: { companyId: string; employees: RosterEntry[]; onClose: () => void; onSaved: (notice: string) => void }) {
  const titleId = useId();
  const [state, action] = useActionState(updatePayRatesAction, EMPTY_FORM);
  useEffect(() => {
    if (state.notice) onSaved(state.notice);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new answer from the server matters
  }, [state]);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="gen-modal emp-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="cardhead">
          <h3 id={titleId}>
            <Duo name="dollar" />
            Update pay rates
          </h3>
          <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <form action={action} className="gen-body emp-form" noValidate>
          <input type="hidden" name="companyId" value={companyId} />
          <FormMessage state={{ error: state.error }} />
          <p className="muted small emp-foot-note">
            Type the new rate for {employees.length === 1 ? "this employee" : `any of these ${employees.length} employees`}. A blank keeps the rate they have.
          </p>
          <ul className="rate-list">
            {employees.map((e, i) => {
              const name = `rate_${e.id}`;
              const errors = state.fieldErrors?.[name];
              return (
                <li key={e.id} className="rate-row">
                  <label htmlFor={`${titleId}-${e.id}`}>
                    <b>{e.name}</b>
                    <small>
                      {e.typeLabel} · now {rateText(e)}
                    </small>
                  </label>
                  <span className="rate-in">
                    <span aria-hidden="true">$</span>
                    <input
                      id={`${titleId}-${e.id}`}
                      name={name}
                      className={`input num${errors ? " invalid" : ""}`}
                      inputMode="decimal"
                      autoComplete="off"
                      autoFocus={i === 0}
                      placeholder={e.basis === "salary" ? "New salary" : "New rate"}
                      defaultValue={state.values?.[name]}
                      aria-invalid={errors ? true : undefined}
                      aria-describedby={errors ? `${titleId}-${e.id}-err` : undefined}
                    />
                    <em>{e.basis === "salary" ? "a year" : "an hour"}</em>
                  </span>
                  {errors && (
                    <span className="field-error" id={`${titleId}-${e.id}-err`}>
                      {errors[0]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="emp-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <SubmitButton className="btn btn-primary" pendingText="Saving…">
              Save pay rates
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}
