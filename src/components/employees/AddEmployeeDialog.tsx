"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { addEmployeeAction } from "@/app/employee-actions";
import { Field, FormMessage, SubmitButton } from "@/components/auth/fields";
import { PeopleIcon } from "@/components/ui/icons";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

/**
 * "+ Add employee" form state, shared by the dashboard panel and the Employees page. The dialog closes when the
 * server action reports success; the notice stays in `state` for the caller to show.
 */
export function useAddEmployeeForm() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(addEmployeeAction, EMPTY_FORM);
  useEffect(() => {
    if (state.notice) setOpen(false);
  }, [state]);
  return { open, setOpen, state, action };
}

export function AddEmployeeDialog({
  companyId,
  state,
  action,
  hasRun,
  onClose,
}: {
  /** The company the employee is added to (access is checked again on the server). */
  companyId: string;
  state: FormState;
  action: (fd: FormData) => void;
  hasRun: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const v = state.values ?? {};
  const [type, setType] = useState(v.type || "ft");
  const [basis, setBasis] = useState(v.basis || "hourly");
  // After a failed submit, show what was sent (the inputs are filled from state.values too).
  useEffect(() => {
    if (state.values?.type) setType(state.values.type);
    if (state.values?.basis) setBasis(state.values.basis);
  }, [state]);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const casual = type === "cas";
  const payBasis = casual ? "hourly" : basis;
  const err = (name: string) => state.fieldErrors?.[name];

  return (
    <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="gen-modal emp-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="cardhead">
          <h3 id={titleId}>
            <PeopleIcon />
            Add employee
          </h3>
          <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <form action={action} className="gen-body emp-form" noValidate>
          <input type="hidden" name="companyId" value={companyId} />
          <FormMessage state={{ error: state.error }} />
          <div className="form-grid two">
            <Field name="name" label="Full name" required autoFocus autoComplete="off" state={state} />
            <Field name="title" label="Job title (optional)" autoComplete="off" state={state} />

            <div className="field">
              <label className="field-label" htmlFor="ae-type">
                Employment type
              </label>
              <select className={`input${err("type") ? " invalid" : ""}`} id="ae-type" name="type" value={type} onChange={(ev) => setType(ev.target.value)}>
                <option value="ft">Full-time</option>
                <option value="pt">Part-time</option>
                <option value="cas">Casual</option>
              </select>
              {err("type") && <span className="field-error">{err("type")![0]}</span>}
            </div>
            <Field name="cls" label="Classification" placeholder="Retail Employee Level 1" hint="General Retail Industry Award 2020" autoComplete="off" state={state} />

            <div className="field">
              <label className="field-label" htmlFor="ae-basis">
                Pay basis
              </label>
              <select className="input" id="ae-basis" name="basis" value={payBasis} disabled={casual} onChange={(ev) => setBasis(ev.target.value)}>
                <option value="hourly">Hourly rate</option>
                <option value="salary">Annual salary</option>
              </select>
              {casual && <span className="field-hint">Casuals are paid by the hour.</span>}
            </div>
            {payBasis === "salary" ? (
              <Field key="salary" name="salary" label="Annual salary ($)" inputMode="decimal" required className="num" state={state} />
            ) : (
              <Field key="hourly" name="hourly" label={casual ? "Base hourly rate ($, before casual loading)" : "Hourly rate ($)"} inputMode="decimal" required className="num" state={state} />
            )}

            {!casual && (
              <Field
                key={type}
                name="hpw"
                label="Ordinary hours a week"
                inputMode="decimal"
                className="num"
                defaultValue={v.hpw || (type === "ft" ? "38" : "")}
                required={type === "pt"}
                hint={type === "ft" ? "38 for full-time" : "Agreed hours, under 38"}
                state={{ ...state, values: undefined }}
              />
            )}
            <Field name="tfn" label="TFN (optional)" inputMode="numeric" autoComplete="off" hint="9 digits. Blank means no TFN quoted yet." state={state} />

            <Field name="fund" label="Super fund (optional)" autoComplete="off" state={state} />
            <Field name="member" label="Member number (optional)" autoComplete="off" state={state} />
          </div>
          <p className="muted small emp-foot-note">
            {hasRun
              ? "They join the current pay run, which goes back to draft. Enter their hours there."
              : "They are included when you generate the next pay run."}
          </p>
          <div className="emp-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <SubmitButton className="btn btn-primary" pendingText="Adding…">
              Add employee
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}
