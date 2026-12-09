/**
 * The business Overview page's figures (user request 2026-12-08, from the "Payroll overview (one business)" board
 * of the user's design file). Pure, and built only from what is saved: the one pay run document (its settings and
 * run) and its figures from `summariseRun`. There is no pay run history, leave request or timesheet store yet, so
 * nothing here invents them. Dates are ISO strings (yyyy-mm-dd) worked in UTC so the time zone never moves a day.
 */
import type { RunSummary } from "./dashboard";
import type { PayFrequency, Settings } from "./types";

/** What the calendar needs from the settings: the frequency, the saved period's start and its pay date. */
export type PaySchedule = Pick<Settings, "freq" | "start" | "pay">;

const DAY = 86_400_000;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const ms = (iso: string): number => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);
const valid = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(ms(s));

/** Today as yyyy-mm-dd in the machine's own time zone. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export const daysBetween = (a: string, b: string): number => Math.round((ms(b) - ms(a)) / DAY);

/** 2 Dec */
export const dayMonth = (s: string): string => `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]}`;
/** 2 Dec 2026 */
export const dayMonthYear = (s: string): string => `${dayMonth(s)} ${s.slice(0, 4)}`;
/** Tue 8 Dec */
export const weekdayDayMonth = (s: string): string => `${WD[new Date(ms(s)).getUTCDay()]} ${dayMonth(s)}`;
/** December 2026, for a 0-based month. */
export const monthTitle = (y: number, m: number): string => `${MONTH[m]} ${y}`;

/** `s` moved by `k` pay periods. A monthly move keeps the day of the month, or the month's last day when it is shorter. */
export function shiftPeriods(s: string, freq: PayFrequency, k: number): string {
  if (freq === "weekly") return iso(ms(s) + k * 7 * DAY);
  if (freq === "fortnightly") return iso(ms(s) + k * 14 * DAY);
  const y = +s.slice(0, 4);
  const m = +s.slice(5, 7) - 1 + k;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m, Math.min(+s.slice(8, 10), last)));
}

export type PayEventKind = "start" | "pay";
export interface PayEvent {
  kind: PayEventKind;
  date: string;
}

/**
 * Pay period starts and pay days from `from` to `to` (both included), sorted by date. They repeat the saved pay
 * period at its frequency, back and forward, so the calendar shows the business's rhythm; only the saved period
 * is a real pay run.
 */
export function payEvents(s: PaySchedule, from: string, to: string): PayEvent[] {
  if (!valid(s.start) || !valid(from) || !valid(to)) return [];
  // a month is 28 to 31 days: take the long month for the first period and the short one for the last, so none is missed
  const [lo, hi] = s.freq === "weekly" ? [7, 7] : s.freq === "fortnightly" ? [14, 14] : [28, 31];
  const k0 = Math.floor((ms(from) - ms(s.start)) / ((ms(from) < ms(s.start) ? lo : hi) * DAY)) - 2;
  const k1 = Math.ceil((ms(to) - ms(s.start)) / ((ms(to) < ms(s.start) ? hi : lo) * DAY)) + 2;
  const out: PayEvent[] = [];
  for (let k = k0; k <= k1; k++) {
    const start = shiftPeriods(s.start, s.freq, k);
    if (start >= from && start <= to) out.push({ kind: "start", date: start });
    if (valid(s.pay)) {
      const pay = shiftPeriods(s.pay, s.freq, k);
      if (pay >= from && pay <= to) out.push({ kind: "pay", date: pay });
    }
  }
  // a pay day and a period start can fall on one date: keep both, the start first
  return out.sort((a, b) => (a.date === b.date ? (a.kind === "start" ? -1 : 1) : a.date < b.date ? -1 : 1));
}

/** The first day (1 July) of the financial year `today` is in. */
export const fyStartOf = (today: string): string => {
  const y = +today.slice(0, 4);
  return iso(Date.UTC(+today.slice(5, 7) >= 7 ? y : y - 1, 6, 1));
};

export type RunStage = "none" | "draft" | "gross";

export interface Overview {
  today: string;
  stage: RunStage;
  /** The saved pay run's pay date, and how it stands against today. */
  payDate: string;
  /** Days past the pay date while the run isn't confirmed (0 when not late). */
  daysLate: number;
  /** Days until the pay date (0 on the day, negative once past). */
  daysToPay: number;
  /** The period's last day. */
  periodEnd: string;
  /** Confirmed gross pay with its pay date in last calendar month, and in this financial year up to today. */
  lastMonth: { label: string; amount: number };
  yearToDate: { from: string; amount: number };
}

/** Everything the Overview needs beyond `RunSummary`. `today` is yyyy-mm-dd. */
export function overviewOf(s: PaySchedule, run: RunSummary, today: string): Overview {
  const stage: RunStage = run.runStatus;
  const payDate = valid(s.pay) ? s.pay : today;
  const daysToPay = daysBetween(today, payDate);
  const end = valid(s.start) ? iso(ms(shiftPeriods(s.start, s.freq, 1)) - DAY) : payDate;

  const y = +today.slice(0, 4);
  const m = +today.slice(5, 7) - 1;
  const lmStart = iso(Date.UTC(y, m - 1, 1));
  const lmEnd = iso(Date.UTC(y, m, 0));
  const fyStart = fyStartOf(today);
  // only a confirmed run counts as payroll; there is one saved run, so these are that run or nothing
  const counted = stage === "gross" ? run.totals.gross : 0;
  const within = (a: string, b: string) => payDate >= a && payDate <= b;

  return {
    today,
    stage,
    payDate,
    daysLate: stage !== "gross" && daysToPay < 0 ? -daysToPay : 0,
    daysToPay,
    periodEnd: end,
    lastMonth: { label: monthTitle(+lmStart.slice(0, 4), +lmStart.slice(5, 7) - 1), amount: within(lmStart, lmEnd) ? counted : 0 },
    yearToDate: { from: fyStart, amount: within(fyStart, today) ? counted : 0 },
  };
}
