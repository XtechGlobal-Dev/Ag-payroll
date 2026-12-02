/**
 * Employees on file (Payroll addition): the dashboard's "Active employees" panel and its "Add employee" form.
 * Pure: the server action loads the company's pay run document, calls addEmployeeToState, then saves it.
 * "Active" means the employee is ticked to be included in new pay runs (`inc !== false`), the same flag the
 * Generate pay run dialog uses.
 */
import { EMPLOYMENT_TYPE_NAME } from "./award";
import { compute } from "./engine";
import { r2 } from "./format";
import { newEmployee } from "./sample-data";
import { tfnCheck, tfnDigits } from "./tfn";
import type { AppState, Employee, EmploymentType, PayBasis, TfnResult } from "./types";

export interface RosterEntry {
  id: string;
  name: string;
  title: string;
  typeLabel: string;
  cls: string;
  basisLabel: string;
  /** Base hourly rate from the engine, so it matches the pay run screen. */
  base: number;
  /** Annual salary for salaried staff, 0 for hourly. */
  salary: number;
  /** Ordinary hours a week (0 for casuals). */
  hpw: number;
  fund: string;
  /** Included in new pay runs. */
  active: boolean;
  /** In the current pay run (false when there is no run). */
  inRun: boolean;
  tfn: TfnResult["s"];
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

export function rosterOf(state: AppState): Roster {
  const runIds = new Set(state.run?.ids ?? []);
  const all = state.emps.map(
    (e): RosterEntry => ({
      id: e.id,
      name: e.name || "Unnamed employee",
      title: e.title,
      typeLabel: EMPLOYMENT_TYPE_NAME[e.type],
      cls: e.cls,
      basisLabel: e.basis === "salary" ? "Salary" : "Hourly",
      base: compute(e, state.settings).base,
      salary: e.basis === "salary" ? e.salary : 0,
      hpw: e.type === "cas" ? 0 : e.hpw,
      fund: e.fund,
      active: e.inc !== false,
      inRun: runIds.has(e.id),
      tfn: tfnCheck(e.tfn).s,
    }),
  );
  const active = all.filter((e) => e.active);
  return { all, active, inactive: all.length - active.length };
}

/**
 * Employees page "Active" switch: include or leave out an employee from new pay runs (the Generate pay run
 * tick box). A pay run already open keeps its employees; remove someone from it on the pay run screen.
 * Returns the employee, or null when the id is not on file.
 */
export function setEmployeeActive(state: AppState, id: string, on: boolean): Employee | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  e.inc = on;
  return e;
}

export interface NewEmployeeInput {
  name: string;
  title: string;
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
 * Check the Add employee form. Field names match the form inputs.
 * Casuals are always paid hourly and have no set weekly hours, as on step 1 of the pay run.
 */
export function checkNewEmployee(raw: Record<string, unknown>): NewEmployeeCheck {
  const errors: Record<string, string[]> = {};
  const name = text(raw.name, 80);
  const title = text(raw.title, 80);
  const cls = text(raw.cls, 80) || DEFAULT_CLASSIFICATION;
  const fund = text(raw.fund, 80);
  const member = text(raw.member, 40);
  const typeRaw = String(raw.type ?? "");
  const type: EmploymentType = typeRaw === "pt" || typeRaw === "cas" ? typeRaw : "ft";
  const basis: PayBasis = type !== "cas" && raw.basis === "salary" ? "salary" : "hourly";

  if (name.length < 2) errors.name = ["Enter the employee's full name."];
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
  return { ok: true, input: { name, title, type, cls, basis, salary, hourly, hpw, tfn, fund, member } };
}

/**
 * Add a checked employee to the company's pay run document. They are active (included in new pay runs) and,
 * when a pay run is open, join it and put it back to draft, as "+ Add employee" on the pay run screen does.
 * The screen's own view and selection are left alone.
 */
export function addEmployeeToState(state: AppState, input: NewEmployeeInput): Employee {
  // Casuals get no paid leave, so no leave loading (as in the sample data).
  const e: Employee = { ...newEmployee(state.emps), ...input, loadOn: input.type !== "cas", inc: true };
  state.emps.push(e);
  if (state.run) {
    if (!state.run.ids.includes(e.id)) state.run.ids.push(e.id);
    state.run.status = "draft";
  }
  return e;
}
