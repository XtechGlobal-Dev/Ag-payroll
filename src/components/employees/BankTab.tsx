"use client";

import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { EmployeeFile } from "@server/payroll";
import { setBankAction } from "@/app/employee-actions";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

/** One labelled box of the bank form: its hint, or what was wrong with it at the last Save. */
function Box({ name, label, hint, state, ...rest }: { name: string; label: string; hint?: string; state: FormState } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  const id = useId();
  const errors = state.fieldErrors?.[name];
  return (
    <div className="inv-field">
      <div className="edt-lab">
        <label htmlFor={id}>{label}</label>
      </div>
      <input
        id={id}
        name={name}
        className={`inv-input${errors ? " invalid" : ""}`}
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? `${id}-err` : hint ? `${id}-hint` : undefined}
        autoComplete="off"
        {...rest}
      />
      {errors ? (
        <span className="inv-err" id={`${id}-err`}>
          {errors[0]}
        </span>
      ) : (
        hint && (
          <span className="inv-hint" id={`${id}-hint`}>
            {hint}
          </span>
        )
      )}
    </div>
  );
}

/**
 * An employee's Bank accounts tab (2026-12-09, with self-onboarding): the account they are paid into. It arrives
 * with what they sent from their own page, or is typed here ("Add account" / "Change"). The account number is
 * never sent to the browser whole, only its last three digits, so Change leaves that box empty and a blank keeps
 * the number on file. "Remove account" asks first. Payroll only keeps the account: it makes no payments. People
 * who can only look see the account and no buttons.
 */
export function BankTab({
  companyId,
  employeeId,
  name,
  bank,
  canEdit,
  say,
  save = setBankAction,
}: {
  companyId: string;
  employeeId: string;
  /** The employee's name, for the words. */
  name: string;
  bank: EmployeeFile["bank"];
  canEdit: boolean;
  /** The page's toast. */
  say: (msg: string) => void;
  /** The form's action (a prop so a preview page can pass one without the sign-in). */
  save?: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [sent, action, saving] = useActionState(save, EMPTY_FORM);
  const [editing, setEditing] = useState(false);
  /** The answer that was on screen when the form was last opened: its messages belong to the try before. */
  const [stale, setStale] = useState<FormState>(EMPTY_FORM);
  const open = () => {
    setStale(sent);
    setEditing(true);
  };
  const [asking, setAsking] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const ids = useId();

  // the server's answer: a saved or removed account closes the form; a refused one goes to the first wrong box
  useEffect(() => {
    if (sent.notice) {
      say(sent.notice);
      setEditing(false);
      setAsking(false);
    } else if (sent.fieldErrors) form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new answer from the server matters
  }, [sent]);
  useEffect(() => {
    if (editing) form.current?.querySelector<HTMLElement>("input:not([type=hidden])")?.focus();
  }, [editing]);
  // Remove's question closes on Escape
  useEffect(() => {
    if (!asking) return;
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && !saving && setAsking(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking, saving]);

  const remove = () => {
    const data = new FormData();
    data.set("companyId", companyId);
    data.set("id", employeeId);
    data.set("remove", "on");
    startTransition(() => action(data));
  };
  // what was typed stays in the boxes after a refused Save (the form is sent by hand, so React doesn't clear it)
  const shown: FormState = sent !== stale ? sent : EMPTY_FORM;

  return (
    <div className="edt-card" aria-busy={saving}>
      <div className="edt-card-h edt-head">
        <h3>Bank accounts</h3>
        {canEdit && !editing && bank && (
          <button type="button" className="bbtn" onClick={open}>
            Change
          </button>
        )}
      </div>

      {editing ? (
        <form
          ref={form}
          className="edt-bank"
          noValidate
          onSubmit={(ev) => {
            ev.preventDefault();
            if (saving) return;
            const data = new FormData(ev.currentTarget);
            startTransition(() => action(data));
          }}
        >
          <input type="hidden" name="companyId" value={companyId} />
          <input type="hidden" name="id" value={employeeId} />
          {shown.error && (
            <p className="edt-msg" role="alert">
              {shown.error}
            </p>
          )}
          <div className="edt-bank-fields">
            <Box name="bname" label="Account name" defaultValue={bank?.name ?? name} maxLength={60} hint="The name the account is in" state={shown} />
            <Box name="bsb" label="BSB" defaultValue={bank?.bsb ?? ""} inputMode="numeric" maxLength={7} placeholder="000-000" hint="6 digits" state={shown} />
            <Box
              name="bacc"
              label="Account number"
              inputMode="numeric"
              maxLength={12}
              placeholder={bank ? bank.account : ""}
              hint={bank ? `Leave it empty to keep the number ending ${bank.account.slice(-3)}` : "4 to 10 digits"}
              state={shown}
            />
          </div>
          <div className="edt-actions">
            {bank && (
              <button type="button" className="bbtn danger" disabled={saving} onClick={() => setAsking(true)}>
                Remove account
              </button>
            )}
            <span />
            <button type="button" className="bbtn" disabled={saving} onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="submit" className="bbtn primary" disabled={saving} aria-disabled={saving}>
              {saving && !asking ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      ) : bank ? (
        <div className="edt-list">
          <dl>
            <div className="edt-row">
              <dt>Account name</dt>
              <dd>{bank.name}</dd>
            </div>
            <div className="edt-row">
              <dt>BSB</dt>
              <dd>
                <span className="num">{bank.bsb}</span>
              </dd>
            </div>
            <div className="edt-row">
              <dt>Account number</dt>
              <dd>
                <span className="num">{bank.account}</span>
                <small>Only the last three digits are shown.</small>
              </dd>
            </div>
          </dl>
          <p className="edt-foot">Payroll keeps this account on {name}&apos;s file. It doesn&apos;t send payments: pay their net pay from your own bank.</p>
        </div>
      ) : (
        <div className="biz-empty edt-void">
          <b>No bank account on file</b>
          <span>{canEdit ? `Add the account ${name} is paid into.` : `The account ${name} is paid into hasn't been added yet.`}</span>
          {canEdit && (
            <button type="button" className="bbtn primary emp-empty-add" onClick={open}>
              Add account
            </button>
          )}
        </div>
      )}

      {asking &&
        createPortal(
          <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && !saving && setAsking(false)}>
            <div className="gen-modal edt-ask" role="alertdialog" aria-modal="true" aria-labelledby={`${ids}-ask`} aria-describedby={`${ids}-ask-d`}>
              <h3 id={`${ids}-ask`}>Remove {name}&apos;s bank account?</h3>
              <p id={`${ids}-ask-d`}>The account comes off their file. You can add one again at any time.</p>
              {shown.error && (
                <p className="edt-msg" role="alert">
                  {shown.error}
                </p>
              )}
              <div className="edt-ask-foot">
                <button type="button" className="bbtn" autoFocus disabled={saving} onClick={() => setAsking(false)}>
                  Cancel
                </button>
                <button type="button" className="bbtn danger solid" disabled={saving} onClick={remove}>
                  {saving ? "Removing…" : "Remove account"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
