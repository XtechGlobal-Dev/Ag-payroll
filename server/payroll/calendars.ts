/**
 * Pay calendars (2026-12-11, Xero's pay frequencies): a business can pay some people weekly and others monthly.
 * Pure. Until a second one is added there is one calendar, the dates in `settings`; from then on `settings` holds
 * the open calendar's dates (the one the pay run screen is on) and `calendars` holds them all. There is one saved
 * pay run at a time, so it is the open calendar's.
 */
import { cap } from "./format";
import { shiftPeriods } from "./overview";
import type { AppState, Employee, PayCalendar, Settings } from "./types";

export const FIRST_CALENDAR = "main";

/** Every calendar, the open one with the dates on screen. */
export function calendarsOf(s: Pick<AppState, "settings" | "calendars">): PayCalendar[] {
  // an unscheduled pay run's dates on screen aren't the calendar's
  const { freq } = s.settings;
  const { start, pay } = s.settings.back ?? s.settings;
  if (!s.calendars?.length) return [{ id: FIRST_CALENDAR, name: cap(freq), freq, start, pay }];
  const open = s.calendars.some((c) => c.id === s.settings.cal) ? s.settings.cal : s.calendars[0].id;
  return s.calendars.map((c) => (c.id === open ? { ...c, freq, start, pay } : c));
}

export const openCalendarId = (s: Pick<AppState, "settings" | "calendars">): string =>
  s.calendars?.length ? (s.calendars.find((c) => c.id === s.settings.cal) ?? s.calendars[0]).id : FIRST_CALENDAR;

/** The calendar an employee is paid on: theirs, or the first when it is gone or was never chosen. */
export function calendarOf(s: Pick<AppState, "settings" | "calendars">, e: Pick<Employee, "cal">): PayCalendar {
  const all = calendarsOf(s);
  return all.find((c) => c.id === e.cal) ?? all[0];
}

/** They are paid on the open calendar, so they go in the pay run on screen. */
export const onOpenCalendar = (s: Pick<AppState, "settings" | "calendars">, e: Pick<Employee, "cal">): boolean => calendarOf(s, e).id === openCalendarId(s);

/** The business's settings with an employee's own pay period. */
export function settingsFor(s: Pick<AppState, "settings" | "calendars">, e: Pick<Employee, "cal">): Settings {
  const c = calendarOf(s, e);
  if (c.id === openCalendarId(s) && !s.settings.back) return s.settings;
  const { back: _unscheduled, ...rest } = s.settings;
  return { ...rest, freq: c.freq, start: c.start, pay: c.pay, ...(s.calendars?.length ? { cal: c.id } : {}) };
}

/** The pay period after a calendar's, and its pay day. */
export const nextPeriod = (c: Pick<Settings, "freq" | "start" | "pay">): { start: string; pay: string } => ({ start: shiftPeriods(c.start, c.freq, 1), pay: shiftPeriods(c.pay, c.freq, 1) });

/** The open calendar's next pay: the dates on screen, or the period after them once that run is confirmed. */
export const nextDates = (s: Pick<AppState, "settings" | "run">): { start: string; pay: string } =>
  s.settings.back ?? (s.run?.status === "gross" ? nextPeriod(s.settings) : { start: s.settings.start, pay: s.settings.pay });

/** Puts the dates on screen back on the open calendar. Every save runs it. */
export function keepCalendar(s: AppState): void {
  if (!s.calendars?.length) {
    delete s.calendars;
    delete s.settings.cal;
    return;
  }
  s.calendars = calendarsOf(s);
  s.settings.cal = openCalendarId(s);
}

/** Opens another calendar: its dates become the ones on screen. */
export function openCalendar(s: AppState, id: string): void {
  const next = calendarsOf(s).find((c) => c.id === id);
  if (!next || id === openCalendarId(s)) return;
  keepCalendar(s);
  Object.assign(s.settings, { cal: id, freq: next.freq, start: next.start, pay: next.pay });
}
