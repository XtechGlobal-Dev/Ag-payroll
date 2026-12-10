/**
 * Employees on file (Payroll addition): the Employees page and the "Add employee" form.
 * Pure: the server actions load the company's pay run document, call one of the functions here, then save it.
 * "Active" means the employee is ticked to be included in new pay runs (`inc !== false`), the same flag the
 * Generate pay run dialog uses.
 */
import { EMPLOYMENT_TYPE_NAME } from "./award";
import { compute } from "./engine";
import { cap, r2 } from "./format";
import { daysBetween } from "./overview";
import { newEmployee } from "./sample-data";
import { maskTfn, tfnCheck, tfnDigits } from "./tfn";
import type { AppState, Employee, EmploymentType, PayBasis, PayFrequency, TfnResult } from "./types";

/** A detail still missing from an employee's file (the Employees page's "Action required"). */
export type EmployeeTodo = "pay" | "tfn" | "tfn-check" | "fund";
export const TODO_LABEL: Record<EmployeeTodo, string> = { pay: "Add pay rate", tfn: "Add TFN", "tfn-check": "Check TFN", fund: "Add super fund" };
/** The Edit details field each one is fixed in. */
export const TODO_FIELD: Record<EmployeeTodo, string> = { pay: "pay", tfn: "tfn", "tfn-check": "tfn", fund: "fund" };

/** The one "Action required" pill of an employee whose file is missing something (user request 2026-12-09: one pill a row, not one per missing thing). */
export const TODO_PILL = "Update details";
const TODO_WHAT: Record<EmployeeTodo, string> = { pay: "a pay rate", tfn: "a TFN", "tfn-check": "a TFN that passes the check", fund: "a super fund" };
/** What the pill stands for, for its hover note and for screen readers ("Needs a pay rate, a TFN and a super fund"); "" when nothing is missing. */
export function todoNote(todo: readonly EmployeeTodo[]): string {
  const parts = todo.map((t) => TODO_WHAT[t]);
  if (!parts.length) return "";
  return `Needs ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]}`;
}

export interface RosterEntry {
  id: string;
  name: string;
  /** The name split for the list's two columns: the last word is the last name. */
  first: string;
  last: string;
  email: string;
  /** Their photo (a small data URL), "" when none is on file. */
  photo: string;
  title: string;
  typeLabel: string;
  cls: string;
  basisLabel: string;
  /** Base hourly rate from the engine, so it matches the pay run screen. */
  base: number;
  /** Annual salary for salaried staff, 0 for hourly. */
  salary: number;
  basis: PayBasis;
  /** The employee's own pay figure: the annual salary, or the hourly rate before any all-purpose allowance. */
  rate: number;
  /** Ordinary hours a week (0 for casuals). */
  hpw: number;
  fund: string;
  /** Their employee group, "" for none. */
  group: string;
  /** Included in new pay runs. */
  active: boolean;
  /** In the current pay run (false when there is no run). */
  inRun: boolean;
  tfn: TfnResult["s"];
  /** The TFN on file with all but its last three digits hidden ("Not provided" when there is none). */
  tfnMask: string;
  /** What is still missing; empty means ready to pay. */
  todo: EmployeeTodo[];
  /** Their next pay day (yyyy-mm-dd): the saved pay date while they are paid in it, "" when they are not. */
  nextPay: string;
  /** The day they were left out of pay runs (yyyy-mm-dd), for the Past tab; "" while active or when it wasn't recorded. */
  leftOn: string;
  /** The Edit details form's starting values, by field name (never the TFN). */
  form: Record<string, string>;
}

export interface Roster {
  /** Everyone on file, in the order they were added (Employees page). */
  all: RosterEntry[];
  active: RosterEntry[];
  /** Employees on file who are left out of new pay runs. */
  inactive: number;
}

export const DEFAULT_CLASSIFICATION = "Retail Employee Level 1";
/** Full-time ordinary hours under the General Retail Industry Award 2020. */
export const FULL_TIME_HOURS = 38;

const isDate = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const numText = (n: number): string => (n ? String(n) : "");

