/** Dashboard figures for one pay run. Pure: built only from the engine, so the numbers match the pay run screen. */
import { EMPLOYMENT_TYPE_NAME, STEP_COUNT } from "./award";
import { addDays, formatDate, shortRange } from "./dates";
import { compute, doneCount, employeeState, issuesFor, listEmployees, stepStates } from "./engine";
import { cap, r2 } from "./format";
import { sealedView } from "./locked-run";
import { payg } from "./payg";
import type { AppState, EmployeeStatus, PayFrequency, StepState } from "./types";

export type PayPart = "ordinary" | "penalty" | "overtime" | "other";

/** Fixed order: it is also the chart's colour order. */
export const PAY_PARTS: ReadonlyArray<{ key: PayPart; label: string; hint: string }> = [
  { key: "ordinary", label: "Ordinary hours", hint: "Weekday ordinary hours" },
  { key: "penalty", label: "Penalty rates", hint: "Evening, weekend and public holiday hours" },
  { key: "overtime", label: "Overtime", hint: "Hours beyond ordinary hours" },
  { key: "other", label: "Leave & other", hint: "Paid leave, leave loading, bonuses and allowances" },
];

export interface EmployeeSummary {
  id: string;
  name: string;
  title: string;
  typeLabel: string;
  basisLabel: string;
  gross: number;
  ote: number;
  /** Step 8: PAYG tax, net pay and super on top (0 tax when there is no tax table for the pay date). */
  tax: number;
  net: number;
  sup: number;
  workedHours: number;
  leaveHours: number;
  otHours: number;
  parts: Record<PayPart, number>;
  status: EmployeeStatus;
  issues: string[];
  steps: StepState[];
  stepsDone: number;
}

export interface RunSummary {
  hasRun: boolean;
  runStatus: "none" | "draft" | "gross";
  freq: PayFrequency;
  freqLabel: string;
  periodLabel: string;
  payDateLabel: string;
  employees: EmployeeSummary[];
  totals: { gross: number; ote: number; nonOte: number; tax: number; net: number; sup: number; workedHours: number; leaveHours: number; otHours: number; otAmount: number; parts: Record<PayPart, number> };
  /** Wizard steps done across everyone in the run, 0–100. */
  readiness: number;
  ready: number;
  attention: number;
}

const zeroParts = (): Record<PayPart, number> => ({ ordinary: 0, penalty: 0, overtime: 0, other: 0 });
const round1 = (x: number) => Math.round(x * 100) / 100;

export function summariseRun(saved: AppState): RunSummary {
  const state = sealedView(saved);
  const employees: EmployeeSummary[] = listEmployees(state).map((e) => {
    const c = compute(e, state.settings);
    const p = payg(e, c, state.settings);
    const parts = zeroParts();
    let workedHours = 0;
    let leaveHours = 0;
    for (const line of c.lines) {
      if (!line.allowed) continue;
      if (line.kind === "work") {
        workedHours += line.h;
        if (line.k === "ord") parts.ordinary += line.amt;
        else parts.penalty += line.amt;
      } else if (line.kind === "ot") {
        workedHours += line.h;
        parts.overtime += line.amt;
      } else if (line.kind === "leave") {
        leaveHours += line.h;
      }
    }
    parts.ordinary = r2(parts.ordinary);
    parts.penalty = r2(parts.penalty);
    parts.overtime = r2(parts.overtime);
    // Whatever is left (leave, loading, bonuses, allowances) keeps the four parts adding up to gross exactly.
    parts.other = r2(Math.max(0, c.gross - parts.ordinary - parts.penalty - parts.overtime));
    const steps = stepStates(e, c, state.run);
    return {
      id: e.id,
      name: e.name || "Unnamed employee",
      title: e.title,
      typeLabel: EMPLOYMENT_TYPE_NAME[e.type],
      basisLabel: e.basis === "salary" ? "Salary" : "Hourly",
      gross: c.gross,
      ote: c.ote,
      tax: p.tax,
      net: p.net,
      sup: p.sup,
      workedHours: round1(workedHours),
      leaveHours: round1(leaveHours),
      otHours: round1(c.otH),
      parts,
      status: employeeState(e, c),
      issues: issuesFor(e, c),
      steps,
      stepsDone: doneCount(steps),
    };
  });

  const sum = (fn: (x: EmployeeSummary) => number) => r2(employees.reduce((s, x) => s + fn(x), 0));
  const parts = zeroParts();
  for (const p of PAY_PARTS) parts[p.key] = sum((x) => x.parts[p.key]);
  const gross = sum((x) => x.gross);
  const ote = sum((x) => x.ote);
  const totalSteps = employees.length * STEP_COUNT;

  return {
    hasRun: !!state.run,
    runStatus: state.run ? state.run.status : "none",
    freq: state.settings.freq,
    freqLabel: cap(state.settings.freq),
    periodLabel: shortRange(state.settings),
    payDateLabel: formatDate(addDays(state.settings.pay, 0), true),
    employees,
    totals: {
      gross,
      ote,
      nonOte: r2(gross - ote),
      tax: sum((x) => x.tax),
      net: sum((x) => x.net),
      sup: sum((x) => x.sup),
      workedHours: round1(employees.reduce((s, x) => s + x.workedHours, 0)),
      leaveHours: round1(employees.reduce((s, x) => s + x.leaveHours, 0)),
      otHours: round1(employees.reduce((s, x) => s + x.otHours, 0)),
      otAmount: parts.overtime,
      parts,
    },
    readiness: totalSteps ? Math.round((employees.reduce((s, x) => s + x.stepsDone, 0) / totalSteps) * 100) : 0,
    ready: employees.filter((x) => x.status === "ok").length,
    attention: employees.filter((x) => x.status !== "ok").length,
  };
}
