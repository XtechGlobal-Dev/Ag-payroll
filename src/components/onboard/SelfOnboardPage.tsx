"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  ACTOR_PAY,
  AU_STATES,
  GENDERS,
  NO_TFN_REASONS,
  ONBOARD_STEP_INFO,
  ONBOARD_STEPS,
  PASSWORD_RULE,
  PERFORMANCES,
  reviewSections,
  STATE_NAME,
  STEP_FIELDS,
  superQuestions,
  taxQuestions,
  WORK_TYPES,
  type OnboardStep,
} from "@server/payroll";
import { activateOnboardAction, saveOnboardStepAction, signInOnboardAction, submitOnboardAction, type OnboardAnswer } from "@/app/onboard-actions";
import { DatePicker } from "@/components/ui/DatePicker";
import { Duo } from "@/components/ui/duo-icons";
import { Field, FundSearch, InfoBox, Learn, List, Note, Pick, Seg, Toast, type Errors, type Values } from "./onboard-parts";

const ATO_TFN = "https://www.ato.gov.au/individuals-and-families/tax-file-number";
const ATO_RESIDENCY = "https://www.ato.gov.au/individuals-and-families/coming-to-australia-or-going-overseas/your-tax-residency";
const TERMS_URL = process.env.NEXT_PUBLIC_TERMS_URL ?? "";
const PRIVACY_URL = process.env.NEXT_PUBLIC_PRIVACY_URL ?? "";

type View = "overview" | OnboardStep | "review" | "done";
const VIEWS: readonly View[] = ["overview", ...ONBOARD_STEPS, "review"];
const isView = (v: unknown): v is View => (VIEWS as readonly unknown[]).includes(v);

