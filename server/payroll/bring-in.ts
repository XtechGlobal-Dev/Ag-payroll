/**
 * What goes into a pay run by itself (2026-12-11): the leave approved for its pay period, the public holidays in it
 * and an approved timesheet. Pure. Everything put on an employee is noted on the run (`PayRun.brought`), so it can
 * be taken out again: when the leave is rejected, when they leave the run, and when the next run is generated.
 */
import { HOUR_TYPES, emptyHours } from "./award";
import { onOpenCalendar } from "./calendars";
import { compute } from "./engine";
import { periodEnd } from "./dates";
import { r2 } from "./format";
import { holidaysBetween } from "./holidays";
import { leaveAdjustment } from "./leave";
import { dayHours, requestHours } from "./leave-book";
import { sealedView } from "./locked-run";
import { payg } from "./payg";
import { payInputsOf } from "./pay-inputs";
import type { AppState, Brought, Employee, LeaveItem, LeaveKey, LineKey, Timesheet } from "./types";

/** The pay run line each kind of leave goes on. */
const LEAVE_LINE: Record<Exclude<LeaveKey, `x${string}`>, LineKey> = { al: "al", pl: "pl", cl: "cl", clu: "ul", csl: "ul", lsl: "lsl", ucl: "ucl", ppl: "ul", ul: "ul", fdv: "fdv" };
/** The firm's own leave types go on the line Payroll settings says; one that is gone, on unpaid leave. */
export const leaveLine = (key: LeaveKey, items: readonly LeaveItem[] = []): LineKey => (LEAVE_LINE as Partial<Record<string, LineKey>>)[key] ?? items.find((x) => x.key === key)?.as ?? "ul";
const WORKED: readonly LineKey[] = HOUR_TYPES.filter((t) => t.sec === "earn").map((t) => t.k);

const iso = (d: Date | null): string => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "");

/** The open pay period. */
export const openPeriod = (s: Pick<AppState, "settings">): { start: string; end: string } => ({ start: s.settings.start, end: iso(periodEnd(s.settings)) });

/** A timesheet's hours on each earnings rate. */
export function sheetTotals(t: Pick<Timesheet, "lines">): Partial<Record<LineKey, number>> {
  const out: Partial<Record<LineKey, number>> = {};
  for (const l of t.lines) {
    const n = r2((out[l.key] ?? 0) + l.hours.reduce((a, b) => a + b, 0));
    if (n > 0) out[l.key] = n;
  }
  return out;
}

interface Plan {
  lines: Partial<Record<LineKey, number>>;
  reqs: Record<string, number>;
  hol: number;
  cash: NonNullable<Employee["cash"]>;
  sheet?: Timesheet;
}

/** What should be in the open pay run for one employee. */
function planFor(s: AppState, e: Employee): Plan {
  const { start, end } = openPeriod(s);
  const inp = payInputsOf(e, s.run?.id);
  const plan: Plan = { lines: {}, reqs: {}, hol: 0, cash: [] };
  if (!end || !onOpenCalendar(s, e)) return plan;
  const add = (k: LineKey, h: number) => (plan.lines[k] = r2((plan.lines[k] ?? 0) + h));
  for (const r of inp.leave) {
    const h = r.late && r.end < start ? r2(Math.max(0, r.total - (inp.settled?.[r.id] ?? 0))) : requestHours(r, s.settings, start, end);
    if (!(h > 0)) continue;
    plan.reqs[r.id] = h;
    if (r.kind === "cash") {
      if (r.key === "al" || r.key === "pl") plan.cash.push({ req: r.id, key: r.key, h });
    } else add(leaveLine(r.key, s.settings.leaveItems), h);
  }
  if (inp.holiday && e.type !== "cas") {
    const weekdays = holidaysBetween(s.settings.holidays, inp.holiday, start, inp.final && inp.final.on < end ? inp.final.on : end).filter((h) => ![0, 6].includes(new Date(`${h.date}T00:00:00Z`).getUTCDay()));
    plan.hol = r2(weekdays.length * dayHours(e));
    if (plan.hol) add("phnw", plan.hol);
  }
  plan.sheet = s.timesheets?.find((t) => t.emp === e.id && t.status === "approved" && t.start === start && t.end === end);
  return plan;
}

/** The same thing in one string, to see whether anything changed. */
const planKey = (p: Plan): string => JSON.stringify([Object.entries(p.lines).sort(), Object.entries(p.reqs).sort(), p.hol, p.sheet ? [p.sheet.id, Object.entries(sheetTotals(p.sheet)).sort()] : 0]);

