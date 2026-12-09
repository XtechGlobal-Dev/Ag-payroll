"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { INCOME_TYPES, type PayeeType } from "@server/payroll";
import { sendInviteAction } from "@/app/employee-actions";
import { SessionWatch } from "@/components/shell/SessionWatch";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

/** The ATO's pages the form points to. */
const ATO_EMPLOYEE_OR_CONTRACTOR = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/employee-or-independent-contractor";
const ATO_INCOME_TYPES = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/single-touch-payroll/reporting-the-amounts-you-have-paid/income-types";

const CHOICES: readonly [PayeeType, string, string][] = [
  ["employee", "Employee", "An employee works in your business and is part of it"],
  ["contractor", "Contractor", "A contractor runs their own business"],
];

/** What the invited person fills in themselves; the tax line depends on who they are. */
const provides = (payee: PayeeType): readonly [DuoName, string, string][] => [
  ["person", "Personal details", "Address and contact information"],
  ["clip", "Tax details", payee === "contractor" ? "ABN or Tax File Number" : "Tax File Number and tax details"],
  ["wallet", "Superannuation", "Fund details and member number"],
  ["bank", "Bank details", "Account details and BSB number"],
];

const Ext = () => <Duo name="ext" size={13} stroke={2.2} />;

/** One labelled input: its hint, or what was wrong with it at the last Send invite. What was typed comes back. */
function Text({ name, label, optional, hint, state, ...rest }: { name: string; label: string; optional?: boolean; hint?: string; state: FormState } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  const id = useId();
  const errors = state.fieldErrors?.[name];
  return (
    <div className="inv-field">
      <label htmlFor={id}>
        {label}
        {optional && <span> (optional)</span>}
      </label>
      <input
        id={id}
        name={name}
        className={`inv-input${errors ? " invalid" : ""}`}
        defaultValue={state.values?.[name]}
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
 * "Learn about the … experience": there is no guide yet (it arrives with self-onboarding), so the link opens a
 * small note that says so instead of a page.
 */
function ExperienceNote({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <span className="inv-soon" ref={wrap}>
      <button ref={button} type="button" className="inv-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {children}
        <Ext />
      </button>
      {open && (
        <span className="inv-pop" role="status">
          <b>Not available yet</b>
          <span>This guide arrives with self-onboarding.</span>
        </span>
      )}
    </span>
  );
}

/**
 * The self-onboarding invite (/o/[id]/employees/invite), laid out as the user's two design images (2026-12-09): a
 * page of its own with no side bar: a top bar (close, what this is, the business, the logo), the form in a centred
 * column (the payee's details, the onboarding contact person, how self-onboarding works) and a bar at the foot
 * with "Send invite". Choosing Employee or Contractor changes the words and the income types.
 *
 * The form is checked on the server, but no invite is sent or saved: Payroll has no self-onboarding portal and no
 * email provider yet, and the page says so after "Send invite". `companyId` is the business (Accountant Genie
 * client id); `today` is the server's date, the earliest due date.
 */
export function InvitePage({
  companyId,
  businessName,
  backHref,
  today,
  payee: startPayee,
  userId,
  send = sendInviteAction,
}: {
  companyId: string;
  businessName: string;
  /** The Employees page's Onboarding tab, where this was opened from. */
  backHref: string;
  today: string;
  payee: PayeeType;
  /** The signed-in person, for the sign-in watch (this page has no side bar to carry it). */
  userId: string;
  /** What "Send invite" calls (the server action). */
  send?: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, sending] = useActionState(send, EMPTY_FORM);
  const [payee, setPayee] = useState<PayeeType>(startPayee);
  const [income, setIncome] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const incomeId = useId();

  // After "Send invite": go to the first field that needs fixing, or to the answer.
  useEffect(() => {
    if (state.fieldErrors) form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    else if (state.notice || state.error) note.current?.focus();
  }, [state]);

  const choose = (v: PayeeType) => {
    if (v === payee) return;
    setPayee(v);
    setIncome(""); // the income types differ
    const next = new URLSearchParams(window.location.search);
    if (v === "contractor") next.set("type", v);
    else next.delete("type");
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  const who = payee;
  const an = payee === "employee" ? "an employee" : "a contractor";
  const Who = payee === "employee" ? "Employee" : "Contractor";
  const incomeErr = state.fieldErrors?.income;

  return (
    <div className="inv">
      <header className="inv-top">
        <Link className="inv-close" href={backHref} aria-label="Close and go back to Employees" title="Close">
          <Duo name="x" size={17} stroke={2.2} />
        </Link>
        <p className="inv-what">
          <b>{Who} self-onboarding</b>
          <span>{businessName}</span>
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
        <img className="inv-logo" src="/images/logo-full.png" alt="Accountant Genie" width={84} height={32} />
      </header>

      {/* sent from here, not as the form's action: that would clear the form after every Send invite */}
      <form
        ref={form}
        className="inv-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (sending) return;
          const data = new FormData(e.currentTarget);
          startTransition(() => action(data));
        }}
      >
        <input type="hidden" name="companyId" value={companyId} />
        <main className="inv-main">
          <h1>Invite {an} to self-onboard</h1>
          <p className="inv-lead">Add your {who}&apos;s details, then invite them to self-onboard.</p>

          {(state.notice || state.error) && (
            <div ref={note} className={`inv-note${state.error ? " bad" : ""}`} role={state.error ? "alert" : "status"} tabIndex={-1}>
              <Duo name="alert" size={19} />
              <p>
                {state.error ?? state.notice}{" "}
                {state.notice && (
                  <Link className="inv-link" href={backHref}>
                    Back to Add employees
                  </Link>
                )}
              </p>
            </div>
          )}

          <section className="inv-card" aria-labelledby="inv-details">
            <h2 id="inv-details">{Who} details</h2>
            <a className="inv-link" href={ATO_EMPLOYEE_OR_CONTRACTOR} target="_blank" rel="noreferrer">
              Check if your payee is an employee or contractor
              <Ext />
              <span className="sr"> (opens the ATO website in a new tab)</span>
            </a>

            <fieldset className="inv-set">
              <legend>Employee type</legend>
              <div className="inv-choices">
                {CHOICES.map(([value, label, sub]) => (
                  <label key={value} className="inv-choice">
                    <input type="radio" name="payee" value={value} checked={payee === value} onChange={() => choose(value)} />
                    <span>
                      <b>{label}</b>
                      <small>{sub}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="inv-field">
              <label htmlFor={incomeId}>Income type</label>
              <select
                id={incomeId}
                name="income"
                className={`inv-input inv-select${incomeErr ? " invalid" : ""}${income ? "" : " blank"}`}
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                aria-invalid={incomeErr ? true : undefined}
                aria-describedby={`${incomeId}-hint`}
              >
                <option value="">Select income type</option>
                {INCOME_TYPES[payee].map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
              {incomeErr && <span className="inv-err">{incomeErr[0]}</span>}
              <span className="inv-hint" id={`${incomeId}-hint`}>
                This sets which pay items they can have and which tax details you need.{" "}
                <a className="inv-link" href={ATO_INCOME_TYPES} target="_blank" rel="noreferrer">
                  Learn about income types
                  <Ext />
                  <span className="sr"> (opens the ATO website in a new tab)</span>
                </a>
              </span>
            </div>

            <div className="inv-two">
              <Text name="first" label="First name" state={state} />
              <Text name="last" label="Last name" state={state} />
              <Text name="email" label="Email" type="email" inputMode="email" hint="Use their personal email, as the invite goes here" state={state} />
              <Text name="due" label="Due date for self-onboarding" type="date" min={today} hint="They need to finish by this date" state={state} />
            </div>
          </section>

          <section className="inv-card" aria-labelledby="inv-contact">
            <h2 id="inv-contact">Onboarding contact person</h2>
            <p className="inv-sub">Give your {who} someone to contact if they have questions.</p>
            <div className="inv-two">
              <Text name="cfirst" label="First name" optional state={state} />
              <Text name="clast" label="Last name" optional state={state} />
              <Text name="cemail" label="Email" optional type="email" inputMode="email" state={state} />
              <Text name="cphone" label="Phone number" optional type="tel" inputMode="tel" state={state} />
            </div>
          </section>

          <section className="inv-how" aria-labelledby="inv-how">
            <h2 id="inv-how">How your {who} will self-onboard</h2>
            <p>
              They get an email with a secure link to start online. <ExperienceNote>Learn about the {who} experience</ExperienceNote>
            </p>
            <h3>Information they&apos;ll provide</h3>
            <ul className="inv-gives">
              {provides(payee).map(([icon, label, sub]) => (
                <li key={label}>
                  <span className="inv-ic">
                    <Duo name={icon} size={18} />
                  </span>
                  <span>
                    <b>{label}</b>
                    <small>{sub}</small>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </main>

        <div className="inv-foot">
          <button type="submit" className="bbtn primary inv-send" disabled={sending} aria-disabled={sending}>
            {sending ? "Checking…" : "Send invite"}
          </button>
        </div>
      </form>
      <SessionWatch userId={userId} />
    </div>
  );
}
