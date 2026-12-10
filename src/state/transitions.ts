/**
 * State transitions for the pay run screen. Each one mutates a draft copy of AppState,
 * exactly as the artifact's click/input handlers mutate its `state` object.
 */
import { leaveAdjustment, newEmployee, r2, runEmployees, STEP_COUNT } from "@server/payroll";
import type { AllowKey, AppState, BlankableNumber, Bonus, BonusField, BonusMethod, BonusType, Employee, LineKey, MedicareExemption, RateGroup, RateKey, Settings } from "@server/payroll";

export const selectedEmployee = (s: AppState): Employee => s.emps.find((x) => x.id === s.sel) || s.emps[0];

/** Any edit to a pay run puts it back to draft and un-confirms the employee being edited. */
export function markDraft(s: AppState): void {
  if (s.run) {
    s.run.status = "draft";
    if (s.view === "wizard") delete s.run.confirmed[s.sel];
  }
}

function invalidateRun(s: AppState): void {
  if (s.run) {
    s.run.status = "draft";
    s.run.confirmed = {};
  }
}

export function goToStep(s: AppState, n: number): void {
  if (s.run && s.view !== "wizard") s.view = "wizard";
  s.step = Math.max(1, Math.min(STEP_COUNT, n));
}

export function openEmployee(s: AppState, id: string): void {
  s.view = "wizard";
  s.sel = id;
  s.step = s.run && s.run.confirmed[id] ? STEP_COUNT : 1;
}

export function includedIds(s: AppState): string[] {
  return s.emps.filter((e) => e.inc !== false).map((e) => e.id);
}

export function generateRun(s: AppState, ids: string[]): void {
  s.run = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, ids, confirmed: {}, status: "draft" };
  s.view = "wizard";
  s.sel = ids[0];
  s.step = 1;
}

export function continueRun(s: AppState): void {
  s.view = "wizard";
  const emps = runEmployees(s);
  const left = emps.find((e) => !s.run!.confirmed[e.id]);
  s.sel = (left || emps[0]).id;
  s.step = left ? 1 : STEP_COUNT;
}

export function confirmAll(s: AppState): void {
  if (!s.run) return;
  runEmployees(s).forEach((e) => (s.run!.confirmed[e.id] = true));
  s.run.status = "gross";
}

export function next(s: AppState): void {
  if (s.step < STEP_COUNT) {
    goToStep(s, s.step + 1);
    return;
  }
  if (!s.run) return;
  s.run.confirmed[s.sel] = true;
  const left = runEmployees(s).find((e) => !s.run!.confirmed[e.id]);
  if (left) {
    s.sel = left.id;
    s.step = 1;
  } else {
    s.run.status = "gross";
    s.view = "runs";
  }
}

export function back(s: AppState): void {
  if (s.step === 1) s.view = "runs";
  else goToStep(s, s.step - 1);
}

/** Name for the next blank employee: "New employee", then "New employee 2", "New employee 3"… */
export function nextNewEmployeeName(s: AppState): string {
  const n = s.emps.filter((x) => /^New employee/.test(x.name)).length + 1;
  return n > 1 ? `New employee ${n}` : "New employee";
}

/** Add a blank employee and select them. With a pay run, they join it and step 1 opens. */
export function addEmployee(s: AppState): void {
  const e = newEmployee(s.emps, s.empSeq);
  e.name = nextNewEmployeeName(s);
  e.inc = true;
  s.emps.push(e);
  s.sel = e.id;
  if (s.run) {
    if (!s.run.ids.includes(e.id)) s.run.ids.push(e.id);
    s.run.status = "draft";
    s.view = "wizard";
    s.step = 1;
  }
}

/**
 * Discard the draft pay run (Payroll addition 2026-12-10: there was no way back from "Generate pay run" short of
 * "Reset sample data"). The business is back to "no pay run"; the employees, and the hours and details typed for
 * them, stay on file, as they do when a new pay run is generated. A confirmed pay run is not discarded.
 */
export function discardRun(s: AppState): void {
  if (!s.run || s.run.status === "gross") return;
  s.run = null;
  s.view = "runs";
  s.step = 1;
  s.showIssues = false;
}

export function removeFromRun(s: AppState): void {
  if (!s.run) return;
  s.run.ids = s.run.ids.filter((id) => id !== s.sel);
  delete s.run.confirmed[s.sel];
  s.sel = s.run.ids[0];
  s.step = 1;
}

export function setHours(s: AppState, k: LineKey, v: number): void {
  selectedEmployee(s).hrs[k] = Math.max(0, v || 0);
  markDraft(s);
}

type TextField = "name" | "title" | "cls" | "tfn" | "fund" | "member";
type NumberField = "salary" | "hourly" | "hpw" | "loadPct";

export function setText(s: AppState, f: TextField, v: string): void {
  selectedEmployee(s)[f] = v;
  markDraft(s);
}

export function setNumber(s: AppState, f: NumberField, v: number): void {
  selectedEmployee(s)[f] = Math.max(0, v || 0);
  markDraft(s);
}

