"use client";

/** Form fields for the server-action forms (Add employee). */
import { useId } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/form-state";

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "name"> & {
  name: string;
  label: string;
  hint?: React.ReactNode;
  state: FormState;
};

function Errors({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <ul className="field-error" id={id}>
      {errors.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}

/** Label + input + hint + errors from the last submit. Typed values come back from the server after an error. */
export function Field({ name, label, hint, state, className, ...rest }: InputProps) {
  const id = useId();
  const errors = state.fieldErrors?.[name];
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        className={`input${errors ? " invalid" : ""}${className ? ` ${className}` : ""}`}
        defaultValue={rest.type === "password" ? undefined : state.values?.[name]}
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? `${id}-err` : undefined}
        {...rest}
      />
      {hint && !errors && <span className="field-hint">{hint}</span>}
      <Errors id={`${id}-err`} errors={errors} />
    </div>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (state.error)
    return (
      <p className="auth-msg bad" role="alert">
        {state.error}
      </p>
    );
  if (state.notice)
    return (
      <p className="auth-msg ok" role="status">
        {state.notice}
      </p>
    );
  return null;
}

/** Submit button that shows progress while the server action runs. */
export function SubmitButton({ children, pendingText, className = "btn btn-primary btn-block" }: { children: React.ReactNode; pendingText: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