const Check = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.4 8.4l3 3 6.2-6.6" />
  </svg>
);
const Chevron = ({ up = false }: { up?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={up ? { transform: "rotate(180deg)" } : undefined}>
    <path d="m4 6 4 4 4-4" />
  </svg>
);
const initials = (name: string) => (name.match(/[A-Za-z]+/g) ?? []).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

/** Who the firm said to ask. */
export interface OnboardContact {
  name: string;
  email: string;
  phone: string;
}

/* ---------------------------------------------------------------- frames */

/** The overview's and the end screens' top bar: the logo, what this is and the business, then help and their initials. */
function HomeTop({ business, name, contact }: { business: string; name?: string; contact?: OnboardContact | null }) {
  return (
    <header className="ob-top">
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
      <img className="ob-logo" src="/images/logo-full.png" alt="Accountant Genie" width={84} height={32} />
      <p className="ob-what">
        <b>Employee onboarding</b>
        {business && <span>{business}</span>}
      </p>
      {/* with no contact person on the invite, it still says who to ask: the business itself (never on a link that opens nothing, which has no business) */}
      {(contact || business) && <Help contact={contact ?? null} business={business} />}
      {name && (
        <span className="ob-me" aria-label={name} title={name}>
          {initials(name)}
        </span>
      )}
    </header>
  );
}

/** "Need help?": who the firm said to ask, from the invite; the business itself when the invite names nobody. */
function Help({ contact, business }: { contact: OnboardContact | null; business: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <details className="ob-help" ref={ref}>
      <summary className="bbtn">Need help?</summary>
      <div className="ob-help-pop">
        <b>Questions about this form?</b>
        {contact ? (
          <>
            <span>Ask {contact.name || `your contact at ${business}`}:</span>
            {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
            {contact.phone && <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>{contact.phone}</a>}
          </>
        ) : (
          <span>Ask {business}.</span>
        )}
      </div>
    </details>
  );
}

/* ---------------------------------------------------------------- end screens */

/** A link that opens nothing. One answer for every reason, so it tells a stranger nothing. */
export function OnboardGone() {
  return (
    <div className="ob">
      <HomeTop business="" />
      <main className="ob-main">
        <div className="ob-col ob-end">
          <span className="ob-badge warn">
            <Duo name="alert" size={26} />
          </span>
          <h1>This link doesn&apos;t work any more</h1>
          <p>It may have been replaced by a newer one, or your details may already be on file. Ask the person who invited you for a new link.</p>
        </div>
      </main>
    </div>
  );
}

/** The confetti picture of the end screen, drawn in Payroll's blues. */
function Cheer() {
  return (
    <svg className="ob-cheer" width="220" height="200" viewBox="0 0 220 200" aria-hidden="true">
      <circle cx="110" cy="104" r="86" fill="#e3ecff" />
      <ellipse cx="110" cy="128" rx="92" ry="20" fill="none" stroke="#5c9bff" strokeWidth="2" opacity=".55" />
      <rect x="58" y="70" width="104" height="70" rx="10" fill="#fff" stroke="#c9d6f5" strokeWidth="2" />
      <rect x="70" y="84" width="46" height="7" rx="3.5" fill="#d6e2fb" />
      <rect x="70" y="98" width="70" height="7" rx="3.5" fill="#e8eefb" />
      <rect x="70" y="112" width="58" height="7" rx="3.5" fill="#e8eefb" />
      <circle cx="150" cy="70" r="22" fill="#1f5bff" />
      <path d="m140 70 7 7 13-14" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="34" y="40" width="10" height="4" rx="2" fill="#f5b544" transform="rotate(-30 39 42)" />
      <rect x="176" y="34" width="12" height="4" rx="2" fill="#3fd39a" transform="rotate(25 182 36)" />
      <rect x="186" y="104" width="10" height="4" rx="2" fill="#f67dbb" transform="rotate(-40 191 106)" />
      <rect x="24" y="112" width="10" height="4" rx="2" fill="#5c9bff" transform="rotate(35 29 114)" />
      <rect x="96" y="20" width="10" height="4" rx="2" fill="#f67dbb" transform="rotate(10 101 22)" />
      <circle cx="58" cy="30" r="3" fill="#3fd39a" />
      <circle cx="198" cy="72" r="3" fill="#f5b544" />
      <circle cx="40" cy="160" r="3" fill="#1f5bff" />
      <circle cx="176" cy="164" r="3" fill="#3fd39a" />
    </svg>
  );
}

/** Their details have been sent (Xero's "You've completed your onboarding"). Nothing they typed is shown again. */
export function OnboardDone({ first, business }: { first: string; business: string }) {
  return (
    <div className="ob">
      <HomeTop business={business} name={first} />
      <main className="ob-main">
        <div className="ob-col ob-done">
          <h1 tabIndex={-1}>You&apos;ve completed your onboarding</h1>
          <p>Your information will now be reviewed by your employer and they will be in touch if they need any further details from you</p>
          <Cheer />
        </div>
      </main>
    </div>
  );
}

/* ---------------------------------------------------------------- the first screen */

const Doc = ({ href, children }: { href: string; children: string }) =>
  href ? (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <b>{children}</b>
  );

/**
 * The link's first screen (Xero's "Activate your account"): the logo over one narrow card with a password, a phone
 * number, the terms tick and one wide button. Opened again in another browser, the same card asks for the password.
 */
function Gate({ mode, link, business, act, onOpen }: { mode: "activate" | "signin"; link: Record<string, string>; business: string; act: (d: FormData) => Promise<OnboardAnswer>; onOpen: (values: Values, done: OnboardStep[]) => void }) {
  const [errors, setErrors] = useState<Errors>();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (errors) form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [errors]);
  const activate = mode === "activate";
  const err = (name: string) => <Note id={`gate-${name}`} errors={errors?.[name]} />;
  return (
    <div className="ob-gate">
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand file */}
      <img className="ob-gate-logo" src="/images/logo-full.png" alt="Accountant Genie" width={126} height={48} />
      <form
        ref={form}
        className="ob-gate-card"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          const data = new FormData(e.currentTarget);
          for (const [k, val] of Object.entries(link)) data.set(k, val);
          start(async () => {
            const res = await act(data).catch(() => ({ ok: false, error: "That didn't go through. Check your connection and try again." }) as OnboardAnswer);
            if (res.ok) return onOpen(res.values ?? {}, res.done ?? []);
            setErrors(res.fieldErrors);
            setError(res.error ?? "");
          });
        }}
      >
        <h1>{activate ? "Activate your account" : "Welcome back"}</h1>
        <p className="ob-gate-lead">{activate ? PASSWORD_RULE : `Enter your password to carry on with your details for ${business}.`}</p>
        {error && (
          <p className="ob-gate-error" role="alert">
            {error}
          </p>
        )}
        <div className="ob-gate-field">
          <input
            type="password"
            name="password"
            className={`ob-input${errors?.password ? " bad" : ""}`}
            placeholder="Password"
            aria-label="Password"
            autoComplete={activate ? "new-password" : "current-password"}
            autoFocus
            aria-invalid={errors?.password ? true : undefined}
            aria-describedby={errors?.password ? "gate-password-err" : undefined}
          />
          {err("password")}
        </div>
        {activate && (
          <>
            <div className="ob-gate-field">
              <input
                type="tel"
                name="phone"
                inputMode="tel"
                className={`ob-input${errors?.phone ? " bad" : ""}`}
                placeholder="Phone number"
                aria-label="Phone number"
                autoComplete="tel"
                aria-invalid={errors?.phone ? true : undefined}
                aria-describedby={errors?.phone ? "gate-phone-err" : undefined}
              />
              {err("phone")}
            </div>
            <div className="ob-gate-field">
              <label className="ob-gate-agree">
                <input type="checkbox" name="agree" aria-invalid={errors?.agree ? true : undefined} aria-describedby={errors?.agree ? "gate-agree-err" : undefined} />
                <span>
                  I have read and I agree to the <Doc href={TERMS_URL}>Terms of Use</Doc> and <Doc href={PRIVACY_URL}>Privacy Notice</Doc>
                </span>
              </label>
              {err("agree")}
            </div>
          </>
        )}
        <button type="submit" className="bbtn primary" disabled={busy} aria-disabled={busy}>
          {activate ? (busy ? "Activating…" : "Activate your account") : busy ? "Checking…" : "Log in"}
        </button>
        {!activate && <p className="ob-gate-foot">Forgot your password? Ask {business} to send you a new invite.</p>}
      </form>
    </div>
  );
}

