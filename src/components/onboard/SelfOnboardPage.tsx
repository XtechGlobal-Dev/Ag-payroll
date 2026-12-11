"use client";

import { useEffect, useId, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import {
  ACTOR_PAY,
  AU_STATES,
  GENDERS,
  NO_TFN_REASONS,
  ONBOARD_STEP_INFO,
  ONBOARD_STEPS,
  parseAddress,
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
import { Choices, Field, FundSearch, InfoBox, Note, Pick, Toast, type ChoiceOption, type Errors, type Values } from "./onboard-parts";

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
const Arrow = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 3.5 4.5 4.5L6 12.5" />
  </svg>
);
/** The overview's pictures, one per item (the design's line icons): a person, a receipt, a fund, a bank, a ticked clipboard. */
const ITEM_ICON: Record<string, ReactNode> = {
  personal: (
    <>
      <circle cx="12" cy="8.2" r="3.5" />
      <path d="M5.2 19.6c.7-3.4 3.3-5.3 6.8-5.3s6.1 1.9 6.8 5.3" />
    </>
  ),
  tax: (
    <>
      <path d="M6.5 3.8h11v16.6l-2.3-1.5-1.8 1.5-1.4-1.3-1.4 1.3-1.8-1.5-2.3 1.5z" />
      <path d="M9.6 8.6h4.8M9.6 12.2h4.8" />
    </>
  ),
  super: (
    <>
      <ellipse cx="12" cy="6.3" rx="6.3" ry="2.5" />
      <path d="M5.7 6.3v5.7c0 1.4 2.8 2.5 6.3 2.5s6.3-1.1 6.3-2.5V6.3M5.7 12v5.7c0 1.4 2.8 2.5 6.3 2.5s6.3-1.1 6.3-2.5V12" />
    </>
  ),
  bank: <path d="M4.2 9.4 12 4.2l7.8 5.2zM6.6 12.4v4.8M10.2 12.4v4.8M13.8 12.4v4.8M17.4 12.4v4.8M4.6 20h14.8" />,
  review: (
    <>
      <path d="M9.2 5.4H7.4a1.6 1.6 0 0 0-1.6 1.6v11.4A1.6 1.6 0 0 0 7.4 20h9.2a1.6 1.6 0 0 0 1.6-1.6V7a1.6 1.6 0 0 0-1.6-1.6h-1.8" />
      <rect x="9.2" y="3.8" width="5.6" height="3.2" rx="1" />
      <path d="m9.5 13.3 1.9 1.9 3.3-3.6" />
    </>
  ),
};
const ItemIcon = ({ name }: { name: string }) => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ITEM_ICON[name]}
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
function HomeTop({ business, name, contact, title = "Employee onboarding" }: { business: string; title?: string; name?: string; contact?: OnboardContact | null }) {
  return (
    <header className="ob-top">
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
      <img className="ob-logo" src="/images/logo-full.png" alt="Accountant Genie" width={84} height={32} />
      <p className="ob-what">
        <b>{title}</b>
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
      <summary className="bbtn">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8.6" />
          <path d="M9.7 9.6a2.4 2.4 0 1 1 3.5 2.1c-.8.4-1.2.9-1.2 1.8M12 16.7h.01" />
        </svg>
        Need help?
      </summary>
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
export function OnboardGone({ staff = false }: { /** A staff portal link. */ staff?: boolean }) {
  return (
    <div className="ob">
      <HomeTop business="" {...(staff ? { title: "Staff portal" } : {})} />
      <main className="ob-main mid">
        <section className="ob-card ob-fin">
          <span className="ob-badge warn">
            <Duo name="alert" size={26} />
          </span>
          <h1>This link doesn&apos;t work any more</h1>
          <p className="ob-fin-lead">{staff ? "It may have been replaced by a newer one. Ask your employer for a new link." : "It may have been replaced by a newer one, or your details may already be on file. Ask the person who invited you for a new link."}</p>
        </section>
      </main>
    </div>
  );
}

/** The confetti picture of the end screen, drawn in Payroll's blues. Its card rises, the ring draws itself, the tick pops in and the confetti drifts. */
function Cheer() {
  return (
    <svg className="ob-cheer" width="232" height="211" viewBox="0 0 220 200" aria-hidden="true">
      <circle cx="110" cy="104" r="86" fill="#e3ecff" />
      <ellipse className="ob-cheer-ring" cx="110" cy="128" rx="92" ry="20" pathLength={1} fill="none" stroke="#5c9bff" strokeWidth="2" opacity=".55" />
      <g className="ob-cheer-card">
        <rect x="58" y="70" width="104" height="70" rx="10" fill="#fff" stroke="#c9d6f5" strokeWidth="2" />
        <rect x="70" y="84" width="46" height="7" rx="3.5" fill="#d6e2fb" />
        <rect x="70" y="98" width="70" height="7" rx="3.5" fill="#e8eefb" />
        <rect x="70" y="112" width="58" height="7" rx="3.5" fill="#e8eefb" />
      </g>
      <g className="ob-cheer-tick">
        <circle cx="150" cy="70" r="22" fill="#1f5bff" />
        <path d="m140 70 7 7 13-14" pathLength={1} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="ob-cheer-bits a">
        <rect x="34" y="40" width="10" height="4" rx="2" fill="#f5b544" transform="rotate(-30 39 42)" />
        <rect x="186" y="104" width="10" height="4" rx="2" fill="#f67dbb" transform="rotate(-40 191 106)" />
        <rect x="96" y="20" width="10" height="4" rx="2" fill="#f67dbb" transform="rotate(10 101 22)" />
        <circle cx="198" cy="72" r="3" fill="#f5b544" />
        <circle cx="40" cy="160" r="3" fill="#1f5bff" />
      </g>
      <g className="ob-cheer-bits b">
        <rect x="176" y="34" width="12" height="4" rx="2" fill="#3fd39a" transform="rotate(25 182 36)" />
        <rect x="24" y="112" width="10" height="4" rx="2" fill="#5c9bff" transform="rotate(35 29 114)" />
        <circle cx="58" cy="30" r="3" fill="#3fd39a" />
        <circle cx="176" cy="164" r="3" fill="#3fd39a" />
      </g>
    </svg>
  );
}

/** The confetti that bursts from the picture once: where each piece lands (x, y), its turn, colour, delay (ms) and whether it is a dot. Fixed, so the server and the browser draw the same. */
const BURST: readonly (readonly [number, number, number, string, number, number])[] = [
  [109, -56, -270, "#1f5bff", 0, 1],
  [161, -20, -197, "#3fd39a", 35, 0],
  [183, 39, -124, "#f5b544", 70, 0],
  [145, 7, -51, "#f67dbb", 105, 0],
  [145, 68, 22, "#5c9bff", 140, 1],
  [57, 60, 95, "#1f5bff", 175, 0],
  [98, 88, 168, "#3fd39a", 0, 0],
  [16, 65, 241, "#f5b544", 35, 0],
  [-55, 98, -226, "#f67dbb", 70, 1],
  [-24, 63, -153, "#5c9bff", 105, 0],
  [-105, 82, -80, "#1f5bff", 140, 0],
  [-119, 23, -7, "#3fd39a", 175, 0],
  [-146, 58, 66, "#f5b544", 0, 1],
  [-138, -1, 139, "#f67dbb", 35, 0],
  [-204, -37, 212, "#5c9bff", 70, 0],
  [-146, -28, -255, "#1f5bff", 105, 0],
  [-198, -73, -182, "#3fd39a", 140, 1],
  [-122, -100, -109, "#f5b544", 175, 0],
  [-179, -107, -36, "#f67dbb", 0, 0],
  [-96, -118, 37, "#5c9bff", 35, 0],
  [-70, -173, 110, "#1f5bff", 70, 1],
  [-65, -132, 183, "#3fd39a", 105, 0],
  [-20, -179, 256, "#f5b544", 140, 0],
  [36, -137, -211, "#f67dbb", 175, 0],
  [30, -177, -138, "#5c9bff", 0, 1],
  [68, -126, -65, "#1f5bff", 35, 0],
  [149, -127, 8, "#3fd39a", 70, 0],
  [95, -110, 81, "#f5b544", 105, 0],
  [172, -97, 154, "#f67dbb", 140, 1],
  [132, -49, 227, "#5c9bff", 175, 0],
];

/**
 * Their details have been sent (Xero's "You've completed your onboarding"). Nothing they typed is shown again.
 * One card in the middle of the window: the picture, with confetti that bursts out of it once, and the words.
 */
export function OnboardDone({ first, business }: { first: string; business: string }) {
  return (
    <div className="ob">
      <HomeTop business={business} name={first} />
      <main className="ob-main mid">
        <section className="ob-card ob-fin">
          <div className="ob-fin-art">
            <Cheer />
            <span className="ob-burst" aria-hidden="true">
              {BURST.map(([x, y, r, c, d, dot], i) => (
                <i key={i} style={{ "--x": `${x}px`, "--y": `${y}px`, "--r": `${r}deg`, "--c": c, "--d": `${d}ms` } as CSSProperties}>
                  <b className={dot ? "dot" : undefined} />
                </i>
              ))}
            </span>
          </div>
          <span className="ob-donepill">
            <Check size={11} />
            Details sent
          </span>
          <h1 tabIndex={-1}>You&apos;ve completed your onboarding</h1>
          <p className="ob-fin-lead">Your information will now be reviewed by your employer and they will be in touch if they need any further details from you.</p>
        </section>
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
 * The link's first screen (Xero's "Activate your account"): the logo over one card, in the middle of the window, with a password, a phone
 * number, the terms tick and one wide button. Opened again in another browser, the same card asks for the password.
 */
export function Gate({ mode, link, business, act, onOpen, words }: { /** The staff portal's own words; it asks for no phone number. */ words?: { title: string; lead?: string; button: string; foot: string }; mode: "activate" | "signin"; link: Record<string, string>; business: string; act: (d: FormData) => Promise<OnboardAnswer>; onOpen: (values: Values, done: OnboardStep[]) => void }) {
  const [errors, setErrors] = useState<Errors>();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  /** The eye in the password box: show what was typed, or dots again. */
  const [shown, setShown] = useState(false);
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
        <h1>{words?.title ?? (activate ? "Activate your account" : "Welcome back")}</h1>
        <p className="ob-gate-lead">{words?.lead ?? (activate ? PASSWORD_RULE : `Enter your password to carry on with your details for ${business}.`)}</p>
        {error && (
          <p className="ob-gate-error" role="alert">
            {error}
          </p>
        )}
        <div className="ob-gate-field">
          <div className="ob-gate-pass">
            <input
              type={shown ? "text" : "password"}
              name="password"
              className={`ob-input${errors?.password ? " bad" : ""}`}
              placeholder="Password"
              aria-label="Password"
              autoComplete={activate ? "new-password" : "current-password"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              aria-invalid={errors?.password ? true : undefined}
              aria-describedby={errors?.password ? "gate-password-err" : undefined}
            />
            <button type="button" className="ob-gate-eye" aria-label={shown ? "Hide password" : "Show password"} title={shown ? "Hide password" : "Show password"} aria-pressed={shown} onClick={() => setShown((on) => !on)}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {shown ? (
                  <>
                    <path d="M10.6 5.2A9.7 9.7 0 0 1 12 5.1c5.2 0 8.6 4.6 9.4 6.9a11.6 11.6 0 0 1-2.6 3.8M6.5 6.7A11.7 11.7 0 0 0 2.6 12c.8 2.3 4.2 6.9 9.4 6.9a9.3 9.3 0 0 0 5-1.5" />
                    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17" />
                  </>
                ) : (
                  <>
                    <path d="M2.6 12C3.4 9.7 6.8 5.1 12 5.1s8.6 4.6 9.4 6.9c-.8 2.3-4.2 6.9-9.4 6.9S3.4 14.3 2.6 12z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                )}
              </svg>
            </button>
          </div>
          {err("password")}
        </div>
        {activate && !words && (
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
          {busy ? (activate ? "Activating…" : "Checking…") : (words?.button ?? (activate ? "Activate your account" : "Log in"))}
        </button>
        {!activate && <p className="ob-gate-foot">{words?.foot ?? `Forgot your password? Ask ${business} to send you a new invite.`}</p>}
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
  /** The Review's declaration: ticked before Submit sends anything; `needDeclare` marks it once Submit was pressed without it. */
  const [declared, setDeclared] = useState(false);
  const [needDeclare, setNeedDeclare] = useState(false);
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
    setDeclared(false); // the declaration is about what the Review shows: it is ticked again after a change
    setNeedDeclare(false);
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
    if (!declared) {
      setNeedDeclare(true);
      document.getElementById("ob-declare")?.focus();
      return;
    }
    const data = new FormData();
    for (const [k, val] of Object.entries(link)) data.set(k, val);
    data.set("declared", "yes");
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
      { key: "review", label: "Review and submit", need: "Check your details and send them to your employer", done: false },
    ];
    return (
      <div className="ob">
        <HomeTop business={business} name={[saved.first || first, saved.last].filter(Boolean).join(" ")} contact={contact} />
        <main className="ob-main">
          <div className="ob-col ob-home">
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
                  /* three kinds of row: saved (a green ticked tile and a "Done" pill; it opens again), the one to do next (the highlighted row), and later ones (grey, closed) */
                  const state = it.done ? "done" : it.key === firstOpen ? "now" : "off";
                  const inner = (
                    <>
                      <span className="ob-tile">{it.done ? <Check size={17} /> : <ItemIcon name={it.key} />}</span>
                      <span className="ob-item-t">
                        <b>{it.label}</b>
                        {it.need && <small>{it.need}</small>}
                      </span>
                    </>
                  );
                  return (
                    <li key={it.key} className={state}>
                      {state === "off" ? (
                        <span className="ob-item" aria-disabled="true">
                          {inner}
                        </span>
                      ) : (
                        <button type="button" className="ob-item" onClick={() => go(it.key)} aria-current={state === "now" ? "step" : undefined}>
                          {inner}
                          {it.done && (
                            <span className="ob-donepill">
                              <Check size={11} />
                              Done
                            </span>
                          )}
                          <span className="ob-go" aria-hidden="true">
                            <Arrow />
                          </span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </main>
        <footer className="ob-foot">
          <div className="ob-foot-row home">
            <button type="button" className="bbtn primary" onClick={() => go(firstOpen)}>
              {allDone ? "Review and submit" : "Next"}
              <Arrow size={15} />
            </button>
          </div>
        </footer>
        <Toast msg={toast.msg} bad={toast.bad} onClose={() => setToast({ msg: "" })} />
      </div>
    );
  }

  /* ---- a step or the Review (the user's design image of 2026-12-10): the overview's top bar, the steps as a
     bar under it (first a rail on the left), the step in the middle of the page, and the bar at the foot ---- */
  const info = step ? ONBOARD_STEP_INFO[step] : null;
  const rail: { key: View; label: string }[] = [...ONBOARD_STEPS.map((s) => ({ key: s as View, label: ONBOARD_STEP_INFO[s].item })), { key: "review", label: "Review and submit" }];
  const nextUp = step && !fromReview ? (ONBOARD_STEPS[stepNo + 1] ? ONBOARD_STEP_INFO[ONBOARD_STEPS[stepNo + 1]].item : "Review and submit") : "";
  return (
    <div className="ob">
      <HomeTop business={business} name={[saved.first || first, saved.last].filter(Boolean).join(" ")} contact={contact} />
      {/* the steps, as a bar under the top bar (user request 2026-12-10: "like a website's nav bar"; before that a rail on the left) */}
      <nav className="ob-steps" aria-label="Onboarding steps">
        <div className="ob-steps-in">
          <button type="button" className="ob-back" title="Back to the onboarding overview" onClick={() => go("overview")}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 3.5 5.5 8l4.5 4.5" />
            </svg>
            <span>Onboarding</span>
          </button>
          <ol>
            {rail.map((it) => {
              const isSaved = it.key !== "review" && done.includes(it.key as OnboardStep);
              const state = it.key === view ? "now" : isSaved ? "done" : canOpen(it.key) ? "open" : "off";
              const inner = (
                <>
                  <span className="ob-tile">{state === "done" ? <Check size={14} /> : <ItemIcon name={it.key} />}</span>
                  <b>{it.label}</b>
                  {isSaved && <span className="sr"> (saved)</span>}
                </>
              );
              return (
                <li key={it.key} className={state}>
                  {state === "off" ? (
                    <span className="ob-stepitem" aria-disabled="true" title={it.label}>
                      {inner}
                    </span>
                  ) : (
                    <button type="button" className="ob-stepitem" title={it.label} aria-current={state === "now" ? "step" : undefined} onClick={() => it.key !== view && go(it.key)}>
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="ob-count">
            {done.length} of {rail.length} complete
          </p>
        </div>
      </nav>
      <main className="ob-main">
        <div className={`ob-shell${step === "personal" ? " wide" : ""}`}>
          <div
            className="ob-col ob-stepcol"
            ref={body}
            onKeyDown={(e) => {
              // Enter in a text box saves the step, as a form would
              if (e.key === "Enter" && step && (e.target as HTMLElement).tagName === "INPUT" && (e.target as HTMLInputElement).type !== "radio" && !(e.target as HTMLElement).closest(".ob-search")) {
                e.preventDefault();
                saveStep();
              }
            }}
          >
            <p className="ob-stepno">
              Step {stepNo + 1} of {rail.length}
            </p>
            <h1 ref={heading} tabIndex={-1}>
              {info ? info.title : "Review"}
            </h1>
            <p className="ob-lead">{info ? info.lead : "Check the information you have provided is correct as this will ensure you are taxed and paid correctly."}</p>

            {step === "personal" && <PersonalStep v={v} set={set} errors={errors} today={today} lockEmail={!!startValues.email} />}
            {step === "tax" && <TaxStep v={v} set={set} errors={errors} />}
            {step === "super" && <SuperStep v={v} set={set} errors={errors} business={business} />}
            {step === "bank" && <BankStep v={v} set={set} errors={errors} />}
            {view === "review" && (
              <Review
                v={saved}
                onEdit={(s) => go(s, { review: true })}
                declared={declared}
                onDeclare={(on) => {
                  setDeclared(on);
                  if (on) setNeedDeclare(false);
                }}
                needDeclare={needDeclare}
              />
            )}
          </div>
        </div>
      </main>
      <footer className="ob-foot">
        {/* the same columns as the page above, so Back and the main button sit under the step's own edges, not in the window's corners */}
        <div className={`ob-shell${step === "personal" ? " wide" : ""}`}>
          <div className="ob-foot-row">
            <button type="button" className="bbtn" onClick={back} disabled={busy}>
              Back
            </button>
            <span className="ob-foot-r">
              {nextUp && <span className="ob-foot-next">Next: {nextUp}</span>}
              {view === "review" ? (
                <button type="button" className="bbtn primary" onClick={submit} disabled={busy} aria-disabled={busy}>
                  {busy ? "Submitting…" : "Submit"}
                </button>
              ) : (
                <button type="button" className="bbtn primary" onClick={saveStep} disabled={busy} aria-disabled={busy}>
                  {busy ? "Saving…" : fromReview ? "Save and review" : "Save and continue"}
                  {!busy && <Arrow size={15} />}
                </button>
              )}
            </span>
          </div>
        </div>
      </footer>
      <Toast msg={toast.msg} bad={toast.bad} onClose={() => setToast({ msg: "" })} />
    </div>
  );
}

/* ---------------------------------------------------------------- the steps */

type StepProps = { v: Values; set: (n: string, val: string) => void; errors: Errors };

/** The design's five titles (it leaves out the firm's form's "Mx"). */
const TITLES = ["Mr", "Mrs", "Ms", "Miss", "Dr"] as const;
/** The mobile as the box shows it: the number without Australia's +61 or the leading 0, which the "+61" beside it stands for. */
const localMobile = (m: string) => m.trim().replace(/^(\+?61|0)\s*/, "");

/** A step card's head: a picture in a coloured tile, the card's name and a line under it. */
function SectHead({ id, tone, icon, title, sub }: { id: string; tone?: "teal"; icon: ReactNode; title: string; sub: string }) {
  return (
    <header className="ob-sect-h">
      <span className={`ob-sect-ic${tone ? ` ${tone}` : ""}`}>{icon}</span>
      <div>
        <h2 id={id}>{title}</h2>
        <p>{sub}</p>
      </div>
    </header>
  );
}

/**
 * Personal details (the user's design image of 2026-12-10): two cards, "About you" and "Contact details". On a wide
 * window they sit side by side and the step's column is wider (user request the same day: less empty room at the
 * sides and less scrolling); under 1280px one is under the other, as in the image.
 *   - Title is a row of pills; choosing the picked one again clears it (it is optional).
 *   - Address is the street line. No address service is connected, so nothing is looked up: an address typed or
 *     pasted on one line ("12 King St, Sydney NSW 2000") is read into the suburb, state and postcode (`parseAddress`).
 *   - Mobile number shows the part after +61 and keeps the whole number.
 *   - Email is the address their invite went to and can't be changed here (the server keeps the invite's).
 */
function PersonalStep({ v, set, errors, today, lockEmail }: StepProps & { today: string; lockEmail: boolean }) {
  const bad = errors?.dob;
  const readAddress = (typed: string): boolean => {
    const a = parseAddress(typed);
    if (!a) return false;
    set("addr1", a.addr1);
    set("suburb", a.suburb);
    set("state", a.state);
    set("postcode", a.postcode);
    return true;
  };
  return (
    <div className="ob-sects">
      <section className="ob-card ob-sect" aria-labelledby="ob-about">
        <SectHead id="ob-about" icon={<ItemIcon name="personal" />} title="About you" sub="As it appears on your official documents." />
        <fieldset className="ob-q" aria-describedby={errors?.salutation ? "ob-title-err" : undefined}>
          <legend className="ob-label">
            Title<span> (optional)</span>
          </legend>
          <div className="ob-pills">
            {TITLES.map((t) => (
              <button key={t} type="button" className={v.salutation === t ? "on" : undefined} aria-pressed={v.salutation === t} onClick={() => set("salutation", v.salutation === t ? "" : t)}>
                {t}
              </button>
            ))}
          </div>
          <Note id="ob-title" errors={errors?.salutation} />
        </fieldset>
        <div className="ob-three names">
          <Field name="first" label="First name" autoComplete="given-name" v={v} set={set} errors={errors} />
          <Field name="middle" label="Middle name" optional autoComplete="additional-name" v={v} set={set} errors={errors} />
          <Field name="last" label="Last name" autoComplete="family-name" v={v} set={set} errors={errors} />
        </div>
        <div className="ob-two">
          <div className="ob-field">
            <label className="ob-label" htmlFor="ob-dob">
              Date of birth
            </label>
            <DatePicker id="ob-dob" value={v.dob ?? ""} onChange={(d) => set("dob", d)} max={today} today={today} className={`ob-input${bad ? " bad" : ""}`} invalid={!!bad} describedBy={bad ? "ob-dob-err" : undefined} />
            <Note id="ob-dob" errors={bad} />
          </div>
          <Pick name="gender" label="Gender" none="Select" options={GENDERS.map((g) => [g.code, g.label] as const)} v={v} set={set} errors={errors} />
        </div>
      </section>

      <section className="ob-card ob-sect" aria-labelledby="ob-contact">
        <SectHead
          id="ob-contact"
          tone="teal"
          icon={
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20.6s6.4-5.3 6.4-10.2a6.4 6.4 0 1 0-12.8 0c0 4.9 6.4 10.2 6.4 10.2z" />
              <circle cx="12" cy="10.3" r="2.3" />
            </svg>
          }
          title="Contact details"
          sub="Where you live and how your employer can reach you."
        />
        <div className="ob-field">
          <label className="ob-label" htmlFor="ob-addr1">
            Address
          </label>
          <span className="ob-lead-ic">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              id="ob-addr1"
              name="addr1"
              className={`ob-input${errors?.addr1 ? " bad" : ""}`}
              placeholder="Start typing your street address"
              autoComplete="address-line1"
              value={v.addr1 ?? ""}
              onChange={(e) => set("addr1", e.target.value)}
              onBlur={(e) => readAddress(e.target.value)}
              onPaste={(e) => {
                if (readAddress(e.clipboardData.getData("text"))) e.preventDefault();
              }}
              aria-invalid={errors?.addr1 ? true : undefined}
              aria-describedby={errors?.addr1 ? "ob-addr1-err" : undefined}
            />
          </span>
          <Note id="ob-addr1" errors={errors?.addr1} />
        </div>
        <Field name="addr2" label="Address line 2" optional placeholder="Unit, level or building" autoComplete="address-line2" v={v} set={set} errors={errors} />
        <div className="ob-three addr">
          <Field name="suburb" label="Suburb" autoComplete="address-level2" v={v} set={set} errors={errors} />
          <Pick name="state" label="State" none="Select" options={AU_STATES.map((s) => [s, STATE_NAME[s]] as const)} v={v} set={set} errors={errors} />
          <Field name="postcode" label="Postcode" inputMode="numeric" maxLength={4} autoComplete="postal-code" v={v} set={set} errors={errors} />
        </div>
        <div className="ob-two">
          <div className="ob-field">
            <label className="ob-label" htmlFor="ob-mobile">
              Mobile number
            </label>
            <span className={`ob-tel${errors?.mobile ? " bad" : ""}`}>
              <i aria-hidden="true">+61</i>
              <input
                id="ob-mobile"
                name="mobile"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                className="ob-input"
                placeholder="412 345 678"
                value={localMobile(v.mobile ?? "")}
                onChange={(e) => {
                  const typed = localMobile(e.target.value);
                  set("mobile", typed ? `+61 ${typed}` : "");
                }}
                aria-label="Mobile number, after +61"
                aria-invalid={errors?.mobile ? true : undefined}
                aria-describedby={errors?.mobile ? "ob-mobile-err" : undefined}
              />
            </span>
            <Note id="ob-mobile" errors={errors?.mobile} />
          </div>
          {lockEmail ? (
            <div className="ob-field">
              <label className="ob-label" htmlFor="ob-email">
                Email
              </label>
              <span className="ob-locked">
                <input id="ob-email" name="email" type="email" className={`ob-input${errors?.email ? " bad" : ""}`} value={v.email ?? ""} readOnly aria-describedby={errors?.email ? "ob-email-err" : "ob-email-hint"} />
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
                  <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                </svg>
              </span>
              <Note id="ob-email" errors={errors?.email} hint="Your invite was sent here" />
            </div>
          ) : (
            <Field name="email" label="Email" type="email" inputMode="email" autoComplete="email" v={v} set={set} errors={errors} />
          )}
        </div>
      </section>
    </div>
  );
}

/** The question cards' pictures (line icons, as the Tax details design's): the cards' own and the choices'. The steps' own pictures (`ITEM_ICON`) can be named too. */
const TAX_ICON: Record<string, ReactNode> = {
  idcard: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.2" />
      <circle cx="9" cy="10.6" r="1.7" />
      <path d="M6.3 15.2c.5-1.4 1.5-2 2.7-2s2.2.6 2.7 2M14.4 10h3.4M14.4 13.4h3.4" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M3.8 12h16.4M12 3.8c2.3 2.2 3.4 5 3.4 8.2s-1.1 6-3.4 8.2c-2.3-2.2-3.4-5-3.4-8.2s1.1-6 3.4-8.2z" />
    </>
  ),
  tickbox: (
    <>
      <rect x="4.5" y="5" width="15" height="14" rx="2.4" />
      <path d="m8.8 12.2 2.3 2.3 4.2-4.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.6V12l2.9 1.8" />
    </>
  ),
  hourglass: <path d="M7.5 4h9M7.5 20h9M8.5 4v3.2c0 1.5 3.5 3.3 3.5 4.8s-3.5 3.3-3.5 4.8V20M15.5 4v3.2c0 1.5-3.5 3.3-3.5 4.8s3.5 3.3 3.5 4.8V20" />,
  wallet: (
    <>
      <path d="M4.5 8.2h13.8a1.6 1.6 0 0 1 1.6 1.6v7.6a1.6 1.6 0 0 1-1.6 1.6H6.1a1.6 1.6 0 0 1-1.6-1.6zM4.5 8.2c0-1 .7-1.7 1.7-1.9l8.6-1.4c.8-.1 1.5.4 1.5 1.2v2.1" />
      <path d="M15.9 13.6h.1" />
    </>
  ),
  eyeoff: <path d="M4 4.5 20 19.5M9.9 6.3A8.6 8.6 0 0 1 12 6c4.2 0 7.3 3.1 8.5 6-.4 1-1.1 2.1-2 3M14.6 17.5c-.8.3-1.7.5-2.6.5-4.2 0-7.3-3.1-8.5-6 .6-1.4 1.7-2.9 3.2-4M10 10.2a2.7 2.7 0 0 0 3.7 3.8" />,
  home: <path d="M4.5 11.2 12 4.8l7.5 6.4M6.5 9.8V19h11V9.8M10.2 19v-4.6h3.6V19" />,
  plane: (
    <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
  ),
  briefcase: (
    <>
      <rect x="4" y="8" width="16" height="11" rx="2" />
      <path d="M9 8V6.4A1.4 1.4 0 0 1 10.4 5h3.2A1.4 1.4 0 0 1 15 6.4V8M4 13h16" />
    </>
  ),
  cap: <path d="m3.5 9.6 8.5-4 8.5 4-8.5 4zM7.2 11.6v4c0 1.2 2.2 2.4 4.8 2.4s4.8-1.2 4.8-2.4v-4M20.5 9.6v4.6" />,
  shield: (
    <>
      <path d="M12 4 5.5 6.4v5.2c0 3.9 2.6 7 6.5 8.4 3.9-1.4 6.5-4.5 6.5-8.4V6.4z" />
      <path d="m9.3 12.2 1.9 1.9 3.5-3.8" />
    </>
  ),
  plus: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8.4v7.2M8.4 12h7.2" />
    </>
  ),
  building: <path d="M5 20V6.2A1.2 1.2 0 0 1 6.2 5h7.6A1.2 1.2 0 0 1 15 6.2V20M15 10h2.8a1.2 1.2 0 0 1 1.2 1.2V20M3.5 20h17M8.2 8.6h3.6M8.2 12h3.6M8.2 15.4h3.6" />,
  users: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19c.6-3 2.7-4.8 5.5-4.8s4.9 1.8 5.5 4.8M15.5 5.8a3 3 0 0 1 0 5.6M17.6 14.6c1.6.7 2.6 2.2 3 4.4" />
    </>
  ),
  hash: <path d="M9.6 4.5 8 19.5M16 4.5l-1.6 15M5 9.2h14.5M4.5 14.8H19" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m15.6 15.6 4 4" />
    </>
  ),
  yes: <path d="m6.5 12.5 3.6 3.6 7.4-8" />,
  no: <path d="M7.5 7.5l9 9M16.5 7.5l-9 9" />,
};
const TaxIcon = ({ name, size = 18 }: { name: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {TAX_ICON[name] ?? ITEM_ICON[name]}
  </svg>
);
const REASON_ICON: Record<string, string> = { waiting: "hourglass", pension: "wallet", declined: "eyeoff" };
/** A yes / no pair as two choice cards: the words on each card, and a line under them. */
const yesNo = (yes: [string, string, string?], no: [string, string, string?]): ChoiceOption[] => [
  { value: "yes", title: yes[0], sub: yes[1], icon: <TaxIcon name={yes[2] ?? "yes"} /> },
  { value: "no", title: no[0], sub: no[1], icon: <TaxIcon name={no[2] ?? "no"} /> },
];
const plain = (options: readonly (readonly string[])[]): ChoiceOption[] => options.map(([value, title]) => ({ value, title }));

/**
 * A question's card (the Tax details design, 2026-12-10): a picture in a coloured tile, the question as the
 * card's heading with a line under it, and a "Learn about…" pill at the head's end that opens a short
 * explanation under the head. The answers follow.
 */
function QCard({ id, tone, icon, title, sub, learn, children }: { id: string; tone?: "teal"; icon: string; title: string; sub: string; learn?: { label: string; href?: string; body: ReactNode }; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="ob-card ob-sect ob-qcard" aria-labelledby={id}>
      <header className="ob-sect-h">
        <span className={`ob-sect-ic${tone ? ` ${tone}` : ""}`}>
          <TaxIcon name={icon} size={19} />
        </span>
        <div className="ob-sect-t">
          <h2 id={id}>{title}</h2>
          <p>{sub}</p>
        </div>
        {learn && (
          <button type="button" className="ob-learn-pill" aria-expanded={open} aria-controls={`${id}-learn`} onClick={() => setOpen((o) => !o)}>
            <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="7.5" fill="currentColor" />
              <path d="M8 7.2v4.3M8 4.6v.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            </svg>
            {learn.label}
          </button>
        )}
      </header>
      {learn && open && (
        <div className="ob-learn-pop" id={`${id}-learn`}>
          {learn.body}
          {learn.href && (
            <a href={learn.href} target="_blank" rel="noreferrer">
              Read more on the ATO website
              <Duo name="ext" size={13} stroke={2.2} />
              <span className="sr"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/** A TFN as it is typed: digits in threes ("123 456 782"), nine at most. */
const groupTfn = (s: string) =>
  s
    .replace(/\D/g, "")
    .slice(0, 9)
    .replace(/(\d{3})(?=\d)/g, "$1 ");

/** The TFN box: a lock, the digits spaced out, and a line saying what it is used for. */
function TfnField({ v, set, errors }: StepProps) {
  const id = useId();
  const bad = errors?.tfn;
  const hint = v.tfnEnd ? `Saved, ending in ${v.tfnEnd}. Leave it blank to keep it, or type a new one.` : "Stored securely and only used to work out and report your tax.";
  return (
    <div className="ob-field ob-tfn">
      <label className="ob-label" htmlFor={id}>
        What&apos;s your tax file number (TFN)?
      </label>
      <span className="ob-lead-ic">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
          <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
        </svg>
        <input
          id={id}
          name="tfn"
          className={`ob-input${bad ? " bad" : ""}`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={11}
          placeholder={v.tfnEnd ? `••• ••• ${v.tfnEnd}` : "000 000 000"}
          value={v.tfn ?? ""}
          onChange={(e) => {
            // typed at the end, the digits fall into threes; an edit in the middle is left alone, so the caret stays put
            const el = e.target;
            set("tfn", el.selectionStart === el.value.length ? groupTfn(el.value) : el.value);
          }}
          aria-invalid={bad ? true : undefined}
          aria-describedby={`${id}-${bad ? "err" : "hint"}`}
        />
      </span>
      <Note id={id} errors={bad} hint={hint} />
    </div>
  );
}

/**
 * Tax details: Xero's questions, each opening the next (`taxQuestions`). The look is the user's design image of
 * 2026-12-10, which shows the TFN and residency questions: a card per question (`QCard`) and its answers as choice
 * cards (`Choices`). What a card's answer opens (the TFN box, the reasons) sits under a line in the same card. The
 * later questions (type of work, study loan, tax-free threshold, additional tax) weren't in the image: they follow
 * the same pattern, and their cards' lines and the words on their Yes / No cards are mine.
 */
function TaxStep({ v, set, errors }: StepProps) {
  const shown = new Set(taxQuestions(v));
  const has = (f: Parameters<typeof shown.has>[0]) => shown.has(f);
  const p = { v, set, errors };
  const work = has("shearing") ? "shearing" : has("industry") ? "industry" : "";
  return (
    <div className="ob-sects">
      <QCard
        id="ob-q-tfn"
        icon="idcard"
        title="Can you provide your tax file number (TFN)?"
        sub="Your TFN helps your employer withhold the right amount of tax."
        learn={{
          label: "Learn about TFNs",
          href: ATO_TFN,
          body: (
            <>
              <p>Your tax file number (TFN) is your personal reference number in the tax system. It is on your ATO letters and notices of assessment, and in your ATO online account through myGov.</p>
              <p>You don&apos;t have to give it, but without it tax is taken from your pay at the highest rate.</p>
            </>
          ),
        }}
      >
        <Choices name="hasTfn" labelledBy="ob-q-tfn" options={yesNo(["Yes, I have my TFN", "Enter your 8 or 9 digit number", "tickbox"], ["No, not right now", "Tell us why you can't provide it", "clock"])} {...p} />
        {(has("tfn") || has("noTfnReason")) && (
          <div className="ob-follow">
            {has("tfn") && <TfnField {...p} />}
            {has("noTfnReason") && (
              <Choices
                name="noTfnReason"
                label="Select why you're not providing your TFN"
                stack
                options={NO_TFN_REASONS.map(([value, title, sub]) => ({ value, title, sub, icon: <TaxIcon name={REASON_ICON[value]} size={17} /> }))}
                {...p}
              />
            )}
          </div>
        )}
      </QCard>

      {has("resident") && (
        <QCard
          id="ob-q-resident"
          tone="teal"
          icon="globe"
          title="Are you an Australian resident for tax purposes?"
          sub="This decides which tax rates apply to your pay."
          learn={{
            label: "Learn about residency",
            href: ATO_RESIDENCY,
            body: <p>You are usually an Australian resident for tax purposes if you live in Australia, or have been here for more than half of the income year. Most people on a working holiday or a short stay are not.</p>,
          }}
        >
          <Choices
            name="resident"
            labelledBy="ob-q-resident"
            options={yesNo(["Yes, I'm a resident", "I live in Australia for tax purposes", "home"], ["No, I'm not a resident", "I am a foreign resident for tax purposes", "plane"])}
            {...p}
          />
        </QCard>
      )}

      {work && (
        <QCard
          id="ob-q-work"
          icon="briefcase"
          title={
            work === "shearing"
              ? "Will your work involve shearing or the production, cultivation or harvest of crops?"
              : "Will your work generally involve activities in the horticulture or arts and entertainment industries?"
          }
          sub="Certain types of work have specific tax rules in Australia."
          learn={{
            label: "Learn about these industries",
            body: (
              <p>The ATO has its own tax rules for work in shearing, horticulture (the production, cultivation or harvest of crops) and for actors, artists and entertainers. Your answers tell your employer which rules apply to your pay.</p>
            ),
          }}
        >
          <Choices
            name={work}
            labelledBy="ob-q-work"
            options={yesNo(["Yes, it will", work === "shearing" ? "Shearing, or work with crops" : "Horticulture, or arts and entertainment"], ["No, it won't", "Any other kind of work"])}
            {...p}
          />
          {has("workType") && (
            <div className="ob-follow">
              <Choices name="workType" label="Select the option that best describes the type of work you will be doing" stack options={plain(WORK_TYPES)} {...p} />
              {has("actorPay") && (
                <Choices
                  name="actorPay"
                  label="How will you be paid for your acting, artist, or entertainment work?"
                  hint="We need to understand how you'll be paid to calculate your tax correctly."
                  stack
                  options={plain(ACTOR_PAY)}
                  {...p}
                />
              )}
              {has("performances") && <Choices name="performances" label="How many performances will you be paid for per week?" stack options={plain(PERFORMANCES)} {...p} />}
            </div>
          )}
        </QCard>
      )}

      {has("help") && (
        <QCard
          id="ob-q-help"
          tone="teal"
          icon="cap"
          title="Do you have a Higher Education Loan Program (HELP), Student Start-up Loan (SSL) or Trade Support Loan (TSL) debt?"
          sub="Study and training loans are repaid through the tax system."
        >
          <Choices name="help" labelledBy="ob-q-help" options={yesNo(["Yes, I do", "A HELP, SSL or TSL debt"], ["No, I don't", "No study or training loan debt"])} {...p} />
        </QCard>
      )}

      {has("tft") && (
        <QCard
          id="ob-q-tft"
          icon="shield"
          title="Would you like to claim the tax-free threshold?"
          sub="The first $18,200 you earn each financial year isn't taxed."
          learn={{
            label: "Learn about the threshold",
            body: (
              <p>The tax-free threshold means the first $18,200 you earn each financial year isn&apos;t taxed. Claim it from one employer at a time, usually your main job. If you already claim it from another job, choose No.</p>
            ),
          }}
        >
          <Choices name="tft" labelledBy="ob-q-tft" options={yesNo(["Yes, claim it", "This is my only or main job"], ["No, don't claim it", "I claim it from another job"])} {...p} />
        </QCard>
      )}

      {has("extraTax") && (
        <QCard
          id="ob-q-extra"
          tone="teal"
          icon="plus"
          title="Would you like additional tax withheld in each payslip?"
          sub="On top of the tax worked out from your answers."
          learn={{
            label: "Learn about additional tax",
            body: <p>You can ask for more tax to be taken from each pay, on top of the tax worked out from your answers, for example to cover tax on other income.</p>,
          }}
        >
          <Choices name="extraTax" labelledBy="ob-q-extra" options={yesNo(["Yes, withhold more", "Choose an amount for each payslip"], ["No, thanks", "Only the tax worked out from my answers"])} {...p} />
          {has("extraAmount") && (
            <div className="ob-follow">
              <div className="ob-amount">
                <Field name="extraAmount" label="Specify the dollar amount you'd like withheld per payslip" prefix="$" inputMode="decimal" {...p} />
              </div>
            </div>
          )}
        </QCard>
      )}
    </div>
  );
}

/**
 * Superannuation details: Xero's questions, each opening the next (`superQuestions`), in the Tax details look
 * (user request 2026-12-10, "design this one too"; there was no design image, so the layout, the cards' lines, the
 * pictures and the words on the choice cards are mine): a card per question with choice cards, the notes about
 * stapled and default funds under a line in the card whose answer brings them up, then a card for the fund's
 * details (the search and the member number side by side), or two for a self-managed fund (the fund, its bank account).
 */
function SuperStep({ v, set, errors, business }: StepProps & { business: string }) {
  const shown = new Set(superQuestions(v));
  const p = { v, set, errors };
  const questions = (
    <p>
      <b>Got questions?</b> If you want to change your super fund, or have any other questions, please get in touch with {business}.
    </p>
  );
  return (
    <div className="ob-sects">
      <QCard
        id="ob-q-fund"
        icon="super"
        title="Do you have an existing super fund?"
        sub="Your employer pays your super contributions into a fund."
        learn={{
          label: "Learn about super funds",
          body: (
            <p>
              Super is money your employer pays into a fund for your retirement. You can choose the fund it goes to. If you don&apos;t, your employer checks with the ATO for a fund you already have (a &quot;stapled&quot; fund), or uses their own
              default fund.
            </p>
          ),
        }}
      >
        <Choices name="hasFund" labelledBy="ob-q-fund" options={yesNo(["Yes, I have a fund", "I already have a super account"], ["No, I don't", "I don't have a super account yet"])} {...p} />
        {v.hasFund === "no" && (
          <div className="ob-follow">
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
              {questions}
            </InfoBox>
          </div>
        )}
      </QCard>

      {shown.has("fundType") && (
        <QCard id="ob-q-fundtype" tone="teal" icon="building" title="Which fund would you like your super paid into?" sub="Name your own fund, or use the one your employer offers.">
          <Choices
            name="fundType"
            labelledBy="ob-q-fundtype"
            options={[
              { value: "nominate", title: "My own fund", sub: "I will nominate an existing super fund", icon: <TaxIcon name="super" /> },
              { value: "default", title: "My employer's default fund", sub: "I will use my employer's default fund", icon: <TaxIcon name="building" /> },
            ]}
            {...p}
          />
          {v.fundType === "default" && (
            <div className="ob-follow">
              <InfoBox>
                <p>You&apos;ve chosen to use your employer&apos;s default super fund. Your employer may have a conversation with you to confirm which fund to contribute to.</p>
                {questions}
              </InfoBox>
            </div>
          )}
        </QCard>
      )}

      {shown.has("smsf") && (
        <QCard id="ob-q-smsf" icon="users" title="Are you nominating a self-managed super fund?" sub="A self-managed super fund is a super fund managed by you or your company.">
          <Choices name="smsf" labelledBy="ob-q-smsf" options={yesNo(["Yes, it's self-managed", "I or my company manage the fund"], ["No, it isn't", "It's a fund run by a super provider"])} {...p} />
        </QCard>
      )}

      {shown.has("fundUsi") && (
        <QCard
          id="ob-fund-h"
          tone="teal"
          icon="search"
          title="Existing fund details"
          sub="Find your fund and add your member number."
          learn={{
            label: "Learn about member numbers",
            body: <p>Your member number is on your super fund&apos;s statements and welcome letter, and in the fund&apos;s app or website once you log in.</p>,
          }}
        >
          <div className="ob-two">
            <FundSearch business={business} {...p} />
            <Field name="member" label="Member number" hint="Between 1 and 20 characters (inclusive)" maxLength={25} {...p} />
          </div>
        </QCard>
      )}

      {shown.has("smsfName") && (
        <>
          <QCard id="ob-smsf-h" tone="teal" icon="idcard" title="Self-managed super fund details" sub="The fund's name, ABN and electronic service address.">
            <div className="ob-two">
              <Field name="smsfName" label="Fund name" {...p} />
              <Field name="smsfAbn" label="Fund ABN" inputMode="numeric" maxLength={14} {...p} />
              <Field name="smsfEsa" label="Electronic service address alias" hint="An SMSF requires an electronic service address to receive data messages associated with employer contributions sent" {...p} />
              <Field name="smsfMember" label="Member number" optional hint="Some funds assign a unique number to each member. If you do not have one, leave this box blank." maxLength={25} {...p} />
            </div>
          </QCard>
          <QCard
            id="ob-smsf-bank-h"
            icon="bank"
            title="Self-managed super fund bank details"
            sub="The fund's account, where your contributions are paid."
            learn={BSB_LEARN}
          >
            <BankFields names={{ name: "smsfAccName", bsb: "smsfBsb", account: "smsfAccount" }} {...p} />
          </QCard>
        </>
      )}
    </div>
  );
}

/** A BSB as it is typed: six digits with a hyphen in the middle ("062-000"). */
const groupBsb = (s: string) =>
  s
    .replace(/\D/g, "")
    .slice(0, 6)
    .replace(/(\d{3})(?=\d)/, "$1-");

/** A bank account's three boxes in one row (their own, and a self-managed fund's): the name, the BSB and the number, each with a picture and a line saying what goes in it. */
function BankFields({ names, v, set, errors }: StepProps & { names: { name: string; bsb: string; account: string } }) {
  const p = { v, set, errors };
  const end = v[`${names.account}End`];
  return (
    <div className="ob-three bank">
      <Field name={names.name} label="Account name" icon={<TaxIcon name="personal" size={16} />} hint="The name on the account, as your bank shows it." maxLength={40} {...p} />
      <Field name={names.bsb} label="BSB number" icon={<TaxIcon name="bank" size={16} />} placeholder="000-000" hint="6 digits." inputMode="numeric" maxLength={7} format={groupBsb} {...p} />
      <Field
        name={names.account}
        label="Bank account number"
        icon={<TaxIcon name="hash" size={16} />}
        inputMode="numeric"
        maxLength={12}
        autoComplete="off"
        placeholder={end ? `••••• ${end}` : undefined}
        hint={end ? `Saved, ending in ${end}. Leave it blank to keep it.` : "Up to 9 digits."}
        {...p}
      />
    </div>
  );
}

const BSB_LEARN = {
  label: "Learn about BSB numbers",
  body: <p>Your BSB is the 6-digit number for your bank and branch. It is in your banking app, on a bank statement, and sometimes on your card.</p>,
};

/**
 * Bank details, in the Tax details look (user request 2026-12-10, "design this one too"; there was no design image,
 * so the layout, the card's lines, the pictures and the tip are mine): one card with the three boxes in a row, and
 * under a line a tip to check the numbers.
 */
function BankStep({ v, set, errors }: StepProps) {
  return (
    <div className="ob-sects">
      <QCard id="ob-q-bank" icon="bank" title="Your bank account" sub="The account your pay goes into." learn={BSB_LEARN}>
        <BankFields names={{ name: "bankName", bsb: "bsb", account: "account" }} v={v} set={set} errors={errors} />
        <div className="ob-follow">
          <p className="ob-tipline">
            <TaxIcon name="shield" size={17} />
            Check the BSB and account number against your banking app or a statement, so your pay reaches the right account.
          </p>
        </div>
      </QCard>
    </div>
  );
}

/** The Review's cards, one per step (the design's names, lines and tile colours). */
const REVIEW_CARD: Record<OnboardStep, { title: string; sub: string; tone?: "amber" | "teal" | "violet" }> = {
  personal: { title: "Personal details", sub: "Basic information, address and contact" },
  tax: { title: "Tax details", sub: "Tax file number and residency", tone: "amber" },
  super: { title: "Superannuation", sub: "Where your super is paid", tone: "teal" },
  bank: { title: "Bank details", sub: "Where your pay goes", tone: "violet" },
};
const Pencil = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10.4 3.1 12.9 5.6 5.7 12.8l-3 .5.5-3z" />
  </svg>
);
const Warn = ({ size = 15 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4.6 3.7 19h16.6z" />
    <path d="M12 10.4v4M12 16.9v.1" />
  </svg>
);

/**
 * The Review (the user's design image of 2026-12-10): on the left a card per step (a picture tile, its name and a
 * line, an "Edit" pill that opens the step with "Save and review", and an arrow that folds the card; all open at
 * first), with what was given as small labels over the values, three to a row. On the right "Ready to submit":
 * each step with its state, and the declaration, which Submit asks for. Their bank account number shows whole
 * (user decision 2026-12-10), so the design's "Show" beside it isn't needed; the TFN shows as its last three digits.
 */
function Review({ v, onEdit, declared, onDeclare, needDeclare }: { v: Values; onEdit: (s: OnboardStep) => void; declared: boolean; onDeclare: (on: boolean) => void; needDeclare: boolean }) {
  const sections = reviewSections(v);
  const [shut, setShut] = useState<Set<OnboardStep>>(() => new Set());
  const noTfn = v.hasTfn === "no";
  /** Only someone who chose not to give a TFN is told about the highest rate: one waiting for theirs, or on a pension, is treated differently by the ATO. */
  const topRate = noTfn && v.noTfnReason === "declined";
  return (
    <div className="ob-rv">
      <div className="ob-rv-main">
        {ONBOARD_STEPS.map((step) => {
          const card = REVIEW_CARD[step];
          const secs = sections.filter((s) => s.step === step);
          const open = !shut.has(step);
          const id = `ob-rv-${step}`;
          return (
            <section key={step} className="ob-card ob-rv-card" aria-labelledby={`${id}-h`}>
              <header className="ob-sect-h">
                <span className={`ob-sect-ic${card.tone ? ` ${card.tone}` : ""}`}>
                  <ItemIcon name={step} />
                </span>
                <div className="ob-sect-t">
                  <h2 id={`${id}-h`}>{card.title}</h2>
                  <p>{card.sub}</p>
                </div>
                <button type="button" className="ob-editpill" onClick={() => onEdit(step)}>
                  <Pencil />
                  Edit<span className="sr"> {card.title.toLowerCase()}</span>
                </button>
                <button
                  type="button"
                  className="ob-rv-fold"
                  aria-expanded={open}
                  aria-controls={id}
                  aria-label={`${open ? "Hide" : "Show"} ${card.title.toLowerCase()}`}
                  onClick={() =>
                    setShut((cur) => {
                      const next = new Set(cur);
                      if (next.has(step)) next.delete(step);
                      else next.add(step);
                      return next;
                    })
                  }
                >
                  <Chevron up={open} />
                </button>
              </header>
              {open && (
                <div className="ob-rv-body" id={id}>
                  {secs.map((s) => (
                    <div key={s.title} className="ob-rv-group">
                      {secs.length > 1 && <h3>{s.title}</h3>}
                      <dl>
                        {s.rows.map(([label, value]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>
                              {value || <span className="ob-none-v">Not given</span>}
                              {topRate && step === "tax" && label === "Tax file number" && <span className="ob-rv-pill">Highest tax rate</span>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                  {topRate && step === "tax" && (
                    <p className="ob-rv-warn" role="note">
                      <Warn />
                      Tax will be withheld at the highest rate from each pay until you give your employer a TFN.
                    </p>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <aside className="ob-card ob-ready" aria-labelledby="ob-ready-h">
        <h2 id="ob-ready-h">Ready to submit</h2>
        <p>Your employer uses these details to pay you and to report your tax and super.</p>
        <ul>
          {ONBOARD_STEPS.map((step) => {
            const warn = step === "tax" && noTfn;
            return (
              <li key={step} className={warn ? "warn" : undefined}>
                <span className="ob-ready-ic">{warn ? <Warn size={14} /> : <Check size={12} />}</span>
                <b>{REVIEW_CARD[step].title}</b>
                <span>{warn ? "No TFN" : "Complete"}</span>
              </li>
            );
          })}
        </ul>
        <label className={`ob-declare${needDeclare ? " bad" : ""}`}>
          <input id="ob-declare" type="checkbox" checked={declared} onChange={(e) => onDeclare(e.target.checked)} aria-invalid={needDeclare ? true : undefined} aria-describedby={needDeclare ? "ob-declare-err" : undefined} />
          <span>I declare that the information I have given is true and correct.</span>
        </label>
        {needDeclare && <Note id="ob-declare" errors={["Tick the declaration before you submit"]} />}
        <p className="ob-ready-foot">Press Submit when you are ready.</p>
      </aside>
    </div>
  );
}

