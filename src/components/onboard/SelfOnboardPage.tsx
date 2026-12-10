"use client";

import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  AU_STATES,
  checkOnboardStep,
  dayMonthYear,
  GENDERS,
  latestBirthDay,
  maskAccount,
  maskTfn,
  ONBOARD_INPUTS,
  ONBOARD_STEPS,
  SALUTATIONS,
  showBsb,
  STATE_NAME,
  stepOfErrors,
  type OnboardStep,
} from "@server/payroll";
import { submitOnboardAction } from "@/app/onboard-actions";
import { DatePicker } from "@/components/ui/DatePicker";
import { Duo } from "@/components/ui/duo-icons";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

const ATO_RESIDENCY = "https://www.ato.gov.au/individuals-and-families/coming-to-australia-or-going-overseas/your-tax-residency";
const ATO_TFN = "https://www.ato.gov.au/individuals-and-families/tax-file-number";

type Values = Record<string, string>;
type Errors = Record<string, string[]>;

const Ext = () => <Duo name="ext" size={13} stroke={2.2} />;
const TickMark = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.4 8.4l3 3 6.2-6.6" />
  </svg>
);

/** The page's frame: a top bar with what this is, the business and the logo, as on the firm's invite page. */
function Frame({ business, children }: { business?: string; children: ReactNode }) {
  return (
    <div className="inv onb">
      <header className="inv-top">
        <p className="inv-what">
          <b>Your payroll details</b>
          {business && <span>{business}</span>}
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
        <img className="inv-logo" src="/images/logo-full.png" alt="Accountant Genie" width={84} height={32} />
      </header>
      {children}
    </div>
  );
}

/** A link that opens nothing. One answer for every reason, so it tells a stranger nothing. */
export function OnboardGone() {
  return (
    <Frame>
      <main className="inv-main onb-end">
        <span className="onb-badge off">
          <Duo name="alert" size={26} />
        </span>
        <h1>This link doesn&apos;t work any more</h1>
        <p>It may have been replaced by a newer one, or your details may already be on file. Ask the person who invited you for a new link.</p>
      </main>
    </Frame>
  );
}

/** Their details have been sent. Nothing they typed is shown again. */
export function OnboardDone({ first, business }: { first: string; business: string }) {
  return (
    <Frame business={business}>
      <main className="inv-main onb-end">
        <span className="onb-badge">
          <svg width="28" height="28" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.4 8.4l3 3 6.2-6.6" />
          </svg>
        </span>
        <h1>Thanks, {first}. Your details are sent</h1>
        <p>
          {business} has them now and will check them before your first pay. To change something, get in touch with them directly: this page can&apos;t be used again. You can close it.
        </p>
      </main>
    </Frame>
  );
}

/**
 * An invited person's own page (`/onboard/…`, user request 2026-12-09): their payroll details in five steps
 * (personal, tax, superannuation, bank, then check and send), in the look of the firm's invite page. They are
 * not signed in; the link's secret travels with the send and is checked on the server.
 *
 * Nothing is kept until "Send my details": what is typed lives in this page only, never in the browser's storage,
 * because it includes a tax file number and a bank account. Each step is checked before the next opens
 * (`checkOnboardStep`, the same rules the server applies). After the send the page only says thanks.
 */