/**
 * A confirmed run is about to make way for the next one: the leave it paid is settled, and what it paid counts
 * when an unscheduled pay for the same period is taxed. The pay run screen does this because it doesn't get the
 * payslips the run leaves behind.
 */
export function settleRun(s: AppState): void {
  if (s.run?.status !== "gross") return;
  const view = sealedView(s);
  for (const id of s.run.ids) {
    const e = view.emps.find((x) => x.id === id);
    const pay = s.emps.find((x) => x.id === id)?.pay;
    if (!e || !pay) continue;
    const p = payg(e, compute(e, view.settings), view.settings);
    (pay.pays ??= []).push({ start: s.settings.start, taxable: p.taxable, tax: r2(p.tax - (p.final?.tax ?? 0)), ...(s.run.extra ? { extra: true } : {}) });
    if (p.final) delete pay.final;
  }
  for (const [id, b] of Object.entries(s.run.brought ?? {})) {
    const pay = s.emps.find((x) => x.id === id)?.pay;
    if (pay) for (const [req, h] of Object.entries(b.reqs ?? {})) (pay.settled ??= {})[req] = r2((pay.settled[req] ?? 0) + h);
  }
}

/** Takes out of one employee what was put in. */
export function takeOut(s: AppState, id: string): void {
  const b = s.run?.brought?.[id];
  const e = s.emps.find((x) => x.id === id);
  if (!b || !s.run?.brought) return;
  if (e) {
    for (const [k, v] of Object.entries(b.leave ?? {}) as [LineKey, { h: number; ord: number }][]) {
      e.hrs[k] = Math.max(0, r2((+e.hrs[k] || 0) - v.h));
      e.hrs.ord = r2((+e.hrs.ord || 0) + v.ord);
    }
    if (b.sheet) for (const k of WORKED) e.hrs[k] = b.sheet.was[k] ?? 0;
    delete e.cash;
  }
  delete s.run.brought[id];
  if (!Object.keys(s.run.brought).length) delete s.run.brought;
}

export function takeOutAll(s: AppState): void {
  for (const id of Object.keys(s.run?.brought ?? {})) takeOut(s, id);
}

function putIn(s: AppState, e: Employee, plan: Plan): void {
  const b: Brought = { key: planKey(plan) };
  e.hrs = { ...emptyHours(), ...e.hrs };
  if (plan.sheet) {
    const was: Partial<Record<LineKey, number>> = {};
    const now = sheetTotals(plan.sheet);
    for (const k of WORKED) {
      if (+e.hrs[k] > 0) was[k] = e.hrs[k];
      e.hrs[k] = now[k] ?? 0;
    }
    b.sheet = { id: plan.sheet.id, was };
  }
  for (const [k, h] of Object.entries(plan.lines) as [LineKey, number][]) {
    const next = r2((+e.hrs[k] || 0) + h);
    const adj = leaveAdjustment(e, s.settings, k, next);
    const ord = +e.hrs.ord || 0;
    e.hrs[k] = next;
    if (adj) e.hrs.ord = adj.to;
    (b.leave ??= {})[k] = { h, ord: r2(ord - (+e.hrs.ord || 0)) };
  }
  if (plan.cash.length) e.cash = plan.cash;
  if (Object.keys(plan.reqs).length) b.reqs = plan.reqs;
  if (plan.hol) b.hol = plan.hol;
  (s.run!.brought ??= {})[e.id] = b;
}

/**
 * Brings the open draft pay run in line with what has been approved. Anyone it changes is un-confirmed. Returns
 * their ids. A confirmed run is left alone: leave approved after it stays "Not yet paid".
 */
export function bringIn(s: AppState): string[] {
  const out: string[] = [];
  // nothing goes into an unscheduled run by itself
  if (!s.run || s.run.status === "gross" || s.run.extra) return out;
  for (const id of s.run.ids) {
    const e = s.emps.find((x) => x.id === id);
    if (!e) continue;
    const plan = planFor(s, e);
    const empty = !Object.keys(plan.lines).length && !Object.keys(plan.reqs).length && !plan.sheet;
    const had = s.run.brought?.[id];
    if (empty ? !had : had?.key === planKey(plan)) continue;
    takeOut(s, id);
    if (!empty) putIn(s, e, plan);
    delete s.run.confirmed[id];
    out.push(id);
  }
  return out;
}