/** "Mia Chen" is Mia / Chen and "Mary Jo Lee" is Mary Jo / Lee; a single word has no last name. */
export function splitName(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length < 2 ? { first: parts[0] ?? "", last: "" } : { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}

/**
 * An employee's name in parts. The parts typed on their own page are used while they still spell the name (so
 * "Anna van der Berg" keeps "van der Berg" as the last name); otherwise the last word is the last name.
 */
export function nameParts(e: Pick<Employee, "name" | "personal">): { first: string; middle: string; last: string } {
  const p = e.personal;
  if (p && typeof p.first === "string" && p.first && [p.first, p.middle, p.last].filter(Boolean).join(" ") === e.name) return { first: p.first, middle: p.middle || "", last: p.last || "" };
  return { ...splitName(e.name), middle: "" };
}

/** What an employee's file still needs before they are ready to pay: a pay rate, a TFN that passes the check, and a super fund. */
export function todoOf(e: Employee): EmployeeTodo[] {
  const out: EmployeeTodo[] = [];
  // someone added from the New employee page has no pay rate until it is set under Employment
  if (!((e.basis === "salary" && e.type !== "cas" ? +e.salary : +e.hourly) > 0)) out.push("pay");
  const t = tfnCheck(e.tfn).s;
  if (t === "none") out.push("tfn");
  if (t === "bad") out.push("tfn-check");
  if (!e.fund.trim()) out.push("fund");
  return out;
}

/** The list's two name columns: a middle name sits with the first name. */
function listName(e: Employee): { first: string; last: string } {
  const n = nameParts(e);
  return { first: [n.first, n.middle].filter(Boolean).join(" "), last: n.last };
}

export function rosterOf(state: AppState): Roster {
  const runIds = new Set(state.run?.ids ?? []);
  const payDay = isDate(state.settings.pay) ? state.settings.pay : "";
  const all = state.emps.map((e): RosterEntry => {
    const active = e.inc !== false;
    const inRun = runIds.has(e.id);
    return {
      id: e.id,
      name: e.name || "Unnamed employee",
      ...(e.name ? listName(e) : { first: "Unnamed employee", last: "" }),
      email: e.email ?? "",
      photo: typeof e.photo === "string" ? e.photo : "",
      title: e.title,
      typeLabel: EMPLOYMENT_TYPE_NAME[e.type],
      cls: e.cls,
      basisLabel: e.basis === "salary" ? "Salary" : "Hourly",
      base: compute(e, state.settings).base,
      salary: e.basis === "salary" ? e.salary : 0,
      basis: e.basis,
      rate: e.basis === "salary" ? e.salary : e.hourly,
      hpw: e.type === "cas" ? 0 : e.hpw,
      fund: e.fund,
      group: e.rec?.employment?.group ?? "",
      active,
      inRun,
      tfn: tfnCheck(e.tfn).s,
      tfnMask: maskTfn(e.tfn),
      todo: todoOf(e),
      // an open pay run pays the employees in it; with none open, the next one pays everyone who is active
      nextPay: (state.run ? inRun : active) ? payDay : "",
      leftOn: !active && e.leftOn && isDate(e.leftOn) ? e.leftOn : "",
      form: {
        name: e.name,
        title: e.title,
        email: e.email ?? "",
        type: e.type,
        cls: e.cls,
        basis: e.basis,
        salary: numText(e.salary),
        hourly: numText(e.hourly),
        hpw: numText(e.hpw),
        fund: e.fund,
        member: e.member,
      },
    };
  });
  const active = all.filter((e) => e.active);
  return { all, active, inactive: all.length - active.length };
}

/** The business's pay cycle as the Employees page shows it: how often, the next pay day and how it stands today. */
export interface PayCycle {
  freq: PayFrequency;
  freqLabel: string;
  /** The saved pay date (yyyy-mm-dd), "" when none is set. */
  payDate: string;
  stage: "none" | "draft" | "gross";
  /** Days until the pay date (0 on the day, negative once past). */
  daysToPay: number;
  /** Days past the pay date while the run isn't confirmed (0 when not late). */
  daysLate: number;
}

/** `today` is yyyy-mm-dd. */
export function payCycleOf(state: AppState, today: string): PayCycle {
  const { freq, pay } = state.settings;
  const payDate = isDate(pay) ? pay : "";
  const stage = state.run ? state.run.status : "none";
  const daysToPay = payDate ? daysBetween(today, payDate) : 0;
  return { freq, freqLabel: cap(freq), payDate, stage, daysToPay, daysLate: stage !== "gross" && daysToPay < 0 ? -daysToPay : 0 };
}

/**
 * Employees page "Active" switch: include or leave out an employee from new pay runs (the Generate pay run
 * tick box). A pay run already open keeps its employees; remove someone from it on the pay run screen.
 * Leaving someone out records `today` (yyyy-mm-dd) as the day they left, unless they were already left out;
 * including them again forgets it. Returns the employee, or null when the id is not on file.
 */
export function setEmployeeActive(state: AppState, id: string, on: boolean, today = ""): Employee | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  const was = e.inc !== false;
  e.inc = on;
  if (on) {
    delete e.leftOn;
    delete e.rec?.ended;
  }
  else if (was && isDate(today)) e.leftOn = today;
  return e;
}