export function SelfOnboardPage({
  org,
  invite,
  secret,
  business,
  today,
  due,
  start,
  contact,
  send = submitOnboardAction,
}: {
  /** The business (Accountant Genie client id) and the invite, as in the link. */
  org: string;
  invite: string;
  secret: string;
  business: string;
  /** yyyy-mm-dd, from the server. */
  today: string;
  /** The day they need to finish by, yyyy-mm-dd. */
  due: string;
  /** What the firm already typed about them. */
  start: { first: string; last: string; email: string };
  /** Who they can ask, when the firm gave someone. */
  contact: { name: string; email: string; phone: string } | null;
  /** What "Send my details" calls (a prop so a preview page can pass one). */
  send?: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, sending] = useActionState(send, EMPTY_FORM);
  const [v, setV] = useState<Values>(() => ({ ...Object.fromEntries(ONBOARD_INPUTS.map((f) => [f, ""])), ...start }));
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState<OnboardStep>("personal");
  const [touched, setTouched] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  const card = useRef<HTMLElement>(null);
  const moved = useRef(false);
  const seen = useRef<FormState>(EMPTY_FORM);

  const at = ONBOARD_STEPS.findIndex((s) => s.key === step);
  const set = (name: string, value: string) => {
    setV((cur) => ({ ...cur, [name]: value }));
    setTouched(true);
    if (errors[name]) setErrors(({ [name]: _gone, ...rest }) => rest);
  };
  const go = (to: OnboardStep) => {
    moved.current = true;
    setStep(to);
  };

  // A new step: its heading takes the focus and comes into view. A refused step: its first marked field does.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const bad = card.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    (bad ?? head.current)?.focus();
    window.scrollTo({ top: 0 });
  }, [step, errors]);

  // The server refused the send: open the first step with something wrong.
  useEffect(() => {
    if (state === seen.current) return;
    seen.current = state;
    if (!state.fieldErrors) return;
    setErrors(state.fieldErrors);
    moved.current = true;
    setStep(stepOfErrors(state.fieldErrors));
  }, [state]);

  // Leaving with details typed and not sent: the browser asks first.
  const done = state.notice === "sent";
  useEffect(() => {
    if (!touched || done) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [touched, done]);

  if (done) return <OnboardDone first={v.first || start.first} business={business} />;

  const next = () => {
    const found = checkOnboardStep(step, v, today);
    moved.current = true;
    if (Object.keys(found).length) return setErrors(found);
    setErrors({});
    setStep(ONBOARD_STEPS[at + 1].key);
  };
  const submit = () => {
    if (sending) return;
    const found = checkOnboardStep("check", v, today);
    if (Object.keys(found).length) {
      moved.current = true;
      return setErrors(found);
    }
    const data = new FormData();
    data.set("org", org);
    data.set("invite", invite);
    data.set("secret", secret);
    // a number typed and then ticked off ("I don't have one yet") is not sent at all
    const skip = new Set([...(v.notfn === "on" ? ["tfn"] : []), ...(v.nofund === "on" ? ["fund", "member"] : [])]);
    for (const name of ONBOARD_INPUTS) data.set(name, skip.has(name) ? "" : v[name]);
    startTransition(() => action(data));
  };

  const f = { v, set, errors };
  const yes = (name: string) => (v[name] === "yes" ? "Yes" : v[name] === "no" ? "No" : "");
  const address = [v.addr1, v.addr2, [v.suburb, v.state, v.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <Frame business={business}>
      <form
        className="inv-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === "check") submit();
          else next();
        }}
      >
        <main className="inv-main">
          <h1>Hi {start.first}</h1>
          <p className="inv-lead">
            {business} needs your payroll details by {dayMonthYear(due)}. It takes about five minutes. Nothing is kept until you send it at the end, so finish in one go.
          </p>

          <ol className="onb-steps" aria-label="Steps">
            {ONBOARD_STEPS.map((s, i) => (
              <li key={s.key} className={i < at ? "done" : i === at ? "on" : undefined} aria-current={i === at ? "step" : undefined}>
                {/* a step already passed can be opened again */}
                <button type="button" disabled={i >= at} onClick={() => go(s.key)} aria-label={`Step ${i + 1}: ${s.label}${i < at ? ", done" : ""}`}>
                  <i>{i < at ? <TickMark /> : i + 1}</i>
                  <span>{s.short}</span>
                </button>
              </li>
            ))}
          </ol>

          {state.error && !state.fieldErrors && (
            <div className="inv-note bad" role="alert">
              <Duo name="alert" size={19} />
              <p>{state.error}</p>
            </div>
          )}

          <section className="inv-card" ref={card} aria-labelledby="onb-step">
            <h2 id="onb-step" ref={head} tabIndex={-1}>
              {ONBOARD_STEPS[at].label}
            </h2>

            {step === "personal" && (
              <>
                <div className="inv-two">
                  <Pick {...f} name="salutation" label="Title" optional none="" options={SALUTATIONS.map((t) => [t, t] as const)} />
                  <Text {...f} name="first" label="First name" autoComplete="given-name" />
                  <Text {...f} name="middle" label="Middle name" optional autoComplete="additional-name" />
                  <Text {...f} name="last" label="Last name" autoComplete="family-name" />
                  <Day {...f} name="dob" label="Date of birth" max={latestBirthDay(today)} today={today} />
                  <Pick {...f} name="gender" label="Gender" optional none="Select gender" options={GENDERS.map((g) => [g.code, g.label] as const)} />
                </div>
                <h3 className="onb-sub">Address and contact</h3>
                <div className="inv-two">
                  <Text {...f} name="addr1" label="Street address" autoComplete="address-line1" />
                  <Text {...f} name="addr2" label="Address line 2" optional autoComplete="address-line2" />
                  <Text {...f} name="suburb" label="Suburb" autoComplete="address-level2" />
                  <div className="onb-pair">
                    <Pick {...f} name="state" label="State" none="Select" options={AU_STATES.map((s) => [s, STATE_NAME[s]] as const)} />
                    <Text {...f} name="postcode" label="Postcode" inputMode="numeric" maxLength={4} autoComplete="postal-code" />
                  </div>
                  <Text {...f} name="mobile" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" />
                  <Text {...f} name="phone" label="Other phone number" optional type="tel" inputMode="tel" />
                  <Text {...f} name="email" label="Email" type="email" inputMode="email" autoComplete="email" />
                </div>
                <h3 className="onb-sub">Emergency contact</h3>
                <p className="inv-sub">Someone {business} can call if something happens at work. All optional.</p>
                <div className="inv-two">
                  <Text {...f} name="ename" label="Name" optional />
                  <Text {...f} name="erel" label="Relationship" optional />
                  <Text {...f} name="ephone" label="Phone number" optional type="tel" inputMode="tel" />
                  <Text {...f} name="eemail" label="Email" optional type="email" inputMode="email" />
                </div>
              </>
            )}

            {step === "tax" && (
              <>
                <p className="inv-sub">These are the answers of a tax file number declaration. They set how much tax is taken from your pay.</p>
                <Text
                  {...f}
                  name="tfn"
                  label="Tax file number"
                  inputMode="numeric"
                  maxLength={11}
                  disabled={v.notfn === "on"}
                  hint="9 digits. It is on your ATO letters and in myGov."
                />
                <Tick {...f} name="notfn" label="I don't have a tax file number yet">
                  Until you give one, tax is taken at the highest rate, 47%.{" "}
                  <a className="inv-link" href={ATO_TFN} target="_blank" rel="noreferrer">
                    Apply for a TFN
                    <Ext />
                    <span className="sr"> (opens the ATO website in a new tab)</span>
                  </a>
                </Tick>
                <YesNo {...f} name="resident" label="Are you an Australian resident for tax purposes?">
                  <a className="inv-link" href={ATO_RESIDENCY} target="_blank" rel="noreferrer">
                    Check your tax residency
                    <Ext />
                    <span className="sr"> (opens the ATO website in a new tab)</span>
                  </a>
                </YesNo>
                <YesNo {...f} name="tft" label={`Do you want to claim the tax-free threshold from ${business}?`}>
                  Most people claim it from one employer only: the one that pays them the most. Foreign residents can&apos;t claim it.
                </YesNo>
              </>
            )}

            {step === "super" && (
              <>
                <p className="inv-sub">Where your employer pays your super. Both are on your fund&apos;s statements and in its app.</p>
                <div className="inv-two">
                  <Text {...f} name="fund" label="Super fund name" disabled={v.nofund === "on"} />
                  <Text {...f} name="member" label="Member number" disabled={v.nofund === "on"} />
                </div>
                <Tick {...f} name="nofund" label="I don't have a super fund yet">
                  {business} will get in touch with you about a fund.
                </Tick>
              </>
            )}

            {step === "bank" && (
              <>
                <p className="inv-sub">The account your pay goes into.</p>
                <Text {...f} name="bname" label="Account name" hint="The name the account is in, as your bank shows it" />
                <div className="inv-two">
                  <Text {...f} name="bsb" label="BSB" inputMode="numeric" maxLength={7} hint="6 digits, like 062-000" />
                  <Text {...f} name="bacc" label="Account number" inputMode="numeric" maxLength={12} />
                </div>
              </>
            )}

            {step === "check" && (
              <>
                <p className="inv-sub">Check your details. You can send them once, so change anything that isn&apos;t right first.</p>
                <Summary title="Personal details" onChange={() => go("personal")}>
                  <Line label="Name">{[v.salutation, v.first, v.middle, v.last].filter(Boolean).join(" ")}</Line>
                  <Line label="Date of birth">{v.dob && dayMonthYear(v.dob)}</Line>
                  <Line label="Address">{address}</Line>
                  <Line label="Mobile">{v.mobile}</Line>
                  <Line label="Email">{v.email}</Line>
                  {v.ename && <Line label="Emergency contact">{[v.ename, v.erel, v.ephone].filter(Boolean).join(", ")}</Line>}
                </Summary>
                <Summary title="Tax details" onChange={() => go("tax")}>
                  <Line label="Tax file number">{v.notfn === "on" ? "Not given yet" : maskTfn(v.tfn)}</Line>
                  <Line label="Australian resident for tax">{yes("resident")}</Line>
                  <Line label="Tax-free threshold">{v.tft === "yes" ? "Claimed" : "Not claimed"}</Line>
                </Summary>
                <Summary title="Superannuation" onChange={() => go("super")}>
                  {v.nofund === "on" ? (
                    <Line label="Super fund">No fund yet</Line>
                  ) : (
                    <>
                      <Line label="Super fund">{v.fund}</Line>
                      <Line label="Member number">{v.member}</Line>
                    </>
                  )}
                </Summary>
                <Summary title="Bank details" onChange={() => go("bank")}>
                  <Line label="Account name">{v.bname}</Line>
                  <Line label="BSB">{showBsb(v.bsb.replace(/[\s-]/g, ""))}</Line>
                  <Line label="Account number">{maskAccount(v.bacc.replace(/[\s-]/g, ""))}</Line>
                </Summary>
                <Tick {...f} name="agree" label="The details I have given are true and correct" />
              </>
            )}
          </section>

          {/* with no contact person on the invite, the line still says who to ask: the business itself */}
          <p className="onb-ask">
            Questions? Ask {contact?.name || business}
            {contact?.email && (
              <>
                {" "}
                at <a href={`mailto:${contact.email}`}>{contact.email}</a>
              </>
            )}
            {contact?.phone && (
              <>
                {contact.email ? " or" : ""} on <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>{contact.phone}</a>
              </>
            )}
            .
          </p>
        </main>

        <div className="inv-foot onb-foot">
          {at > 0 && (
            <button type="button" className="bbtn" disabled={sending} onClick={() => go(ONBOARD_STEPS[at - 1].key)}>
              Back
            </button>
          )}
          <span className="onb-count">
            Step {at + 1} of {ONBOARD_STEPS.length}
          </span>
          <button type="submit" className="bbtn primary inv-send" disabled={sending} aria-disabled={sending}>
            {step === "check" ? (sending ? "Sending…" : "Send my details") : "Next"}
          </button>
        </div>
      </form>
    </Frame>
  );
}

