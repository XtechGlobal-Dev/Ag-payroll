/** What a pay item of the firm's own is in the report to the ATO (2026-12-11, from Xero's earnings categories). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applySetting, categoryWords, defaultState, earnCategoryOf, openingPart, partOfItem, readCategory, STP_PARTS, stpParts, type AppState, type Computation, type Employee, type PayItem } from "../server/payroll/index.ts";

const item = (over: Partial<PayItem>): PayItem => ({ id: "i1", kind: "earn", name: "Extra", how: "unit", rate: 10, ote: true, tax: true, account: "", ...over });

describe("a pay item's category", () => {
  it("is where the report puts it", () => {
    const parts = (over: Partial<PayItem>) => partOfItem(item(over));
    assert.deepEqual(
      [parts({ as: "ord" }), parts({ as: "ot" }), parts({ as: "bonus" }), parts({ as: "dir" }), parts({ as: "ppl" }), parts({ as: "wc" }), parts({ as: "lumpw" }), parts({ as: "allow", sub: "LD" }), parts({ as: "lumpe", sub: "2025" })],
      ["G", "OT", "BC", "DF", "LP", "LW", "LS:W", "A:LD", "LS:E2025"],
    );
    for (const as of ["ord", "ot", "bonus", "dir", "ppl", "wc", "lumpw"] as const) assert.ok(STP_PARTS.some(([k]) => k === partOfItem(item({ as }))));
    assert.ok(STP_PARTS.some(([k, l]) => k === "LS:E2025" && l === "Lump sum E: back pay for 2024–25"));
  });
  it("one from before categories keeps what its settings meant", () => {
    assert.equal(earnCategoryOf(item({ how: "multiple", ote: false })), "ot");
    assert.equal(earnCategoryOf(item({ tax: false })), "allow");
    assert.equal(partOfItem(item({ tax: false })), "A:OD");
    assert.equal(earnCategoryOf(item({})), "ord");
  });
  it("in words", () => {
    assert.equal(categoryWords(item({ as: "allow", sub: "TD" })), "Allowance, tools");
    assert.equal(categoryWords(item({ as: "lumpe", sub: "2025" })), "Lump sum E, 2024–25");
    assert.equal(categoryWords(item({ as: "bonus" })), "Bonuses and commissions");
  });
});

describe("choosing one", () => {
  const today = "2026-12-11";
  const bad = (d: object) => "errors" in readCategory(d, today);
  it("an allowance needs its kind, and Lump sum E a financial year that is over", () => {
    assert.deepEqual([bad({}), bad({ as: "etp" }), bad({ as: "allow" }), bad({ as: "allow", sub: "XX" }), bad({ as: "lumpe" }), bad({ as: "lumpe", sub: "2027" })], Array(6).fill(true));
    assert.deepEqual(readCategory({ as: "lumpe", sub: "2026" }, today), { as: "lumpe", sub: "2026" });
    assert.deepEqual(readCategory({ as: "bonus", sub: "LD" }, today), { as: "bonus" });
  });
  it("a new earnings item needs one; a deduction doesn't", () => {
    const s = defaultState();
    let n = 0;
    const send = (d: object) => applySetting(s, "item", { rate: "50", how: "fixed", ote: true, tax: true, ...d }, () => `n${++n}`).ok;
    assert.equal(send({ kind: "earn", name: "Star bonus" }), false);
    assert.equal(send({ kind: "earn", name: "Star bonus", as: "bonus" }), true);
    assert.equal(send({ kind: "ded", name: "Car park" }), true);
    assert.equal(s.settings.items![0].as, "bonus");
    assert.equal("as" in s.settings.items![1], false);
  });
});

describe("the report", () => {
  it("a bonus of the firm's own is under bonuses, not gross pay: $300 of $2,300", () => {
    const s: AppState = defaultState();
    s.settings.items = [item({ as: "bonus", name: "Star bonus", how: "fixed", rate: 300 })];
    const e: Employee = { ...s.emps[0], rec: {}, once: [{ id: "a", kind: "earn", type: "Star bonus", calc: "award", value: 0, units: 1, desc: "", item: "i1" }] };
    const c = { all: [{ k: "ord", kind: "work", amt: 2000 }, { k: "tpl-a", kind: "item", amt: 300 }] } as unknown as Computation;
    assert.deepEqual(stpParts(e, c, [], s.settings), { G: 2000, BC: 300 });
  });
  it("so is one in the opening balances", () => {
    assert.equal(openingPart({ kind: "earn", type: "Star bonus" }, [item({ as: "bonus", name: "Star bonus" })]), "BC");
    assert.equal(openingPart({ kind: "earn", type: "Star bonus" }), "G");
  });
});