/** The switch for several employees at once (the Employees page's selection). Returns the ones found on file. */
export function setEmployeesActive(state: AppState, ids: readonly string[], on: boolean, today = ""): Employee[] {
  return [...new Set(ids)].map((id) => setEmployeeActive(state, id, on, today)).filter((e): e is Employee => !!e);
}

export interface NewEmployeeInput {
  name: string;
  title: string;
  email: string;
  type: EmploymentType;
  cls: string;
  basis: PayBasis;
  salary: number;
  hourly: number;
  hpw: number;
  tfn: string;
  fund: string;
  member: string;
}

export type NewEmployeeCheck =
  | { ok: true; input: NewEmployeeInput }
  | { ok: false; fieldErrors: Record<string, string[]> };

const text = (v: unknown, max = 120): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Blank means "not given"; anything else must be a plain number ("$1,234.50" is accepted). */
function amount(v: unknown): number | null {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  if (!s) return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/**
 * An hourly rate is dollars and cents. A third decimal place ("28.505") is refused, not rounded away without a
 * word (2026-12-10); zeros at the end ("28.500") are fine.
 */
function finerThanCents(v: unknown): boolean {
  const decimals = String(v ?? "").replace(/[$,\s]/g, "").split(".")[1] ?? "";
  return decimals.replace(/0+$/, "").length > 2;
}
const HOURLY_CENTS = "Enter the hourly rate in dollars and cents, like 28.50: two decimal places at most.";

/**
 * Check the Add employee form. Field names match the form inputs.
 * Casuals are always paid hourly and have no set weekly hours, as on step 1 of the pay run.
 */
export function checkNewEmployee(raw: Record<string, unknown>): NewEmployeeCheck {
  const errors: Record<string, string[]> = {};
  const name = text(raw.name, 80);
  const title = text(raw.title, 80);
  const email = text(raw.email, 120);
  const cls = text(raw.cls, 80) || DEFAULT_CLASSIFICATION;
  const fund = text(raw.fund, 80);
  const member = text(raw.member, 40);
  const typeRaw = String(raw.type ?? "");
  const type: EmploymentType = typeRaw === "pt" || typeRaw === "cas" ? typeRaw : "ft";
  const basis: PayBasis = type !== "cas" && raw.basis === "salary" ? "salary" : "hourly";

  if (name.length < 2) errors.name = ["Enter the employee's full name."];
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = ["Enter an email address like name@example.com, or leave it blank."];
  if (typeRaw !== "ft" && typeRaw !== "pt" && typeRaw !== "cas") errors.type = ["Choose full-time, part-time or casual."];

  let salary = 0;
  let hourly = 0;
  if (basis === "salary") {
    const v = amount(raw.salary);
    if (v === null || Number.isNaN(v) || v <= 0) errors.salary = ["Enter the annual salary in dollars, e.g. 63232."];
    else salary = Math.round(v);
  } else {
    const v = amount(raw.hourly);
    if (v === null || Number.isNaN(v) || v <= 0) errors.hourly = ["Enter the hourly rate in dollars, e.g. 28.50."];
    else if (finerThanCents(raw.hourly)) errors.hourly = [HOURLY_CENTS];
    else if (v > 1000) errors.hourly = ["That hourly rate looks too high. Check it is per hour, not per week."];
    else hourly = r2(v);
  }

  let hpw = 0;
  if (type !== "cas") {
    const v = amount(raw.hpw);
    if (type === "ft") {
      if (v === null) hpw = FULL_TIME_HOURS;
      else if (Number.isNaN(v) || v <= 0 || v > FULL_TIME_HOURS) errors.hpw = [`Full-time is up to ${FULL_TIME_HOURS} ordinary hours a week.`];
      else hpw = r2(v);
    } else if (v === null || Number.isNaN(v) || v <= 0 || v >= FULL_TIME_HOURS) {
      errors.hpw = [`Enter the agreed weekly hours for this part-timer, more than 0 and under ${FULL_TIME_HOURS}.`];
    } else hpw = r2(v);
  }

  const tfn = tfnDigits(text(raw.tfn, 20));
  if (tfn && tfnCheck(tfn).s === "bad") errors.tfn = ["That TFN is not valid. It has 9 digits and must pass the ATO check-digit test. Leave it blank if you don't have it yet."];

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, input: { name, title, email, type, cls, basis, salary, hourly, hpw, tfn, fund, member } };
}

