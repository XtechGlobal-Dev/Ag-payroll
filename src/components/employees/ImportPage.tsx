"use client";

import Link from "next/link";
import { memo, startTransition, useActionState, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AU_STATES,
  checkImportRows,
  GENDERS,
  guessMapping,
  IMPORT_FIELDS,
  IMPORT_KEYS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  initials,
  latestBirthDay,
  mapRows,
  mappingOf,
  readImportFile,
  SALUTATIONS,
  templateCsv,
  templateHeading,
  type ImportField,
  type ImportFile,
  type ImportKey,
  type ImportMapping,
  type ImportRow,
} from "@server/payroll";
import { importEmployeesAction } from "@/app/employee-actions";
import { ARROW_LEFT, Svg } from "@/components/employees/PersonalFields";
import { DatePicker } from "@/components/ui/DatePicker";
import { Duo } from "@/components/ui/duo-icons";
import { readDay } from "@/lib/day-text";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

/**
 * "Import employees" (`/o/[clientId]/employees/import`; user request 2026-12-09, from four design images): where
 * "Bulk import" goes. Three steps and a closing screen, in the designs' words and layout:
 *
 * 1. Upload: our template on the left (a picture of it, two rules, "Download template", "How to fill it in"), the
 *    drop zone on the right, and under it the chosen file with how many employees it holds.
 * 2. Map fields: one row per Payroll field, a list of the file's columns to choose from, and the first employee's
 *    value. The first guess comes from the headings (`guessMapping`).
 * 3. Review: every employee as an editable row. Cells that are wrong are red; the notice counts them.
 *    "Create N employees" sends the rows (`importEmployeesAction`), which checks them all again.
 * Then "Import complete", with "View N new employees" and "Import more". That screen keeps the design's words and
 * was dressed up at the user's request (2026-12-09, "can we make this a better UI"; the choices are mine): a round
 * green mark that draws itself, the new employees' initials (each opens their page), and the "can't be paid yet"
 * note with what is missing as three tiles (Tax, Bank, Pay).
 *
 * The file is read in this browser and only the rows are sent. The rules (reading the file, matching columns,
 * the checks) are pure, in server/payroll/import.ts, and the server runs the same ones. An imported employee has
 * no pay rate, TFN or super fund yet: the Employees list asks for them, as it does after "Add manually".
 *
 * There is no guide page to link to, so "How to fill it in" and "Read the import guide" open a note here.
 */

type Step = "upload" | "map" | "review";
const STEPS: readonly (readonly [Step, string])[] = [
  ["upload", "Upload"],
  ["map", "Map fields"],
  ["review", "Review"],
];

/** The chosen file, read. `seq` tells one choice from the next. */
interface Picked {
  name: string;
  size: number;
  data: ImportFile;
  seq: number;
}
/** A Review row; `id` stays with it while rows above are removed. */
interface Line {
  id: number;
  v: ImportRow;
}

const people = (n: number): string => `${n} employee${n === 1 ? "" : "s"}`;

