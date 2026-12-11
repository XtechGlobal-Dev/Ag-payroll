/**
 * Unscheduled pay runs (2026-12-11, from Xero's): an extra pay outside the calendar, such as a bonus or pay that was
 * missed. Pure. It is for one of the calendar's pay periods, past or to come, with its own payment date and only
 * the people chosen. Everyone starts at nothing: what is typed is what is paid (no pay template, leave, public
 * holiday or timesheet), and tax is worked out on it together with any other pay for the same period.
 *
 * The pay run screen shows the dates in `settings` and the hours on each employee, so while one is on it those are
 * the unscheduled run's, and the calendar's own wait in `settings.back` and `run.extra.was` until it leaves.
 */
import { emptyHours } from "./award";
import { tidyTyped } from "./pay-lines";
import { shiftPeriods } from "./overview";
import type { AppState, Employee, PayCalendar, PayRun, TypedPay } from "./types";

/** How far from the calendar's next pay period one can be. Xero's own limits. */
export const EXTRA_BACK = 8;
export const EXTRA_AHEAD = 2;

/** The pay periods one can be for, newest first. `c` is the calendar's next pay. */
export function extraPeriods(c: Pick<PayCalendar, "freq" | "start" | "pay">): { start: string; end: string; pay: string }[] {
  if (!c.start) return [];
  return Array.from({ length: EXTRA_BACK + EXTRA_AHEAD + 1 }, (_, i) => EXTRA_AHEAD - i).map((k) => ({
    start: shiftPeriods(c.start, c.freq, k),
    end: new Date(Date.parse(`${shiftPeriods(c.start, c.freq, k + 1)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10),
    pay: c.pay ? shiftPeriods(c.pay, c.freq, k) : "",
  }));
}

const typedOf = (e: Employee): TypedPay => structuredClone({ hrs: e.hrs, allow: e.allow, bons: e.bons, shown: e.shown, ...(e.once ? { once: e.once } : {}), ...(e.skip ? { skip: e.skip } : {}), ...(e.taxMore ? { taxMore: e.taxMore } : {}) });
/** Puts typed pay on someone, in place of what was there. */
function putTyped(e: Employee, t: TypedPay): void {
  tidyTyped(e);
  Object.assign(e, structuredClone(t));
}
/** Nothing typed. A leading hand's allowance is part of their rate, so it stays. */
const nothing = (e: Employee): TypedPay => ({ hrs: emptyHours(), allow: e.allow?.lh ? { lh: e.allow.lh } : {}, bons: [], shown: [] });

/** Puts an unscheduled run on the pay run screen; whatever was on it has left (`leaveRun`). `own` is the calendar's next pay. */
export function openExtra(s: AppState, run: PayRun, own: { start: string; pay: string }): void {
  const x = run.extra!;
  const was: Record<string, TypedPay> = {};
  for (const e of s.emps) {
    if (!run.ids.includes(e.id)) continue;
    was[e.id] = typedOf(e);
    putTyped(e, x.typed?.[e.id] ?? nothing(e));
  }
  s.settings.back = own;
  s.settings.start = x.start;
  s.settings.pay = x.pay;
  s.run = { ...run, extra: { start: x.start, pay: x.pay, was } };
}

/** Takes it off again: the calendar's dates and everyone's own hours go back. Returns the run with what was typed in it, to be put aside. */
export function closeExtra(s: AppState): PayRun | null {
  const run = s.run;
  if (!run?.extra) return null;
  const typed: Record<string, TypedPay> = {};
  for (const e of s.emps) {
    if (!run.ids.includes(e.id)) continue;
    typed[e.id] = typedOf(e);
  }
  for (const id of Object.keys(run.extra.was ?? {})) leaveExtra(s, id);
  const { start, pay } = s.settings;
  if (s.settings.back) Object.assign(s.settings, s.settings.back);
  delete s.settings.back;
  return { ...run, extra: { start, pay, typed } };
}

/** One person taken out of it: their own hours go back. */
export function leaveExtra(s: AppState, id: string): void {
  const was = s.run?.extra?.was?.[id];
  const e = s.emps.find((x) => x.id === id);
  if (was && e) putTyped(e, was);
  if (was) delete s.run!.extra!.was![id];
}

/** One person put into the one on the screen: they start at nothing, as everyone in it did. */
export function joinExtra(s: AppState, id: string): void {
  const x = s.run?.extra;
  const e = s.emps.find((y) => y.id === id);
  if (!x || !e || x.was?.[id]) return;
  x.was = { ...x.was, [id]: typedOf(e) };
  putTyped(e, nothing(e));
}
