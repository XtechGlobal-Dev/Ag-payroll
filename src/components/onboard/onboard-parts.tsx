"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { formatAbnDigits, searchFunds, findFund } from "@server/payroll";
import { Duo } from "@/components/ui/duo-icons";

/**
 * The self-onboarding page's form parts (Xero's patterns in Payroll's look): a yes / no pair joined in one box
 * (`Seg`), a stacked list of choices (`List`), a labelled input (`Field`), an "ⓘ Learn about…" line that opens a
 * short explanation (`Learn`), the super fund search (`FundSearch`) and the note at the foot of the window (`Toast`).
 * Every part takes the step's values and errors; `set` changes one value.
 */

export type Values = Record<string, string>;
export type Errors = Record<string, string[]> | undefined;
export type Set = (name: string, value: string) => void;

const Bang = () => (
  <svg className="ob-bang" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="7.5" fill="currentColor" />
    <path d="M8 4.3v4.6M8 11.2v.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
  </svg>
);

/** What is wrong with a field, or its hint. */
export function Note({ id, errors, hint }: { id: string; errors?: string[]; hint?: ReactNode }) {
  if (errors)
    return (
      <p className="ob-err" id={`${id}-err`}>
        <Bang />
        {errors[0]}
      </p>
    );
  return hint ? (
    <p className="ob-hint" id={`${id}-hint`}>
      {hint}
    </p>
  ) : null;
}

const YES_NO: readonly (readonly [string, string])[] = [
  ["yes", "Yes"],
  ["no", "No"],
];

/** A question answered Yes or No, the two choices side by side in one box (Xero's radio pair). */
export function Seg({ name, label, v, set, errors, hint, children, options = YES_NO }: { name: string; label: string; v: Values; set: Set; errors: Errors; hint?: ReactNode; children?: ReactNode; options?: readonly (readonly [string, string])[] }) {
  const id = useId();
  const bad = errors?.[name];
  return (
    <fieldset className="ob-q" aria-describedby={bad ? `${id}-err` : hint ? `${id}-hint` : undefined}>
      <legend className="ob-label">{label}</legend>
      <div className={`ob-seg${bad ? " bad" : ""}`}>
        {options.map(([value, text]) => (
          <label key={value} className={v[name] === value ? "on" : undefined}>
            <input type="radio" name={name} value={value} checked={v[name] === value} onChange={() => set(name, value)} aria-invalid={bad ? true : undefined} />
            <span>{text}</span>
          </label>
        ))}
      </div>
      <Note id={id} errors={bad} hint={hint} />
      {children}
    </fieldset>
  );
}

/** A question with several answers, one under the other, each with an optional line under it. */
export function List({ name, label, v, set, errors, options, hint }: { name: string; label: string; v: Values; set: Set; errors: Errors; options: readonly (readonly string[])[]; hint?: ReactNode }) {
  const id = useId();
  const bad = errors?.[name];
  return (
    <fieldset className="ob-q" aria-describedby={bad ? `${id}-err` : hint ? `${id}-hint` : undefined}>
      <legend className="ob-label">{label}</legend>
      <div className={`ob-list${bad ? " bad" : ""}`}>
        {options.map(([value, text, sub]) => (
          <label key={value} className={v[name] === value ? "on" : undefined}>
            <input type="radio" name={name} value={value} checked={v[name] === value} onChange={() => set(name, value)} aria-invalid={bad ? true : undefined} />
            <span>
              {sub ? <b>{text}</b> : text}
              {sub && <small>{sub}</small>}
            </span>
          </label>
        ))}
      </div>
      <Note id={id} errors={bad} hint={hint} />
    </fieldset>
  );
}

