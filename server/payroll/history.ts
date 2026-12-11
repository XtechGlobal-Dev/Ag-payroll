/**
 * Payroll history (2026-12-11, from Xero's): every change across the business on one page. It gathers each
 * employee's history and each pay run's, and the business's own (`AppState.bizLog`): the changes neither of those
 * has, like a payroll setting, a timesheet, or an employee or pay run that is off file now. Pure. Nothing in it is
 * a TFN or an account number.
 */
import { cap } from "./format";
import { dayMonthYear, todayIso } from "./overview";
import { payRunsOf } from "./pay-runs";
import { historyOf } from "./profile";
import { sheetDates } from "./timesheets";
import type { AppState, BizEvent, EmployeeTabKey } from "./types";

/** How many of its own lines a business keeps; the oldest drop off. */
export const BIZ_LOG_MAX = 1000;

/** Writes one line in the business's own history. */
export function logBiz(s: AppState, ctx: { now: string; who: string }, line: Omit<BizEvent, "at" | "by">): void {
  s.bizLog = [{ at: ctx.now, by: ctx.who || "Someone", ...line }, ...(s.bizLog ?? [])].slice(0, BIZ_LOG_MAX);
}

export interface HistoryRow {
  /** yyyy-mm-dd, and the moment (ISO) when it was kept. */
  on: string;
  at: string;
  by: string;
  /** "" for a change that isn't about one employee. */
  emp: string;
  type: string;
  item: string;
  what: string;
  lines: readonly string[];
}
export const HISTORY_TYPES = ["Employee", "Leave", "Timesheet", "Pay run", "Onboarding", "Payroll settings", "Superannuation", "Single Touch Payroll"] as const;

const TAB: Record<EmployeeTabKey, string> = { details: "Details", employment: "Employment", taxes: "Taxes", leave: "Leave", bank: "Bank accounts", payslips: "Payslips", template: "Pay template", opening: "Opening balances" };

/** Every line, the newest first. */
export function payrollHistoryOf(state: AppState): HistoryRow[] {
  const out: HistoryRow[] = [];
  for (const e of state.emps)
    for (const h of historyOf(e))
      out.push({ on: h.on, at: h.at ?? "", by: h.by, emp: e.name || "Unnamed employee", type: h.tab === "leave" ? "Leave" : "Employee", item: h.tab ? TAB[h.tab] : "Employee", what: h.what, lines: h.lines ?? [] });
  if (state.runLog) {
    const runs = new Map(payRunsOf(state).map((r) => [r.id, r]));
    for (const [id, log] of Object.entries(state.runLog)) {
      const r = runs.get(id);
      const item = r?.end ? `${r.freq}, ending ${dayMonthYear(r.end)}` : "Pay run";
      for (const ev of log) out.push({ on: todayIso(new Date(ev.at)), at: ev.at, by: ev.by, emp: "", type: "Pay run", item, what: ev.what, lines: ev.text ? [ev.text] : [] });
    }
  }
  for (const b of state.bizLog ?? []) out.push({ on: todayIso(new Date(b.at)), at: b.at, by: b.by, emp: b.emp ?? "", type: b.type, item: b.item, what: b.what, lines: [] });
  // a line with no moment sits after the day's others
  const key = (r: HistoryRow) => r.at || `${r.on}T`;
  return out.map((r, i) => ({ r, i })).sort((a, b) => key(b.r).localeCompare(key(a.r)) || a.i - b.i).map(({ r }) => r);
}

/** What each Payroll settings change is about. */
const SETTING: Record<string, string> = {
  org: "Organisation", calendar: "Pay frequency", holiday: "Public holiday", group: "Holiday group", item: "Pay item", leave: "Leave type", fund: "Super fund",
};
export const settingItem = (op: string): string => SETTING[op.replace(/-(remove|active)$/, "")] ?? "Payroll settings";

/** Which timesheet a change was about, before it is made (a deleted one is gone after it). */
export function sheetItem(state: AppState, data: unknown): { item: string; emp: string } {
  const d = (data && typeof data === "object" ? data : {}) as { id?: unknown; emp?: unknown };
  const t = state.timesheets?.find((x) => x.id === d.id);
  const e = state.emps.find((x) => x.id === (t?.emp ?? d.emp));
  return { item: t ? cap(sheetDates(t.start, t.end)) : "Timesheet", emp: e?.name ?? "" };
}
const SHEET: Record<string, string> = { create: "Timesheet created", save: "Timesheet saved", submit: "Submitted for approval", approve: "Timesheet approved", decline: "Timesheet declined", draft: "Back to draft", delete: "Timesheet deleted", "approve-all": "All waiting timesheets approved" };
export const sheetWhat = (op: string): string => SHEET[op] ?? "Timesheet changed";
