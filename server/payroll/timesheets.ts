/**
 * Timesheets (2026-12-11, as Xero's): hours a day on each earnings rate, for one employee's pay period. Pure. An
 * approved one puts its hours in the pay run for that period (bring-in.ts), in place of the hours typed there;
 * once that run is confirmed it is "Processed" and can't be changed.
 */
import { EMPLOYMENT_TYPE_NAME, HOUR_TYPES } from "./award";
import { bringIn } from "./bring-in";
import { calendarOf, calendarsOf } from "./calendars";
import { cap, r2 } from "./format";
import { holidaysBetween } from "./holidays";
import { dayMonthYear, daysBetween, shiftPeriods, weekdayDayMonth } from "./overview";
import { nameParts } from "./roster";
import type { AppState, Employee, HourType, LineKey, PayCalendar, PayFrequency, Settings, Timesheet, TimesheetLine } from "./types";

/** The earnings rates hours can go on. */
export const SHEET_RATES: readonly HourType[] = HOUR_TYPES.filter((t) => t.sec === "earn");

/** "processed": its hours were paid in a confirmed pay run. */
export type SheetStage = Timesheet["status"] | "processed";
export const SHEET_STAGES: readonly (readonly [SheetStage, string])[] = [
  ["pending", "Pending approval"],
  ["draft", "Draft"],
  ["approved", "Approved"],
  ["declined", "Declined"],
  ["processed", "Processed"],
];
export const sheetStageLabel = (s: SheetStage): string => SHEET_STAGES.find(([k]) => k === s)?.[1] ?? "";

const plus = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const isIsoDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && plus(s, 0) === s;

/** The days of a pay period, in order. */
export const sheetDays = (start: string, end: string): string[] => Array.from({ length: Math.max(0, daysBetween(start, end)) + 1 }, (_, i) => plus(start, i));

export const sheetHours = (t: Pick<Timesheet, "lines">): number => r2(t.lines.reduce((s, l) => s + l.hours.reduce((a, b) => a + b, 0), 0));

/** "Mon 7 – Sun 13 Dec 2026" */
export const sheetDates = (start: string, end: string): string => `${start.slice(0, 7) === end.slice(0, 7) ? weekdayDayMonth(start).replace(/ [A-Z][a-z]{2}$/, "") : weekdayDayMonth(start)} – ${weekdayDayMonth(end)} ${end.slice(0, 4)}`;

/** Hours typed as 7.5 or 7:30. Null when blank, NaN when it is neither (or over a day). */
export function readHours(typed: unknown): number | null {
  const s = String(typed ?? "").trim();
  if (!s) return null;
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(s);
  const n = clock ? +clock[1] + +clock[2] / 60 : /^\d{0,2}(\.\d+)?$/.test(s) && s !== "." ? Number(s) : NaN;
  return n > 24 ? NaN : Number.isNaN(n) ? NaN : Math.round(n * 10000) / 10000;
}
/** 7.5 as "7:30" or "7.5". */
export function showSheetHours(n: number, clock: boolean): string {
  if (!clock) return String(r2(n));
  const min = Math.round(n * 60);
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}

/** Which of a calendar's pay periods `day` falls in, counted from the one in its settings. */
function periodNo(c: Pick<Settings, "freq" | "start">, day: string): number {
  const days = { weekly: 7, fortnightly: 14, monthly: 30 }[c.freq];
  let n = Math.floor(daysBetween(c.start, day) / days);
  while (shiftPeriods(c.start, c.freq, n) > day) n--;
  while (shiftPeriods(c.start, c.freq, n + 1) <= day) n++;
  return n;
}

/** The pay period of a calendar that `day` falls in, moved by `k` periods. */
export function periodOf(c: Pick<Settings, "freq" | "start">, day: string, k = 0): { start: string; end: string } {
  const n = periodNo(c, day);
  return { start: shiftPeriods(c.start, c.freq, n + k), end: plus(shiftPeriods(c.start, c.freq, n + k + 1), -1) };
}

