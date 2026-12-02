/**
 * Leave keeps the week balanced (Payroll addition, not in the artifact; user request 2026-12-01).
 *
 * A leave day replaces a work day, it does not sit on top of a full week. So when leave hours change for a
 * non-casual employee, weekday ordinary hours move by the part that would push the period over (or leave it
 * short of) its expected ordinary hours. Hours the person already took off themselves are never taken again.
 * Pure: uses the engine's own totals, so it always agrees with the ordinary hours check.
 */
import { HOUR_TYPE_BY_KEY } from "./award";
import { compute } from "./engine";
import { r2 } from "./format";
import type { Employee, LineKey, Settings } from "./types";

export interface LeaveAdjustment {
  /** Weekday ordinary hours before and after. */
  from: number;
  to: number;
  /** Expected ordinary hours for the period (38 a week for full-time, the agreed hours for part-time). */
  expected: number;
}

/** What weekday ordinary hours should become when leave line `key` is set to `hours`, or null for no change. */
export function leaveAdjustment(e: Employee, settings: Settings, key: LineKey, hours: number): LeaveAdjustment | null {
  if (HOUR_TYPE_BY_KEY[key]?.sec !== "leave") return null;
  const before = compute(e, settings);
  if (before.cas || before.expected === null || before.expected <= 0) return null;

  const old = Math.max(0, +e.hrs[key] || 0);
  const next = Math.max(0, hours || 0);
  const delta = r2(next - old);
  if (delta === 0) return null;

  const after = compute({ ...e, hrs: { ...e.hrs, [key]: next } }, settings);
  const expected = after.expected ?? before.expected;
  const ord = Math.max(0, +e.hrs.ord || 0);
  let to = ord;

  if (delta > 0) {
    // More leave: take off only what now goes over the expected hours, and never below 0.
    const over = r2(after.counted - expected);
    if (over > 0) to = r2(ord - Math.min(over, delta, ord));
  } else {
    // Less leave: give back only what now falls short, and never more than the leave removed.
    const short = r2(expected - after.counted);
    if (short > 0) to = r2(ord + Math.min(short, -delta));
  }
  return to === ord ? null : { from: ord, to, expected };
}
