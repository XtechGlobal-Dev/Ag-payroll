"use client";

import Link from "next/link";
import { startTransition, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { dayMonthYear, INCOME_TYPES, type PayeeType } from "@server/payroll";
import { sendInviteAction } from "@/app/employee-actions";
import { DatePicker } from "@/components/ui/DatePicker";
import { InviteLink } from "@/components/employees/InviteLink";
import { ARROW_LEFT, Svg } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import type { FormState } from "@/lib/form-state";
import { useSave } from "@/lib/use-save";

/** The ATO's pages the form points to. */
const ATO_EMPLOYEE_OR_CONTRACTOR = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/employee-or-independent-contractor";
const ATO_INCOME_TYPES = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/single-touch-payroll/reporting-the-amounts-you-have-paid/income-types";

/** The page's line pictures (24px grid): the design's person, store, briefcase, headset and eye, and the onboarding page's own receipt, fund and bank. */
const ICON = {
  person: (
    <>
      <circle cx="12" cy="8.2" r="3.5" />
      <path d="M5.2 19.6c.7-3.4 3.3-5.3 6.8-5.3s6.1 1.9 6.8 5.3" />
    </>
  ),
  store: (
    <>
      <path d="M4.6 9.6 6 4.8h12l1.4 4.8M4.6 9.6a2.5 2.5 0 0 0 4.9 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 4.9 0M5.8 11.9v7.3h12.4v-7.3" />
      <path d="M10 19.2v-3.9h4v3.9" />
    </>
  ),
  case: (
    <>
      <rect x="3.8" y="7.4" width="16.4" height="11.8" rx="2" />
      <path d="M9 7.4V6a1.4 1.4 0 0 1 1.4-1.4h3.2A1.4 1.4 0 0 1 15 6v1.4M3.8 12.6h16.4" />
    </>
  ),
  headset: (
    <>
      <path d="M4.6 14.2v-2a7.4 7.4 0 0 1 14.8 0v2" />
      <path d="M4.6 13.4h2.2a1 1 0 0 1 1 1v3.2a1 1 0 0 1-1 1H6a1.4 1.4 0 0 1-1.4-1.4zM19.4 13.4h-2.2a1 1 0 0 0-1 1v3.2a1 1 0 0 0 1 1h.8a1.4 1.4 0 0 0 1.4-1.4z" />
    </>
  ),
  eye: (
    <>
      <path d="M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  tax: (
    <>
      <path d="M6.5 3.8h11v16.4l-2.3-1.5-1.8 1.5-1.4-1.3-1.4 1.3-1.8-1.5-2.3 1.5z" />
      <path d="M9.6 8.6h4.8M9.6 12.2h4.8" />
    </>
  ),
  fund: (
    <>
      <ellipse cx="12" cy="6.3" rx="6.3" ry="2.5" />
      <path d="M5.7 6.3v5.7c0 1.4 2.8 2.5 6.3 2.5s6.3-1.1 6.3-2.5V6.3M5.7 12v5.7c0 1.4 2.8 2.5 6.3 2.5s6.3-1.1 6.3-2.5V12" />
    </>
  ),
  bank: <path d="M4.2 9.4 12 4.2l7.8 5.2zM6.6 12.4v4.8M10.2 12.4v4.8M13.8 12.4v4.8M17.4 12.4v4.8M4.6 20h14.8" />,
  tick: <path d="m6.5 12.4 3.6 3.6 7.4-7.8" />,
  // the Update page's two: an identity card (the TFN) and a percent sign (the tax scale)
  id: (
    <>
      <rect x="3.6" y="5.6" width="16.8" height="12.8" rx="2" />
      <circle cx="8.8" cy="11" r="1.9" />
      <path d="M6.2 15.6c.5-1.3 1.4-1.9 2.6-1.9s2.1.6 2.6 1.9M14 10h3.8M14 13.4h3.8" />
    </>
  ),
  // the Review page's clock (when they sent it)
  clock: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.6V12l2.9 1.9" />
    </>
  ),
  percent: (
    <>
      <circle cx="7.6" cy="7.6" r="2.4" />
      <circle cx="16.4" cy="16.4" r="2.4" />
      <path d="M18 6 6 18" />
    </>
  ),
} satisfies Record<string, ReactNode>;

