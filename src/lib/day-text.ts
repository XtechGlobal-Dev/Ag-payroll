/**
 * Dates as people type them, for the date picker (`src/components/ui/DatePicker.tsx`). A day is kept as
 * `yyyy-mm-dd` and shown day first, `dd/mm/yyyy`. Pure, so it is tested (`tests/day-text.test.ts`).
 */

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * `yyyy-mm-dd` for a year, a month (0 is January) and a day; a month or day out of range rolls over, so
 * `dayOf(2026, 12, 1)` is 1 January 2027 and `dayOf(2026, 2, 0)` is the last day of February. Years from 1000 on.
 */
export function dayOf(y: number, m: number, d: number): string {
  const t = new Date(Date.UTC(y, m, d));
  return `${String(t.getUTCFullYear()).padStart(4, "0")}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** A real day written `yyyy-mm-dd`, from the year 1000 on. */
export function isDayText(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return !!m && +m[1] >= 1000 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && dayOf(+m[1], +m[2] - 1, +m[3]) === s;
}

/** How a day is shown in the field: `13/07/1994`. Anything that isn't a day shows as nothing. */
export function showDay(day: string): string {
  return isDayText(day) ? `${day.slice(8)}/${day.slice(5, 7)}/${day.slice(0, 4)}` : "";
}

/**
 * Read what was typed. `""` for nothing, `yyyy-mm-dd` for a real day, and null for text that isn't a day (yet).
 * Day first: `13/07/1994`, `13-7-1994`, `13.07.1994`, `13 07 1994`, `13071994`, `13 Jul 1994`, `13 July 1994`;
 * and `1994-07-13`. The year needs all four digits, so `13/07/94` is not guessed at.
 */
export function readDay(typed: string): string | null {
  const t = typed.trim().toLowerCase();
  if (!t) return "";
  let y: number, m: number, d: number;
  let hit: RegExpExecArray | null;
  if ((hit = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) [y, m, d] = [+hit[1], +hit[2], +hit[3]];
  else if ((hit = /^(\d{1,2})\s*[/\-. ]\s*(\d{1,2})\s*[/\-. ]\s*(\d{4})$/.exec(t))) [d, m, y] = [+hit[1], +hit[2], +hit[3]];
  else if ((hit = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) [d, m, y] = [+hit[1], +hit[2], +hit[3]];
  else if ((hit = /^(\d{1,2})[\s\-/.]*([a-z]{3,9})[\s\-/.,]*(\d{4})$/.exec(t))) {
    const name = hit[2];
    const at = MONTH_NAMES.findIndex((n) => n.toLowerCase().startsWith(name));
    if (at < 0) return null;
    [d, m, y] = [+hit[1], at + 1, +hit[3]];
  } else return null;
  if (y < 1000 || m < 1 || m > 12 || d < 1) return null;
  const day = dayOf(y, m - 1, d);
  // 31/02 would roll into March: that is not what was typed
  return +day.slice(8) === d ? day : null;
}

/** Move a day by a number of days. */
export function addDays(day: string, n: number): string {
  return dayOf(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8) + n);
}

/** Move a day by a number of months, staying in the month when it is shorter (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(day: string, n: number): string {
  const y = +day.slice(0, 4);
  const m = +day.slice(5, 7) - 1 + n;
  const last = +dayOf(y, m + 1, 0).slice(8);
  return dayOf(y, m, Math.min(+day.slice(8), last));
}

/** Keep a day inside the allowed range (either end may be missing). */
export function clampDay(day: string, min?: string, max?: string): string {
  if (min && day < min) return min;
  if (max && day > max) return max;
  return day;
}

/** The six weeks a month's calendar shows, Sunday first: 42 days, with the days before and after the month. */
export function monthGrid(y: number, m: number): { day: string; n: number; here: boolean }[] {
  const lead = weekdayOf(dayOf(y, m, 1));
  return Array.from({ length: 42 }, (_, i) => {
    const day = dayOf(y, m, 1 - lead + i);
    return { day, n: +day.slice(8), here: +day.slice(5, 7) - 1 === ((m % 12) + 12) % 12 };
  });
}

/** 0 for Sunday … 6 for Saturday. */
export function weekdayOf(day: string): number {
  return new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8))).getUTCDay();
}