function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Read a chosen file here in the browser: a .csv up to 10 MB, as UTF-8 or, failing that, as Excel's older encoding. */
async function readCsv(f: File): Promise<{ ok: true; data: ImportFile } | { ok: false; error: string }> {
  const name = f.name.toLowerCase();
  if (/\.(xlsx|xlsm|xls|numbers|ods)$/.test(name)) return { ok: false, error: "This is a spreadsheet file, not a .csv. Open it, choose File, Save as, CSV, then upload that file." };
  if (!name.endsWith(".csv")) return { ok: false, error: "Choose a .csv file. Download the template to start from one." };
  if (f.size > IMPORT_MAX_BYTES) return { ok: false, error: "This file is over 10 MB. Split it into smaller files and import them one at a time." };
  let text: string;
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder("utf-16le").decode(bytes);
    else
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        text = new TextDecoder("windows-1252").decode(bytes);
      }
  } catch {
    return { ok: false, error: "This file couldn't be read. Choose it again." };
  }
  const read = readImportFile(text);
  return read.ok ? { ok: true, data: read.file } : read;
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([templateCsv()], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "employee-template.csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The three steps across the page's head: done ones ticked, the open one ringed. */
function Steps({ at }: { at: number }) {
  return (
    <ol className="imp-steps" aria-label="Import steps">
      {STEPS.map(([key, label], i) => (
        <li key={key} className={i < at ? "done" : i === at ? "on" : undefined} aria-current={i === at ? "step" : undefined}>
          <span className="imp-dot">{i < at ? <Duo name="check" size={15} stroke={2.8} /> : i + 1}</span>
          <b>{label}</b>
          {i < at && <span className="sr"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}

/** The drop zone's picture: a sheet of paper tagged CSV with an upload mark. */
function DropArt() {
  return (
    <span className="imp-dropart" aria-hidden="true">
      <svg width="62" height="74" viewBox="0 0 62 74" fill="none">
        <path d="M14 1.5h26L57.5 19v49a4.5 4.5 0 0 1-4.5 4.5H14A4.5 4.5 0 0 1 9.5 68V6A4.5 4.5 0 0 1 14 1.5z" fill="#fff" stroke="#c5d3f2" strokeWidth="2" />
        <path d="M40 1.5V14a5 5 0 0 0 5 5h12.5" fill="#eaf0fd" stroke="#c5d3f2" strokeWidth="2" strokeLinejoin="round" />
        <path d="M19 30h24M19 38h18" stroke="#d9e2f6" strokeWidth="3.4" strokeLinecap="round" />
        <rect x="0" y="46" width="36" height="17" rx="5" fill="#12a36d" />
        <text x="18" y="58.3" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff" fontFamily="inherit">
          CSV
        </text>
      </svg>
      <i>
        <Duo name="upload" size={15} stroke={2.5} />
      </i>
    </span>
  );
}

/** The lists a Review cell chooses from: the same ones as the Personal details form. */
const CHOICES: Partial<Record<ImportKey, readonly (readonly [string, string])[]>> = {
  salutation: SALUTATIONS.map((s) => [s, s] as const),
  gender: GENDERS.map((g) => [g.code, g.label] as const),
  state: AU_STATES.map((s) => [s, s] as const),
};

/**
 * One employee on the Review step. It is drawn again only when its own values or its own errors change, so a file
 * of hundreds of rows still types smoothly.
 */
const ReviewRow = memo(
  function ReviewRow({
    n,
    line,
    errors,
    today,
    onCell,
    onDrop,
    onAt,
  }: {
    /** Its place in the list, from 1. */
    n: number;
    line: Line;
    errors: Record<string, string>;
    /** `errors` as text, so an unchanged row is not drawn again. */
    errKey: string;
    today: string;
    onCell: (id: number, key: ImportKey, value: string) => void;
    onDrop: (id: number) => void;
    onAt: (id: number, key: ImportKey) => void;
  }) {
    const { id, v } = line;
    const who = [v.first, v.last].filter(Boolean).join(" ");
    const cell = (f: ImportField) => {
      const err = errors[f.key];
      const name = `${f.label}, row ${n}`;
      const cls = `imp-cell${err ? " bad" : ""}`;
      const list = CHOICES[f.key];
      if (f.key === "dob" || f.key === "start")
        return <DatePicker value={v[f.key]} onChange={(day) => onCell(id, f.key, day)} max={f.key === "dob" ? latestBirthDay(today) : undefined} today={today} className={cls} invalid={!!err} label={name} />;
      if (list)
        return (
          <select className={`${cls} imp-sel`} value={v[f.key]} aria-label={name} aria-invalid={err ? true : undefined} onChange={(ev) => onCell(id, f.key, ev.target.value)}>
            <option value="" />
            {list.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
            {/* what the file said, when it is none of the list's: shown, and marked, until one is chosen */}
            {v[f.key] && !list.some(([value]) => value === v[f.key]) && <option value={v[f.key]}>{v[f.key]}</option>}
          </select>
        );
      return (
        <input
          className={cls}
          type={f.key === "email" ? "email" : "text"}
          inputMode={f.key === "postcode" ? "numeric" : f.key === "mobile" ? "tel" : undefined}
          value={v[f.key]}
          autoComplete="off"
          spellCheck={false}
          aria-label={name}
          aria-invalid={err ? true : undefined}
          onChange={(ev) => onCell(id, f.key, ev.target.value)}
        />
      );
    };
    return (
      <tr>
        <td className="imp-bin">
          <button type="button" aria-label={`Remove ${who || `row ${n}`}`} title="Remove this employee" onClick={() => onDrop(id)}>
            <Duo name="trash" size={17} line />
          </button>
        </td>
        {IMPORT_FIELDS.map((f) => (
          <td key={f.key} className={`c-${f.key}`} title={errors[f.key]} onFocus={() => onAt(id, f.key)}>
            {cell(f)}
          </td>
        ))}
      </tr>
    );
  },
  (a, b) => a.line === b.line && a.n === b.n && a.errKey === b.errKey && a.today === b.today,
);

/** "How to fill it in" and "Read the import guide": what goes in each column of the template. */
function ImportGuide({ onClose }: { onClose: () => void }) {
  const ids = useId();
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="gen-modal imp-guide" role="dialog" aria-modal="true" aria-labelledby={`${ids}-h`}>
        <div className="imp-guide-head">
          <h3 id={`${ids}-h`}>How to fill in the template</h3>
          <button type="button" className="imp-x" aria-label="Close" onClick={onClose}>
            <Duo name="x" size={18} line />
          </button>
        </div>
        <div className="imp-guide-body">
          <ul>
            <li>One employee per row, under the headings. Keep the headings as they are.</li>
            <li>Write dates day first: 15/04/1992.</li>
            <li>Save the file as a .csv. In Excel: File, Save as, CSV UTF-8.</li>
            <li>
              One file holds up to {IMPORT_MAX_ROWS} employees and 10 MB.
            </li>
          </ul>
          <table>
            <thead>
              <tr>
                <th>Column</th>
                <th>Needed</th>
                <th>What goes in it</th>
              </tr>
            </thead>
            <tbody>
              {IMPORT_FIELDS.map((f) => (
                <tr key={f.key}>
                  <th scope="row">{f.heading}</th>
                  <td>{f.required ? <b>Required</b> : "Optional"}</td>
                  <td>{f.hint}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Pay rates, tax file numbers, super funds and bank accounts are not in the file. Add them on each employee&apos;s own page after the import.</p>
        </div>
        <div className="imp-guide-foot">
          <button type="button" className="bbtn" onClick={downloadTemplate}>
            <Duo name="download" size={17} line />
            Download template
          </button>
          <button type="button" className="bbtn primary" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export interface ImportPageProps {
  companyId: string;
  /** yyyy-mm-dd, from the server. */
  today: string;
  /** The Employees page. */
  listHref: string;
  /** A pay run is open: the new employees join it and it goes back to draft. */
  hasRun: boolean;
  /** Who is already on file (`onFileKeys`), so the same person isn't imported twice. */
  onFile: string[];
  /** "Create N employees" (a prop so a preview page can pass one without the sign-in). */
  create?: (prev: FormState, formData: FormData) => Promise<FormState>;
}

/** "Import more" starts the three steps again with nothing chosen. */
export function ImportPage(props: ImportPageProps) {
  const [round, setRound] = useState(0);
  return <ImportFlow key={round} {...props} again={() => setRound((n) => n + 1)} />;
}

function ImportFlow({ companyId, today, listHref, hasRun, onFile, create = importEmployeesAction, again }: ImportPageProps & { again: () => void }) {
  const [sent, action, sending] = useActionState(create, EMPTY_FORM);
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<Picked | null>(null);
  const [fileError, setFileError] = useState("");
  const [reading, setReading] = useState(false);
  const [over, setOver] = useState(false);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [mapTried, setMapTried] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  /** The rows as they were when "Create" was pressed: the server's answer is about those. */
  const [sentLines, setSentLines] = useState<Line[] | null>(null);
  /** The cell that has the focus, to say what is wrong with it. */
  const [at, setAt] = useState<{ id: number; key: ImportKey } | null>(null);
  const [guide, setGuide] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const nextId = useRef(1);
  /** Which file and columns the Review rows were built from, so going Back and Next keeps what was typed. */
  const built = useRef("");
  const moved = useRef(false);
  const closeGuide = useCallback(() => setGuide(false), []);

  const done = sent.imported ?? 0;
  /** The first few new employees, as initials on the closing screen. */
  const faces = (sent.people ?? []).slice(0, 6);

  // a new step (and the closing screen): its heading takes the focus, at the top of the page
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, done]);
  const go = (to: Step) => {
    moved.current = true;
    setStep(to);
  };

  /* ---------- step 1: the file ---------- */

  const take = async (list: FileList | null) => {
    if (!list?.length || reading) return;
    if (list.length > 1) {
      setFileError("One file at a time. Choose a single .csv file.");
      return;
    }
    const f = list[0];
    setReading(true);
    setFileError("");
    const read = await readCsv(f);
    setReading(false);
    if (!read.ok) {
      setFileError(read.error);
      return;
    }
    seq.current += 1;
    setFile({ name: f.name, size: f.size, data: read.data, seq: seq.current });
    setMapping(guessMapping(read.data.headings));
    setMapTried(false);
  };
  const dropFile = () => {
    setFile(null);
    setMapping(null);
    setFileError("");
  };

  /* ---------- step 2: the columns ---------- */

  const matched = mapping ? mappingOf(mapping) : null;
  const choose = (key: ImportKey, col: number) =>
    setMapping((m) => {
      if (!m) return m;
      const next = { ...m };
      // a column goes into one field only
      if (col >= 0) for (const k of IMPORT_KEYS) if (next[k] === col) next[k] = -1;
      next[key] = col;
      return next;
    });
  const toReview = () => {
    if (!file || !mapping || !matched) return;
    if (matched.missing.length) {
      setMapTried(true);
      // the list is long: go to the first field that still needs a column
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".imp-map [aria-invalid='true']")?.focus());
      return;
    }
    const from = `${file.seq}|${JSON.stringify(mapping)}`;
    if (from !== built.current) {
      built.current = from;
      setLines(mapRows(file.data, mapping, readDay).map((v) => ({ id: nextId.current++, v })));
      setSentLines(null);
      setAt(null);
    }
    go("review");
  };

  /* ---------- step 3: the rows ---------- */

  const check = useMemo(() => checkImportRows(lines.map((l) => l.v), today, onFile), [lines, today, onFile]);
  // what the server refused, while the rows are still the ones it saw
  const fromServer = sent.rowErrors && sentLines === lines ? sent.rowErrors : null;
  const errors = useMemo(() => lines.map((_, i): Record<string, string> => ({ ...(fromServer?.[i] ?? {}), ...((check.ok ? null : check.errors[i]) ?? {}) })), [lines, check, fromServer]);
  const bad = errors.filter((e) => Object.keys(e).length).length;
  const missing = check.ok ? 0 : check.missing;

  const onCell = useCallback((id: number, key: ImportKey, value: string) => setLines((all) => all.map((l) => (l.id === id ? { id, v: { ...l.v, [key]: value } } : l))), []);
  const onDrop = useCallback((id: number) => setLines((all) => all.filter((l) => l.id !== id)), []);
  const onAt = useCallback((id: number, key: ImportKey) => setAt({ id, key }), []);

  const firstBad = () => grid.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  // refused by the server: go to the first cell it marked
  useEffect(() => {
    if (sent.rowErrors) grid.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [sent]);
  const send = () => {
    if (sending || !lines.length) return;
    if (bad) {
      firstBad();
      return;
    }
    const data = new FormData();
    data.set("companyId", companyId);
    data.set("rows", JSON.stringify(lines.map((l) => l.v)));
    setSentLines(lines);
    moved.current = true;
    startTransition(() => action(data));
  };

  // what is wrong with the cell that has the focus
  const atRow = at ? lines.findIndex((l) => l.id === at.id) : -1;
  const atError = at && atRow >= 0 ? errors[atRow]?.[at.key] : undefined;
  const atLabel = at ? IMPORT_FIELDS.find((f) => f.key === at.key)?.label : "";

  const stepAt = STEPS.findIndex(([key]) => key === step);
  const cancel = (
    <Link href={listHref} className="bbtn">
      Cancel
    </Link>
  );

  return (
    <div className="edt imp" aria-busy={sending || reading}>
      {/* the page's head is a card of its own, so the title doesn't float alone on the page */}
      <div className={`edt-hero imp-head${done ? " plain" : ""}`}>
        <header className="edt-top">
          <Link href={listHref} className="edt-back" aria-label="Back to employees">
            <Svg d={ARROW_LEFT} size={18} />
          </Link>
          <div className="edt-top-text">
            <nav className="edt-crumbs" aria-label="Breadcrumb">
              <Link href={listHref}>Employees</Link>
              <span aria-hidden="true">›</span>
              <b aria-current="page">Import employees</b>
            </nav>
            <h2>Import employees</h2>
          </div>
        </header>
        {!done && <Steps at={stepAt} />}
      </div>

      {done > 0 && (
        <section className="edt-card imp-done">
          <span className="imp-ok" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
            </svg>
          </span>
          <h3 ref={heading} tabIndex={-1}>
            Import complete
          </h3>
          <p className="imp-done-n">
            <b>
              {done} out of {done}
            </b>{" "}
            {done === 1 ? "employee was" : "employees were"} imported successfully
          </p>
          {faces.length > 0 && (
            <ul className="imp-faces" aria-label="The new employees">
              {faces.map((p, i) => (
                <li key={p.id}>
                  <Link href={`${listHref}/${encodeURIComponent(p.id)}`} className={`emp-av ${i % 2 ? "green" : "blue"}`} title={p.name} aria-label={`Open ${p.name}`}>
                    {initials(p.name)}
                  </Link>
                </li>
              ))}
              {done > faces.length && (
                <li>
                  <span className="emp-av more">+{done - faces.length}</span>
                </li>
              )}
            </ul>
          )}
          <div className="imp-cant">
            <div className="imp-cant-h">
              <span>
                <Duo name="info" size={19} />
              </span>
              <p>
                <b>They can&apos;t be paid yet.</b> Add each new employee&apos;s tax, bank and pay details first.
              </p>
            </div>
            <ul className="imp-todo">
              <li>
                <span>
                  <Duo name="draft" size={18} line />
                </span>
                <b>Tax</b>
                <small>Tax file number and super fund</small>
              </li>
              <li>
                <span>
                  <Duo name="bank" size={18} line />
                </span>
                <b>Bank</b>
                <small>The account they are paid into</small>
              </li>
              <li>
                <span>
                  <Duo name="note" size={18} line />
                </span>
                <b>Pay</b>
                <small>Pay rate and ordinary hours</small>
              </li>
            </ul>
            <div className="imp-cant-foot">
              <button type="button" className="imp-link" onClick={() => setGuide(true)}>
                Read the import guide
                <Duo name="ext" size={14} line />
              </button>
              {hasRun && <small>A pay run is open: they joined it, and it went back to draft.</small>}
            </div>
          </div>
          <div className="imp-done-foot">
            <Link href={listHref} className="bbtn primary">
              View {done === 1 ? "the" : done} new {done === 1 ? "employee" : "employees"}
              <Duo name="arrowr" size={17} stroke={2.3} />
            </Link>
            <button type="button" className="bbtn" onClick={again}>
              Import more
            </button>
          </div>
        </section>
      )}

      {!done && step === "upload" && (
        <section className="edt-card imp-card">
          <div className="imp-intro">
            <div>
              <h3 ref={heading} tabIndex={-1}>
                Upload your employees
              </h3>
              <p>Fill in our template, then upload it here.</p>
            </div>
          </div>
          <div className="imp-up">
            <div className="imp-tpl">
              <div className="imp-tpl-h">
                <span className="imp-tile">
                  <Duo name="sheet" size={20} line />
                </span>
                <div>
                  <b>Start with our template</b>
                  <small>One employee per row. Keep the headings.</small>
                </div>
              </div>
              <div className="imp-prev" aria-hidden="true">
                <b>
                  <Duo name="sheet" size={14} line />
                  employee-template.csv
                </b>
                <span className="head">
                  {IMPORT_FIELDS.filter((f) => ["first", "last", "dob", "start"].includes(f.key)).map((f) => (
                    <i key={f.key}>{templateHeading(f)}</i>
                  ))}
                </span>
                <span>
                  {IMPORT_FIELDS.filter((f) => ["first", "last", "dob", "start"].includes(f.key)).map((f) => (
                    <i key={f.key}>{f.example}</i>
                  ))}
                </span>
                {[0, 1].map((r) => (
                  <span className="blank" key={r}>
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                ))}
              </div>
              <ul className="imp-ticks">
                <li>
                  <Duo name="check" size={15} stroke={2.6} />
                  Write dates as DD/MM/YYYY
                </li>
                <li>
                  <Duo name="check" size={15} stroke={2.6} />
                  Fill in every column that isn&apos;t marked optional
                </li>
              </ul>
              <div className="imp-tpl-foot">
                <button type="button" className="bbtn" onClick={downloadTemplate}>
                  <Duo name="download" size={17} line />
                  Download template
                </button>
                <button type="button" className="imp-link" onClick={() => setGuide(true)}>
                  How to fill it in
                  <Duo name="ext" size={14} line />
                </button>
              </div>
            </div>

            <div className="imp-side">
              <div
                className={`imp-drop${over ? " over" : ""}`}
                onDragOver={(ev) => {
                  ev.preventDefault();
                  setOver(true);
                }}
                onDragLeave={(ev) => !ev.currentTarget.contains(ev.relatedTarget as Node | null) && setOver(false)}
                onDrop={(ev) => {
                  ev.preventDefault();
                  setOver(false);
                  void take(ev.dataTransfer.files);
                }}
              >
                <DropArt />
                <b>Drag and drop your file here</b>
                <small>or choose it from your computer</small>
                <button type="button" className="bbtn primary" disabled={reading} onClick={() => picker.current?.click()}>
                  {reading ? "Reading…" : "Choose file"}
                </button>
                <input
                  ref={picker}
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  tabIndex={-1}
                  aria-label="Your employees file, a .csv"
                  onChange={(ev) => {
                    void take(ev.target.files);
                    // so the same file can be chosen again after it was fixed
                    ev.target.value = "";
                  }}
                />
                <span className="imp-chips">
                  <i>.csv file</i>
                  <i>Up to 10 MB</i>
                  <i>One file at a time</i>
                </span>
              </div>
              {fileError && (
                <p className="inv-note bad" role="alert">
                  <Duo name="alert" size={18} line />
                  <span>{fileError}</span>
                </p>
              )}
              {file && (
                <div className="imp-file" role="status">
                  <span className="imp-tile">
                    <Duo name="sheet" size={20} line />
                  </span>
                  <div>
                    <b title={file.name}>{file.name}</b>
                    <small>
                      {people(file.data.rows.length)} found, {sizeText(file.size)}
                    </small>
                  </div>
                  <button type="button" className="bbtn" disabled={reading} onClick={() => picker.current?.click()}>
                    Replace
                  </button>
                  <button type="button" className="imp-icon" aria-label={`Remove ${file.name}`} title="Remove this file" onClick={dropFile}>
                    <Duo name="trash" size={18} line />
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="edt-actions imp-foot">
            <span />
            {cancel}
            {/* with no file yet it looks switched off, but still answers a press by saying what is missing */}
            <button type="button" className="bbtn primary" disabled={reading} aria-disabled={!file || undefined} onClick={() => (file ? go("map") : setFileError("Choose your file first, then press Next."))}>
              Next
              <Duo name="arrowr" size={17} stroke={2.3} />
            </button>
          </div>
        </section>
      )}

      {!done && step === "map" && file && mapping && matched && (
        <section className="edt-card imp-card">
          <div className="imp-intro">
            <div>
              <h3 ref={heading} tabIndex={-1}>
                Match your columns
              </h3>
              <p>Choose which column in your file goes into each field.</p>
            </div>
            <span className={`imp-pill${matched.missing.length ? " warn" : ""}`} role="status">
              {!matched.missing.length && <Duo name="check" size={15} stroke={2.8} />}
              {matched.matched} of {IMPORT_FIELDS.length} fields matched
            </span>
          </div>
          {mapTried && matched.missing.length > 0 && (
            <p className="inv-note bad imp-note" role="alert">
              <Duo name="info" size={18} line />
              <span>
                Choose a column for {matched.missing.map((f) => f.label).join(", ")}. Every employee needs {matched.missing.length === 1 ? "it" : "them"}.
              </span>
            </p>
          )}
          <div className="imp-scroll">
            <table className="imp-map">
              <thead>
                <tr>
                  <th>Field in Accountant Genie</th>
                  <th>Column in your file</th>
                  <th>First row of your file</th>
                </tr>
              </thead>
              <tbody>
                {IMPORT_FIELDS.map((f) => {
                  const col = mapping[f.key];
                  const sample = col >= 0 ? (file.data.rows[0]?.[col] ?? "") : "";
                  const need = mapTried && f.required && col < 0;
                  return (
                    <tr key={f.key}>
                      <th scope="row">
                        {f.label}
                        {!f.required && <span> (optional)</span>}
                      </th>
                      <td>
                        <select
                          className={`inv-input inv-select${need ? " invalid" : ""}`}
                          value={col}
                          aria-label={`Column for ${f.label}`}
                          aria-invalid={need ? true : undefined}
                          onChange={(ev) => choose(f.key, Number(ev.target.value))}
                        >
                          <option value={-1}>Not in my file</option>
                          {file.data.headings.map((h, i) => (
                            <option key={i} value={i}>
                              {h || `Column ${i + 1}`}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>{sample || <span className="imp-empty">Empty</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="edt-actions imp-foot">
            <button type="button" className="bbtn" onClick={() => go("upload")}>
              <Svg d={ARROW_LEFT} size={17} stroke={2.3} />
              Back
            </button>
            <span />
            {cancel}
            <button type="button" className="bbtn primary" onClick={toReview}>
              Next
              <Duo name="arrowr" size={17} stroke={2.3} />
            </button>
          </div>
        </section>
      )}

      {!done && step === "review" && (
        <section className="edt-card imp-card">
          <div className="imp-intro">
            <div>
              <h3 ref={heading} tabIndex={-1}>
                Check employee details
              </h3>
              <p>Fix anything that&apos;s wrong, then create the employees.</p>
            </div>
          </div>
          {/* a refusal with no cell to point at (the account can't add, nothing was sent), until the rows change */}
          {sent.error && sentLines === lines && !bad && (
            <p className="inv-note bad imp-note" role="alert">
              <Duo name="info" size={18} line />
              <span>{sent.error}</span>
            </p>
          )}
          {bad > 0 && (
            <p className="inv-note bad imp-note" role="status">
              <Duo name="info" size={18} line />
              <span>
                {missing === bad
                  ? `${people(bad)} ${bad === 1 ? "is" : "are"} missing required details. Fill in the cells marked in red.`
                  : `${people(bad)} ${bad === 1 ? "has" : "have"} details to fix. Check the cells marked in red.`}
              </span>
            </p>
          )}
          {lines.length ? (
            <div className="imp-scroll grid" ref={grid}>
              <table className="imp-grid">
                <thead>
                  <tr>
                    <th className="imp-bin">
                      <span className="sr">Remove</span>
                    </th>
                    {IMPORT_FIELDS.map((f) => (
                      <th key={f.key} scope="col">
                        {f.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, i) => (
                    <ReviewRow key={line.id} n={i + 1} line={line} errors={errors[i]} errKey={JSON.stringify(errors[i])} today={today} onCell={onCell} onDrop={onDrop} onAt={onAt} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="imp-none">
              <b>No employees left to import</b>
              <p>Go back and choose your file again.</p>
            </div>
          )}
          <div className="edt-actions imp-foot">
            <button type="button" className="bbtn" disabled={sending} onClick={() => go("map")}>
              <Svg d={ARROW_LEFT} size={17} stroke={2.3} />
              Back
            </button>
            <span className={`edt-note${atError ? " imp-why" : ""}`} role="status">
              {atError ? `Row ${atRow + 1}, ${atLabel}: ${atError}` : hasRun ? "A pay run is open: they join it, and it goes back to draft." : ""}
            </span>
            {cancel}
            <button type="button" className="bbtn primary" disabled={sending || !lines.length} onClick={send}>
              {sending ? "Creating…" : `Create ${people(lines.length)}`}
            </button>
          </div>
        </section>
      )}

      {guide && <ImportGuide onClose={closeGuide} />}
    </div>
  );
}
