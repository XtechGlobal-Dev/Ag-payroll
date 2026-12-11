/**
 * All pay runs, drafts put aside, and Single Touch Payroll (2026-12-11).
 * The sample business is paid fortnightly from Mon 16 Nov 2026; a weekly frequency is added beside it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applySetting, applyStp, applyTab, calendarOf, defaultState, discardParked, emptyHours, inParked, keepServerOwned, openCalendarId, openParked, removeEmployeeFromState, payRunOf, payRunsOf, slipCount, stpPageOf, syncPayslips, taxYearOf,
  type AppState, type Employee,
} from "../server/payroll/index.ts";
import { generateFor } from "../src/state/transitions.ts";

let n = 0;
const newId = () => `x${++n}`;
const who = { today: "2026-12-11", who: "Sam" };
const person = (s: AppState, id: string): Employee => s.emps.find((e) => e.id === id)!;
/** Mia paid fortnightly and Leo weekly, nobody else in pay runs, and a fortnightly draft open. */
function business(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" });
  for (const e of s.emps) {
    e.hrs = { ...emptyHours(), ord: e.id === "E001" ? 76 : 20 };
    e.inc = e.id === "E001" || e.id === "E002";
  }
  assert.equal(applySetting(s, "calendar", { freq: "weekly", start: "2026-12-07", pay: "2026-12-14" }, newId).ok, true);
  person(s, "E002").cal = s.calendars!.find((c) => c.freq === "weekly")!.id;
  generateFor(s, calendarOf(s, person(s, "E001")).id);
  return s;
}
const confirm = (s: AppState) => {
  Object.assign(s.run!, { status: "gross", confirmed: Object.fromEntries(s.run!.ids.map((id) => [id, true])) });
  syncPayslips(s);
};
const weekly = (s: AppState) => s.calendars!.find((c) => c.freq === "weekly")!.id;

describe("drafts put aside", () => {
  it("generating on another frequency puts the open draft aside, and Continue swaps them", () => {
    const s = business();
    const fortnightly = openCalendarId(s);
    generateFor(s, weekly(s));
    assert.deepEqual(s.run!.ids, ["E002"]);
    assert.deepEqual(s.parked?.[fortnightly]?.ids, ["E001"]);
    assert.equal(inParked(s, "E001"), true);
    assert.deepEqual(payRunsOf(s).map((r) => [r.status, r.open, !!r.parked]).sort(), [["draft", false, true], ["draft", true, false]]);
    assert.equal(openParked(s, fortnightly).ok, true);
    assert.deepEqual(s.run!.ids, ["E001"]);
    assert.equal(openCalendarId(s), fortnightly);
    assert.deepEqual(Object.keys(s.parked ?? {}), [weekly(s)]);
  });
  it("a draft put aside lists the pay it will have: the hours of a person are still on it", () => {
    const s = business();
    const before = payRunsOf(s)[0].wages;
    assert.ok(before > 0);
    generateFor(s, weekly(s));
    assert.equal(payRunsOf(s).find((r) => r.parked)!.wages, before);
  });
  it("someone in a draft put aside, or with a payslip, can't be deleted", () => {
    const s = business();
    generateFor(s, weekly(s));
    assert.equal(removeEmployeeFromState(s, "E001").ok, false);
    const t = business();
    confirm(t);
    generateFor(t, weekly(t));
    assert.equal(removeEmployeeFromState(t, "E001").ok, false);
  });
  it("Discard draft removes only that one, and a draft that is gone can't be opened", () => {
    const s = business();
    const fortnightly = openCalendarId(s);
    generateFor(s, weekly(s));
    assert.equal(discardParked(s, fortnightly).ok, true);
    assert.equal(s.parked, undefined);
    assert.equal(openParked(s, fortnightly).ok, false);
    assert.deepEqual(s.run!.ids, ["E002"]);
  });
});

describe("All pay runs", () => {
  it("a confirmed run stays listed after the next one is generated, and opens with its payslips", () => {
    const s = business();
    confirm(s);
    const id = s.run!.id!;
    generateFor(s, weekly(s));
    const rows = payRunsOf(s);
    assert.deepEqual(rows.map((r) => [r.status, r.freq]), [["draft", "Weekly"], ["confirmed", "Fortnightly"]]);
    const file = payRunOf(s, id)!;
    assert.deepEqual(file.pays.map((p) => p.id), ["E001"]);
    assert.equal(file.row.wages, file.pays[0].slip.gross);
    assert.equal(payRunOf(s, "nope"), null);
    assert.equal(slipCount(s, "E001"), 1);
  });
});

describe("Single Touch Payroll", () => {
  it("a tax year runs from 1 July to 30 June", () => {
    assert.deepEqual([taxYearOf("2026-06-30"), taxYearOf("2026-07-01")], ["2026", "2027"]);
  });
  it("only a confirmed run is marked as reported, and it can be taken back", () => {
    const s = business();
    assert.equal(applyStp(s, "file", { runs: [s.run!.id] }, who).ok, false);
    confirm(s);
    const id = s.run!.id!;
    assert.equal(applyStp(s, "file", { runs: [id], ref: "  R 1 " }, who).ok, true);
    assert.deepEqual(payRunsOf(s)[0].filed, { on: "2026-12-11", by: "Sam", ref: "R 1" });
    assert.equal(applyStp(s, "unfile", { run: id }, who).ok, true);
    assert.equal(payRunsOf(s)[0].filed, null);
  });
  it("finalising needs a reported run and the declaration, and a later change shows", () => {
    const s = business();
    confirm(s);
    const fin = (declared: boolean) => applyStp(s, "finalise", { year: "2027", ids: ["E001"], declared }, who);
    assert.match((fin(true) as { error: string }).error, /reported/);
    applyStp(s, "file", { runs: [s.run!.id] }, who);
    assert.match((fin(false) as { error: string }).error, /declaration/);
    assert.equal(fin(true).ok, true);
    const row = () => stpPageOf(s, who.today).rows.find((r) => r.id === "E001")!;
    assert.deepEqual([row().final, row().changed], [{ on: "2026-12-11", by: "Sam" }, false]);
    assert.equal(applyStp(s, "amounts", { year: "2027", id: "E001", rfba: "1,200.50", resc: "" }, who).ok, true);
    assert.deepEqual([row().rfba, row().changed], [1200.5, true]);
    assert.equal(applyStp(s, "undo", { year: "2027", ids: ["E001"] }, who).ok, true);
    assert.equal(row().final, null);
  });
  it("wrong amounts and a year with no pays are refused", () => {
    const s = business();
    confirm(s);
    assert.ok((applyStp(s, "amounts", { year: "2027", id: "E001", rfba: "12.345" }, who) as { fieldErrors?: unknown }).fieldErrors);
    assert.equal(applyStp(s, "undo", { year: "2020", ids: ["E001"] }, who).ok, false);
  });
  it("a pay run tab can't change what was reported", () => {
    const s = business();
    confirm(s);
    applyStp(s, "file", { runs: [s.run!.id] }, who);
    const tab = structuredClone(s);
    delete tab.stp;
    assert.deepEqual(keepServerOwned(tab, s).stp, s.stp);
  });
});
