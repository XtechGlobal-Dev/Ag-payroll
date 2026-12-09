/**
 * Dates as typed into the date picker (src/lib/day-text.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays, addMonths, clampDay, dayOf, isDayText, monthGrid, readDay, showDay, weekdayOf } from "../src/lib/day-text.ts";

describe("readDay", () => {
  it("reads a day typed day first, with any of the usual separators", () => {
    for (const typed of ["13/07/1994", "13-07-1994", "13.07.1994", "13 07 1994", "13/7/1994", " 13 / 07 / 1994 ", "13071994", "13 Jul 1994", "13 July 1994", "13-jul-1994", "1994-07-13"]) {
      assert.equal(readDay(typed), "1994-07-13", typed);
    }
    assert.equal(readDay("1/2/2026"), "2026-02-01");
  });

  it("gives an empty answer for nothing and null for text that isn't a day", () => {
    assert.equal(readDay(""), "");
    assert.equal(readDay("   "), "");
    for (const typed of ["13/07", "13/07/94", "31/02/2026", "29/02/2025", "0/07/1994", "13/13/1994", "13 Foo 1994", "tomorrow", "13/07/0999"]) {
      assert.equal(readDay(typed), null, typed);
    }
    assert.equal(readDay("29/02/2024"), "2024-02-29");
  });
});

describe("showDay and isDayText", () => {
  it("shows a day day first and nothing for anything else", () => {
    assert.equal(showDay("1994-07-13"), "13/07/1994");
    assert.equal(showDay(""), "");
    assert.equal(showDay("2025-02-29"), "");
    assert.ok(isDayText("2024-02-29"));
    assert.ok(!isDayText("2024-2-29"));
    assert.ok(!isDayText("13/07/1994"));
  });
});

describe("moving about the calendar", () => {
  it("rolls months and days over", () => {
    assert.equal(dayOf(2026, 12, 1), "2027-01-01");
    assert.equal(dayOf(2026, -1, 31), "2025-12-31");
    assert.equal(dayOf(2025, 2, 0), "2025-02-28");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  });

  it("keeps to the month's last day when the next month is shorter", () => {
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
    assert.equal(addMonths("2026-03-31", -1), "2026-02-28");
    assert.equal(addMonths("2026-12-09", 1), "2027-01-09");
    assert.equal(addMonths("2024-02-29", -12), "2023-02-28");
  });

  it("clamps to the allowed range", () => {
    assert.equal(clampDay("2026-12-20", undefined, "2026-12-09"), "2026-12-09");
    assert.equal(clampDay("2026-12-01", "2026-12-09"), "2026-12-09");
    assert.equal(clampDay("2026-12-09", "2026-12-01", "2026-12-31"), "2026-12-09");
  });

  it("draws six weeks from Sunday, with the days around the month", () => {
    // December 2026 starts on a Tuesday
    assert.equal(weekdayOf("2026-12-01"), 2);
    const g = monthGrid(2026, 11);
    assert.equal(g.length, 42);
    assert.deepEqual([g[0].day, g[0].here], ["2026-11-29", false]);
    assert.deepEqual([g[2].day, g[2].n, g[2].here], ["2026-12-01", 1, true]);
    assert.deepEqual([g[41].day, g[41].here], ["2027-01-09", false]);
    assert.equal(g.filter((c) => c.here).length, 31);
  });
});
