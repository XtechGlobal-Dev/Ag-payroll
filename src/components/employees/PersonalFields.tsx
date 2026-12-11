"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { ageOn, AU_STATES, GENDERS, parseAddress, SALUTATIONS, STATE_NAME, type AddressParts } from "@server/payroll";
import { DatePicker } from "@/components/ui/DatePicker";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { InfoMark, Tip } from "@/components/ui/Tip";
import type { FormState } from "@/lib/form-state";

/**
 * The Personal details form's fields, shared by an employee's own page (`EmployeeDetail`) and the New employee page
 * (`NewEmployeePage`), laid out as the user's design image (2026-12-09): each section's name on the left and its
 * fields in two columns on the right.
 */

export const Svg = ({ d, size = 16, stroke = 2 }: { d: string; size?: number; stroke?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
export const CHEVRON = "M6 9l6 6 6-6";
export const ARROW_LEFT = "M19 12H5M11 6l-6 6 6 6";
export const UPLOAD = "M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15";

/** The soft colours a part's icon can have (the user's design image, 2026-12-11). */
export type Tone = "blue" | "violet" | "green" | "amber" | "sky" | "pink" | "grey";

/** A part's icon on its soft coloured tile. */
export const Tile = ({ icon, tone }: { icon: DuoName; tone: Tone }) => (
  <span className={`edt-tile ${tone}`} aria-hidden="true">
    <Duo name={icon} size={18} />
  </span>
);

/** A part's name at the left of its fields: its icon, the name and a line about it. */
export function SideHead({ icon, tone, title, lead }: { icon: DuoName; tone: Tone; title: string; lead?: ReactNode }) {
  return (
    <div className="edt-side-h">
      <Tile icon={icon} tone={tone} />
      <div>
        <h4>{title}</h4>
        {lead && <p>{lead}</p>}
      </div>
    </div>
  );
}

/** A label with "(optional)" in grey and an "i" where the design has one. */
function Label({ id, label, optional, tip }: { id: string; label: string; optional?: boolean; tip?: string }) {
  return (
    <div className="edt-lab">
      <label htmlFor={id}>
        {label}
        {optional && <span> (optional)</span>}
      </label>
      {tip && <Tip text={tip} />}
    </div>
  );
}

/** One labelled input of the Personal details form: what was wrong with it at the last Save, or its hint. */
function Text({
  name,
  label,
  optional,
  tip,
  hint,
  state,
  ...rest
}: { name: string; label: string; optional?: boolean; tip?: string; hint?: string; state: FormState } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  const id = useId();
  const errors = state.fieldErrors?.[name];
  return (
    <div className="inv-field">
      <Label id={id} label={label} optional={optional} tip={tip} />
      <input
        id={id}
        name={name}
        className={`inv-input${errors ? " invalid" : ""}`}
        defaultValue={rest.value === undefined ? state.values?.[name] : undefined}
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

/** One labelled date of the form, with the app's own calendar (`DatePicker`). */
function Day({ name, label, hint, state, ...rest }: { name: string; label: string; hint?: string; state: FormState; value: string; onChange: (day: string) => void; min?: string; max?: string; today: string }) {
  const id = useId();
  const errors = state.fieldErrors?.[name];
  return (
    <div className="inv-field">
      <Label id={id} label={label} />
      <DatePicker id={id} name={name} invalid={!!errors} describedBy={errors ? `${id}-err` : hint ? `${id}-hint` : undefined} {...rest} />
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

/** One labelled list of the form; the first choice is "not chosen". */
function Pick({ name, label, optional, tip, none, options, state }: { name: string; label: string; optional?: boolean; tip?: string; none: string; options: readonly (readonly [string, string])[]; state: FormState }) {
  const id = useId();
  const errors = state.fieldErrors?.[name];
  return (
    <div className="inv-field">
      <Label id={id} label={label} optional={optional} tip={tip} />
      <select id={id} name={name} className={`inv-input inv-select${errors ? " invalid" : ""}`} defaultValue={state.values?.[name] ?? ""} aria-invalid={errors ? true : undefined} aria-describedby={errors ? `${id}-err` : undefined}>
        <option value="">{none}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      {errors && (
        <span className="inv-err" id={`${id}-err`}>
          {errors[0]}
        </span>
      )}
    </div>
  );
}

/**
 * "Address search": an address typed on one line is read into the street, suburb, state and postcode (`parseAddress`),
 * and choosing it fills those fields. Nothing is looked up: no address service is connected, so it only reads
 * what was typed.
 */
function AddressSearch({ onPick, placeholder }: { onPick: (a: AddressParts) => void; placeholder: string }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const found = parseAddress(q);
  const pick = () => {
    if (!found) return;
    onPick(found);
    setQ("");
    setOpen(false);
  };
  return (
    <div className="inv-field edt-full edt-addr">
      <Label id={id} label="Address search" />
      <div className="dir-search edt-find">
        <Duo name="search" size={17} line />
        <input
          id={id}
          type="search"
          role="combobox"
          aria-expanded={open && !!q.trim()}
          aria-controls={`${id}-pop`}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={placeholder}
          value={q}
          onChange={(ev) => (setQ(ev.target.value), setOpen(true))}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(ev) => {
            // Enter chooses the address; it must never send the whole form
            if (ev.key === "Enter") (ev.preventDefault(), pick());
            if (ev.key === "Escape") setOpen(false);
          }}
        />
      </div>
      {open && q.trim() && (
        <div className="edt-addr-pop" id={`${id}-pop`} role="listbox">
          {found ? (
            // chosen on pointer down, before the input loses the focus and the list closes
            <button type="button" role="option" aria-selected="true" onPointerDown={(ev) => (ev.preventDefault(), pick())}>
              <b>{found.addr1}</b>
              <small>
                {found.suburb} {found.state} {found.postcode}
              </small>
            </button>
          ) : (
            <p>Type the whole address on one line, like 11 Sample Street, Lakelands WA 6180. It is read as typed: no address list is connected to check it against.</p>
          )}
        </div>
      )}
    </div>
  );
}

const ADDRESS_FIELDS = ["addr1", "addr2", "suburb", "state", "postcode"] as const;

/**
 * The three sections: Basic information, Contact information and Emergency contact. Put it inside the page's
 * `<form>`; the field names are `PERSONAL_FIELDS` (server/payroll/profile.ts). `photo` is what sits under
 * "Basic information" (the photo and Upload photo on an employee's page; nothing for someone not yet on file).
 */
export function PersonalFields({
  state,
  today,
  dob,
  onDob,
  firstName,
  canEdit,
  photo,
  foldAddress = false,
  portal,
  say,
}: {
  /** The last Save's answer: what was typed and what was wrong with it; before that, what is on file. */
  state: FormState;
  /** yyyy-mm-dd, from the server. */
  today: string;
  /** The date of birth being typed (the age line follows it). */
  dob: string;
  onDob: (v: string) => void;
  /** For the age line: "Gabriel is 32 years old". */
  firstName: string;
  canEdit: boolean;
  photo?: ReactNode;
  /**
   * The New employee page: the address fields stay folded under "Enter address manually" until that is chosen, an
   * address is read by Address search, or one of them was refused.
   */
  foldAddress?: boolean;
  /** Where they stand with the staff portal, and what can be done about it; leave out for someone not on file yet. */
  portal?: ReactNode;
  /** Shows a short message at the foot of the window. */
  say: (msg: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const age = ageOn(dob, today);
  const [manual, setManual] = useState(!foldAddress);
  const addressShown = manual || ADDRESS_FIELDS.some((f) => state.fieldErrors?.[f] || state.values?.[f]);
  /** Address search: put the address that was read into the form's own fields. */
  const fillAddress = (a: AddressParts) => {
    const form = root.current?.closest("form");
    for (const [name, value] of Object.entries(a)) {
      const field = form?.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value;
    }
    setManual(true);
    say("Address filled in. Save to keep it.");
  };
  const setDob = onDob;
  return (
    <>
      <div className="edt-sec" ref={root}>
        <div className="edt-side">
          <SideHead icon="person" tone="blue" title="Basic information" />
          {photo}
        </div>
        <fieldset className="edt-fields" disabled={!canEdit}>
          <legend className="sr">Basic information</legend>
          <Pick name="salutation" label="Title" optional none="" options={SALUTATIONS.map((t) => [t, t] as const)} state={state} />
          <Text name="first" label="First name" state={state} />
          <Text name="middle" label="Middle name" optional state={state} />
          <Text name="last" label="Last name" state={state} />
          <Day name="dob" label="Date of birth" max={today} today={today} value={dob} onChange={setDob} hint={age === null ? undefined : `${firstName ? `${firstName} is` : "They are"} ${age} ${age === 1 ? "year" : "years"} old`} state={state} />
          <Text name="title" label="Job title" optional state={state} />
          <Pick name="gender" label="Gender" tip="Kept on their file only. It doesn't change their pay." none="Select gender" options={GENDERS.map((g) => [g.code, g.label] as const)} state={state} />
        </fieldset>
      </div>

      <div className="edt-sec">
        <div className="edt-side">
          <SideHead icon="pin" tone="green" title="Contact information" />
        </div>
        <fieldset className="edt-fields" disabled={!canEdit}>
          <legend className="sr">Contact information</legend>
          <AddressSearch onPick={fillAddress} placeholder={foldAddress ? "Search for an address" : "Search for a different address"} />
          {!addressShown && (
            <button type="button" className="edt-manual-link edt-full" onClick={() => setManual(true)}>
              Enter address manually
            </button>
          )}
          {/* folded, the fields stay in the form, so Address search can fill them */}
          <div className="edt-manual" hidden={!addressShown}>
            <Text name="addr1" label="Address" state={state} />
            <Text name="addr2" label="Address line 2" optional state={state} />
            <Text name="suburb" label="Suburb" state={state} />
            <div className="edt-pair">
              <Pick name="state" label="State" none="Select state" options={AU_STATES.map((s) => [s, STATE_NAME[s]] as const)} state={state} />
              <Text name="postcode" label="Postcode" inputMode="numeric" maxLength={4} state={state} />
            </div>
          </div>
          <Text name="mobile" label="Mobile number" tip="Kept on their file. Payroll doesn't send text messages." type="tel" inputMode="tel" state={state} />
          <Text name="phone" label="Phone number" optional type="tel" inputMode="tel" state={state} />
          <Text name="email" label="Email" tip="Shown in the employees list. Payroll doesn't send emails yet." type="email" inputMode="email" state={state} />
          {portal}
          <p className="edt-info edt-full">
            <span className="edt-info-mark">
              <InfoMark />
            </span>
            <span>In the staff portal, employees see their payslips and leave, and send in leave requests and timesheets.{!portal && " Save them first, then invite them from their own page."}</span>
          </p>
        </fieldset>
      </div>

      <div className="edt-sec">
        <div className="edt-side">
          <SideHead icon="phone" tone="pink" title="Emergency contact" />
        </div>
        <fieldset className="edt-fields" disabled={!canEdit}>
          <legend className="sr">Emergency contact</legend>
          <Text name="ename" label="Name" optional state={state} />
          <Text name="erel" label="Relationship" optional state={state} />
          <Text name="ephone" label="Phone number" optional type="tel" inputMode="tel" state={state} />
          <Text name="eemail" label="Email" optional type="email" inputMode="email" state={state} />
        </fieldset>
      </div>
    </>
  );
}
