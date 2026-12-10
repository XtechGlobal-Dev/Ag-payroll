"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { dayMonthYear, INCOME_TYPES, type PayeeType } from "@server/payroll";
import { sendInviteAction } from "@/app/employee-actions";
import { DatePicker } from "@/components/ui/DatePicker";
import { InviteLink } from "@/components/employees/InviteLink";
import { ARROW_LEFT, Svg } from "@/components/employees/PersonalFields";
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
      <div className="edt-lab">
        <label htmlFor={id}>
          {label}
          {optional && <span> (optional)</span>}
        </label>
      </div>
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

/** One labelled date, with the app's own calendar (`DatePicker`). What was typed comes back after a refused send. */
function Day({ name, label, hint, state, min, today }: { name: string; label: string; hint?: string; state: FormState; min?: string; today: string }) {
  const id = useId();
  const errors = state.fieldErrors?.[name];
  return (
    <div className="inv-field">
      <div className="edt-lab">
        <label htmlFor={id}>{label}</label>
      </div>
      <DatePicker id={id} name={name} defaultValue={state.values?.[name] ?? ""} min={min} today={today} invalid={!!errors} describedBy={errors ? `${id}-err` : hint ? `${id}-hint` : undefined} />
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
 * "Learn about the … experience": there is no guide to link to, so the link opens a small note that says what the
 * invited person sees (an employee), or that there is nothing yet (a contractor).
 */
function ExperienceNote({ payee, children }: { payee: PayeeType; children: ReactNode }) {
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
          {payee === "employee" ? (
            <>
              <b>What they see</b>
              <span>A page of their own, with no sign-in: personal details, tax, super and bank, then a last step to check it all and send. It works on a phone and takes about five minutes.</span>
            </>
          ) : (
            <>
              <b>Not available yet</b>
              <span>Contractors can&apos;t self-onboard in Payroll yet.</span>
            </>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * The self-onboarding invite (/o/[id]/employees/invite), in the app's own frame like the New employee page (user
 * request 2026-12-10, "match our project"; before that a page of its own with no side bar): one card whose first
 * row is the back button, the crumbs and the title, then a section each for the payee's details, the onboarding
 * contact person and how self-onboarding works (its name on the left, its fields on the right), then Cancel and
 * "Send invite". Choosing Employee or Contractor changes the words and the income types.
 *
 * "Send invite" saves an employee's invite, makes their private self-onboarding link and emails it to them
 * (`sendInviteAction`; the mail settings are in `.env`, see server/mail). The page then says what happened to the
 * email (sent; not sent because email isn't set up; refused by the mail server) and shows the link once
 * (`InviteLink`: Copy link, and Email it when Payroll's own email didn't go), with "Go to Onboarding" and "Invite
 * another". A contractor's invite is not saved, and the page
 * says so. `companyId` is the business (Accountant Genie client id); `today` is the server's date, the earliest
 * due date.
 */
export function InvitePage(props: InviteProps) {
  // "Invite another" starts the form again from empty
  const [round, setRound] = useState(0);
  return <InviteForm key={round} {...props} again={() => setRound((n) => n + 1)} />;
}

interface InviteProps {
  companyId: string;
  businessName: string;
  /** The Employees page's Onboarding tab, where this was opened from. */
  backHref: string;
  today: string;
  payee: PayeeType;
  /** Email is set up (`.env`): "Send invite" emails the link. Otherwise the firm passes it on itself. */
  mailOn: boolean;
  /** What "Send invite" calls (the server action). */
  send?: (prev: FormState, formData: FormData) => Promise<FormState>;
}

function InviteForm({
  companyId,
  businessName,
  backHref,
  today,
  payee: startPayee,
  mailOn,
  send = sendInviteAction,
  again,
}: InviteProps & { again: () => void }) {
  const [state, action, sending] = useActionState(send, EMPTY_FORM);
  const [payee, setPayee] = useState<PayeeType>(startPayee);
  const [income, setIncome] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const [due, setDue] = useState("");
  const incomeId = useId();

  // After "Send invite": go to the first field that needs fixing, or to the answer.
  useEffect(() => {
    if (state.link) {
      window.scrollTo(0, 0);
      done.current?.focus();
    } else if (state.fieldErrors) form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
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

  const head = (
    <header className="edt-top">
      <Link href={backHref} className="edt-back" aria-label="Back to Onboarding">
        <Svg d={ARROW_LEFT} size={18} />
      </Link>
      <div className="edt-top-text">
        <nav className="edt-crumbs" aria-label="Breadcrumb">
          <Link href={backHref.split("?")[0]}>Employees</Link>
          <span aria-hidden="true">›</span>
          <Link href={backHref}>Onboarding</Link>
        </nav>
        <h2>Invite {an} to self-onboard</h2>
        {!state.link && <p className="inv-lead">Add your {who}&apos;s details, then invite them to self-onboard.</p>}
      </div>
    </header>
  );

  return (
    <div className="edt inv-page" aria-busy={sending}>
      {state.link && (
        <section className="edt-card">
          {head}
          <div className="inv-done">
            <span className={`inv-done-mark${state.mail === "failed" ? " warn" : ""}`}>
              <Duo name={state.mail === "failed" ? "alert" : "check"} size={26} stroke={state.mail === "failed" ? 1.9 : 2.4} line />
            </span>
            <h3 ref={done} tabIndex={-1}>
              {state.mail === "sent" ? `Invite sent to ${state.notice}` : `${state.notice}’s invite is ready`}
            </h3>
            <p>
              {state.mail === "sent" ? (
                <>
                  <b>An email with their private link went to {state.link.email}.</b> They open it, fill in their details and send them back;
                </>
              ) : (
                <>
                  <b>{state.mail === "failed" ? "The email could not be sent: the mail server refused it." : "No email was sent: email isn't set up for Payroll yet."}</b> Pass this link on to {state.link.name} yourself.
                  They open it, fill in their details and send them back;
                </>
              )}{" "}
              you&apos;ll find them under Onboarding as &quot;Ready to review&quot;.
            </p>
            <InviteLink {...state.link} business={businessName} due={due ? `by ${dayMonthYear(due)}` : ""} emailed={state.mail === "sent"} />
          </div>
          <div className="edt-actions">
            <span />
            <button type="button" className="bbtn" onClick={again}>
              Invite another
            </button>
            <Link className="bbtn primary" href={backHref}>
              Go to Onboarding
            </Link>
          </div>
        </section>
      )}

      {/* sent from here, not as the form's action: that would clear the form after every Send invite */}
      <form
        hidden={!!state.link}
        ref={form}
        className="edt-card"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (sending) return;
          const data = new FormData(e.currentTarget);
          setDue(String(data.get("due") ?? ""));
          startTransition(() => action(data));
        }}
      >
        <input type="hidden" name="companyId" value={companyId} />
        {head}
        {!state.link && (state.notice || state.error) && (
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

        <section className="edt-sec" aria-labelledby="inv-details">
          <div className="edt-side">
            <h4 id="inv-details">{Who} details</h4>
            <a className="inv-link" href={ATO_EMPLOYEE_OR_CONTRACTOR} target="_blank" rel="noreferrer">
              Check if your payee is an employee or contractor
              <Ext />
              <span className="sr"> (opens the ATO website in a new tab)</span>
            </a>
          </div>
          <div className="edt-fields">
            <fieldset className="inv-set edt-full">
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

            <div className="inv-field edt-full">
              <div className="edt-lab">
                <label htmlFor={incomeId}>Income type</label>
              </div>
              <select
                id={incomeId}
                name="income"
                className={`inv-input inv-select${incomeErr ? " invalid" : ""}${income ? "" : " blank"}`}
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                aria-invalid={incomeErr ? true : undefined}
                aria-describedby={`${incomeErr ? `${incomeId}-err ` : ""}${incomeId}-hint`}
              >
                <option value="">Select income type</option>
                {INCOME_TYPES[payee].map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
              {incomeErr && (
                <span className="inv-err" id={`${incomeId}-err`}>
                  {incomeErr[0]}
                </span>
              )}
              <span className="inv-hint" id={`${incomeId}-hint`}>
                This sets which pay items they can have and which tax details you need.{" "}
                <a className="inv-link" href={ATO_INCOME_TYPES} target="_blank" rel="noreferrer">
                  Learn about income types
                  <Ext />
                  <span className="sr"> (opens the ATO website in a new tab)</span>
                </a>
              </span>
            </div>

            <Text name="first" label="First name" state={state} />
            <Text name="last" label="Last name" state={state} />
            <Text name="email" label="Email" type="email" inputMode="email" hint="Use their personal email, as the invite goes here" state={state} />
            <Day name="due" label="Due date for self-onboarding" min={today} today={today} hint="They need to finish by this date" state={state} />
          </div>
        </section>

        <section className="edt-sec" aria-labelledby="inv-contact">
          <div className="edt-side">
            <h4 id="inv-contact">Onboarding contact person</h4>
            <p>Give your {who} someone to contact if they have questions.</p>
          </div>
          <div className="edt-fields">
            <Text name="cfirst" label="First name" optional state={state} />
            <Text name="clast" label="Last name" optional state={state} />
            <Text name="cemail" label="Email" optional type="email" inputMode="email" state={state} />
            <Text name="cphone" label="Phone number" optional type="tel" inputMode="tel" state={state} />
          </div>
        </section>

        <section className="edt-sec" aria-labelledby="inv-how">
          <div className="edt-side">
            <h4 id="inv-how">How your {who} will self-onboard</h4>
          </div>
          <div className="inv-how">
            <p>
              {payee === "employee"
                ? mailOn
                  ? "They get an email with a private link to start online, with no sign-in. You get the same link after Send invite, in case you want to pass it on another way."
                  : "Email isn't set up for Payroll yet, so after Send invite you get a private link to pass on to them. They open it and fill in their details online, with no sign-in."
                : "Contractors can't be added to Payroll yet, so no link is made for them."}{" "}
              <ExperienceNote payee={payee}>Learn about the {who} experience</ExperienceNote>
            </p>
            <h5>Information they&apos;ll provide</h5>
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
          </div>
        </section>

        <div className="edt-actions">
          <span />
          <Link href={backHref} className="bbtn">
            Cancel
          </Link>
          <button type="submit" className="bbtn primary" disabled={sending} aria-disabled={sending}>
            {sending ? "Sending…" : "Send invite"}
          </button>
        </div>
      </form>
    </div>
  );
}
