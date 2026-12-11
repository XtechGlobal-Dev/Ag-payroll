/**
 * Public holidays (2026-12-11): the full-day, statewide ones of each state and territory, worked out from their
 * rules, plus what the firm added or took out on Payroll settings (`Settings.holidays`). Pure; dates are
 * yyyy-mm-dd in UTC. Part-day holidays (Christmas Eve) and local ones (show days) are left out: the firm adds
 * the ones it needs.
 */
import { AU_STATES, STATE_NAME } from "./states";
import type { HolidayChange, HolidayGroup } from "./types";

export interface Holiday {
  date: string;
  name: string;
}

const DAY = 86_400_000;
const at = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d);
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);
const weekday = (t: number): number => new Date(t).getUTCDay();
/** The nth Monday (or another day) of a month; `n` -1 is the last. */
function nth(y: number, m: number, n: number, day = 1): number {
  if (n < 0) {
    const last = at(y, m + 1, 0);
    return last - ((weekday(last) - day + 7) % 7) * DAY;
  }
  const first = at(y, m, 1);
  return first + (((day - weekday(first) + 7) % 7) + (n - 1) * 7) * DAY;
}

/** Easter Sunday (Gregorian). */
function easter(y: number): number {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return at(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}

/** Days a state names year by year, which no rule gives. */
const NAMED: Record<string, readonly (readonly [string, string])[]> = {
  VIC: [["2026-09-25", "Friday before the AFL Grand Final"]],
};

/** What a holiday group is called: a state's name, or the firm's own group's. "" when it is gone. */
export const holidayGroupName = (id: string, groups: readonly HolidayGroup[] = []): string => (STATE_NAME as Record<string, string>)[id] ?? groups.find((g) => g.id === id)?.name ?? "";
/** Every holiday group: the states and territories, then the firm's own. */
export const holidayGroups = (groups: readonly HolidayGroup[] = []): (readonly [string, string])[] => [...AU_STATES.map((s) => [s, STATE_NAME[s]] as const), ...groups.map((g) => [g.id, g.name] as const)];

/** A state's public holidays in a calendar year, in order. */
export function holidaysIn(state: string, y: number): Holiday[] {
  const out: Holiday[] = [];
  const add = (t: number, name: string) => out.push({ date: iso(t), name });
  const is = (...states: string[]) => states.includes(state);
  const extra = (t: number, name: string) => add(t, `${name} (additional day)`);
  if (!(AU_STATES as readonly string[]).includes(state)) return [];

  const ny = at(y, 1, 1);
  add(ny, "New Year's Day");
  if (weekday(ny) === 6) extra(ny + 2 * DAY, "New Year's Day");
  else if (weekday(ny) === 0) extra(ny + DAY, "New Year's Day");

  const au = at(y, 1, 26);
  add(au + (weekday(au) === 6 ? 2 : weekday(au) === 0 ? 1 : 0) * DAY, "Australia Day");

  const es = easter(y);
  add(es - 2 * DAY, "Good Friday");
  if (!is("TAS", "WA") || (is("WA") && y >= 2028)) add(es - DAY, "Easter Saturday");
  // Tasmania's from 2027 (Act 18 of 2026)
  if (!is("TAS") || y >= 2027) add(es, "Easter Sunday");
  add(es + DAY, "Easter Monday");

  const anzac = at(y, 4, 25);
  const w = weekday(anzac);
  // on a Sunday, Queensland and the NT have the Monday instead
  if (w === 0 && is("QLD", "NT")) add(anzac + DAY, "Anzac Day");
  else add(anzac, "Anzac Day");
  // a Monday as well: WA and the ACT; NSW for 2026 and 2027 only
  if (w === 6 && (is("WA", "ACT") || (is("NSW") && y <= 2027))) extra(anzac + 2 * DAY, "Anzac Day");
  if (w === 0 && (is("WA", "ACT") || (is("NSW") && y <= 2027))) extra(anzac + DAY, "Anzac Day");

  if (is("ACT")) add(nth(y, 3, 2), "Canberra Day");
  if (is("SA")) add(nth(y, 3, 2), "Adelaide Cup Day");
  if (is("VIC")) add(nth(y, 3, 2), "Labour Day");
  if (is("TAS")) add(nth(y, 3, 2), "Eight Hours Day");
  if (is("WA")) add(nth(y, 3, 1), "Labour Day");
  if (is("NT")) add(nth(y, 5, 1), "May Day");
  if (is("QLD")) add(nth(y, 5, 1), "Labour Day");
  if (is("ACT")) {
    // the Monday on or after 27 May
    const d = at(y, 5, 27);
    add(d + ((1 - weekday(d) + 7) % 7) * DAY, "Reconciliation Day");
  }
  if (is("WA")) add(nth(y, 6, 1), "Western Australia Day");
  if (is("ACT", "NSW", "NT", "SA", "TAS", "VIC")) add(nth(y, 6, 2), "King's Birthday");
  if (is("NT")) add(nth(y, 8, 1), "Picnic Day");
  if (is("WA")) add(nth(y, 9, -1), "King's Birthday");
  if (is("QLD")) add(nth(y, 10, 1), "King's Birthday");
  if (is("ACT", "NSW", "SA")) add(nth(y, 10, 1), "Labour Day");
  if (is("VIC")) add(nth(y, 11, 1, 2), "Melbourne Cup Day");

  const boxing = is("SA") ? "Proclamation Day" : "Boxing Day";
  const xmas = at(y, 12, 25);
  add(xmas, "Christmas Day");
  const x = weekday(xmas);
  // Tasmania moves a weekend Boxing Day; everywhere else keeps it and adds a day
  if (is("TAS") && (x === 5 || x === 6)) add(xmas + 3 * DAY, boxing);
  else {
    add(xmas + DAY, boxing);
    if (x === 5 || x === 6) extra(xmas + 3 * DAY, boxing);
  }
  if (x === 6 || x === 0) extra(xmas + 2 * DAY, "Christmas Day");

  for (const [date, name] of NAMED[state] ?? []) if (date.startsWith(`${y}-`)) out.push({ date, name });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Days that are no business day for Payday Super: a public holiday for the whole of any one state or territory,
 * for every employer (Superannuation Guarantee (Administration) Act 1992 s 6). Two holidays that parts of their
 * state swap for another day (Melbourne Cup Day, WA's King's Birthday) are left in as business days: it isn't
 * settled, and that gives the earlier, safer due date.
 */
export function superHoliday(iso: string): boolean {
  return AU_STATES.some((s) => holidaysIn(s, +iso.slice(0, 4)).some((h) => h.date === iso && h.name !== "Melbourne Cup Day" && !(s === "WA" && h.name === "King's Birthday")));
}

/** The state's public holidays from one day to another, both included, with the firm's own changes. */
export function holidaysBetween(changes: readonly HolidayChange[] | undefined, state: string, from: string, to: string): Holiday[] {
  if (!state || to < from) return [];
  const off = new Set((changes ?? []).filter((c) => c.state === state && !c.on).map((c) => c.date));
  const all: Holiday[] = [];
  for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) all.push(...holidaysIn(state, y));
  for (const c of changes ?? []) if (c.state === state && c.on) all.push({ date: c.date, name: c.name });
  const seen = new Set<string>();
  return all
    .filter((h) => h.date >= from && h.date <= to && !off.has(h.date) && !seen.has(h.date) && seen.add(h.date))
    .sort((a, b) => a.date.localeCompare(b.date));
}
