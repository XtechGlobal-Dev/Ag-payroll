"use client";

import { useActionState, useEffect, useId, useState } from "react";
import type { RosterEntry } from "@server/payroll";
import { addEmployeeAction, updateEmployeeAction } from "@/app/employee-actions";
import { Field, FormMessage, SubmitButton } from "@/components/ui/fields";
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

/**
 * "Edit details" for one employee on file (Employees page): the Add employee form with their details in it. Mount
 * it afresh for each employee (it keeps its own form state); `onSaved` gets the server's notice once it is saved.
 */
export function EditEmployeeDialog({
  companyId,
  employee,
  focus,
  onClose,
  onSaved,
}: {
  companyId: string;
  employee: RosterEntry;
  /** The field to start in (an "Action required" pill opens the dialog on what is missing). */
  focus?: string;
  onClose: () => void;
  onSaved: (notice: string) => void;
}) {
  const [state, action] = useActionState(updateEmployeeAction, EMPTY_FORM);
  useEffect(() => {
    if (state.notice) onSaved(state.notice);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new answer from the server matters
  }, [state]);
  return <AddEmployeeDialog companyId={companyId} state={state} action={action} hasRun={employee.inRun} employee={employee} focus={focus} onClose={onClose} />;
}

export function AddEmployeeDialog({
  companyId,
  state: sent,
  action,
  hasRun,
  employee,
  focus = "name",
  onClose,
}: {
  /** The company the employee is added to (access is checked again on the server). */
  companyId: string;
  state: FormState;
  action: (fd: FormData) => void;
  /** Adding: a pay run is open. Editing: this employee is in the open pay run. */
  hasRun: boolean;
  /** Editing this employee instead of adding one: the fields start with their details. */
  employee?: RosterEntry;
  /** The field that has the focus when the dialog opens. */
  focus?: string;
  onClose: () => void;
}) {
  const titleId = useId();
  // what was typed comes back after a refused submit; before that, an employee being edited shows their details
  const v = sent.values ?? employee?.form ?? {};
  const state: FormState = { ...sent, values: v };
  const [type, setType] = useState(v.type || "ft");
  const [basis, setBasis] = useState(v.basis || "hourly");
  // After a failed submit, show what was sent (the inputs are filled from state.values too).
  useEffect(() => {
    if (sent.values?.type) setType(sent.values.type);
    if (sent.values?.basis) setBasis(sent.values.basis);
  }, [sent]);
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
            {employee ? `Edit ${employee.name}` : "Add employee"}
          </h3>
          <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <form action={action} className="gen-body emp-form" noValidate>
          <input type="hidden" name="companyId" value={companyId} />
          {employee && <input type="hidden" name="id" value={employee.id} />}
          <FormMessage state={{ error: state.error }} />
          <div className="form-grid two">
            <Field name="name" label="Full name" required autoFocus={focus === "name"} autoComplete="off" state={state} />
            <Field name="title" label="Job title (optional)" autoComplete="off" state={state} />
            <div className="emp-wide">
              <Field name="email" label="Email (optional)" type="email" inputMode="email" autoComplete="off" autoFocus={focus === "email"} state={state} />
            </div>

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
              <Field key="salary" name="salary" label="Annual salary ($)" inputMode="decimal" required className="num" autoFocus={focus === "pay"} state={state} />
            ) : (
              <Field key="hourly" name="hourly" label={casual ? "Base hourly rate ($, before casual loading)" : "Hourly rate ($)"} inputMode="decimal" required className="num" autoFocus={focus === "pay"} state={state} />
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
            <Field
              name="tfn"
              label={employee && employee.tfn !== "none" ? "New TFN (optional)" : "TFN (optional)"}
              inputMode="numeric"
              autoComplete="off"
              autoFocus={focus === "tfn"}
              hint={employee && employee.tfn !== "none" ? `On file: ${employee.tfnMask}. Leave blank to keep it.` : "9 digits. Blank means no TFN quoted yet."}
              state={state}
            />

            <Field name="fund" label="Super fund (optional)" autoComplete="off" autoFocus={focus === "fund"} state={state} />
            <Field name="member" label="Member number (optional)" autoComplete="off" state={state} />
          </div>
          <p className="muted small emp-foot-note">
            {employee
              ? hasRun
                ? "They are in the open pay run: a change to their pay or TFN puts it back to draft."
                : "Changes apply from the next pay run."
              : hasRun
                ? "They join the current pay run, which goes back to draft. Enter their hours there."
                : "They are included when you generate the next pay run."}
          </p>
          <div className="emp-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <SubmitButton className="btn btn-primary" pendingText={employee ? "Saving…" : "Adding…"}>
              {employee ? "Save changes" : "Add employee"}
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}