/** One of the page's line pictures (the Update page, built in this page's look, draws them too). */
export const Ico = ({ name, size = 18, stroke = 1.7 }: { name: keyof typeof ICON; size?: number; stroke?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICON[name]}
  </svg>
);

const CHOICES: readonly [PayeeType, string, string, keyof typeof ICON][] = [
  ["employee", "Employee", "Works in your business and is part of it", "case"],
  ["contractor", "Contractor", "Runs their own business", "store"],
];

/** What the invited person fills in themselves; the tax line depends on who they are. */
const provides = (payee: PayeeType): readonly [keyof typeof ICON, string, string][] => [
  ["person", "Personal details", "Address and contact information"],
  ["tax", "Tax details", payee === "contractor" ? "ABN or Tax File Number" : "Tax File Number and tax details"],
  ["fund", "Superannuation", "Fund details and member number"],
  ["bank", "Bank details", "Account details and BSB number"],
];

/** The due date's quick choices, counted from today. */
const SOON: readonly [number, string][] = [
  [3, "In 3 days"],
  [7, "In 1 week"],
  [14, "In 2 weeks"],
];
const addDays = (day: string, n: number): string => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const initials = (name: string) => (name.match(/[A-Za-z0-9]+/g) ?? []).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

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
 * The self-onboarding invite (/o/[id]/employees/invite), built from the user's design images of 2026-12-10 (the
 * Employee and the Contractor states; sizes about a fifth under the images'). In the app's frame, under the
 * business header: the back button, the crumbs, the title and its line on the page itself; then two columns.
 * Left: the "Employee details" card (the Employee / Contractor choice as two cards, the income type, names, email
 * and the due date with its quick choices) and the "Onboarding contact person" card (all optional, with "Use my
 * details"). Right: "How your employee will self-onboard", with a small picture of the invited person's page that
 * follows what is typed (their first name, the contact person). A bar at the foot of the window holds Cancel and
 * "Send invite". Choosing Employee or Contractor changes the words and the income types.
 *
 * "Send invite" saves an employee's invite, makes their private self-onboarding link and emails it to them
 * (`sendInviteAction`; the mail settings are in `.env`, see server/mail). The page then says what happened to the
 * email (sent; not sent because email isn't set up; refused by the mail server) and shows the link once
 * (`InviteLink`: Copy link, and Email it when Payroll's own email didn't go), with "Go to Onboarding" and "Invite
 * another". A contractor's invite is not saved, and the page says so. `companyId` is the business (Accountant
 * Genie client id); `today` is the server's date, the earliest due date.
 */
export function InvitePage(props: InviteProps) {
  // "Invite another" starts the form again from empty
  const [round, setRound] = useState(0);
  return <InviteForm key={round} {...props} again={() => setRound((n) => n + 1)} />;
}

interface InviteProps {
  companyId: string;
  businessName: string;
  /** The business's colour in the header (`businessLook`), for its initials in the picture of the invited person's page. */
  tone?: number;
  /** The signed-in person, for "Use my details". */
  me?: { first: string; last: string; email: string };
  /** The Employees page's Onboarding tab, where this was opened from. */
  backHref: string;
  today: string;
  payee: PayeeType;
  /** Email is set up (`.env`): "Send invite" emails the link. Otherwise the firm passes it on itself. */
  mailOn: boolean;
  /** What "Send invite" calls (the server action). */
  send?: (prev: FormState, formData: FormData) => Promise<FormState>;
}

/** What the picture of their page and the foot bar read from the form as it is typed. */
interface Live {
  first: string;
  last: string;
  email: string;
  cfirst: string;
  clast: string;
  cemail: string;
  cphone: string;
}
const NO_LIVE: Live = { first: "", last: "", email: "", cfirst: "", clast: "", cemail: "", cphone: "" };

function InviteForm({ companyId, businessName, tone = 0, me, backHref, today, payee: startPayee, mailOn, send = sendInviteAction, again }: InviteProps & { again: () => void }) {
  const [state, action, sending] = useSave(send);
  const [payee, setPayee] = useState<PayeeType>(startPayee);
  const [income, setIncome] = useState("");
  const [due, setDue] = useState("");
  const [live, setLive] = useState<Live>(NO_LIVE);
  const form = useRef<HTMLFormElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const incomeId = useId();
  const dueId = useId();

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

  /** Read the typed names and contact person, for the picture of their page and the foot bar. */
  const sync = () => {
    if (!form.current) return;
    const data = new FormData(form.current);
    const at = (name: keyof Live) => String(data.get(name) ?? "").trim();
    setLive({ first: at("first"), last: at("last"), email: at("email"), cfirst: at("cfirst"), clast: at("clast"), cemail: at("cemail"), cphone: at("cphone") });
  };

  /** "Use my details": the signed-in person as the contact (their phone number isn't known, so it is left as it is). */
  const useMine = () => {
    if (!me || !form.current) return;
    for (const [name, value] of [["cfirst", me.first], ["clast", me.last], ["cemail", me.email]] as const) {
      const box = form.current.elements.namedItem(name);
      if (box instanceof HTMLInputElement) box.value = value;
    }
    sync();
  };

  const who = payee;
  const an = payee === "employee" ? "an employee" : "a contractor";
  const Who = payee === "employee" ? "Employee" : "Contractor";
  const incomeErr = state.fieldErrors?.income;
  const dueErr = state.fieldErrors?.due;
  const contact = `${live.cfirst} ${live.clast}`.trim();
  const wrong = Object.keys(state.fieldErrors ?? {}).length;
  const ready = !!(income && live.first && live.last && live.email && due);

  const head = (
    <header className="inv2-head">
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
    <div className="inv2" aria-busy={sending}>
      {head}

      {state.link && (
        <section className="edt-card inv2-sent">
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
        className="inv2-form"
        noValidate
        onInput={sync}
        onSubmit={(e) => {
          e.preventDefault();
          if (sending) return;
          startTransition(() => action(new FormData(e.currentTarget)));
        }}
      >
        <input type="hidden" name="companyId" value={companyId} />
        <div className="inv2-cols">
          <div className="inv2-main">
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

            <section className="edt-card inv2-card" aria-labelledby="inv-details">
              <div className="inv2-card-h">
                <span className="inv2-tile">
                  <Ico name={payee === "employee" ? "person" : "store"} size={20} />
                </span>
                <div className="inv2-card-t">
                  <h3 id="inv-details">{Who} details</h3>
                  <p>Who you are inviting and how they are paid.</p>
                </div>
                <a className="inv-link inv2-ext" href={ATO_EMPLOYEE_OR_CONTRACTOR} target="_blank" rel="noreferrer">
                  Check if your payee is an employee or contractor
                  <Ext />
                  <span className="sr"> (opens the ATO website in a new tab)</span>
                </a>
              </div>

              <fieldset className="inv-set">
                <legend>Employee type</legend>
                <div className="inv2-choices">
                  {CHOICES.map(([value, label, sub, icon]) => (
                    <label key={value} className="inv2-choice">
                      <input type="radio" name="payee" value={value} checked={payee === value} onChange={() => choose(value)} />
                      <span className="inv2-choice-ic">
                        <Ico name={icon} size={19} />
                      </span>
                      <span className="inv2-choice-t">
                        <b>{label}</b>
                        <small>{sub}</small>
                      </span>
                      <span className="inv2-mark">
                        <Ico name="tick" size={14} stroke={2.6} />
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="inv-field inv2-income">
                <div className="edt-lab">
                  <label htmlFor={incomeId}>Income type</label>
                </div>
                <select
                  id={incomeId}
                  name="income"
                  className={`inv-input inv-select${incomeErr ? " invalid" : ""}${income ? "" : " blank"}`}
                  value={income}
                  // on `input` too: the form's own onInput (`sync`) redraws on that event, which comes before
                  // `change`, and a redraw with the old value would put the list back to what it was
                  onInput={(e) => setIncome(e.currentTarget.value)}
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

              <div className="inv2-grid">
                <Text name="first" label="First name" state={state} />
                <Text name="last" label="Last name" state={state} />
                <Text name="email" label="Email" type="email" inputMode="email" hint="Use their personal email, as the invite goes here" state={state} />
                <div className="inv-field">
                  <div className="edt-lab">
                    <label htmlFor={dueId}>Due date for self-onboarding</label>
                  </div>
                  <DatePicker id={dueId} name="due" value={due} onChange={setDue} min={today} today={today} placeholder="dd-mm-yyyy" invalid={!!dueErr} describedBy={dueErr ? `${dueId}-err` : `${dueId}-hint`} />
                  {dueErr ? (
                    <span className="inv-err" id={`${dueId}-err`}>
                      {dueErr[0]}
                    </span>
                  ) : (
                    <span className="inv-hint" id={`${dueId}-hint`}>
                      They need to finish by this date
                    </span>
                  )}
                  <div className="inv2-chips" role="group" aria-label="Quick due dates">
                    {SOON.map(([days, label]) => {
                      const day = addDays(today, days);
                      return (
                        <button key={days} type="button" className={`inv2-chip${due === day ? " on" : ""}`} aria-pressed={due === day} onClick={() => setDue(day)}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            <section className="edt-card inv2-card" aria-labelledby="inv-contact">
              <div className="inv2-card-h">
                <span className="inv2-tile teal">
                  <Ico name="headset" size={20} />
                </span>
                <div className="inv2-card-t">
                  <h3 id="inv-contact">Onboarding contact person</h3>
                  <p>Give your {who} someone to contact if they have questions.</p>
                </div>
                {me && (
                  <button type="button" className="inv2-pill" onClick={useMine}>
                    Use my details
                  </button>
                )}
              </div>
              <div className="inv2-grid first">
                <Text name="cfirst" label="First name" optional state={state} />
                <Text name="clast" label="Last name" optional state={state} />
                <Text name="cemail" label="Email" optional type="email" inputMode="email" state={state} />
                <Text name="cphone" label="Phone number" optional type="tel" inputMode="tel" state={state} />
              </div>
            </section>
          </div>

          <aside className="edt-card inv2-how" aria-labelledby="inv-how">
            <h3 id="inv-how">How your {who} will self-onboard</h3>
            <p>
              {payee === "employee"
                ? mailOn
                  ? "They get an email with a private link to start online, with no sign-in. You get the same link after Send invite, in case you want to pass it on another way."
                  : "Email isn't set up for Payroll yet, so after Send invite you get a private link to pass on to them. They open it and fill in their details online, with no sign-in."
                : "Contractors can't self-onboard yet, so no link is made for them. Use Add manually, then choose Contractor on their Employment tab."}
            </p>
            <p className="inv2-learn">
              <ExperienceNote payee={payee}>Learn about the {who} experience</ExperienceNote>
            </p>

            {/* a small picture of the invited person's page; it follows what is typed */}
            <div className="inv2-frame" aria-label={`A preview of the ${who}'s page`} role="img">
              <div className="inv2-prev" aria-hidden="true">
                <div className="inv2-prev-top">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
                  <img src="/images/logo-full.png" alt="" width={58} height={22} />
                  <span>
                    <b>{Who} onboarding</b>
                    <small>{businessName}</small>
                  </span>
                </div>
                <b className="inv2-prev-hi">Hi, {live.first || "there"}.</b>
                <p>Congratulations on your new role. Let&apos;s set you up so you can get paid!</p>
                <b className="inv2-prev-h">Information they&apos;ll provide</b>
                <ul>
                  {provides(payee).map(([icon, label, sub]) => (
                    <li key={label}>
                      <span className="inv2-prev-ic">
                        <Ico name={icon} size={16} />
                      </span>
                      <span>
                        <b>{label}</b>
                        <small>{sub}</small>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className={`inv2-prev-ask g${tone}`}>
                  <span className="inv2-prev-av">{initials(contact || businessName)}</span>
                  <span>
                    Questions? Contact {contact || `the payroll team at ${businessName}`}
                    {contact && (live.cemail || live.cphone) && <small>{[live.cemail, live.cphone].filter(Boolean).join(" · ")}</small>}
                  </span>
                </div>
              </div>
            </div>
            <p className="inv2-live">
              <Ico name="eye" size={15} />
              Preview updates as you type
            </p>
          </aside>
        </div>

        <div className="edt-card inv2-foot">
          <p role="status">{wrong ? `Fix the ${wrong === 1 ? "field" : `${wrong} fields`} marked in red` : ready ? `Ready to invite ${live.first} ${live.last}` : "Fill in their details to send an invite"}</p>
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
