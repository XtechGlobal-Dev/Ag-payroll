/** The Superannuation page: what each confirmed pay run owes the funds, and by when (2026-12-11). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applySuper, defaultState, emptyHours, stateForBrowser, superDueOn, superOn, superRunsOf, superStage, syncPayslips, type AppState } from "../server/payroll/index.ts";

const ctx = { today: "2026-12-11", who: "Sam" };
/** Mia's 76 hours at $32 an hour, confirmed and paid on Wed 2 Dec 2026. */
function business(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" });
  for (const e of s.emps) e.hrs = { ...emptyHours(), ord: e.id === "E001" ? 76 : 0 };
  s.run = { id: "r1", ids: ["E001"], status: "gross", confirmed: { E001: true } };
  syncPayslips(s);
  return s;
}

describe("Superannuation", () => {
  it("is due 7 business days after pay day, and quarterly before Payday Super", () => {
    assert.equal(superDueOn("2026-12-02"), "2026-12-11");
    assert.equal(superDueOn("2026-05-13"), "2026-07-28");
  });
  it("counts the guarantee and whatever else goes to the fund", () => {
    const add = { l: "", kind: "pre" as const, amt: 50, expr: "" };
    assert.equal(superOn({ sup: 100, adds: [{ ...add, fund: true }, add] }), 150);
    assert.equal(superOn({ sup: 100 }), 100);
  });
  it("has a row for each confirmed run, with who it is for", () => {
    const s = business();
    const [row, ...rest] = superRunsOf(s);
    assert.equal(rest.length, 0);
    assert.deepEqual([row.id, row.pay, row.due, row.lines.map((l) => l.id)], ["r1", "2026-12-02", "2026-12-11", ["E001"]]);
    assert.equal(row.amount, row.lines[0].amount);
    assert.ok(row.amount > 0);
    s.run!.status = "draft";
    syncPayslips(s);
    assert.deepEqual(superRunsOf(s), []);
  });
  it("is overdue the day after it was due, and marking it as paid settles it", () => {
    const s = business();
    assert.equal(superStage(superRunsOf(s)[0], "2026-12-11"), "due");
    assert.equal(superStage(superRunsOf(s)[0], "2026-12-12"), "late");
    assert.equal(applySuper(s, "paid", { runs: ["r1"] }, ctx).ok, true);
    assert.deepEqual(superRunsOf(s)[0].paid, { on: "2026-12-11", by: "Sam" });
    assert.equal(superStage(superRunsOf(s)[0], "2027-01-01"), "paid");
    assert.equal(applySuper(s, "paid", { runs: ["r1"] }, ctx).ok, false);
    assert.equal(applySuper(s, "unpaid", { run: "r1" }, ctx).ok, true);
    assert.equal(superRunsOf(s)[0].paid, null);
    assert.equal(applySuper(s, "paid", { runs: ["gone"] }, ctx).ok, false);
  });
  it("never goes to the pay run screen", () => {
    const s = business();
    applySuper(s, "paid", { runs: ["r1"] }, ctx);
    assert.equal(stateForBrowser(s).stp, undefined);
  });
});
