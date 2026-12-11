"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { dayMonthYear, type EmployeeFile, type EmployeeTabKey, type HistoryEntry } from "@server/payroll";
import { Svg } from "@/components/employees/PersonalFields";
import { DatePicker } from "@/components/ui/DatePicker";
import { Duo } from "@/components/ui/duo-icons";
import { InfoMark, Tip } from "@/components/ui/Tip";
import type { FormState } from "@/lib/form-state";

/** The parts the tabs of an employee's own page are made of (2026-12-10). */

/** Sends one change to the server (`employeeTabAction`; a preview page passes its own). */
export type RunOp = (op: string, data: unknown) => Promise<FormState>;

/** What every tab gets from the page. */
export interface TabProps {
  file: EmployeeFile;
  run: RunOp;
  canEdit: boolean;
  /** yyyy-mm-dd, from the server. */
  today: string;
  /** The page's toast. */
  say: (msg: string) => void;
  /** Tell the page whether something typed isn't saved yet. */
  onDirty: (dirty: boolean) => void;
}

export type Errors = Record<string, string[]>;

/** One Save: sends it, says what came back, and keeps what was wrong for the fields to show. */
export function useOp(run: RunOp, say: (msg: string) => void) {
  const [busy, start] = useTransition();
  const [state, setState] = useState<FormState>({});
  const root = useRef<HTMLDivElement>(null);
  const send = (op: string, data: unknown, then?: () => void) => {
    if (busy) return;
    start(async () => {
      let answer: FormState;
      try {
        answer = await run(op, data);
      } catch {
        answer = { error: "That wasn't saved. Check your connection and try again." };
      }
      const bad = answer.error || answer.fieldErrors;
      setState(bad ? answer : {});
      if (bad) return;
      if (answer.notice) say(answer.notice);
      then?.();
    });
  };
  // a refused Save goes to the first field that is wrong
  useEffect(() => {
    if (state.fieldErrors) root.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [state]);
  return { busy, errors: state.fieldErrors ?? ({} as Errors), error: state.error, send, clear: () => setState({}), root };
}

interface LabelProps {
  label: string;
  optional?: boolean;
  tip?: string;
  hint?: ReactNode;
  error?: string[];
  className?: string;
}

/** A label, its field and what is wrong with it (or its hint). */
export function Field({ label, optional, tip, hint, error, className = "", children }: LabelProps & { children: (a: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className={`inv-field ${className}`}>
      <div className="edt-lab">
        <label htmlFor={id}>
          {label}
          {optional && <span> (optional)</span>}
        </label>
        {tip && <Tip text={tip} />}
      </div>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-err` : hint ? `${id}-hint` : undefined })}
      {error ? (
        <span className="inv-err" id={`${id}-err`}>
          {error[0]}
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

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "id" | "className">;

/** A text box. `unit` sits inside it: "$" before the figure, anything else after. */
export function Text({ label, optional, tip, hint, error, className, value, onChange, unit, ...rest }: LabelProps & InputProps & { value: string; onChange: (v: string) => void; unit?: string }) {
  return (
    <Field {...{ label, optional, tip, hint, error, className }}>
      {(a) => (
        <span className={unit ? `et-unit${unit === "$" ? " before" : ""}` : "et-plain"}>
          {unit && <em aria-hidden="true">{unit}</em>}
          <input {...a} {...rest} className={`inv-input${error ? " invalid" : ""}${unit ? " num" : ""}`} value={value} autoComplete="off" onChange={(ev) => onChange(ev.target.value)} />
        </span>
      )}
    </Field>
  );
}

export function Pick({
  label, optional, tip, hint, error, className, value, onChange, none, options, disabled,
}: LabelProps & { value: string; onChange: (v: string) => void; /** The "not chosen" line; leave out when one is always chosen. */ none?: string; options: readonly (readonly [string, string, ...string[]])[]; disabled?: boolean }) {
  return (
    <Field {...{ label, optional, tip, hint, error, className }}>
      {(a) => (
        <select {...a} className={`inv-input inv-select${error ? " invalid" : ""}`} value={value} disabled={disabled} onChange={(ev) => onChange(ev.target.value)}>
          {none !== undefined && <option value="">{none}</option>}
          {options.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Day({ label, optional, tip, hint, error, className, value, onChange, today, disabled, ...rest }: LabelProps & { value: string; onChange: (v: string) => void; today: string; min?: string; max?: string; disabled?: boolean }) {
  return (
    <Field {...{ label, optional, tip, hint, error, className }}>
      {(a) => <DatePicker id={a.id} value={value} onChange={onChange} today={today} invalid={!!error} describedBy={a["aria-describedby"]} disabled={disabled} {...rest} />}
    </Field>
  );
}

/** A tick box, and what it opens while it is ticked. */
export function Check({ label, tip, checked, onChange, disabled, children }: { label: string; tip?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <div className={`et-check${disabled ? " off" : ""}`}>
      <div className="et-check-row">
        <label>
          <input type="checkbox" checked={checked} disabled={disabled} onChange={(ev) => onChange(ev.target.checked)} />
          {label}
        </label>
        {tip && <Tip text={tip} />}
      </div>
      {checked && children && <div className="et-check-more">{children}</div>}
    </div>
  );
}

/** Two choices side by side as cards. */
export function Cards<T extends string>({ name, value, onChange, options }: { name: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string, string])[] }) {
  const id = useId();
  return (
    <fieldset className="inv-set edt-full">
      <legend className="sr">{name}</legend>
      <div className="inv-choices">
        {options.map(([v, title, line]) => (
          <label key={v} className="inv-choice">
            <input type="radio" name={id} checked={value === v} onChange={() => onChange(v)} />
            <span>
              <b>{title}</b>
              {line && <small>{line}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** One part of a tab's card: its name (and a line) on the left, its fields on the right. */
export function Section({ title, lead, children, disabled, plain }: { title: string; lead?: ReactNode; children: ReactNode; disabled?: boolean; /** No two-column grid: the part lays itself out. */ plain?: boolean }) {
  return (
    <div className="edt-sec et-sec">
      <div className="edt-side">
        <h4>{title}</h4>
        {lead && <p>{lead}</p>}
      </div>
      <fieldset className={plain ? "et-part" : "edt-fields"} disabled={disabled}>
        <legend className="sr">{title}</legend>
        {children}
      </fieldset>
    </div>
  );
}

/** A note in a box: blue to inform, amber to warn. */
export function Note({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return (
    <div className={`edt-full et-note ${tone}`}>
      <span className="edt-info-mark">{tone === "warn" ? <Duo name="alert" size={17} /> : <InfoMark />}</span>
      <div>{children}</div>
    </div>
  );
}

/** A link to a page outside Payroll. */
export const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="inv-link" href={href} target="_blank" rel="noreferrer">
    {children}
    <Duo name="ext" size={13} stroke={2.2} />
  </a>
);

export function Problem({ error }: { error?: string }) {
  return error ? (
    <p className="edt-msg" role="alert">
      {error}
    </p>
  ) : null;
}

/** A tab card's foot: what is on the left, then Cancel and Save. */
export function SaveBar({ busy, dirty, onCancel, onSave, left }: { busy: boolean; dirty: boolean; onCancel: () => void; onSave: () => void; left?: ReactNode }) {
  return (
    <div className="edt-actions">
      {left}
      <span />
      <button type="button" className="bbtn" disabled={busy || !dirty} onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className="bbtn primary" disabled={busy} onClick={onSave}>
        {busy ? "Saving…" : "Save"}
      </button>
    </div>
  );
}

/**
 * A pop-up form: its title with a close button, what is in it, and its buttons. Escape and a press outside close
 * it; Tab stays inside; the focus goes to its first field and, when it closes, back to where it was.
 */
export function Dialog({ title, onClose, busy = false, foot, wide, children }: { title: string; onClose: () => void; busy?: boolean; foot: ReactNode; wide?: boolean; children: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = busy ? () => {} : onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>(".et-dlg-body :is(input:not([type='file']), select, textarea):not(:disabled)") ?? box.current?.querySelector<HTMLElement>(".et-dlg-foot button:last-child");
    first?.focus();
    return () => before?.focus?.();
  }, []);
  const onKey = (ev: React.KeyboardEvent) => {
    if (ev.key === "Escape") return close.current();
    if (ev.key !== "Tab") return;
    const stops = [...(box.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex='0']") ?? [])].filter((x) => x.offsetParent);
    const edge = ev.shiftKey ? stops[0] : stops[stops.length - 1];
    if (document.activeElement !== edge) return;
    ev.preventDefault();
    (ev.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  };
  return createPortal(
    <div className="gen-backdrop" onPointerDown={(ev) => ev.target === ev.currentTarget && close.current()}>
      <div ref={box} className={`gen-modal et-dlg${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={onKey}>
        <div className="et-dlg-head">
          <h3 id={id}>{title}</h3>
          <button type="button" className="et-x" aria-label="Close" disabled={busy} onClick={onClose}>
            <Duo name="x" size={18} stroke={2} />
          </button>
        </div>
        <div className="et-dlg-body">{children}</div>
        <div className="et-dlg-foot">{foot}</div>
      </div>
    </div>,
    document.body,
  );
}

/** A question before something that can't be taken back with a click. */
export function Ask({ title, text, yes, busy, error, onYes, onClose, calm }: { title: string; text: ReactNode; yes: string; busy?: boolean; error?: string; onYes: () => void; onClose: () => void; /** Not a loss: the button isn't red. */ calm?: boolean }) {
  const id = useId();
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  return createPortal(
    <div className="gen-backdrop et-top" onClick={(ev) => ev.target === ev.currentTarget && !busy && onClose()}>
      <div className="gen-modal edt-ask" role="alertdialog" aria-modal="true" aria-labelledby={id} aria-describedby={`${id}-d`}>
        <h3 id={id}>{title}</h3>
        <p id={`${id}-d`}>{text}</p>
        <Problem error={error} />
        <div className="edt-ask-foot">
          <button type="button" className="bbtn" autoFocus disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={calm ? "bbtn primary" : "bbtn danger solid"} disabled={busy} onClick={onYes}>
            {yes}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** "Couldn't find anything here" in the middle of a card. */
export function Empty({ icon, title, text, children }: { icon?: ReactNode; title: string; text: ReactNode; children?: ReactNode }) {
  return (
    <div className="biz-empty edt-void et-empty">
      {icon && <span className="et-empty-ic">{icon}</span>}
      <b>{title}</b>
      <span>{text}</span>
      {children}
    </div>
  );
}

/** The time a change was made, in the reader's own time zone. Only drawn after a click, so never on the server. */
const timeOf = (at: string): string => new Date(at).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });

/** History under the tab: who changed what and when, newest first (a click on Date turns it over). */
export function History({ entries, tab }: { entries: readonly HistoryEntry[]; tab: EmployeeTabKey }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [oldest, setOldest] = useState(false);
  const mine = entries.filter((h) => !h.tab || h.tab === tab);
  const rows = oldest ? [...mine].reverse() : mine;
  return (
    <section className="edt-card edt-history">
      <button type="button" className="edt-history-h" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Svg d="M9 5l7 7-7 7" size={15} stroke={2.2} />
        <h3>History</h3>
      </button>
      {open && (
        <div id={id} className="et-scroll">
          {rows.length ? (
            <table className="et-table et-history">
              <thead>
                <tr>
                  <th scope="col" aria-sort={oldest ? "ascending" : "descending"}>
                    <button type="button" onClick={() => setOldest(!oldest)}>
                      Date <span aria-hidden="true">{oldest ? "↑" : "↓"}</span>
                    </button>
                  </th>
                  <th scope="col">User</th>
                  <th scope="col">Item</th>
                  <th scope="col">Detail</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((h, i) => (
                  <tr key={i}>
                    <td className="num">
                      {dayMonthYear(h.on)}
                      {h.at && <small>{timeOf(h.at)}</small>}
                    </td>
                    <td>{h.by}</td>
                    <td>{h.what}</td>
                    <td>{h.lines?.length ? h.lines.map((l, j) => <div key={j}>{l}</div>) : <span className="emp-none">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="et-none">Nothing recorded yet.</p>
          )}
        </div>
      )}
    </section>
  );
}

/** Keep a form's values together, and tell the page when they differ from what is on file. */
export function useForm<T extends object>(first: T, onDirty: (dirty: boolean) => void) {
  const [value, setValue] = useState(first);
  const [start, setStart] = useState(first);
  // what is on file changed (a Save came back): the form starts again from it
  const fresh = JSON.stringify(first);
  const [seen, setSeen] = useState(fresh);
  if (fresh !== seen) {
    setSeen(fresh);
    setStart(first);
    setValue(first);
  }
  const dirty = JSON.stringify(value) !== JSON.stringify(start);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the page's setter; only a change matters
  }, [dirty]);
  /** A Save went through: what is typed is what is on file, but for `part` (a TFN box goes back to empty). */
  const saved = (part: Partial<T> = {}) => {
    setStart({ ...value, ...part });
    setValue((v) => ({ ...v, ...part }));
  };
  return { value, set: (part: Partial<T>) => setValue((v) => ({ ...v, ...part })), reset: () => setValue(start), saved, dirty };
}