/** When a calendar pays the period `day` falls in. */
const payDayOf = (c: PayCalendar, day: string): string => (isIsoDay(c.pay) ? shiftPeriods(c.pay, c.freq, periodNo(c, day)) : "");

/** Hours a pay run expects of them in a pay period; null for a casual. */
const usualHours = (e: Employee, freq: PayFrequency): number | null => (e.type === "cas" || !(e.hpw > 0) ? null : r2(e.hpw * { weekly: 1, fortnightly: 2, monthly: 52 / 12 }[freq]));

export const sheetStage = (t: Timesheet, e: Employee | undefined): SheetStage => (e?.rec?.slips?.some((s) => s.sheet === t.id) ? "processed" : t.status);

export interface SheetRow {
  id: string;
  emp: string;
  name: string;
  first: string;
  last: string;
  photo: string;
  start: string;
  end: string;
  hours: number;
  stage: SheetStage;
  freq: string;
  /** "Full-time". */
  type: string;
  /** Their usual hours in a pay period; null for a casual. */
  usual: number | null;
  /** The pay day of its period: the payslip's, once it has been paid. */
  pay: string;
}
export interface SheetPerson {
  id: string;
  name: string;
  first: string;
  last: string;
  photo: string;
  type: string;
  usual: number | null;
  freq: string;
  /** Their calendar: its place in `calendars`. */
  cal: number;
  /** Their first day, when it is recorded. */
  started: string;
  /** Paid by the hour, so a pay period with no timesheet is missing one. */
  hourly: boolean;
  active: boolean;
  /** The pay periods a new timesheet can be for, newest first, and the one to offer. */
  periods: { start: string; end: string }[];
  period: string;
}
export interface SheetsPage {
  rows: SheetRow[];
  people: SheetPerson[];
  /** Every calendar's pay periods, for "Missing". */
  calendars: { name: string; freq: PayFrequency; start: string; pay: string }[];
}

const who = (e: Employee) => {
  const n = nameParts(e);
  return { type: EMPLOYMENT_TYPE_NAME[e.type], name: e.name || "Unnamed employee", first: [n.first, n.middle].filter(Boolean).join(" "), last: n.last, photo: typeof e.photo === "string" ? e.photo : "" };
};

export function sheetsPageOf(state: AppState, today: string): SheetsPage {
  const by = new Map(state.emps.map((e) => [e.id, e]));
  const calendars = calendarsOf(state);
  return {
    rows: (state.timesheets ?? []).flatMap((t): SheetRow[] => {
      const e = by.get(t.emp);
      if (!e) return [];
      const c = calendarOf(state, e);
      const pay = e.rec?.slips?.find((s) => s.sheet === t.id)?.pay ?? payDayOf(c, t.start);
      return [{ id: t.id, emp: t.emp, ...who(e), start: t.start, end: t.end, hours: sheetHours(t), stage: sheetStage(t, e), freq: cap(c.freq), usual: usualHours(e, c.freq), pay }];
    }),
    people: state.emps.map((e): SheetPerson => {
      const c = calendarOf(state, e);
      return {
        id: e.id,
        ...who(e),
        usual: usualHours(e, c.freq),
        freq: cap(c.freq),
        cal: calendars.findIndex((x) => x.id === c.id),
        started: e.started ?? "",
        hourly: e.basis === "hourly",
        active: e.inc !== false,
        periods: [1, 0, -1, -2, -3, -4, -5, -6].map((k) => periodOf(c, today, k)),
        period: periodOf(c, today).start,
      };
    }),
    calendars: calendars.map((c) => ({ name: c.name, freq: c.freq, start: c.start, pay: payDayOf(c, c.start) })),
  };
}

/**
 * Who has no timesheet for the pay period `from` to `to`: people paid by the hour, on a calendar with exactly
 * that period. Null when no calendar has it.
 */