/* ---------- the form's parts: each reads and writes the page's own values ---------- */

interface FieldProps {
  v: Values;
  set: (name: string, value: string) => void;
  errors: Errors;
  name: string;
  label: string;
}

function Note({ id, errors, hint }: { id: string; errors?: string[]; hint?: ReactNode }) {
  if (errors)
    return (
      <span className="inv-err" id={`${id}-err`}>
        {errors[0]}
      </span>
    );
  return hint ? (
    <span className="inv-hint" id={`${id}-hint`}>
      {hint}
    </span>
  ) : null;
}

function Text({ v, set, errors, name, label, optional, hint, ...rest }: FieldProps & { optional?: boolean; hint?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "value" | "onChange">) {
  const id = useId();
  const bad = rest.disabled ? undefined : errors[name];
  return (
    <div className="inv-field">
      <label htmlFor={id}>
        {label}
        {optional && <span> (optional)</span>}
      </label>
      <input
        id={id}
        name={name}
        className={`inv-input${bad ? " invalid" : ""}`}
        value={rest.disabled ? "" : v[name]}
        onChange={(e) => set(name, e.target.value)}
        aria-invalid={bad ? true : undefined}
        aria-describedby={bad ? `${id}-err` : hint ? `${id}-hint` : undefined}
        autoComplete="off"
        {...rest}
      />
      <Note id={id} errors={bad} hint={hint} />
    </div>
  );
}

function Pick({ v, set, errors, name, label, optional, none, options }: FieldProps & { optional?: boolean; none: string; options: readonly (readonly [string, string])[] }) {
  const id = useId();
  const bad = errors[name];
  return (
    <div className="inv-field">
      <label htmlFor={id}>
        {label}
        {optional && <span> (optional)</span>}
      </label>
      <select id={id} name={name} className={`inv-input inv-select${bad ? " invalid" : ""}${v[name] ? "" : " blank"}`} value={v[name]} onChange={(e) => set(name, e.target.value)} aria-invalid={bad ? true : undefined} aria-describedby={bad ? `${id}-err` : undefined}>
        <option value="">{none}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      <Note id={id} errors={bad} />
    </div>
  );
}

function Day({ v, set, errors, name, label, max, today }: FieldProps & { max?: string; today: string }) {
  const id = useId();
  const bad = errors[name];
  return (
    <div className="inv-field">
      <label htmlFor={id}>{label}</label>
      <DatePicker id={id} value={v[name]} onChange={(day) => set(name, day)} max={max} today={today} invalid={!!bad} describedBy={bad ? `${id}-err` : undefined} />
      <Note id={id} errors={bad} />
    </div>
  );
}

/** A tick box with a line under it. */
function Tick({ v, set, errors, name, label, children }: FieldProps & { children?: ReactNode }) {
  const id = useId();
  const bad = errors[name];
  return (
    <div className="onb-tick">
      <label>
        <input type="checkbox" name={name} checked={v[name] === "on"} onChange={(e) => set(name, e.target.checked ? "on" : "")} aria-invalid={bad ? true : undefined} aria-describedby={bad ? `${id}-err` : children ? `${id}-hint` : undefined} />
        <span>{label}</span>
      </label>
      <Note id={id} errors={bad} hint={children} />
    </div>
  );
}

/** A yes or no question, as two cards. */
function YesNo({ v, set, errors, name, label, children }: FieldProps & { children?: ReactNode }) {
  const id = useId();
  const bad = errors[name];
  return (
    <fieldset className="inv-set onb-yn" aria-describedby={bad ? `${id}-err` : children ? `${id}-hint` : undefined}>
      <legend>{label}</legend>
      <div className="inv-choices">
        {(["yes", "no"] as const).map((value) => (
          <label key={value} className="inv-choice">
            <input type="radio" name={name} value={value} checked={v[name] === value} onChange={() => set(name, value)} aria-invalid={bad ? true : undefined} />
            <span>
              <b>{value === "yes" ? "Yes" : "No"}</b>
            </span>
          </label>
        ))}
      </div>
      <Note id={id} errors={bad} hint={children} />
    </fieldset>
  );
}

function Summary({ title, onChange, children }: { title: string; onChange: () => void; children: ReactNode }) {
  return (
    <div className="onb-sum">
      <div className="onb-sum-h">
        <h3>{title}</h3>
        <button type="button" className="inv-link" onClick={onChange}>
          Change<span className="sr"> {title.toLowerCase()}</span>
        </button>
      </div>
      <dl>{children}</dl>
    </div>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children || <span className="emp-none">Not given</span>}</dd>
    </div>
  );
}
