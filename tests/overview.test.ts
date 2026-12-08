/**
 * The business Overview page's dates and totals (server/payroll/overview.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { daysBetween, defaultState, overviewOf, payEvents, shiftPeriods, summariseRun, todayIso, type Settings } from "../server/payroll/index.ts";

const fortnightly: Settings = { ...defaultState().settings, freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" };

describe("dates", () => {
  it("counts days across months", () => {
    assert.equal(daysBetween("2026-12-02", "2026-12-08"), 6);
    assert.equal(daysBetween("2026-12-08", "2026-12-02"), -6);
    assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
  });

  it("moves a monthly date to the month's last day when it is shorter", () => {
    assert.equal(shiftPeriods("2026-01-31", "monthly", 1), "2026-02-28");
    assert.equal(shiftPeriods("2026-01-31", "monthly", -2), "2025-11-30");
    assert.equal(shiftPeriods("2026-11-16", "fortnightly", 1), "2026-11-30");
    assert.equal(shiftPeriods("2026-11-16", "weekly", -1), "2026-11-09");
  });

  it("writes today from the local date parts", () => {
    assert.equal(todayIso(new Date(2026, 11, 8, 23, 59)), "2026-12-08");
  });
});

describe("payEvents", () => {
  it("repeats the period start and the pay day each fortnight", () => {
    const ev = payEvents(fortnightly, "2026-12-01", "2026-12-31");
    assert.deepEqual(ev, [
      { kind: "pay", date: "2026-12-02" },
      { kind: "start", date: "2026-12-14" },
      { kind: "pay", date: "2026-12-16" },
      { kind: "start", date: "2026-12-28" },
      { kind: "pay", date: "2026-12-30" },
    ]);
  });

  it("finds monthly periods years away", () => {
    const monthly: Settings = { ...fortnightly, freq: "monthly", start: "2026-01-31", pay: "2026-02-05" };
    assert.deepEqual(payEvents(monthly, "2031-02-01", "2031-02-28"), [
      { kind: "pay", date: "2031-02-05" },
      { kind: "start", date: "2031-02-28" },
    ]);
    assert.deepEqual(payEvents(monthly, "2021-04-01", "2021-04-30").map((e) => e.date), ["2021-04-05", "2021-04-30"]);
  });

  it("returns nothing for a date that can't be read", () => {
    assert.deepEqual(payEvents({ ...fortnightly, start: "" }, "2026-12-01", "2026-12-31"), []);
  });
});

describe("overviewOf", () => {
  const state = defaultState();
  state.settings = fortnightly;

  it("is late once the pay date passes without a confirmed run", () => {
    const o = overviewOf(state.settings, summariseRun(state), "2026-12-08");
    assert.equal(o.stage, "none");
    assert.equal(o.daysLate, 6);
    assert.equal(o.periodEnd, "2026-11-29");
    assert.equal(o.lastMonth.label, "November 2026");
    assert.equal(o.lastMonth.amount, 0);
    assert.equal(o.yearToDate.from, "2026-07-01");
  });

  it("counts a confirmed run in this month's year to date, and in last month's total a month later", () => {
    const s = structuredClone(state);
    s.run = { ids: s.emps.map((e) => e.id), confirmed: {}, status: "gross" };
    const run = summariseRun(s);
    assert.ok(run.totals.gross > 0);
    const now = overviewOf(s.settings, run, "2026-12-08");
    assert.equal(now.daysLate, 0);
    assert.equal(now.lastMonth.amount, 0);
    assert.equal(now.yearToDate.amount, run.totals.gross);
    const later = overviewOf(s.settings, run, "2027-01-05");
    assert.equal(later.lastMonth.label, "December 2026");
    assert.equal(later.lastMonth.amount, run.totals.gross);
  });

  it("starts the financial year on 1 July", () => {
    assert.equal(overviewOf(state.settings, summariseRun(state), "2027-06-30").yearToDate.from, "2026-07-01");
    assert.equal(overviewOf(state.settings, summariseRun(state), "2027-07-01").yearToDate.from, "2027-07-01");
  });
});
