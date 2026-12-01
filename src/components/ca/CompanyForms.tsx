"use client";

import { useActionState, useEffect, useState } from "react";
import { addCompanyAction, resendInviteAction } from "@/app/ca/companies/actions";
import { Field, FormMessage, PASSWORD_HINT, PasswordField, SubmitButton } from "@/components/auth/fields";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

/**
 * While no email provider is connected, the invite is not really sent, so the sign-in details are shown here
 * once for the CA to pass on. They are not stored in the page and disappear on the next submit or reload.
 */
function SignInDetails({ reveal, compact = false }: { reveal: NonNullable<FormState["reveal"]>; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const loginUrl = typeof window === "undefined" ? "/login" : `${window.location.origin}/login`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Sign in: ${loginUrl}\nEmail: ${reveal.email}\nTemporary password: ${reveal.password}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className={`signin-details${compact ? " compact" : ""}`} role="status">
      {!compact && (
        <div className="sd-row">
          <span>Sign in</span>
          <b>{loginUrl}</b>
        </div>
      )}
      <div className="sd-row">
        <span>Email</span>
        <b>{reveal.email}</b>
      </div>
      <div className="sd-row">
        <span>Temporary password</span>
        <b className="sd-pass">{reveal.password}</b>
      </div>
      <div className="sd-foot">
        <button type="button" className="btn btn-sm" onClick={copy}>
          {copied ? "Copied" : "Copy sign-in details"}
        </button>
        <small>Shown once. They choose their own password at first sign in; this one expires in 7 days.</small>
      </div>
    </div>
  );
}

export function AddCompanyForm() {
  const [state, action] = useActionState(addCompanyAction, EMPTY_FORM);
  // "Set the temporary password myself": off by default (TAXUP makes a strong one); back off after each company is added.
  const [setOwn, setSetOwn] = useState(false);
  // React resets the form's inputs after every submit; re-draw the checkbox from state each time so it never drifts.
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (state.notice) setSetOwn(false);
    else if (state.values?.setPassword === "on") setSetOwn(true);
    setRound((r) => r + 1);
  }, [state]);

  return (
    <form action={action} className="auth-form" noValidate>
      <FormMessage state={state} />
      {state.reveal && <SignInDetails reveal={state.reveal} />}
      <Field name="companyName" label="Company name" required state={state} />
      <Field name="abn" label="ABN (optional)" inputMode="numeric" hint="11 digits, e.g. 51 824 753 556" state={state} />
      <Field name="contactName" label="Contact person" autoComplete="off" required state={state} />
      <Field name="email" label="Contact email" type="email" autoComplete="off" required hint="Their sign-in details are emailed here." state={state} />
      <div className="temp-pass">
        {/* The choice is sent from state, not from the checkbox, so a form reset can't drop it. */}
        <input type="hidden" name="setPassword" value={setOwn ? "on" : ""} />
        <label className="check">
          <input key={round} type="checkbox" defaultChecked={setOwn} onChange={(ev) => setSetOwn(ev.target.checked)} />
          Set the temporary password myself
        </label>
        {setOwn ? (
          <PasswordField
            name="tempPassword"
            label="Temporary password"
            autoComplete="new-password"
            required
            hint={`${PASSWORD_HINT} They must change it at first sign in, and it stops working after 7 days.`}
            state={state}
          />
        ) : (
          <span className="field-hint">TAXUP makes a strong one-time password. They choose their own at first sign in.</span>
        )}
      </div>
      <SubmitButton pendingText="Adding…">Add company &amp; send invite</SubmitButton>
    </form>
  );
}

export function ResendInviteButton({ companyId }: { companyId: string }) {
  const [state, action] = useActionState(resendInviteAction, EMPTY_FORM);
  return (
    <form action={action} className="resend-cell">
      <input type="hidden" name="companyId" value={companyId} />
      <SubmitButton className="btn btn-sm" pendingText="Sending…">
        Resend invite
      </SubmitButton>
      {(state.error || state.notice) && <span className={state.error ? "tfn-bad" : "tfn-ok"}>{state.error ?? state.notice}</span>}
      {state.reveal && <SignInDetails reveal={state.reveal} compact />}
    </form>
  );
}
