/**
 * The employee page's Leave tab (2026-12-10): the leave types they have, their balances and their requests. Pure.
 *
 * A balance is the opening balance, plus what each confirmed pay run has built up since the day it was true, less
 * approved leave and any leave typed into those pay runs (2026-12-11). Before the first of those pay runs, and
 * from the last one on to a day still to come, what builds up is worked out by the calendar. Approved leave goes
 * into the pay run for its period by itself (bring-in.ts).
 */
import { r2 } from "./format";
import { dayMonthYear, daysBetween, shiftPeriods } from "./overview";
import type { AccrualMethod, Employee, LeaveAs, LeaveItem, LeaveKey, LeaveRequest, LeaveTypeOn, PayFrequency, Payslip, Settings } from "./types";

export interface LeaveTypeInfo {
  key: LeaveKey;
  label: string;
  paid: boolean;
  /** Casuals don't get it. */
  noCasual?: boolean;
  /** Can be cashed out. */
  cash?: boolean;
  /** Hours a year Assign leave type starts with. */
  hours?: number;
  /** Not offered any more (Payroll settings). */
  off?: boolean;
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

/** What one is called: the firm's own carry their name (`employeeTabsOf` puts it on). */
export const leaveLabel = (x: Pick<LeaveRequest, "key" | "label">): string => x.label ?? leaveInfo(x.key)?.label ?? "Leave";

/** How Payroll's own come before anything is changed on Payroll settings: hours a year, and which balances payslips show. */
const START: Partial<Record<LeaveKey, readonly [hours: number, show: boolean]>> = { al: [152, true], pl: [76, true], lsl: [0, true] };
export const LEAVE_AS: readonly (readonly [LeaveAs, string])[] = [
  ["pl", "Paid leave, at the ordinary rate"],
  ["al", "Paid leave, with leave loading"],
  ["lsl", "Long service leave"],
  ["ul", "Unpaid leave"],
];
export type LeaveSetting = Required<Pick<LeaveItem, "hours" | "show">> & LeaveTypeInfo & { own: boolean; as: LeaveAs | null };

/** Every leave type as Payroll settings has it: Payroll's own, then the firm's. */
export function leaveSettings(items: readonly LeaveItem[] = []): LeaveSetting[] {
  const own = LEAVE_TYPES.map((t): LeaveSetting => {
    const x = items.find((i) => i.key === t.key);
    return { ...t, hours: x?.hours ?? START[t.key]?.[0] ?? 0, show: t.key !== "fdv" && (x?.show ?? START[t.key]?.[1] ?? false), off: !!x?.off, own: false, as: null };
  });
  const added = items
    .filter((i) => i.key.startsWith("x"))
    .map((i): LeaveSetting => ({ key: i.key, label: i.name || "Leave", paid: i.as !== "ul", noCasual: i.as === "al" || i.as === "pl", hours: i.hours, show: i.show, off: !!i.off, own: true, as: i.as ?? "pl" }));
  return [...own, ...added];
}

export const ACCRUAL_METHODS: readonly (readonly [AccrualMethod, string])[] = [
  ["fixed", "Fixed amount each period"],
  ["manual", "Manually recorded rate"],
  ["none", "No calculation required"],
  ["ordinary", "Based on ordinary earnings"],
];

type Hours = Pick<Employee, "type" | "hpw">;
const r4 = (n: number): number => Math.round(n * 10000) / 10000 || 0;

/** The hours a type builds up in a year by itself; 0 when its balance is only changed by hand. */
export function yearlyHours(t: LeaveTypeOn, e: Hours): number {
  if (t.method === "fixed") return t.hours;
  // a part-timer accrues their share of a full week; a casual has no ordinary hours to accrue on
  if (t.method === "ordinary") return e.type === "cas" || !(t.fullWeek > 0) ? 0 : t.hours * Math.min(1, (e.type === "ft" ? +e.hpw || t.fullWeek : +e.hpw || 0) / t.fullWeek);
  return 0;
}

/** Hours accrued from the day a type's opening balance was true up to `date`. */
export const accruedHours = (t: LeaveTypeOn, date: string, e: Hours): number => (yearlyHours(t, e) * Math.max(0, daysBetween(t.on, date))) / 365;

/** The payslips a balance is worked out from: the ones that keep what they built up, from the day it was true. */
export type LeaveSlip = Pick<Payslip, "start" | "end" | "leave" | "took" | "accrued">;
const slipsSince = (slips: readonly LeaveSlip[], on: string): LeaveSlip[] => slips.filter((s) => s.accrued && s.end >= on);

/** Hours one pay builds up of a leave type. `paid` is the ordinary hours it pays, and `ppy` the pays in a year. */
export function accruedInPay(t: LeaveTypeOn, e: Hours, paid: number, ppy: number): number {
  if (t.method === "fixed") return r4(t.hours / ppy);
  if (t.method === "manual") return t.hours;
  if (t.method === "ordinary" && e.type !== "cas" && t.fullWeek > 0) return r4((t.hours * paid) / (t.fullWeek * 52));
  return 0;
}

/**
 * A type's balance on `date`, less every approved request (one can be left out, while it is being edited). Null
 * when they don't have the type.
 */
export function leaveBalance(types: readonly LeaveTypeOn[], requests: readonly LeaveRequest[], key: LeaveKey, date: string, e: Hours, except = "", slips: readonly LeaveSlip[] = []): number | null {
  const t = types.find((x) => x.key === key);
  if (!t) return null;
  const taken = requests.reduce((s, r) => s + (r.key === key && r.status === "approved" && r.id !== except ? r.total : 0), 0);
  // payslips never name family violence leave, so its balance goes by the calendar
  const paid = key === "fdv" ? [] : slipsSince(slips, t.on);
  if (!paid.length) return r4(t.opening + accruedHours(t, date, e) - taken);
  const built = paid.reduce((s, p) => s + (p.accrued?.[key] ?? 0), 0);
  // leave typed into a pay run with no request behind it
  const typed = paid.reduce((s, p) => s + Math.max(0, (p.took?.[key] ?? 0) - requests.reduce((n, r) => n + (r.key === key ? (p.leave?.[r.id] ?? 0) : 0), 0)), 0);
  const last = paid.reduce((d, p) => (p.end > d ? p.end : d), "");
  const ahead = date > last ? accruedHours({ ...t, on: last }, date, e) : 0;
  return r4(t.opening + built + ahead - taken - typed);
}

/** Hours of a request that confirmed pay runs have paid. */
export const paidHours = (r: LeaveRequest, slips: readonly LeaveSlip[]): number => r2(slips.reduce((s, p) => s + (p.leave?.[r.id] ?? 0), 0));

/** Hours of a request that fall in one pay period. */
export function requestHours(r: LeaveRequest, s: Pick<Settings, "freq" | "start">, start: string, end: string): number {
  if (r.kind === "cash") return r.start >= start && r.start <= end ? r.total : 0;
  if (r.end < start || r.start > end) return 0;
  const periods = leavePeriods(s, r.start, r.end, 1);
  const i = periods.findIndex((p) => p.start === start);
  if (i < 0) return 0;
  if (periods.length === r.hours.length) return r.hours[i];
  // the pay periods moved since it was asked for: each gets its share of the weekdays
  const days = periods.reduce((n, p) => n + p.hours, 0);
  return days ? r2((r.total * periods[i].hours) / days) : 0;
}

/** The types a request can be for: the ones they have, and unpaid leave, which needs no balance. */
export function requestableTypes(types: readonly LeaveTypeOn[], casual: boolean, kinds: readonly LeaveTypeInfo[] = LEAVE_TYPES): LeaveTypeInfo[] {
  return kinds.filter((t) => (types.some((x) => x.key === t.key) || (!t.paid && !t.off)) && !(casual && t.noCasual));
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

/** The pay periods the dates touch, each with its weekdays at `perDay` hours. Days in `off` (public holidays) don't count. */
export function leavePeriods(s: Pick<Settings, "freq" | "start">, start: string, end: string, perDay: number, off: readonly string[] = []): LeavePeriod[] {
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
      if (w !== 0 && w !== 6 && !off.includes(d)) n++;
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

/** The same dates in words: "4 to 15 Jan 2027", "21 Sep to 2 Oct 2026". */
export const leaveDatesText = (start: string, end: string): string => leaveDates(start, end).replace(/ ?– ?/, " to ");

/** A request's dates as a little calendar page: "Dec" over "11", "Sep–Oct" over "21–2". */
export function leavePage(start: string, end: string): { month: string; days: string } {
  const month = (d: string) => dayMonthYear(d).split(" ")[1];
  return {
    month: start.slice(0, 7) === end.slice(0, 7) ? month(start) : `${month(start)}–${month(end)}`,
    days: start === end ? `${+start.slice(8)}` : `${+start.slice(8)}–${+end.slice(8)}`,
  };
}

/** How far off an approved request is: "Starts in 24 days", "On leave now", "Finished". "" once it is rejected. */
export function leaveWhen(r: LeaveRequest, today: string): string {
  if (r.status !== "approved") return "";
  if (r.end < today) return "Finished";
  const n = daysBetween(today, r.start);
  // cashed out, they aren't away
  if (r.kind === "cash") return n <= 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`;
  return n <= 0 ? "On leave now" : n === 1 ? "Starts tomorrow" : `Starts in ${n} days`;
}

/** Where a request stands today. */
export type LeaveStage = "review" | "upcoming" | "unpaid" | "taken" | "rejected";
export const LEAVE_STAGE_LABEL: Record<LeaveStage, string> = { review: "To review", upcoming: "Approved", unpaid: "Not yet paid", taken: "Taken", rejected: "Rejected" };
/**
 * Over and paid in a confirmed pay run, it is taken; over and not paid, "Not yet paid". A payslip from before
 * payslips kept their leave (2026-12-11) can't say, so leave in its period counts as paid.
 */
export function leaveStage(r: LeaveRequest, today: string, slips: readonly LeaveSlip[] = []): LeaveStage {
  if (r.status === "rejected") return "rejected";
  if (r.status === "requested") return "review";
  const all = paidHours(r, slips) >= r.total - 0.005;
  if (r.end >= today) return all && r.kind === "cash" ? "taken" : "upcoming";
  return all || slips.some((p) => !p.leave && r.start >= p.start && r.start <= p.end) ? "taken" : "unpaid";
}
