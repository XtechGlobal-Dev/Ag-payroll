/**
 * The employee page's Leave tab (2026-12-10): the leave types they have, their balances and their requests. Pure.
 *
 * Balances are an estimate by the calendar: the opening balance, plus what has accrued since the day it was true,
 * less approved leave. Pay runs don't accrue leave, and a request doesn't put hours in a pay run: leave taken is
 * still entered on the pay run's Leave step.
 */
import { r2 } from "./format";
import { dayMonthYear, daysBetween, shiftPeriods } from "./overview";
import type { AccrualMethod, Employee, LeaveKey, LeaveRequest, LeaveTypeOn, PayFrequency, Settings } from "./types";

export interface LeaveTypeInfo {
  key: LeaveKey;
  label: string;
  paid: boolean;
  /** Casuals don't get it. */
  noCasual?: boolean;
  /** Can be cashed out. */
  cash?: boolean;
}
export const LEAVE_TYPES: readonly LeaveTypeInfo[] = [
  { key: "al", label: "Annual leave", paid: true, noCasual: true, cash: true },
  { key: "pl", label: "Personal (sick/carer's) leave", paid: true, noCasual: true, cash: true },
  { key: "ucl", label: "Carer's leave (unpaid)", paid: false },
  { key: "csl", label: "Community service leave", paid: false },
  { key: "cl", label: "Compassionate leave (paid)", paid: true, noCasual: true },
  { key: "clu", label: "Compassionate leave (unpaid)", paid: false },
  { key: "lsl", label: "Long service leave", paid: true },
  { key: "ul", label: "Other unpaid leave", paid: false },
  { key: "ppl", label: "Parental leave (unpaid)", paid: false },
  { key: "fdv", label: "Special leave", paid: true },
];
export const leaveInfo = (key: string): LeaveTypeInfo | undefined => LEAVE_TYPES.find((t) => t.key === key);

export const ACCRUAL_METHODS: readonly (readonly [AccrualMethod, string])[] = [
  ["fixed", "Fixed amount each period"],
  ["manual", "Manually recorded rate"],
  ["none", "No calculation required"],
  ["ordinary", "Based on ordinary earnings"],
];

type Hours = Pick<Employee, "type" | "hpw">;
const r4 = (n: number): number => Math.round(n * 10000) / 10000 || 0;

/** Hours accrued from the day a type's opening balance was true up to `date`. */
export function accruedHours(t: LeaveTypeOn, date: string, e: Hours): number {
  const days = Math.max(0, daysBetween(t.on, date));
  if (t.method === "fixed") return (t.hours * days) / 365;
  // a part-timer accrues their share of a full week; a casual has no ordinary hours to accrue on
  if (t.method === "ordinary") return e.type === "cas" || !(t.fullWeek > 0) ? 0 : (t.hours * Math.min(1, (e.type === "ft" ? +e.hpw || t.fullWeek : +e.hpw || 0) / t.fullWeek) * days) / 365;
  return 0;
}

/**
 * A type's balance on `date`, less every approved request (one can be left out, while it is being edited). Null
 * when they don't have the type.
 */
export function leaveBalance(types: readonly LeaveTypeOn[], requests: readonly LeaveRequest[], key: LeaveKey, date: string, e: Hours, except = ""): number | null {
  const t = types.find((x) => x.key === key);
  if (!t) return null;
  const taken = requests.reduce((s, r) => s + (r.key === key && r.status === "approved" && r.id !== except ? r.total : 0), 0);
  return r4(t.opening + accruedHours(t, date, e) - taken);
}

/** The types a request can be for: the ones they have, and unpaid leave, which needs no balance. */
export function requestableTypes(types: readonly LeaveTypeOn[], casual: boolean): LeaveTypeInfo[] {
  return LEAVE_TYPES.filter((t) => (types.some((x) => x.key === t.key) || !t.paid) && !(casual && t.noCasual));
}

export interface LeavePeriod {
  start: string;
  end: string;
  label: string;
  hours: number;
}

const WORD: Record<PayFrequency, string> = { weekly: "Week", fortnightly: "Fortnight", monthly: "Month" };
/** The longest leave one request may cover. */
export const LEAVE_MAX_DAYS = 366;
const nextDay = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The pay periods the dates touch, each with its weekdays at `perDay` hours. */
export function leavePeriods(s: Pick<Settings, "freq" | "start">, start: string, end: string, perDay: number): LeavePeriod[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.start) || end < start || daysBetween(start, end) > LEAVE_MAX_DAYS) return [];
  const days = { weekly: 7, fortnightly: 14, monthly: 30 }[s.freq];
  let k = Math.floor(daysBetween(s.start, start) / days) - 1;
  while (shiftPeriods(s.start, s.freq, k) > start) k--;
  while (shiftPeriods(s.start, s.freq, k + 1) <= start) k++;
  const out: LeavePeriod[] = [];
  for (; shiftPeriods(s.start, s.freq, k) <= end; k++) {
    const from = shiftPeriods(s.start, s.freq, k);
    const to = nextDay(shiftPeriods(s.start, s.freq, k + 1), -1);
    let n = 0;
    for (let d = from > start ? from : start; d <= (to < end ? to : end); d = nextDay(d, 1)) {
      const w = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (w !== 0 && w !== 6) n++;
    }
    out.push({ start: from, end: to, label: `${WORD[s.freq]} ending ${dayMonthYear(to)}`, hours: r2(n * perDay) });
  }
  return out;
}

/** The hours of an ordinary day: a fifth of their week. */
export const dayHours = (e: Hours): number => r2((e.type === "cas" ? 38 : +e.hpw || 38) / 5);

/** "19–20 Nov 2026", "28 Nov – 2 Dec 2026". */
export function leaveDates(start: string, end: string): string {
  if (start === end) return dayMonthYear(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${+start.slice(8)}–${dayMonthYear(end)}`;
  return `${start.slice(0, 4) === end.slice(0, 4) ? dayMonthYear(start).replace(/ \d{4}$/, "") : dayMonthYear(start)} – ${dayMonthYear(end)}`;
}

/** Where a request stands today. */
export type LeaveStage = "upcoming" | "taken" | "rejected";
export const LEAVE_STAGE_LABEL: Record<LeaveStage, string> = { upcoming: "Approved", taken: "Taken", rejected: "Rejected" };
export const leaveStage = (r: LeaveRequest, today: string): LeaveStage => (r.status === "rejected" ? "rejected" : r.end < today ? "taken" : "upcoming");