export function missingSheets(page: SheetsPage, from: string, to: string): SheetPerson[] | null {
  const has = page.calendars.map((c) => {
    const p = periodOf(c, from);
    return p.start === from && p.end === to;
  });
  if (!has.includes(true)) return null;
  return page.people.filter((p) => p.active && p.hourly && has[p.cal] && !(p.started > to) && !page.rows.some((r) => r.emp === p.id && r.start === from && r.end === to));
}

export interface MissingSheet {
  who: SheetPerson;
  start: string;
  end: string;
  pay: string;
}
/** Who has none for the pay period each calendar is in now. */
export function missingNow(page: SheetsPage, today: string): MissingSheet[] {
  const seen = new Set<string>();
  return page.calendars.flatMap((c) => {
    const { start, end } = periodOf(c, today);
    if (seen.has(start + end)) return [];
    seen.add(start + end);
    return (missingSheets(page, start, end) ?? []).map((who) => ({ who, start, end, pay: payDayFor(page, who, start) }));
  });
}
/** The pay day of one of their pay periods. */
export function payDayFor(page: SheetsPage, p: SheetPerson, start: string): string {
  const c = page.calendars[p.cal];
  return c?.pay ? shiftPeriods(c.pay, c.freq, periodNo(c, start)) : "";
}

export interface SheetFile {
  id: string;
  emp: string;
  name: string;
  photo: string;
  start: string;
  end: string;
  days: string[];
  lines: TimesheetLine[];
  /** Their public holidays in it. */
  holidays: { date: string; name: string }[];
  stage: SheetStage;
  on: string;
  by: string;
  decidedBy: string;
  decidedOn: string;
  /** Hours a pay run expects of them in the period; null for a casual. */
  expected: number | null;
  freq: PayFrequency;
}

export function sheetFileOf(state: AppState, id: string): SheetFile | null {
  const t = state.timesheets?.find((x) => x.id === id);
  const e = t && state.emps.find((x) => x.id === t.emp);
  if (!t || !e) return null;
  const { freq } = calendarOf(state, e);
  return {
    id: t.id, emp: e.id, name: e.name, photo: typeof e.photo === "string" ? e.photo : "", start: t.start, end: t.end, days: sheetDays(t.start, t.end), lines: t.lines,
    holidays: holidaysBetween(state.settings.holidays, e.rec?.employment?.holiday ?? "", t.start, t.end).map(({ date, name }) => ({ date, name })),
    stage: sheetStage(t, e), on: t.on, by: t.by, decidedBy: t.decidedBy ?? "", decidedOn: t.decidedOn ?? "",
    expected: usualHours(e, freq), freq,
  };
}

export interface SheetContext {
  today: string;
  who: string;
  newId: () => string;
}
export type SheetResult = { ok: true; notice: string; id?: string } | { ok: false; error: string };
type Data = Record<string, unknown>;

export const SHEET_OPS = ["create", "save", "submit", "approve", "decline", "draft", "delete", "approve-all"] as const;

const no = (error: string): SheetResult => ({ ok: false, error });

/** Make one change to the business's timesheets. `data` is what the page sent: nothing in it is trusted. */
export function applySheet(state: AppState, op: string, data: unknown, ctx: SheetContext): SheetResult {
  const d: Data = data && typeof data === "object" ? (data as Data) : {};
  const result = runSheetOp(state, op, d, ctx);
  if (result.ok && bringIn(state).length) result.notice += " The open pay run has the hours: check the pay there.";
  return result;
}