/* ---------------------------------------------------------------- the page */

/**
 * An invited person's own page (`/onboard/…`): Xero's employee onboarding in Payroll's look. `gate` is what stands
 * before it ("activate": the first visit; "signin": another browser; null: open, with `values` and `done` their
 * saved answers). Then the overview with the five items, the four steps (each saved on "Save and next", with a
 * note at the foot of the window), the Review (Edit opens a step whose button is "Save and review") and Submit.
 * The view is in the address (`?view=tax`), so the browser's Back goes a screen back.
 */
export function SelfOnboardPage({
  gate: startGate,
  org,
  invite,
  secret,
  business,
  first,
  today,
  values: startValues,
  done: startDone,
  contact,
}: {
  gate: "activate" | "signin" | null;
  org: string;
  invite: string;
  secret: string;
  business: string;
  first: string;
  today: string;
  values: Values;
  done: OnboardStep[];
  contact: OnboardContact | null;
}) {
  const [gate, setGate] = useState(startGate);
  const [opened, setOpened] = useState<{ values: Values; done: OnboardStep[] } | null>(null);
  const link = { org, invite, secret };
  if (gate)
    return (
      <Gate
        mode={gate}
        link={link}
        business={business}
        act={gate === "activate" ? activateOnboardAction : signInOnboardAction}
        onOpen={(values, done) => {
          setOpened({ values, done });
          setGate(null);
        }}
      />
    );
  return <Flow link={link} business={business} first={first} today={today} startValues={opened?.values ?? startValues} startDone={opened?.done ?? startDone} contact={contact} />;
}

