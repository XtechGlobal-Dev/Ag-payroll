"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  changePasswordAction,
  forgotPasswordAction,
  loginAction,
  resendOtpAction,
  resetPasswordAction,
  signupAction,
  verifyEmailAction,
  verifyResetOtpAction,
} from "@/app/(auth)/actions";
import { EMPTY_FORM } from "@/lib/form-state";
import { Field, FormMessage, PASSWORD_HINT, PasswordField, SubmitButton } from "./fields";

export function LoginForm({ notice }: { notice?: string }) {
  const [state, action] = useActionState(loginAction, notice ? { notice } : EMPTY_FORM);
  return (
    <form action={action} className="auth-form" noValidate>
      <FormMessage state={state} />
      <Field name="email" label="Email" type="email" autoComplete="email" required autoFocus state={state} />
      <PasswordField name="password" label="Password" autoComplete="current-password" required state={state} />
      <div className="auth-row">
        <Link href="/forgot-password">Forgot password?</Link>
      </div>
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}

export function SignupForm() {
  const [state, action] = useActionState(signupAction, EMPTY_FORM);
  return (
    <form action={action} className="auth-form" noValidate>
      <FormMessage state={state} />
      <Field name="name" label="Your name" autoComplete="name" required autoFocus state={state} />
      <Field name="firmName" label="Practice / firm name" autoComplete="organization" required state={state} />
      <Field name="email" label="Work email" type="email" autoComplete="email" required state={state} />
      <PasswordField name="password" label="Password" autoComplete="new-password" required hint={PASSWORD_HINT} state={state} />
      <PasswordField name="confirm" label="Confirm password" autoComplete="new-password" required state={state} />
      <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
    </form>
  );
}

/** "Enter OTP" screen, used for email verification and for forgot password. */
export function OtpForm({ purpose }: { purpose: "verify_email" | "reset_password" }) {
  const [state, action] = useActionState(purpose === "verify_email" ? verifyEmailAction : verifyResetOtpAction, EMPTY_FORM);
  const [resendState, resend] = useActionState(resendOtpAction, EMPTY_FORM);
  return (
    <>
      <form action={action} className="auth-form" noValidate>
        <FormMessage state={state} />
        <Field
          name="code"
          label="6-digit code"
          className="otp-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          required
          autoFocus
          state={state}
        />
        <SubmitButton pendingText="Checking…">{purpose === "verify_email" ? "Verify email" : "Continue"}</SubmitButton>
      </form>
      <form action={resend} className="auth-resend">
        <input type="hidden" name="purpose" value={purpose} />
        <FormMessage state={resendState} />
        <span>Didn&apos;t get it?</span>
        <SubmitButton className="btn-link" pendingText="Sending…">
          Send a new code
        </SubmitButton>
      </form>
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, EMPTY_FORM);
  return (
    <form action={action} className="auth-form" noValidate>
      <FormMessage state={state} />
      <Field name="email" label="Email" type="email" autoComplete="email" required autoFocus state={state} />
      <SubmitButton pendingText="Sending code…">Send code</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(resetPasswordAction, EMPTY_FORM);
  return (
    <form action={action} className="auth-form" noValidate>
      <FormMessage state={state} />
      <PasswordField name="password" label="New password" autoComplete="new-password" required autoFocus hint={PASSWORD_HINT} state={state} />
      <PasswordField name="confirm" label="Confirm new password" autoComplete="new-password" required state={state} />
      <SubmitButton pendingText="Saving…">Save new password</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm({ temporary }: { temporary: boolean }) {
  const [state, action] = useActionState(changePasswordAction, EMPTY_FORM);
  return (
    <form action={action} className="auth-form" noValidate>
      <FormMessage state={state} />
      <PasswordField
        name="current"
        label={temporary ? "Temporary password (from the email)" : "Current password"}
        autoComplete="current-password"
        required
        autoFocus
        state={state}
      />
      <PasswordField name="password" label="New password" autoComplete="new-password" required hint={PASSWORD_HINT} state={state} />
      <PasswordField name="confirm" label="Confirm new password" autoComplete="new-password" required state={state} />
      <SubmitButton pendingText="Saving…">Save password</SubmitButton>
    </form>
  );
}