function runSheetOp(state: AppState, op: string, d: Data, ctx: SheetContext): SheetResult {
  const all = (state.timesheets ??= []);
  if (op === "create") {
    const e = state.emps.find((x) => x.id === d.emp);
    if (!e) return no("Choose an employee.");
    const start = String(d.start ?? "");
    if (!isIsoDay(start)) return no("Choose a pay period.");
    const p = periodOf(calendarOf(state, e), start);
    if (p.start !== start) return no("Choose a pay period.");
    if (all.some((t) => t.emp === e.id && t.start <= p.end && t.end >= p.start)) return no(`${e.name} already has a timesheet for that pay period.`);
    const t: Timesheet = { id: ctx.newId(), emp: e.id, start, end: p.end, lines: [{ key: "ord", hours: sheetDays(start, p.end).map(() => 0) }], status: "draft", on: ctx.today, by: ctx.who };
    all.unshift(t);
    return { ok: true, notice: `A timesheet for ${dayMonthYear(start)} is ready.`, id: t.id };
  }
  if (op === "approve-all") {
    const list = all.filter((t) => t.status === "pending");
    if (!list.length) return no("There is nothing to approve. Reload the page.");
    for (const t of list) Object.assign(t, { status: "approved", decidedBy: ctx.who, decidedOn: ctx.today });
    return { ok: true, notice: `${list.length === 1 ? "1 timesheet is" : `${list.length} timesheets are`} approved.` };
  }
  const t = all.find((x) => x.id === d.id);
  if (!t) return no("That timesheet is gone. Reload the page.");
  const e = state.emps.find((x) => x.id === t.emp);
  if (sheetStage(t, e) === "processed") return no("This timesheet has been paid in a pay run, so it can't be changed.");
  const name = e?.name ?? "The employee";
  if (op === "delete") {
    state.timesheets = all.filter((x) => x !== t);
    return { ok: true, notice: "The timesheet is deleted." };
  }
  if (op === "decline" || op === "draft") {
    if (op === "draft" && t.status === "draft") return no("This timesheet is a draft already.");
    t.status = op === "decline" ? "declined" : "draft";
    if (op === "decline") Object.assign(t, { decidedBy: ctx.who, decidedOn: ctx.today });
    else {
      delete t.decidedBy;
      delete t.decidedOn;
    }
    return { ok: true, notice: op === "decline" ? `${name}'s timesheet is declined.` : `${name}'s timesheet is a draft again.` };
  }
  if (op !== "save" && op !== "submit" && op !== "approve") return no("That can't be done here. Reload the page.");
  if (d.lines !== undefined) {
    const lines = readLines(d.lines, daysBetween(t.start, t.end) + 1);
    if (!lines) return no("Enter each day's hours as a number up to 24, like 7.5 or 7:30.");
    const over = sheetDays(t.start, t.end).findIndex((_, i) => lines.reduce((s, l) => s + l.hours[i], 0) > 24);
    if (over >= 0) return no(`${weekdayDayMonth(sheetDays(t.start, t.end)[over])} has more than 24 hours.`);
    t.lines = lines;
    // changed after it was approved or declined: it starts again as a draft
    if (op === "save" && t.status !== "pending") {
      t.status = "draft";
      delete t.decidedBy;
      delete t.decidedOn;
    }
  }
  if (op === "save") return { ok: true, notice: "The timesheet is saved." };
  if (!(sheetHours(t) > 0)) return no("Enter some hours first.");
  if (op === "submit") {
    t.status = "pending";
    return { ok: true, notice: `${name}'s timesheet is waiting for approval.` };
  }
  Object.assign(t, { status: "approved", decidedBy: ctx.who, decidedOn: ctx.today });
  return { ok: true, notice: `${name}'s timesheet is approved.` };
}

/** The rows of hours a page sent: one to an earnings rate, a figure a day. Null when something isn't hours. */
function readLines(v: unknown, days: number): TimesheetLine[] | null {
  if (!Array.isArray(v)) return null;
  const out: TimesheetLine[] = [];
  for (const x of v.slice(0, SHEET_RATES.length) as { key?: unknown; hours?: unknown }[]) {
    const key = SHEET_RATES.find((t) => t.k === x?.key)?.k as LineKey | undefined;
    if (!key || !Array.isArray(x.hours)) return null;
    const hours = Array.from({ length: days }, (_, i) => readHours((x.hours as unknown[])[i]) ?? 0);
    if (hours.some((n) => Number.isNaN(n))) return null;
    const at = out.find((l) => l.key === key);
    if (at) at.hours = at.hours.map((h, i) => r2(h + hours[i]));
    else out.push({ key, hours });
  }
  return out;
}