/** A labelled input. `prefix` sits inside it on the left ("$"). */
export function Field({
  name,
  label,
  v,
  set,
  errors,
  hint,
  optional,
  prefix,
  ...rest
}: { name: string; label: string; v: Values; set: Set; errors: Errors; hint?: ReactNode; optional?: boolean; prefix?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "value" | "onChange" | "prefix">) {
  const id = useId();
  const bad = errors?.[name];
  const input = (
    <input
      id={id}
      name={name}
      className={`ob-input${bad ? " bad" : ""}${prefix ? " has-pre" : ""}`}
      value={v[name] ?? ""}
      onChange={(e) => set(name, e.target.value)}
      aria-invalid={bad ? true : undefined}
      aria-describedby={bad ? `${id}-err` : hint ? `${id}-hint` : undefined}
      {...rest}
    />
  );
  return (
    <div className="ob-field">
      <label className="ob-label" htmlFor={id}>
        {label}
        {optional && <span> (optional)</span>}
      </label>
      {prefix ? (
        <span className="ob-pre">
          <i aria-hidden="true">{prefix}</i>
          {input}
        </span>
      ) : (
        input
      )}
      <Note id={id} errors={bad} hint={hint} />
    </div>
  );
}

/** A labelled list. */
export function Pick({ name, label, v, set, errors, none, options, optional }: { name: string; label: string; v: Values; set: Set; errors: Errors; none: string; options: readonly (readonly [string, string])[]; optional?: boolean }) {
  const id = useId();
  const bad = errors?.[name];
  return (
    <div className="ob-field">
      <label className="ob-label" htmlFor={id}>
        {label}
        {optional && <span> (optional)</span>}
      </label>
      <select id={id} name={name} className={`ob-input ob-select${bad ? " bad" : ""}${v[name] ? "" : " blank"}`} value={v[name] ?? ""} onChange={(e) => set(name, e.target.value)} aria-invalid={bad ? true : undefined} aria-describedby={bad ? `${id}-err` : undefined}>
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

/** "ⓘ Learn about …": opens a short explanation under it, with the ATO's page when there is one. */
export function Learn({ label, children, href }: { label: string; children: ReactNode; href?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="ob-learn">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="ob-info">
          <circle cx="8" cy="8" r="7.5" fill="currentColor" />
          <path d="M8 7.2v4.3M8 4.6v.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </svg>
        {label}
      </button>
      {open && (
        <div className="ob-learn-pop" id={id}>
          {children}
          {href && (
            <a href={href} target="_blank" rel="noreferrer">
              Read more on the ATO website
              <Duo name="ext" size={13} stroke={2.2} />
              <span className="sr"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/** A grey panel of information (Xero's stapled fund and default fund notes). */
export function InfoBox({ children }: { children: ReactNode }) {
  return (
    <div className="ob-box" role="note">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="ob-info">
        <circle cx="8" cy="8" r="7.5" fill="currentColor" />
        <path d="M8 7.2v4.3M8 4.6v.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </svg>
      <div>{children}</div>
    </div>
  );
}

/**
 * "Fund name search": type a fund's name or USI, pick it from the list; the picked fund's name, ABN and USI show
 * under it, and × clears it. Only the funds Payroll lists can be picked (server/payroll/super-funds.ts).
 */
export function FundSearch({ v, set, errors, business }: { v: Values; set: Set; errors: Errors; business: string }) {
  const id = useId();
  const picked = findFund(v.fundUsi ?? "");
  const [q, setQ] = useState(picked?.name ?? "");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const bad = errors?.fundUsi;
  const found = searchFunds(q);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  const choose = (usi: string) => {
    const f = findFund(usi);
    if (!f) return;
    set("fundUsi", f.usi);
    setQ(f.name);
    setOpen(false);
  };
  return (
    <div className="ob-field" ref={wrap}>
      <label className="ob-label" htmlFor={id}>
        Fund name search
      </label>
      <div className="ob-search">
        <input
          id={id}
          className={`ob-input${bad ? " bad" : ""}`}
          role="combobox"
          aria-expanded={open && !!q.trim() && !picked}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-invalid={bad ? true : undefined}
          aria-describedby={bad ? `${id}-err` : undefined}
          autoComplete="off"
          placeholder="Search by fund name or USI"
          value={q}
          readOnly={!!picked}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setAt(0);
          }}
          onFocus={() => !picked && setOpen(true)}
          onKeyDown={(e) => {
            if (picked) return;
            if (e.key === "ArrowDown") (e.preventDefault(), setAt((i) => Math.min(i + 1, found.length - 1)));
            if (e.key === "ArrowUp") (e.preventDefault(), setAt((i) => Math.max(i - 1, 0)));
            if (e.key === "Enter") {
              e.preventDefault();
              if (found[at]) choose(found[at].usi);
            }
            if (e.key === "Escape") setOpen(false);
          }}
        />
        {picked && (
          <button
            type="button"
            className="ob-clear"
            aria-label="Clear the fund"
            onClick={() => {
              set("fundUsi", "");
              setQ("");
              document.getElementById(id)?.focus();
            }}
          >
            <Duo name="x" size={16} stroke={2.2} />
          </button>
        )}
        {open && !picked && q.trim() && (
          <div className="ob-drop" id={`${id}-list`} role="listbox">
            {found.length ? (
              found.map((f, i) => (
                <button key={f.usi} type="button" role="option" aria-selected={i === at} className={i === at ? "at" : undefined} onPointerDown={(e) => (e.preventDefault(), choose(f.usi))}>
                  {f.name}
                </button>
              ))
            ) : (
              <div className="ob-none">
                <Duo name="search" size={22} />
                <b>No funds found</b>
                <span>Only some funds can be searched for now. If yours isn&apos;t listed, choose your employer&apos;s default fund, or ask {business}.</span>
              </div>
            )}
          </div>
        )}
      </div>
      <Note id={id} errors={bad} />
      {picked && (
        <dl className="ob-fund">
          <div>
            <dt>Fund name</dt>
            <dd>{picked.name}</dd>
          </div>
          <div>
            <dt>Australian Business Number</dt>
            <dd className="num">{formatAbnDigits(picked.abn)}</dd>
          </div>
          <div>
            <dt>Unique Superannuation Identifier</dt>
            <dd className="num">{picked.usi}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}

/** The note at the foot of the window, on the left (Xero's "Tax details saved"); red when something failed. */
export function Toast({ msg, bad, onClose }: { msg: string; bad?: boolean; onClose: () => void }) {
  return (
    <div className="ob-toast-slot" role="status" aria-live="polite">
      {msg && (
        <div className={`ob-toast${bad ? " bad" : ""}`}>
          <span>{msg}</span>
          <button type="button" aria-label="Close" onClick={onClose}>
            <Duo name="x" size={16} stroke={2.2} />
          </button>
        </div>
      )}
    </div>
  );
}