function Flow({ link, business, first, today, startValues, startDone, contact }: { link: Record<string, string>; business: string; first: string; today: string; startValues: Values; startDone: OnboardStep[]; contact: OnboardContact | null }) {
  /** What is saved (from the server), and what is on screen now (saved values plus what is being typed). */
  const [saved, setSaved] = useState<Values>(startValues);
  const [v, setV] = useState<Values>(startValues);
  const [done, setDone] = useState<OnboardStep[]>(startDone);
  const [view, setView] = useState<View>("overview");
  /** The step was opened with Edit on the Review: its button is "Save and review", and Back returns there. */
  const [fromReview, setFromReview] = useState(false);
  const [errors, setErrors] = useState<Errors>();
  const [toast, setToast] = useState<{ msg: string; bad?: boolean }>({ msg: "" });
  const [busy, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const allDone = ONBOARD_STEPS.every((s) => done.includes(s));
  const firstOpen: View = ONBOARD_STEPS.find((s) => !done.includes(s)) ?? "review";
  /** A step opens once every step before it is saved; the Review once all four are. */
  const canOpen = (to: View, d = done): boolean => {
    if (to === "overview") return true;
    if (to === "done") return false;
    const upTo = to === "review" ? ONBOARD_STEPS.length : ONBOARD_STEPS.indexOf(to);
    return ONBOARD_STEPS.slice(0, upTo).every((s) => d.includes(s));
  };

  const say = (msg: string, bad = false) => {
    setToast({ msg, bad });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast({ msg: "" }), 5000);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const go = (to: View, opts: { review?: boolean; push?: boolean } = {}) => {
    setErrors(undefined);
    setV(saved); // anything typed and not saved is dropped, as Close does in Xero
    setView(to);
    setFromReview(!!opts.review);
    moved.current = true;
    if (opts.push !== false) {
      const q = to === "overview" || to === "done" ? "" : `?view=${to}${opts.review ? "&from=review" : ""}`;
      window.history.pushState(null, "", `${window.location.pathname}${q}`);
    }
  };

  // the address picks the screen when the page opens (a reload) and on the browser's Back and Forward
  useEffect(() => {
    const read = () => {
      const p = new URLSearchParams(window.location.search);
      const to = p.get("view");
      setErrors(undefined);
      setView((cur) => (cur === "done" ? cur : isView(to) && canOpen(to) ? to : "overview"));
      setFromReview(p.get("from") === "review");
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `canOpen` reads the saved steps at the time of the event
  }, [done]);

  // a new screen starts at its top, with its heading read out
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [view]);

  // after a refused save: to the first field that needs fixing
  useEffect(() => {
    if (errors && Object.keys(errors).length) body.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [errors]);

  const set = (name: string, value: string) => {
    setV((cur) => ({ ...cur, [name]: value }));
    if (errors?.[name]) setErrors((cur) => (cur ? Object.fromEntries(Object.entries(cur).filter(([k]) => k !== name)) : cur));
  };

  const step: OnboardStep | null = (ONBOARD_STEPS as readonly string[]).includes(view) ? (view as OnboardStep) : null;
  const stepNo = step ? ONBOARD_STEPS.indexOf(step) : view === "review" ? 4 : -1;

  const saveStep = () => {
    if (!step || busy) return;
    const data = new FormData();
    for (const [k, val] of Object.entries(link)) data.set(k, val);
    data.set("step", step);
    for (const f of STEP_FIELDS[step]) data.set(f, v[f] ?? "");
    start(async () => {
      const res = await saveOnboardStepAction(data).catch(() => ({ ok: false, error: "We couldn't save your details. Please try again later." }) as OnboardAnswer);
      if (!res.ok) {
        setErrors(res.fieldErrors);
        if (res.error) say(res.error, true);
        return;
      }
      const values = res.values ?? saved;
      const d = res.done ?? done;
      setSaved(values);
      setV(values);
      setDone(d);
      say(ONBOARD_STEP_INFO[step].saved);
      const next: View = fromReview ? "review" : (ONBOARD_STEPS[stepNo + 1] ?? "review");
      setErrors(undefined);
      setView(next);
      setFromReview(false);
      moved.current = true;
      window.history.pushState(null, "", `${window.location.pathname}?view=${next}`);
    });
  };

  const submit = () => {
    if (busy) return;
    const data = new FormData();
    for (const [k, val] of Object.entries(link)) data.set(k, val);
    start(async () => {
      const res = await submitOnboardAction(data).catch(() => ({ ok: false, error: "We couldn't send your details. Please try again later." }) as OnboardAnswer);
      if (res.ok) {
        setView("done");
        moved.current = true;
        window.history.replaceState(null, "", window.location.pathname);
        return;
      }
      if (res.step) {
        setDone((d) => d.filter((s) => s !== res.step));
        go(res.step);
        setErrors(res.fieldErrors);
      }
      if (res.error) say(res.error, true);
    });
  };

  const back = () => {
    if (view === "review") return go("bank");
    if (fromReview) return go("review");
    if (step) go(stepNo === 0 ? "overview" : ONBOARD_STEPS[stepNo - 1]);
  };

  if (view === "done") return <OnboardDone first={saved.first || first} business={business} />;

  /* ---- the overview ---- */
  if (view === "overview") {
    const items: { key: View; label: string; need: string; done: boolean }[] = [
      ...ONBOARD_STEPS.map((s) => ({ key: s as View, label: ONBOARD_STEP_INFO[s].item, need: ONBOARD_STEP_INFO[s].need, done: done.includes(s) })),
      { key: "review", label: "Review and submit", need: "", done: false },
    ];
    return (
      <div className="ob">
        <HomeTop business={business} name={[saved.first || first, saved.last].filter(Boolean).join(" ")} contact={contact} />
        <main className="ob-main">
          <div className="ob-col">
            <h1 ref={heading} tabIndex={-1}>
              Employee onboarding
            </h1>
            <p className="ob-lead">Hi, {saved.first || first}. Congratulations on your new role. Let&apos;s set you up so you can get paid!</p>
            <section className="ob-card ob-overview" aria-labelledby="ob-ov-h">
              <h2 id="ob-ov-h">Onboarding</h2>
              <p className="ob-count">
                {done.length} of {items.length} complete
              </p>
              <ul>
                {items.map((it) => {
                  const open = canOpen(it.key);
                  const mark = it.done ? (
                    <span className="ob-mark done">
                      <Check />
                    </span>
                  ) : open ? (
                    <span className="ob-mark next" />
                  ) : (
                    <span className="ob-mark off" />
                  );
                  const words = (
                    <span className="ob-item-t">
                      <b>{it.label}</b>
                      {it.need && <small>{it.need}</small>}
                    </span>
                  );
                  return (
                    <li key={it.key}>
                      {open ? (
                        <button type="button" className="ob-item" onClick={() => go(it.key)}>
                          {mark}
                          {words}
                          <span className="ob-go" aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                              <path d="m6 3.5 4.5 4.5L6 12.5" />
                            </svg>
                          </span>
                          <span className="sr">{it.done ? " (saved)" : ""}</span>
                        </button>
                      ) : (
                        <span className="ob-item off" aria-disabled="true">
                          {mark}
                          {words}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </main>
        <footer className="ob-foot">
          <span />
          <button type="button" className="bbtn primary" onClick={() => go(firstOpen)}>
            {allDone ? "Review and submit" : "Next"}
          </button>
        </footer>
        <Toast msg={toast.msg} bad={toast.bad} onClose={() => setToast({ msg: "" })} />
      </div>
    );
  }

  /* ---- a step or the Review ---- */
  const info = step ? ONBOARD_STEP_INFO[step] : null;
  return (
    <div className="ob">
      <header className="ob-top">
        <button type="button" className="ob-x" aria-label="Close form" title="Close" onClick={() => go("overview")}>
          <Duo name="x" size={18} stroke={2.2} />
        </button>
        <p className="ob-what">
          <b>Employee onboarding</b>
          <span>{business}</span>
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
        <img className="ob-logo end" src="/images/logo-full.png" alt="Accountant Genie" width={84} height={32} />
      </header>
      <main className="ob-main">
        <div
          className="ob-col"
          ref={body}
          onKeyDown={(e) => {
            // Enter in a text box saves the step, as a form would
            if (e.key === "Enter" && step && (e.target as HTMLElement).tagName === "INPUT" && (e.target as HTMLInputElement).type !== "radio" && !(e.target as HTMLElement).closest(".ob-search")) {
              e.preventDefault();
              saveStep();
            }
          }}
        >
          <div className="ob-bars" role="progressbar" aria-label="Onboarding" aria-valuemin={1} aria-valuemax={5} aria-valuenow={stepNo + 1}>
            {[0, 1, 2, 3, 4].map((i) => (
              <i key={i} className={i <= stepNo ? "on" : undefined} />
            ))}
          </div>
          <h1 ref={heading} tabIndex={-1}>
            {info ? info.title : "Review"}
          </h1>
          <p className="ob-lead">{info ? info.lead : "Check the information you have provided is correct as this will ensure you are taxed and paid correctly."}</p>

          {step && (
            <div className="ob-panel">
              {step === "personal" && <PersonalStep v={v} set={set} errors={errors} today={today} />}
              {step === "tax" && <TaxStep v={v} set={set} errors={errors} />}
              {step === "super" && <SuperStep v={v} set={set} errors={errors} business={business} />}
              {step === "bank" && <BankStep v={v} set={set} errors={errors} />}
            </div>
          )}
          {view === "review" && <Review v={saved} onEdit={(s) => go(s, { review: true })} />}
        </div>
      </main>
      <footer className="ob-foot">
        <button type="button" className="bbtn" onClick={back} disabled={busy}>
          Back
        </button>
        {view === "review" ? (
          <button type="button" className="bbtn primary" onClick={submit} disabled={busy} aria-disabled={busy}>
            {busy ? "Submitting…" : "Submit"}
          </button>
        ) : (
          <button type="button" className="bbtn primary" onClick={saveStep} disabled={busy} aria-disabled={busy}>
            {busy ? "Saving…" : fromReview ? "Save and review" : "Save and next"}
          </button>
        )}
      </footer>
      <Toast msg={toast.msg} bad={toast.bad} onClose={() => setToast({ msg: "" })} />
    </div>
  );
}

/* ---------------------------------------------------------------- the steps */

type StepProps = { v: Values; set: (n: string, val: string) => void; errors: Errors };

function PersonalStep({ v, set, errors, today }: StepProps & { today: string }) {
  const bad = errors?.dob;
  return (
    <>
      <section className="ob-sec" aria-labelledby="ob-basic">
        <h2 id="ob-basic">Basic information</h2>
        <div className="ob-two">
          <Field name="first" label="First name" autoComplete="given-name" v={v} set={set} errors={errors} />
          <Field name="middle" label="Middle name" optional autoComplete="additional-name" v={v} set={set} errors={errors} />
          <Field name="last" label="Last name" autoComplete="family-name" v={v} set={set} errors={errors} />
          <div className="ob-field">
            <label className="ob-label" htmlFor="ob-dob">
              Date of birth
            </label>
            <DatePicker id="ob-dob" value={v.dob ?? ""} onChange={(d) => set("dob", d)} max={today} today={today} className={`ob-input${bad ? " bad" : ""}`} invalid={!!bad} describedBy={bad ? "ob-dob-err" : undefined} />
            <Note id="ob-dob" errors={bad} />
          </div>
          <Pick name="gender" label="Gender" none="Select gender" options={GENDERS.map((g) => [g.code, g.label] as const)} v={v} set={set} errors={errors} />
        </div>
      </section>
      <section className="ob-sec" aria-labelledby="ob-addr">
        <h2 id="ob-addr">Address</h2>
        <div className="ob-two">
          <div className="ob-wide">
            <Field name="addr1" label="Address line 1" autoComplete="address-line1" v={v} set={set} errors={errors} />
          </div>
          <div className="ob-wide">
            <Field name="addr2" label="Address line 2" optional autoComplete="address-line2" v={v} set={set} errors={errors} />
          </div>
          <Field name="suburb" label="Suburb" autoComplete="address-level2" v={v} set={set} errors={errors} />
          <div className="ob-pair">
            <Pick name="state" label="State" none="Select" options={AU_STATES.map((s) => [s, STATE_NAME[s]] as const)} v={v} set={set} errors={errors} />
            <Field name="postcode" label="Post code" inputMode="numeric" maxLength={4} autoComplete="postal-code" v={v} set={set} errors={errors} />
          </div>
        </div>
      </section>
      <section className="ob-sec" aria-labelledby="ob-contact">
        <h2 id="ob-contact">Contact information</h2>
        <div className="ob-two">
          <Field name="mobile" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" v={v} set={set} errors={errors} />
          <Field name="phone" label="Phone number" optional type="tel" inputMode="tel" v={v} set={set} errors={errors} />
          <div className="ob-wide">
            <Field name="email" label="Email" type="email" inputMode="email" autoComplete="email" v={v} set={set} errors={errors} />
          </div>
        </div>
      </section>
    </>
  );
}

/** Tax details: each question shows once the one before it decides it is needed (`taxQuestions`). */
function TaxStep({ v, set, errors }: StepProps) {
  const shown = new Set(taxQuestions(v));
  const has = (f: Parameters<typeof shown.has>[0]) => shown.has(f);
  return (
    <div className="ob-qs">
      <Seg name="hasTfn" label="Can you provide your tax file number (TFN)?" v={v} set={set} errors={errors}>
        <Learn label="Learn about tax file numbers" href={ATO_TFN}>
          <p>Your tax file number (TFN) is your personal reference number in the tax system. It is on your ATO letters and notices of assessment, and in your ATO online account through myGov.</p>
          <p>You don&apos;t have to give it, but without it tax is taken from your pay at the highest rate.</p>
        </Learn>
      </Seg>
      {has("noTfnReason") && <List name="noTfnReason" label="Select why you're not providing your TFN" options={NO_TFN_REASONS} v={v} set={set} errors={errors} />}
      {has("tfn") && (
        <Field
          name="tfn"
          label="What's your tax file number (TFN)?"
          inputMode="numeric"
          autoComplete="off"
          maxLength={11}
          placeholder={v.tfnEnd ? `••• ••• ${v.tfnEnd}` : undefined}
          hint={v.tfnEnd ? `Saved, ending in ${v.tfnEnd}. Leave it blank to keep it, or type a new one.` : undefined}
          v={v}
          set={set}
          errors={errors}
        />
      )}
      {has("resident") && (
        <Seg name="resident" label="Are you an Australian resident for tax purposes?" v={v} set={set} errors={errors}>
          <Learn label="Learn about tax residency" href={ATO_RESIDENCY}>
            <p>You are usually an Australian resident for tax purposes if you live in Australia, or have been here for more than half of the income year. Most people on a working holiday or a short stay are not.</p>
          </Learn>
        </Seg>
      )}
      {has("shearing") && (
        <Seg name="shearing" label="Will your work involve shearing or the production, cultivation or harvest of crops?" hint="Certain types of work have specific tax rules in Australia" v={v} set={set} errors={errors}>
          <IndustriesLearn />
        </Seg>
      )}
      {has("industry") && (
        <Seg name="industry" label="Will your work generally involve activities in the horticulture or arts and entertainment industries?" hint="Certain types of work have specific tax rules in Australia" v={v} set={set} errors={errors}>
          <IndustriesLearn />
        </Seg>
      )}
      {has("workType") && <List name="workType" label="Select the option that best describes the type of work you will be doing" options={WORK_TYPES} v={v} set={set} errors={errors} />}
      {has("actorPay") && (
        <List name="actorPay" label="How will you be paid for your acting, artist, or entertainment work?" options={ACTOR_PAY} hint="We need to understand how you'll be paid to calculate your tax correctly." v={v} set={set} errors={errors} />
      )}
      {has("performances") && <List name="performances" label="How many performances will you be paid for per week?" options={PERFORMANCES} v={v} set={set} errors={errors} />}
      {has("help") && <Seg name="help" label="Do you have a Higher Education Loan Program (HELP), Student Start-up Loan (SSL) or Trade Support Loan (TSL) debt?" v={v} set={set} errors={errors} />}
      {has("tft") && (
        <Seg name="tft" label="Would you like to claim the tax-free threshold?" v={v} set={set} errors={errors}>
          <Learn label="Learn about tax-free threshold">
            <p>The tax-free threshold means the first $18,200 you earn each financial year isn&apos;t taxed. Claim it from one employer at a time, usually your main job. If you already claim it from another job, choose No.</p>
          </Learn>
        </Seg>
      )}
      {has("extraTax") && (
        <Seg name="extraTax" label="Would you like additional tax withheld in each payslip?" v={v} set={set} errors={errors}>
          <Learn label="Learn about additional tax withheld">
            <p>You can ask for more tax to be taken from each pay, on top of the tax worked out from your answers, for example to cover tax on other income.</p>
          </Learn>
        </Seg>
      )}
      {has("extraAmount") && <Field name="extraAmount" label="Specify the dollar amount you'd like withheld per payslip" prefix="$" inputMode="decimal" v={v} set={set} errors={errors} />}
    </div>
  );
}

function IndustriesLearn() {
  return (
    <Learn label="Learn about these industries">
      <p>The ATO has its own tax rules for work in shearing, horticulture (the production, cultivation or harvest of crops) and for actors, artists and entertainers. Your answers tell your employer which rules apply to your pay.</p>
    </Learn>
  );
}

/** Superannuation details: Xero's questions, each opening the next (`superQuestions`). */
function SuperStep({ v, set, errors, business }: StepProps & { business: string }) {
  const shown = new Set(superQuestions(v));
  return (
    <div className="ob-qs">
      <Seg name="hasFund" label="Do you have an existing super fund?" v={v} set={set} errors={errors} />
      {v.hasFund === "no" && (
        <InfoBox>
          <p>Your employer may check with the ATO if you have a stapled super fund, an existing account that follows you from job to job.</p>
          <ul>
            <li>
              <b>If you have a stapled fund:</b> your employer may have a conversation with you to confirm which fund to contribute to.
            </li>
            <li>
              <b>If you don&apos;t have a stapled fund:</b> your employer will open a new account for you with their default super fund, and pay your contributions into it.
            </li>
          </ul>
          <p>
            <b>Got questions?</b> If you want to change your super fund, or have any other questions, please get in touch with {business}.
          </p>
        </InfoBox>
      )}
      {shown.has("fundType") && (
        <List
          name="fundType"
          label="Fund type"
          options={[
            ["nominate", "I will nominate an existing super fund"],
            ["default", "I will use my employers default fund"],
          ]}
          v={v}
          set={set}
          errors={errors}
        />
      )}
      {v.hasFund === "yes" && v.fundType === "default" && (
        <InfoBox>
          <p>You&apos;ve chosen to use your employer&apos;s default super fund. Your employer may have a conversation with you to confirm which fund to contribute to.</p>
          <p>
            <b>Got questions?</b> If you want to change your super fund, or have any other questions, please get in touch with {business}.
          </p>
        </InfoBox>
      )}
      {shown.has("smsf") && <Seg name="smsf" label="Are you nominating a self-managed super fund?" hint="A self managed super fund is a super fund managed by you or your company" v={v} set={set} errors={errors} />}
      {shown.has("fundUsi") && (
        <section className="ob-sub" aria-labelledby="ob-fund-h">
          <h2 id="ob-fund-h">Existing fund details</h2>
          <FundSearch v={v} set={set} errors={errors} business={business} />
          <Field name="member" label="Member number" hint="Between 1 and 20 characters (inclusive)" maxLength={25} v={v} set={set} errors={errors} />
          <Learn label="How do I find my Member number?">
            <p>Your member number is on your super fund&apos;s statements and welcome letter, and in the fund&apos;s app or website once you log in.</p>
          </Learn>
        </section>
      )}
      {shown.has("smsfName") && (
        <>
          <section className="ob-sub" aria-labelledby="ob-smsf-h">
            <h2 id="ob-smsf-h">Self-managed super fund details</h2>
            <Field name="smsfName" label="Fund name" v={v} set={set} errors={errors} />
            <Field name="smsfAbn" label="Fund ABN" inputMode="numeric" maxLength={14} v={v} set={set} errors={errors} />
            <Field name="smsfEsa" label="Electronic service address alias" hint="An SMSF requires an electronic service address to receive data messages associated with employer contributions sent" v={v} set={set} errors={errors} />
            <Field name="smsfMember" label="Member number" optional hint="Some funds assign a unique number to each member. If you do not have one, leave this box blank." maxLength={25} v={v} set={set} errors={errors} />
          </section>
          <section className="ob-sub" aria-labelledby="ob-smsf-bank-h">
            <h2 id="ob-smsf-bank-h">Self-managed super fund bank details</h2>
            <Field name="smsfAccName" label="Account name" v={v} set={set} errors={errors} />
            <Field name="smsfBsb" label="BSB number" inputMode="numeric" maxLength={7} v={v} set={set} errors={errors} />
            <BsbLearn />
            <Field
              name="smsfAccount"
              label="Bank account number"
              inputMode="numeric"
              maxLength={12}
              autoComplete="off"
              placeholder={v.smsfAccountEnd ? `••••• ${v.smsfAccountEnd}` : undefined}
              hint={v.smsfAccountEnd ? `Saved, ending in ${v.smsfAccountEnd}. Leave it blank to keep it.` : undefined}
              v={v}
              set={set}
              errors={errors}
            />
          </section>
        </>
      )}
    </div>
  );
}

function BsbLearn() {
  return (
    <Learn label="How do I find my BSB number?">
      <p>Your BSB is the 6-digit number for your bank and branch. It is in your banking app, on a bank statement, and sometimes on your card.</p>
    </Learn>
  );
}

function BankStep({ v, set, errors }: StepProps) {
  return (
    <div className="ob-qs">
      <Field name="bankName" label="Account name" maxLength={40} v={v} set={set} errors={errors} />
      <Field name="bsb" label="BSB number" inputMode="numeric" maxLength={7} v={v} set={set} errors={errors} />
      <BsbLearn />
      <Field
        name="account"
        label="Bank account number"
        inputMode="numeric"
        maxLength={12}
        autoComplete="off"
        placeholder={v.accountEnd ? `••••• ${v.accountEnd}` : undefined}
        hint={v.accountEnd ? `Saved, ending in ${v.accountEnd}. Leave it blank to keep it.` : undefined}
        v={v}
        set={set}
        errors={errors}
      />
    </div>
  );
}

/** The Review: Xero's groups of folded cards, each with Edit; a card opens to list its answers. */
function Review({ v, onEdit }: { v: Values; onEdit: (s: OnboardStep) => void }) {
  const sections = reviewSections(v);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const groups: string[] = [...new Set(sections.map((s) => s.group))];
  return (
    <div className="ob-review">
      {groups.map((g) => (
        <section key={g} aria-label={g}>
          <h2>{g}</h2>
          {sections
            .filter((s) => s.group === g)
            .map((s) => {
              const isOpen = open.has(s.title);
              const id = `ob-r-${s.title.replace(/\W+/g, "-").toLowerCase()}`;
              return (
                <div key={s.title} className={`ob-rcard${isOpen ? " open" : ""}`}>
                  <div className="ob-rcard-h">
                    <button
                      type="button"
                      className="ob-rtoggle"
                      aria-expanded={isOpen}
                      aria-controls={id}
                      onClick={() =>
                        setOpen((cur) => {
                          const next = new Set(cur);
                          if (next.has(s.title)) next.delete(s.title);
                          else next.add(s.title);
                          return next;
                        })
                      }
                    >
                      <Chevron up={isOpen} />
                      {s.title}
                    </button>
                    <button type="button" className="ob-edit" onClick={() => onEdit(s.step)}>
                      Edit<span className="sr"> {s.title.toLowerCase()}</span>
                    </button>
                  </div>
                  {isOpen && (
                    <dl id={id}>
                      {s.rows.map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value || <span className="ob-none-v">Not given</span>}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              );
            })}
        </section>
      ))}
    </div>
  );
}

