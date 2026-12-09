import { AU_STATES, addPersonToState, checkPersonal, GENDERS, logChange, SALUTATIONS, STATE_NAME, type PersonalInput } from "./profile";
import { DEFAULT_CLASSIFICATION } from "./roster";
import type { AppState, Employee } from "./types";

/**
 * Bulk import (user request 2026-12-09, from four design images: Upload, Map fields, Review, Import complete):
 * many employees at once from a .csv file. Pure: reading the file's text, matching its columns to Payroll's
 * fields, checking every row, and putting the people on file. The page (`ImportPage.tsx`) reads the file in the
 * browser and sends only the rows; the server checks them all again with the same functions.
 *
 * An imported employee lands as "Add manually" leaves one: full-time, hourly, with no pay rate, TFN or super fund,
 * which the Employees list then asks for. The file carries no pay or tax details.
 */

/** The design's limits: one .csv file, up to 10 MB. The row limit is Payroll's own. */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 500;

export type ImportKey = "salutation" | "first" | "middle" | "last" | "dob" | "gender" | "title" | "email" | "start" | "addr1" | "addr2" | "suburb" | "state" | "postcode" | "mobile" | "cls";

export interface ImportField {
  key: ImportKey;
  /** Its name on the Map fields and Review steps. */
  label: string;
  /** Its column heading in the template. */
  heading: string;
  required: boolean;
  /** How to fill it in, for the guide. */
  hint: string;
  /** The template's example row. */
  example: string;
  /** Other headings a file might use for it. */
  also: readonly string[];
}

/** The sixteen fields, in the design's order. */
export const IMPORT_FIELDS: readonly ImportField[] = [
  { key: "salutation", label: "Title", heading: "Title", required: false, hint: `One of ${SALUTATIONS.join(", ")}`, example: "Mr", also: ["salutation", "prefix"] },
  { key: "first", label: "First name", heading: "First Name", required: true, hint: "Their given name", example: "Oliver", also: ["given name", "firstname", "forename"] },
  { key: "middle", label: "Middle name", heading: "Middle Name", required: false, hint: "Leave empty if they have none", example: "", also: ["middle names", "middlename", "other names"] },
  { key: "last", label: "Last name", heading: "Last Name", required: true, hint: "Their family name", example: "Grant", also: ["surname", "family name", "lastname"] },
  { key: "dob", label: "Date of birth", heading: "Date of Birth", required: true, hint: "DD/MM/YYYY", example: "15/04/1992", also: ["dob", "birth date", "birthday", "birthdate"] },
  { key: "gender", label: "Gender", heading: "Gender", required: false, hint: `One of ${GENDERS.map((g) => g.label).join(", ")}`, example: "Male", also: ["sex"] },
  { key: "title", label: "Job title", heading: "Job Title", required: false, hint: "What they do, like Retail assistant", example: "Retail assistant", also: ["position", "role", "job", "occupation"] },
  { key: "email", label: "Email", heading: "Email", required: false, hint: "name@example.com", example: "oliver.grant@example.com", also: ["email address", "e-mail", "work email", "personal email"] },
  { key: "start", label: "Start date", heading: "Start Date", required: true, hint: "The day they started, or will start. DD/MM/YYYY", example: "01/07/2026", also: ["start", "employment start date", "date started", "commencement date", "hire date"] },
  { key: "addr1", label: "Address line 1", heading: "Address Line 1", required: true, hint: "Street number and name", example: "10 Example Street", also: ["address", "address 1", "street address", "street"] },
  { key: "addr2", label: "Address line 2", heading: "Address Line 2", required: false, hint: "Unit, level or building", example: "", also: ["address 2", "unit"] },
  { key: "suburb", label: "Suburb", heading: "Suburb", required: true, hint: "Suburb or town", example: "Melbourne", also: ["city", "town", "locality"] },
  { key: "state", label: "State", heading: "State", required: false, hint: `One of ${AU_STATES.join(", ")}`, example: "VIC", also: ["state/territory", "state or territory", "territory", "region"] },
  { key: "postcode", label: "Postcode", heading: "Postcode", required: true, hint: "4 digits", example: "3000", also: ["post code", "postal code", "zip"] },
  { key: "mobile", label: "Phone number", heading: "Phone Number", required: false, hint: "Mobile or landline, 6 to 15 digits", example: "0491 570 156", also: ["phone", "mobile", "mobile number", "contact number", "telephone"] },
  { key: "cls", label: "Classification", heading: "Classification", required: false, hint: `Their award classification. Empty means ${DEFAULT_CLASSIFICATION}`, example: "", also: ["award classification", "level", "award level"] },
];
export const IMPORT_KEYS: readonly ImportKey[] = IMPORT_FIELDS.map((f) => f.key);

