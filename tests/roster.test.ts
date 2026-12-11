/**
 * Dashboard "Active employees" panel and "Add employee" form (server/payroll/roster.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addEmployeeToState,
  applyPayRates,
  changedPayRate,
  checkNewEmployee,
  checkPayRates,
  compute,
  defaultState,
  EARNINGS_CATEGORY,
  earningsNameOf,
  emptyState,
  payCycleOf,
  payRateChange,
  payRatesCsv,
  payRateText,
  readPayRate,
  rosterOf,
  setEmployeeActive,
  setEmployeesActive,
  splitName,
  summariseRun,
  updateEmployeeInState,
  type NewEmployeeInput,
} from "../server/payroll/index.ts";
import { addEmployee, discardRun, generateRun } from "../src/state/transitions.ts";

const form = (over: Record<string, string> = {}) => ({ name: "Sam Lee", title: "", type: "ft", cls: "", basis: "hourly", salary: "", hourly: "30", hpw: "", tfn: "", fund: "", member: "", ...over });

function valid(over: Record<string, string> = {}): NewEmployeeInput {
  const r = checkNewEmployee(form(over));
  assert.ok(r.ok, JSON.stringify(!r.ok && r.fieldErrors));
  return r.input;
}

describe("checkNewEmployee", () => {
  it("fills the defaults: Level 1, 38 hours for full-time", () => {
    const i = valid();
    assert.equal(i.cls, "Retail Employee Level 1");
    assert.equal(i.hpw, 38);
    assert.equal(i.hourly, 30);
    assert.equal(i.salary, 0);
  });

  it("needs a name and a pay amount for the chosen basis", () => {
    const r = checkNewEmployee(form({ name: " ", hourly: "" }));
    assert.equal(r.ok, false);
    assert.ok(!r.ok && r.fieldErrors.name && r.fieldErrors.hourly);
    const s = checkNewEmployee(form({ basis: "salary", salary: "abc" }));
    assert.ok(!s.ok && s.fieldErrors.salary);
    assert.equal(valid({ basis: "salary", salary: "$63,232" }).salary, 63232);
  });

  it("casuals are hourly with no set weekly hours", () => {
    const i = valid({ type: "cas", basis: "salary", salary: "50000", hpw: "20" });
    assert.equal(i.basis, "hourly");
    assert.equal(i.hpw, 0);
    assert.equal(i.salary, 0);
  });

  it("part-timers need agreed hours under 38; full-time is at most 38", () => {
    assert.ok(!checkNewEmployee(form({ type: "pt" })).ok);
    assert.ok(!checkNewEmployee(form({ type: "pt", hpw: "38" })).ok);
    assert.equal(valid({ type: "pt", hpw: "20" }).hpw, 20);
    assert.ok(!checkNewEmployee(form({ hpw: "40" })).ok);
  });

  it("a TFN is optional but must pass the check digit when given", () => {
    assert.equal(valid({ tfn: "123 456 782" }).tfn, "123456782");
    const r = checkNewEmployee(form({ tfn: "123456789" }));
    assert.ok(!r.ok && r.fieldErrors.tfn);
  });

  it("an email is optional but must look like one", () => {
    assert.equal(valid().email, "");
    assert.equal(valid({ email: " JL@madeup.email.com " }).email, "JL@madeup.email.com");
    const r = checkNewEmployee(form({ email: "not an email" }));
    assert.ok(!r.ok && r.fieldErrors.email);
  });

  it("rejects an unknown employment type", () => {
    const r = checkNewEmployee(form({ type: "contractor" }));
    assert.ok(!r.ok && r.fieldErrors.type);
  });
});

describe("addEmployeeToState", () => {
  it("adds an active employee with the next free ID; no run means nothing else changes", () => {
    const s = defaultState();
    const e = addEmployeeToState(s, valid());
    assert.equal(e.id, "E005");
    assert.equal(e.inc, true);
    assert.equal(s.run, null);
    assert.equal(s.sel, "E001");
    const roster = rosterOf(s);
    assert.equal(roster.active.length, 5);
    assert.equal(roster.active.at(-1)!.base, compute(e, s.settings).base);
  });

  it("joins an open pay run", () => {
    const s = defaultState();
    s.run = { ids: ["E001", "E002"], confirmed: { E001: true, E002: true }, status: "draft" };
    const e = addEmployeeToState(s, valid({ type: "cas", hourly: "28" }));
    assert.deepEqual(s.run.ids, ["E001", "E002", e.id]);
    assert.equal(e.loadOn, false);
    const roster = rosterOf(s);
    assert.equal(roster.active.find((x) => x.id === e.id)!.inRun, true);
    assert.equal(roster.active.find((x) => x.id === "E003")!.inRun, false);
  });

  it("counts employees left out of new pay runs as inactive", () => {
    const s = defaultState();
    s.emps[1].inc = false;
    const roster = rosterOf(s);
    assert.equal(roster.active.length, 3);
    assert.equal(roster.inactive, 1);
  });
});

describe("setEmployeeActive", () => {
  it("switches an employee off and on; the open run keeps them", () => {
    const s = defaultState();
    s.run = { ids: ["E001", "E002"], confirmed: {}, status: "draft" };
    assert.equal(setEmployeeActive(s, "E002", false)?.inc, false);
    let roster = rosterOf(s);
    assert.equal(roster.all.length, 4);
    assert.equal(roster.active.length, 3);
    assert.equal(roster.all.find((x) => x.id === "E002")!.active, false);
    assert.deepEqual(s.run.ids, ["E001", "E002"]);
    setEmployeeActive(s, "E002", true);
    roster = rosterOf(s);
    assert.equal(roster.inactive, 0);
  });

  it("returns null for an id that is not on file", () => {
    assert.equal(setEmployeeActive(defaultState(), "E999", false), null);
  });
});

describe("emptyState (a new company)", () => {
  it("starts with no employees and the same pay settings", () => {
    const s = emptyState();
    assert.deepEqual(s.emps, []);
    assert.equal(s.run, null);
    assert.deepEqual(s.settings, defaultState().settings);
    assert.deepEqual(rosterOf(s), { all: [], active: [], inactive: 0 });
    const run = summariseRun(s);
    assert.equal(run.totals.gross, 0);
    assert.equal(run.readiness, 0);
  });

  it("the first employee added gets E001", () => {
    const s = emptyState();
    assert.equal(addEmployeeToState(s, valid()).id, "E001");
  });
});

describe("the Employees page list (rosterOf, payCycleOf)", () => {
  it("splits a name into first and last: the last word is the last name", () => {
    assert.deepEqual(splitName("Mia Chen"), { first: "Mia", last: "Chen" });
    assert.deepEqual(splitName("  Mary  Jo Lee "), { first: "Mary Jo", last: "Lee" });
    assert.deepEqual(splitName("Cher"), { first: "Cher", last: "" });
  });

  it("lists what each file is missing: a TFN that passes the check, and a super fund", () => {
    const byId = Object.fromEntries(rosterOf(defaultState()).all.map((e) => [e.id, e]));
    assert.deepEqual(byId.E001.todo, []);
    assert.deepEqual(byId.E002.todo, []);
    assert.deepEqual(byId.E003.todo, ["tfn", "fund"]);
    assert.deepEqual(byId.E004.todo, ["tfn-check"]);
    assert.equal(byId.E001.first, "Mia");
    assert.equal(byId.E001.last, "Chen");
    assert.equal(byId.E001.rate, 63232);
    assert.equal(byId.E002.rate, 33);
    // the Edit details form never gets the TFN, only its last three digits to recognise it by
    assert.equal(byId.E001.tfnMask, "••• ••• 782");
    assert.equal("tfn" in byId.E001.form, false);
  });

  it("the next pay day is the saved pay date for everyone active, or for the people in an open run", () => {
    const s = defaultState();
    s.emps[2].inc = false;
    let all = rosterOf(s).all;
    assert.deepEqual(all.map((e) => e.nextPay), ["2026-12-02", "2026-12-02", "", "2026-12-02"]);
    s.run = { ids: ["E001", "E003"], confirmed: {}, status: "draft" };
    all = rosterOf(s).all;
    assert.deepEqual(all.map((e) => e.nextPay), ["2026-12-02", "", "2026-12-02", ""]);
  });

  it("the pay cycle is late only while the run isn't confirmed", () => {
    const s = defaultState();
    assert.deepEqual(payCycleOf(s, "2026-12-09"), { freq: "fortnightly", freqLabel: "Fortnightly", payDate: "2026-12-02", stage: "none", daysToPay: -7, daysLate: 7 });
    assert.equal(payCycleOf(s, "2026-12-01").daysLate, 0);
    assert.equal(payCycleOf(s, "2026-12-01").daysToPay, 1);
    s.run = { ids: ["E001"], confirmed: { E001: true }, status: "gross" };
    assert.equal(payCycleOf(s, "2026-12-09").daysLate, 0);
    // confirmed and its pay date gone by: the next one is a fortnight later, for everyone active
    assert.deepEqual([payCycleOf(s, "2026-12-09").payDate, payCycleOf(s, "2026-12-02").payDate], ["2026-12-16", "2026-12-02"]);
    s.emps[3].inc = false;
    assert.deepEqual(rosterOf(s, "2026-12-09").all.map((e) => e.nextPay), ["2026-12-16", "2026-12-16", "2026-12-16", ""]);
    assert.deepEqual(rosterOf(s, "2026-12-02").all.map((e) => e.nextPay), ["2026-12-02", "", "", ""]);
    s.settings.pay = "";
    assert.equal(payCycleOf(s, "2026-12-09").payDate, "");
  });
});

describe("updateEmployeeInState (Edit details)", () => {
  it("saves the form onto the employee and keeps the TFN on file when none is typed", () => {
    const s = defaultState();
    const done = updateEmployeeInState(s, "E001", valid({ name: "Mia Chen-Wu", email: "mia@example.com", basis: "salary", salary: "63232", fund: "Sample Super Fund" }));
    assert.ok(done);
    assert.equal(done.reopened, false);
    assert.equal(s.emps[0].name, "Mia Chen-Wu");
    assert.equal(s.emps[0].email, "mia@example.com");
    assert.equal(s.emps[0].tfn, "123456782");
    assert.equal(s.emps[0].id, "E001");
    // nothing else about them moves: their hours and allowances are the pay run's
    assert.equal(s.emps[0].hrs.ord, 52);
    assert.deepEqual(s.emps[0].allow, { fa: 2, meal: 1, laundry: 10, car: 50 });
  });

  it("a change to pay or TFN un-confirms them in the open pay run; a change of email doesn't", () => {
    const s = defaultState();
    s.run = { ids: ["E001", "E002"], confirmed: { E001: true, E002: true }, status: "draft" };
    const same = { name: "Mia Chen", title: "Sales assistant", basis: "salary", salary: "63232", cls: "Retail Employee Level 2", fund: "Sample Super Fund", member: "88001234" };
    assert.equal(updateEmployeeInState(s, "E001", valid({ ...same, email: "mia@example.com" }))!.reopened, false);
    assert.deepEqual(s.run.confirmed, { E001: true, E002: true });
    assert.equal(updateEmployeeInState(s, "E001", valid({ ...same, salary: "65000" }))!.reopened, true);
    assert.deepEqual(s.run.confirmed, { E002: true });
    assert.equal(s.emps[0].salary, 65000);
  });

  it("someone outside the open run changes nothing in it, and a casual loses leave loading", () => {
    const s = defaultState();
    s.run = { ids: ["E001"], confirmed: { E001: true }, status: "gross" };
    const done = updateEmployeeInState(s, "E002", valid({ name: "Leo Park", type: "cas", hourly: "35", tfn: "123 456 782" }));
    assert.equal(done!.reopened, false);
    assert.equal(s.run.status, "gross");
    assert.equal(s.emps[1].type, "cas");
    assert.equal(s.emps[1].hpw, 0);
    assert.equal(s.emps[1].loadOn, false);
    assert.equal(s.emps[1].tfn, "123456782");
  });

  it("returns null for an id that is not on file", () => {
    assert.equal(updateEmployeeInState(defaultState(), "E999", valid()), null);
  });
});

describe("setEmployeesActive (the selection)", () => {
  it("switches several at once and skips ids that are not on file", () => {
    const s = defaultState();
    assert.deepEqual(setEmployeesActive(s, ["E001", "E003", "E003", "E999"], false).map((e) => e.id), ["E001", "E003"]);
    assert.equal(rosterOf(s).inactive, 2);
    setEmployeesActive(s, ["E001"], true);
    assert.equal(rosterOf(s).inactive, 1);
  });

  it("records the day someone is left out, for the Past tab, and forgets it when they are included again", () => {
    const s = defaultState();
    const left = (id: string) => rosterOf(s).all.find((e) => e.id === id)?.leftOn;
    setEmployeesActive(s, ["E001"], false, "2026-12-09");
    assert.equal(left("E001"), "2026-12-09");
    assert.equal(left("E002"), "");
    // already left out: the first day stays
    setEmployeesActive(s, ["E001"], false, "2026-12-20");
    assert.equal(left("E001"), "2026-12-09");
    setEmployeesActive(s, ["E001"], true, "2026-12-21");
    assert.equal(left("E001"), "");
    assert.equal(s.emps.find((e) => e.id === "E001")?.leftOn, undefined);
    // left out with no day given (or some other way): nothing is recorded
    setEmployeesActive(s, ["E002"], false);
    assert.equal(left("E002"), "");
  });
});

describe("Update pay rates", () => {
  it("takes a salary for salaried staff and an hourly rate for the rest; a blank keeps the rate", () => {
    const s = defaultState();
    const r = checkPayRates(s, { E001: "$65,000.40", E002: "34.55", E003: " ", E999: "50" });
    assert.ok(r.ok);
    assert.deepEqual(r.rates, { E001: 65000, E002: 34.55 });
  });

  // 2026-12-10: before it, "34.555" was rounded to 34.56 without a word (this test's first case used to say so)
  it("refuses an hourly rate with a third decimal place, and says so before anything else", () => {
    const r = checkPayRates(defaultState(), { E002: "34.555", E003: "1,234.567" });
    assert.ok(!r.ok);
    assert.deepEqual(Object.keys(r.fieldErrors), ["rate_E002", "rate_E003"]);
    assert.match(r.fieldErrors.rate_E002[0], /two decimal places/);
    assert.match(r.fieldErrors.rate_E003[0], /two decimal places/);
    // zeros at the end are not a third decimal place, and a salary is still rounded to whole dollars
    const fine = checkPayRates(defaultState(), { E001: "65000.456", E002: "34.500", E003: "$31.10" });
    assert.ok(fine.ok);
    assert.deepEqual(fine.rates, { E001: 65000, E002: 34.5, E003: 31.1 });
    // too high is still caught when the cents are right
    const high = checkPayRates(defaultState(), { E002: "1,234.56" });
    assert.ok(!high.ok);
    assert.match(high.fieldErrors.rate_E002[0], /too high/);
  });

  // the Update pay rates page checks each box with this before its Review step
  it("reads one typed rate the way the saved form does", () => {
    assert.deepEqual(readPayRate("salary", "$65,000.40"), { rate: 65000 });
    assert.deepEqual(readPayRate("hourly", " 34.50 "), { rate: 34.5 });
    assert.deepEqual(readPayRate("hourly", ""), { rate: null });
    assert.deepEqual(readPayRate("salary", undefined), { rate: null });
    assert.match(readPayRate("hourly", "34.555").error ?? "", /two decimal places/);
    assert.match(readPayRate("hourly", "1,234.56").error ?? "", /too high/);
    assert.match(readPayRate("hourly", "abc").error ?? "", /hourly rate in dollars/);
    assert.match(readPayRate("salary", "0").error ?? "", /annual salary in dollars/);
    assert.equal(readPayRate("hourly", "-5").rate, null);
    // a salary can be over 1,000 and is rounded to whole dollars, as before
    assert.deepEqual(readPayRate("salary", "65000.456"), { rate: 65000 });
  });

  it("moves a rate by an amount or a percentage, in whole cents (a salary in whole dollars)", () => {
    assert.equal(changedPayRate("hourly", 30, "amount", "1.50"), 31.5);
    assert.equal(changedPayRate("hourly", 30, "amount", "$1.5"), 31.5);
    assert.equal(changedPayRate("hourly", 30, "amount", "-1"), 29);
    // 3,000 cents × 1.0475 = 3,142.5 cents: the half goes up
    assert.equal(changedPayRate("hourly", 30, "percent", "4.75"), 31.43);
    assert.equal(changedPayRate("hourly", 33.19, "percent", "4.75%"), 34.77);
    assert.equal(changedPayRate("hourly", 30, "percent", "-10"), 27);
    // 63,232 × 1.0475 = 66,235.52
    assert.equal(changedPayRate("salary", 63232, "percent", "4.75"), 66236);
    assert.equal(changedPayRate("salary", 63232, "amount", "1,768"), 65000);
    assert.equal(changedPayRate("salary", 63232, "amount", "0.40"), 63232);
  });

  it("gives no new rate for a change that isn't a figure, is zero, or leaves nothing", () => {
    for (const typed of ["", "abc", "0", "0.00", "1.2.3", undefined]) assert.equal(changedPayRate("hourly", 30, "amount", typed), null);
    assert.equal(changedPayRate("hourly", 30, "amount", "-30"), null);
    assert.equal(changedPayRate("hourly", 30, "percent", "-100"), null);
    assert.equal(changedPayRate("salary", 50000, "amount", "-60000"), null);
  });

  it("writes a rate in the list's words", () => {
    assert.equal(payRateText("salary", 63232), "$63,232 a year");
    assert.equal(payRateText("hourly", 30), "$30.00 an hour");
  });

  it("names an employee's one pay line", () => {
    assert.equal(earningsNameOf("hourly"), "Ordinary Hours");
    assert.equal(earningsNameOf("salary"), "Salary");
    assert.equal(EARNINGS_CATEGORY, "Ordinary time earnings");
  });

  it("says how far a new rate is from the current one, to two decimal places", () => {
    assert.equal(payRateChange(30, 30), "0.00%");
    assert.equal(payRateChange(30, 31.43), "+4.77%");
    assert.equal(payRateChange(30, 31.5), "+5.00%");
    assert.equal(payRateChange(30, 27), "−10.00%");
    assert.equal(payRateChange(63232, 66236), "+4.75%");
    assert.equal(payRateChange(30, 60), "+100.00%");
    // a rate that did change never reads as "0.00%"
    assert.equal(payRateChange(250000, 250001), "+<0.01%");
    assert.equal(payRateChange(250000, 249999), "−<0.01%");
    // no rate to measure from (it can't happen on the page, which lists only people with a rate)
    assert.equal(payRateChange(0, 30), "0.00%");
  });

  it("writes the confirmed pay lines as a CSV summary", () => {
    const csv = payRatesCsv([
      { name: "Ava Chen", cls: "Retail Employee Level 1", basis: "hourly", from: 30, to: 31.43 },
      { name: "Ben O'Neil", cls: "", basis: "salary", from: 63232, to: 60000 },
      { name: "Cy Lee", cls: "Clerk, Level 2", basis: "hourly", from: 28.5, to: 28.5 },
    ]);
    assert.deepEqual(csv.split("\r\n"), [
      "Employee,Classification,Earnings name,Earnings category,Rate type,Previous rate,New rate,Change,Change %",
      "Ava Chen,Retail Employee Level 1,Ordinary Hours,Ordinary time earnings,Hourly rate,30.00,31.43,1.43,4.77",
      "Ben O'Neil,,Salary,Ordinary time earnings,Annual salary,63232,60000,-3232,-5.11",
      'Cy Lee,"Clerk, Level 2",Ordinary Hours,Ordinary time earnings,Hourly rate,28.50,28.50,0.00,0.00',
      "",
    ]);
    assert.equal(payRatesCsv([]), "Employee,Classification,Earnings name,Earnings category,Rate type,Previous rate,New rate,Change,Change %\r\n");
  });

  it("keeps a name from being read as a formula in the summary, and quotes what needs it", () => {
    const [, formula, quoted, tiny] = payRatesCsv([
      { name: "=HYPERLINK(1)", cls: "+61 team", basis: "hourly", from: 30, to: 31 },
      { name: 'Jo "JJ" Ray', cls: "@home", basis: "hourly", from: 30, to: 31 },
      { name: "Di Wu", cls: "-", basis: "salary", from: 250000, to: 249999 },
    ]).split("\r\n");
    assert.ok(formula.startsWith("'=HYPERLINK(1),'+61 team,"));
    assert.ok(quoted.startsWith(`"Jo ""JJ"" Ray",'@home,`));
    // the figures keep their minus; a fall too small for two places is "0.00", not "-0.00"
    assert.ok(tiny.endsWith(",250000,249999,-1,0.00"));
    assert.ok(tiny.startsWith("Di Wu,'-,"));
  });

  it("saves nothing for a rate confirmed as it is, so the page can confirm a line with no change", () => {
    const state = defaultState();
    const e = state.emps.find((x) => x.basis === "hourly")!;
    const checked = checkPayRates(state, { [e.id]: e.hourly.toFixed(2) });
    assert.ok(checked.ok);
    assert.deepEqual(Object.keys(checked.rates), [e.id]);
    assert.deepEqual(applyPayRates(state, checked.rates), []);
  });

  it("refuses a third decimal place on the Add and Update form's hourly rate too", () => {
    const form = (hourly: string) => checkNewEmployee({ name: "Sam Lee", type: "ft", basis: "hourly", hourly });
    const fine = form("28.500");
    assert.ok(fine.ok);
    assert.equal(fine.input.hourly, 28.5);
    const bad = form("28.505");
    assert.ok(!bad.ok);
    assert.match(bad.fieldErrors.hourly[0], /two decimal places/);
  });

  it("names the field of a rate that can't be right", () => {
    const r = checkPayRates(defaultState(), { E001: "0", E002: "abc", E003: "1200" });
    assert.ok(!r.ok);
    assert.deepEqual(Object.keys(r.fieldErrors), ["rate_E001", "rate_E002", "rate_E003"]);
  });

  it("saves only the rates that changed and un-confirms those people in an open run", () => {
    const s = defaultState();
    s.run = { ids: ["E001", "E002"], confirmed: { E001: true, E002: true }, status: "draft" };
    const changed = applyPayRates(s, { E001: 63232, E002: 35, E003: 31 });
    assert.deepEqual(changed.map((e) => e.id), ["E002", "E003"]);
    assert.equal(s.emps[1].hourly, 35);
    assert.equal(s.emps[2].hourly, 31);
    assert.deepEqual(s.run.confirmed, { E001: true });
    assert.equal(rosterOf(s).all[1].base, compute(s.emps[1], s.settings).base);
  });
});

describe("the Action required pill", async () => {
  const { TODO_PILL, todoNote } = await import("../server/payroll");
  it("is one pill, whose note says everything the file is missing", () => {
    assert.equal(TODO_PILL, "Update details for STP2");
    assert.equal(todoNote([]), "");
    assert.equal(todoNote(["pay"]), "Needs a pay rate");
    assert.equal(todoNote(["tfn", "fund"]), "Needs a TFN and a super fund");
    assert.equal(todoNote(["pay", "tfn-check", "fund"]), "Needs a pay rate, a TFN that passes the check and a super fund");
  });
});

// Payroll addition 2026-12-10: there was no way back from "Generate pay run" short of "Reset sample data"
describe("Discard draft (the pay runs page)", () => {
  it("puts the business back to no pay run and keeps the employees and their hours", () => {
    const s = defaultState();
    const before = JSON.parse(JSON.stringify(s.emps));
    generateRun(s, ["E001", "E002"]);
    s.run!.confirmed.E001 = true;
    s.step = 4;
    s.showIssues = true;
    discardRun(s);
    assert.equal(s.run, null);
    assert.equal(s.view, "runs");
    assert.equal(s.step, 1);
    assert.equal(s.showIssues, false);
    assert.deepEqual(s.emps, before);
    assert.equal(payCycleOf(s, "2026-12-01").stage, "none");
    // with no run there is nothing to discard
    discardRun(s);
    assert.equal(s.run, null);
  });

  it("leaves a confirmed pay run alone", () => {
    const s = defaultState();
    generateRun(s, ["E001"]);
    s.run!.confirmed.E001 = true;
    s.run!.status = "gross";
    s.view = "runs";
    discardRun(s);
    assert.deepEqual(s.run, { id: s.run!.id, ids: ["E001"], confirmed: { E001: true }, status: "gross" });
  });

  it("the pay run screen's + Add employee never reuses a deleted employee's ID either", () => {
    const s = defaultState();
    s.empSeq = 9;
    addEmployee(s);
    assert.equal(s.emps[s.emps.length - 1].id, "E010");
  });
});