/**
 * Add a checked employee to the company's pay run document. They are active (included in new pay runs) and,
 * when a pay run is open, join it and put it back to draft, as "+ Add employee" on the pay run screen does.
 * The screen's own view and selection are left alone.
 */
export function addEmployeeToState(state: AppState, input: NewEmployeeInput): Employee {
  // Casuals get no paid leave, so no leave loading (as in the sample data).
  const e: Employee = { ...newEmployee(state.emps, state.empSeq), ...input, loadOn: input.type !== "cas", inc: true };
  state.emps.push(e);
  if (state.run) {
    if (!state.run.ids.includes(e.id)) state.run.ids.push(e.id);
    state.run.status = "draft";
  }
  return e;
}

/** Un-confirms an employee in the open pay run, which goes back to draft (what any edit on the pay run screen does). */
export function reopenFor(state: AppState, id: string): boolean {
  if (!state.run || !state.run.ids.includes(id)) return false;
  delete state.run.confirmed[id];
  state.run.status = "draft";
  return true;
}

/**
 * "Edit details" on the Employees page: the Add employee form's fields, saved onto an employee on file. A blank
 * TFN keeps the one on file. A change to their pay or TFN changes an open pay run's figures, so they are
 * un-confirmed in it and it goes back to draft (`reopened`). Null when the id is not on file.
 */
export function updateEmployeeInState(state: AppState, id: string, input: NewEmployeeInput): { employee: Employee; reopened: boolean } | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  const tfn = input.tfn || e.tfn;
  const payChanged = e.type !== input.type || e.basis !== input.basis || e.salary !== input.salary || e.hourly !== input.hourly || e.hpw !== input.hpw || e.tfn !== tfn;
  // casuals get no paid leave, so no leave loading (as when they are added)
  if (e.type !== input.type) e.loadOn = input.type !== "cas";
  Object.assign(e, input, { tfn });
  return { employee: e, reopened: payChanged && reopenFor(state, id) };
}

export type PayRatesCheck = { ok: true; rates: Record<string, number> } | { ok: false; fieldErrors: Record<string, string[]> };

/**
 * Check the "Update pay rates" form: `raw` holds what was typed for each employee id. A blank keeps the rate they
 * have. The figure is their annual salary or their hourly rate, whichever they are paid by. Errors are keyed
 * `rate_<id>`, the form's input names.
 */
export function checkPayRates(state: AppState, raw: Record<string, unknown>): PayRatesCheck {
  const errors: Record<string, string[]> = {};
  const rates: Record<string, number> = {};
  for (const e of state.emps) {
    const v = amount(raw[e.id]);
    if (v === null) continue;
    if (Number.isNaN(v) || v <= 0) errors[`rate_${e.id}`] = [e.basis === "salary" ? "Enter the annual salary in dollars, e.g. 63232." : "Enter the hourly rate in dollars, e.g. 28.50."];
    else if (e.basis !== "salary" && finerThanCents(raw[e.id])) errors[`rate_${e.id}`] = [HOURLY_CENTS];
    else if (e.basis !== "salary" && v > 1000) errors[`rate_${e.id}`] = ["That hourly rate looks too high. Check it is per hour, not per week."];
    else rates[e.id] = e.basis === "salary" ? Math.round(v) : r2(v);
  }
  return Object.keys(errors).length ? { ok: false, fieldErrors: errors } : { ok: true, rates };
}

/** Saves checked pay rates. Returns the employees whose rate changed; each is un-confirmed in an open pay run. */
export function applyPayRates(state: AppState, rates: Record<string, number>): Employee[] {
  const changed: Employee[] = [];
  for (const e of state.emps) {
    const v = rates[e.id];
    if (v === undefined || v === (e.basis === "salary" ? e.salary : e.hourly)) continue;
    if (e.basis === "salary") e.salary = v;
    else e.hourly = v;
    reopenFor(state, e.id);
    changed.push(e);
  }
  return changed;
}