/** One employee on the Review step: every field's value as text. Dates are yyyy-mm-dd once they could be read. */
export type ImportRow = Record<ImportKey, string>;

/* ---------- the file ---------- */

const csvCell = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** A field's column heading in the template: the ones that may stay empty say so. */
export const templateHeading = (f: ImportField): string => (f.required ? f.heading : `${f.heading} (optional)`);

/** The template: the headings and one example row to write over. It opens in Excel (CRLF lines, UTF-8 mark). */
export function templateCsv(): string {
  const line = (cells: readonly string[]) => cells.map(csvCell).join(",");
  return `\ufeff${line(IMPORT_FIELDS.map(templateHeading))}\r\n${line(IMPORT_FIELDS.map((f) => f.example))}\r\n`;
}

/**
 * Split CSV text into rows of cells. Quoted cells may hold the separator, line breaks and doubled quotes. The
 * separator is the one the first line uses most: a comma, a semicolon (Excel in some regions) or a tab.
 */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\ufeff/, "");
  const first = src.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => first.split(ch).length - 1;
  const sep = [",", ";", "\t"].reduce((best, ch) => (count(ch) > count(best) ? ch : best), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const tidy = (v: unknown, max = 200): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export interface ImportFile {
  /** The first line: the file's own column headings. */
  headings: string[];
  /** Every line after it that has something in it, one per employee. */
  rows: string[][];
}
export type ImportRead = { ok: true; file: ImportFile } | { ok: false; error: string };

/** Read a file's text: its headings and its employees. Empty lines are skipped. */
export function readImportFile(text: string): ImportRead {
  const all = parseCsv(text)
    .map((r) => r.map((c) => tidy(c)))
    .filter((r) => r.some(Boolean));
  if (!all.length) return { ok: false, error: "This file is empty. Fill in the template, then upload it." };
  const headings = all[0];
  if (headings.filter(Boolean).length < 2) return { ok: false, error: "This file has no column headings. Keep the template's first row, then upload it again." };
  const rows = all.slice(1).map((r) => headings.map((_, i) => r[i] ?? ""));
  if (!rows.length) return { ok: false, error: "This file has headings but no employees. Add one employee per row under the headings." };
  if (rows.length > IMPORT_MAX_ROWS) return { ok: false, error: `This file has ${rows.length} employees. Import up to ${IMPORT_MAX_ROWS} at a time: split it into smaller files.` };
  return { ok: true, file: { headings, rows } };
}

/* ---------- matching columns to fields ---------- */

const plain = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Which column of the file goes into each field (its index in `headings`), or -1 for "not in my file". */
export type ImportMapping = Record<ImportKey, number>;

/** The first guess: a column whose heading is the template's, the field's name, or another usual name for it. */
export function guessMapping(headings: readonly string[]): ImportMapping {
  const used = new Set<number>();
  // the template's "(optional)" is not part of a column's name
  const cols = headings.map((h) => plain(h.replace(/\(\s*optional\s*\)/i, "")));
  const out = {} as ImportMapping;
  // exact names first, so "Address Line 1" is not taken by the looser "address"
  for (const pass of [0, 1] as const) {
    for (const f of IMPORT_FIELDS) {
      if (pass === 1 && out[f.key] >= 0) continue;
      const names = pass === 0 ? [f.heading, f.label] : f.also;
      const at = cols.findIndex((c, i) => !!c && !used.has(i) && names.some((n) => plain(n) === c));
      out[f.key] = at;
      if (at >= 0) used.add(at);
    }
  }
  return out;
}

/** How many fields have a column, and the required ones that don't. */
export function mappingOf(mapping: ImportMapping): { matched: number; missing: ImportField[] } {
  return { matched: IMPORT_FIELDS.filter((f) => mapping[f.key] >= 0).length, missing: IMPORT_FIELDS.filter((f) => f.required && !(mapping[f.key] >= 0)) };
}

/**
 * Tidy one value on its way from the file into its field, where the file's way of writing it is clear: "mr." is
 * Mr, "male" or "M" is Male, "Victoria" is VIC, a postcode Excel shortened to "800" is 0800, and a date is read
 * day first by `readDay` (the app's own date reader, passed in so this module needs nothing from the browser
 * side). Anything it can't read is kept as written, for the Review step to mark.
 */
export function tidyImportValue(key: ImportKey, raw: string, readDay: (typed: string) => string | null): string {
  const v = tidy(raw);
  if (!v) return "";
  if (key === "salutation") return SALUTATIONS.find((s) => s.toLowerCase() === v.toLowerCase().replace(/\.$/, "")) ?? v;
  if (key === "gender") {
    const p = plain(v);
    return GENDERS.find((g) => g.code === p || plain(g.label) === p)?.code ?? ({ male: "m", female: "f", man: "m", woman: "f", nonbinary: "x", other: "x" } as Record<string, string>)[p] ?? v;
  }
  if (key === "state") {
    const up = v.toUpperCase();
    return AU_STATES.find((s) => s === up || plain(STATE_NAME[s]) === plain(v)) ?? v;
  }
  if (key === "postcode") return /^\d{3}$/.test(v) ? `0${v}` : v;
  if (key === "dob" || key === "start") return readDay(v) || v;
  return v;
}

/** The Review step's rows: each of the file's employees, through the chosen columns. */
export function mapRows(file: ImportFile, mapping: ImportMapping, readDay: (typed: string) => string | null): ImportRow[] {
  return file.rows.map((r) => Object.fromEntries(IMPORT_KEYS.map((k) => [k, mapping[k] >= 0 ? tidyImportValue(k, r[mapping[k]] ?? "", readDay) : ""])) as ImportRow);
}

/* ---------- checking ---------- */

const NEED: Partial<Record<ImportKey, string>> = {
  first: "Enter their first name.",
  last: "Enter their last name.",
  dob: "Enter their date of birth.",
  start: "Enter their start date.",
  addr1: "Enter their street address.",
  suburb: "Enter their suburb.",
  postcode: "Enter their postcode.",
};

function isDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Who a row is, for spotting the same person twice: first name, last name and date of birth. */
export const personKey = (first: string, last: string, dob: string): string => `${tidy(first).toLowerCase()}|${tidy(last).toLowerCase()}|${dob}`;

/** The same key for everyone already on file who has a date of birth. */
export function onFileKeys(state: AppState): string[] {
  return state.emps.filter((e) => e.personal?.dob).map((e) => personKey(e.personal!.first, e.personal!.last, e.personal!.dob));
}

export interface ImportPerson {
  input: PersonalInput;
  cls: string;
  start: string;
}
export type ImportRowCheck = { ok: true; person: ImportPerson } | { ok: false; errors: Partial<Record<ImportKey, string>>; missing: boolean };

/**
 * Check one row. `errors` names each cell that is wrong and why; `missing` says whether a required cell is empty
 * (the Review step's notice counts those). `today` is yyyy-mm-dd.
 */
export function checkImportRow(row: Partial<Record<ImportKey, unknown>>, today: string): ImportRowCheck {
  const v = Object.fromEntries(IMPORT_KEYS.map((k) => [k, tidy(row[k])])) as ImportRow;
  const errors: Partial<Record<ImportKey, string>> = {};
  let missing = false;
  for (const f of IMPORT_FIELDS)
    if (f.required && !v[f.key]) {
      errors[f.key] = NEED[f.key] ?? `Enter their ${f.label.toLowerCase()}.`;
      missing = true;
    }

  // the same checks as the Personal details form
  const personal = checkPersonal({ ...v, phone: "", ename: "", erel: "", ephone: "", eemail: "" }, today);
  if (!personal.ok) for (const [name, msgs] of Object.entries(personal.fieldErrors)) if (!errors[name as ImportKey] && IMPORT_KEYS.includes(name as ImportKey)) errors[name as ImportKey] = msgs[0].replace(", or leave it blank.", ".");
  if (v.start && !isDay(v.start)) errors.start = "Enter a date, day first, like 01/07/2026.";
  else if (v.start && isDay(v.dob) && v.start <= v.dob) errors.start = "A start date comes after the date of birth.";
  else if (v.start && (v.start < "1950-01-01" || v.start > `${+today.slice(0, 4) + 2}-12-31`)) errors.start = "Check the year of the start date.";
  if (v.cls.length > 80) errors.cls = "A classification has up to 80 characters.";

  if (Object.keys(errors).length || !personal.ok) return { ok: false, errors, missing };
  return { ok: true, person: { input: personal.input, cls: v.cls || DEFAULT_CLASSIFICATION, start: v.start } };
}

export type ImportCheck = { ok: true; people: ImportPerson[] } | { ok: false; errors: Partial<Record<ImportKey, string>>[]; bad: number; missing: number };

/**
 * Check every row. On top of each row's own check, someone who is already on file (`onFile`: `onFileKeys`), or who
 * is in the file twice, is marked on their first name: importing them again would make a second employee.
 * `bad` is how many rows have something wrong; `missing` how many of those have a required cell empty.
 */
export function checkImportRows(rows: readonly Partial<Record<ImportKey, unknown>>[], today: string, onFile: readonly string[] = []): ImportCheck {
  const seen = new Set(onFile);
  const fromFile = new Set<string>();
  const people: ImportPerson[] = [];
  const errors: Partial<Record<ImportKey, string>>[] = [];
  let bad = 0;
  let missing = 0;
  for (const row of rows) {
    const c = checkImportRow(row, today);
    const mine: Partial<Record<ImportKey, string>> = c.ok ? {} : { ...c.errors };
    const first = tidy(row.first);
    const last = tidy(row.last);
    const dob = tidy(row.dob);
    if (first && last && isDay(dob)) {
      const key = personKey(first, last, dob);
      if (fromFile.has(key)) mine.first ??= `${first} ${last} is in this file twice. Delete one of the rows.`;
      else if (seen.has(key)) mine.first ??= `${first} ${last} is already an employee, with this date of birth. Delete this row.`;
      fromFile.add(key);
    }
    errors.push(mine);
    if (Object.keys(mine).length) {
      bad++;
      if (!c.ok && c.missing) missing++;
    } else if (c.ok) people.push(c.person);
  }
  if (!rows.length) return { ok: false, errors, bad: 0, missing: 0 };
  return bad ? { ok: false, errors, bad, missing } : { ok: true, people };
}

/** Put the checked people on file. As with every new employee, they join an open pay run, which goes back to draft. */
export function importPeopleToState(state: AppState, people: readonly ImportPerson[], by: { today: string; who: string }): Employee[] {
  return people.map((p) => {
    const e = addPersonToState(state, p.input);
    e.cls = p.cls;
    if (p.start) e.started = p.start;
    logChange(e, by.today, by.who, "Added to Payroll by bulk import");
    return e;
  });
}