/** Choices that re-shape the employee (type, basis) or flip a yes/no. */
export function setChoice(
  s: AppState,
  f: "type" | "basis" | "resident" | "tft" | "help" | "loadOn",
  v: string | boolean,
): void {
  const e = selectedEmployee(s);
  switch (f) {
    case "type":
      e.type = v as Employee["type"];
      if (e.type === "cas") {
        e.basis = "hourly";
        if (!e.hourly) e.hourly = r2((e.salary || 0) / 52 / 38);
      } else if (e.type === "ft" && !e.hpw) e.hpw = 38;
      else if (e.type === "pt" && (!e.hpw || e.hpw >= 38)) e.hpw = 20;
      break;
    case "basis":
      e.basis = v as Employee["basis"];
      if (e.basis === "hourly" && !e.hourly && e.salary) e.hourly = r2(e.salary / 52 / (e.hpw || 38));
      if (e.basis === "salary" && !e.salary && e.hourly) e.salary = Math.round(e.hourly * 52 * (e.hpw || 38));
      break;
    default:
      e[f] = Boolean(v);
  }
  markDraft(s);
}

/** Medicare levy exemption from the employee's variation declaration (step 2): picks Scale 5 or 6. */
export function setMedicare(s: AppState, v: MedicareExemption): void {
  selectedEmployee(s).medicare = v;
  markDraft(s);
}

export function setRate(s: AppState, g: RateGroup, k: RateKey, v: number): void {
  s.settings.rates[g][k] = Math.max(0, v || 0);
  invalidateRun(s);
}

export function setSetting(s: AppState, k: Exclude<keyof Settings, "rates">, v: string): void {
  if (v) (s.settings as unknown as Record<string, string>)[k] = v;
  invalidateRun(s);
}

/* ---------- allowances and bonuses (Classic artifact) ---------- */

/** Units of an allowance this period (weeks, hrs, shifts…). */
export function setAllowanceUnits(s: AppState, k: AllowKey, v: number): void {
  const e = selectedEmployee(s);
  e.allow = { ...e.allow, [k]: Math.max(0, v || 0) };
  markDraft(s);
}

/** Tick box for the all-purpose allowance (leading hand): 1 when it applies. */
export function setAllowanceApplies(s: AppState, k: AllowKey, on: boolean): void {
  const e = selectedEmployee(s);
  e.allow = { ...e.allow, [k]: on ? 1 : 0 };
  markDraft(s);
}

/** Company-wide allowance rate. Like an award rate, it changes everyone's pay, so every confirmation is cleared. */
export function setAllowanceRate(s: AppState, k: AllowKey, v: number): void {
  s.settings.allowRates = { ...s.settings.allowRates, [k]: Math.max(0, v || 0) };
  invalidateRun(s);
}

/** A new performance bonus with the amount left blank. Returns its index (for focusing the amount field). */
export function addBonus(s: AppState): number {
  const e = selectedEmployee(s);
  const b: Bonus = { t: "perf", how: "amt", amt: "", pct: 5, sales: "", thr: "", mon: 12 };
  e.bons = [...(e.bons || []), b];
  markDraft(s);
  return e.bons.length - 1;
}

export function setBonusField(s: AppState, i: number, f: BonusField, v: BlankableNumber): void {
  const b = selectedEmployee(s).bons?.[i];
  if (!b) return;
  b[f] = v === "" ? "" : Math.max(0, +v || 0);
  markDraft(s);
}

export function setBonusChoice(s: AppState, i: number, f: "t" | "how", v: string): void {
  const b = selectedEmployee(s).bons?.[i];
  if (!b) return;
  if (f === "t") b.t = v as BonusType;
  else b.how = v as BonusMethod;
  markDraft(s);
}

export function removeBonus(s: AppState, i: number): void {
  const e = selectedEmployee(s);
  e.bons = (e.bons || []).filter((_, j) => j !== i);
  markDraft(s);
}

export function setIncluded(s: AppState, id: string, on: boolean): void {
  const e = s.emps.find((z) => z.id === id);
  if (!e) return;
  e.inc = on;
  delete e.leftOn; // the Employees page's "left on" day no longer describes them
}

export function addLine(s: AppState, k: LineKey): void {
  const e = selectedEmployee(s);
  e.shown = [...new Set([...(e.shown || []), k])];
}

/**
 * Set (or remove) a leave line and keep the period balanced: weekday ordinary hours move by the part that
 * would go over, or fall short of, the expected ordinary hours (Payroll addition, server/payroll/leave.ts).
 * Worked out here from the current state, so quick edits never start from stale numbers.
 */
export function setLeaveHours(s: AppState, k: LineKey, v: number, remove = false): void {
  const e = selectedEmployee(s);
  const adj = leaveAdjustment(e, s.settings, k, remove ? 0 : v);
  if (remove) removeLine(s, k);
  else setHours(s, k, v);
  if (adj) e.hrs.ord = adj.to;
}

export function removeLine(s: AppState, k: LineKey): void {
  const e = selectedEmployee(s);
  e.hrs[k] = 0;
  e.shown = (e.shown || []).filter((z) => z !== k);
  markDraft(s);
}

export const clampPaneWidth = (w: number): number => Math.max(260, Math.min(760, w || 440));
