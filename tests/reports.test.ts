import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultState, emptyState, keepServerOwned, logBiz, logSave, payrollHistoryOf, readAsk, REPORTS, reportOf, setupOf, spanDates, spanOf, stateForBrowser, type AppState, type Payslip } from "../server/payroll/index.ts";

const slip = (run: string, pay: string, x: Partial<Payslip> = {}): Payslip => ({ run, start: "2026-11-02", end: "2026-11-15", pay, freq: "fortnightly", lines: [{ l: "Ordinary hours", h: 76, rate: 30, amt: 2280 }], gross: 2280, tax: 280, net: 1950, sup: 273.6, fund: "Acme Super", member: "M1", cls: "", typeLabel: "", adds: [{ l: "Union fees", kind: "post", amt: 50, expr: "" }], accrued: { al: 5.85 }, took: { pl: 8 }, ...x });
/** Mia has two pays, Leo one; the rest have none. */
function state(): AppState {
  const s = defaultState();
  s.emps[0].rec = { slips: [slip("r1", "2026-11-18"), slip("r2", "2026-12-02", { start: "2026-11-16", end: "2026-11-29" })] };
  s.emps[1].rec = { slips: [slip("r1", "2026-11-18", { adds: [{ l: "Salary sacrifice", kind: "pre", amt: 100, fund: true, expr: "" }, { l: "Extra super", kind: "super", amt: 20, fund: true, expr: "" }], net: 1900 })] };
  return s;
}
const ALL = { from: "2026-07-01", to: "2027-06-30", emp: "" };
const cells = (s: AppState, key: Parameters<typeof reportOf>[1], ask = ALL) => reportOf(s, key, ask, "2026-12-11").rows.map((r) => r.cells);

test("the dates on offer are whole months, quarters and financial years", () => {
  assert.deepEqual(spanDates("fy", "2026-12-11"), { from: "2026-07-01", to: "2027-06-30" });
  assert.deepEqual(spanDates("fy-last", "2026-12-11"), { from: "2025-07-01", to: "2026-06-30" });
  assert.deepEqual(spanDates("month", "2027-02-11"), { from: "2027-02-01", to: "2027-02-28" });
  assert.deepEqual(spanDates("month-last", "2027-01-11"), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(spanDates("quarter", "2026-12-11"), { from: "2026-10-01", to: "2026-12-31" });
  assert.deepEqual(spanDates("quarter-last", "2026-12-11"), { from: "2026-07-01", to: "2026-09-30" });
  assert.equal(spanOf("2026-12-01", "2026-12-31", "2026-12-11"), "month");
  assert.equal(spanOf("2026-12-02", "2026-12-31", "2026-12-11"), "");
});

test("an address that isn't dates or an employee gives this financial year and everyone", () => {
  const s = state();
  assert.deepEqual(readAsk(s, "pay", { from: "x", to: "2026-02-31", emp: "E999" }, "2026-12-11"), ALL);
  assert.deepEqual(readAsk(s, "asat", {}, "2026-12-11").to, "2026-12-11");
  assert.deepEqual(readAsk(s, "pay", { from: "2026-12-31", to: "2026-12-01", emp: "E001" }, "2026-12-11"), { from: "2026-12-01", to: "2026-12-31", emp: "E001" });
});

test("the employee summary adds up each person's pays", () => {
  const t = reportOf(state(), "employee-summary", ALL, "2026-12-11");
  assert.deepEqual(t.rows.map((r) => r.cells), [["Leo Park", 2280, 100, 280, 0, 1900, 293.6], ["Mia Chen", 4560, 100, 560, 0, 3900, 547.2]]);
  assert.deepEqual(t.total, ["Total", 6840, 200, 840, 0, 5800, 840.8]);
});

test("a report goes by the pay day, and can be one employee's", () => {
  const ask = { from: "2026-12-01", to: "2026-12-31", emp: "" };
  assert.deepEqual(cells(state(), "employee-summary", ask), [["Mia Chen", 2280, 50, 280, 0, 1950, 273.6]]);
  assert.deepEqual(cells(state(), "employee-summary", { ...ALL, emp: "E002" }).map((r) => r[0]), ["Leo Park"]);
});

test("the activity summary adds up each pay item", () => {
  const t = reportOf(state(), "activity-summary", ALL, "2026-12-11");
  assert.deepEqual(t.rows.find((r) => r.cells[0] === "Ordinary hours")?.cells, ["Ordinary hours", 228, 6840]);
  assert.deepEqual(t.rows.find((r) => r.cells[0] === "Union fees")?.cells, ["Union fees", "", 100]);
  assert.deepEqual(t.rows.find((r) => r.cells[0] === "Total superannuation")?.cells, ["Total superannuation", "", 840.8]);
  assert.deepEqual(t.total, ["Net pay", "", 5800]);
});

test("the listing summary has a row for each pay run", () => {
  assert.deepEqual(cells(state(), "listing-summary").map((r) => [r[0], r[3], r[4], r[7]]), [["18 Nov 2026", "2", 4560, 3850], ["2 Dec 2026", "1", 2280, 1950]]);
});

test("super accruals have the employee's own contributions too", () => {
  assert.deepEqual(cells(state(), "super-accruals", { ...ALL, emp: "E002" }).map((r) => [r[3], r[5]]), [["Super guarantee", 273.6], ["Salary sacrifice", 100], ["Extra super", 20]]);
});

test("super payments are what has been marked as paid, by the day it was", () => {
  const s = state();
  assert.deepEqual(cells(s, "super-payments"), []);
  s.stp = { superPaid: { r1: { on: "2026-11-25", by: "Sam" } } };
  assert.deepEqual(cells(s, "super-payments").map((r) => [r[0], r[2], r[5]]), [["25 Nov 2026", "Leo Park", 393.6], ["25 Nov 2026", "Mia Chen", 273.6]]);
  assert.deepEqual(cells(s, "super-payments", { ...ALL, from: "2026-11-26" }), []);
});

test("leave transactions are what each pay built up and took", () => {
  assert.deepEqual(cells(state(), "leave-transactions", { ...ALL, emp: "E001" }).map((r) => r.slice(1)), [
    ["Annual leave", "18 Nov 2026", 5.85, ""],
    ["Annual leave", "2 Dec 2026", 5.85, ""],
    ["Personal (sick/carer's) leave", "18 Nov 2026", "", 8],
    ["Personal (sick/carer's) leave", "2 Dec 2026", "", 8],
  ]);
});

test("a leave balance on an earlier day leaves out what came after it", () => {
  const s = state();
  s.emps[0].rec!.leave = { types: [{ key: "al", method: "fixed", hours: 152, fullWeek: 38, opening: 10, payOut: true, on: "2026-11-01" }], requests: [{ id: "q", kind: "leave", key: "al", desc: "", start: "2026-12-07", end: "2026-12-07", hours: [8], total: 8, status: "approved", on: "2026-11-01", by: "Sam" }] };
  const on = (to: string) => cells(s, "leave-balances", { ...ALL, to, emp: "E001" })[0]?.[2];
  assert.equal(on("2026-11-15"), 15.85); // 10 + one pay's 5.85
  assert.equal(on("2026-11-29"), 21.7); // and the next pay's
  assert.equal(on("2026-10-31"), undefined); // before they had it
  assert.ok((on("2026-12-07") as number) < 21.7 - 8 + 5); // the day off comes off from its day
});

test("no report has a TFN, an account number or the name of family violence leave in it", () => {
  const s = state();
  s.emps[0].bank = { name: "Mia", bsb: "062000", account: "77665544" };
  s.emps[0].rec!.leave = { types: [{ key: "fdv", method: "none", hours: 0, fullWeek: 38, opening: 0, payOut: false, on: "2026-07-01" }], requests: [{ id: "q", kind: "leave", key: "fdv", desc: "family violence", start: "2026-12-07", end: "2026-12-07", hours: [8], total: 8, status: "approved", on: "2026-11-01", by: "Sam" }] };
  for (const r of REPORTS) {
    const text = JSON.stringify(reportOf(s, r.key, ALL, "2026-12-11"));
    assert.ok(!/violence|fdv|77665544/i.test(text), r.key);
    for (const e of s.emps) if (e.tfn) assert.ok(!text.includes(e.tfn), r.key);
  }
  assert.ok(JSON.stringify(reportOf(s, "leave-requests", ALL, "2026-12-11")).includes("Special leave"));
});

test("every report works for a business with nobody on file", () => {
  for (const r of REPORTS) assert.deepEqual(reportOf(emptyState(), r.key, ALL, "2026-12-11").rows, [], r.key);
});

test("every row of every report has a cell for each heading", () => {
  const s = state();
  s.timesheets = [{ id: "t", emp: "E001", start: "2026-11-16", end: "2026-11-29", lines: [{ key: "ord", hours: [7.6, 7.6] }], status: "approved", on: "2026-11-29", by: "Sam" }];
  for (const r of REPORTS) {
    const t = reportOf(s, r.key, ALL, "2026-12-11");
    for (const row of [...t.rows.map((x) => x.cells), ...(t.total ? [t.total] : [])]) assert.equal(row.length, t.heads.length, r.key);
  }
  assert.deepEqual(cells(s, "timesheet-summary"), [["Mia Chen", "", "", 15.2, "", "", 15.2]]);
});

/* ---------- history ---------- */

const NOW = { now: "2026-12-11T03:00:00.000Z", who: "Sam" };

test("the history has employees', pay runs' and the business's own changes, newest first", () => {
  const s = state();
  s.emps[0].history = [{ on: "2026-12-09", by: "Ana", what: "Annual leave", tab: "leave", at: "2026-12-09T01:00:00.000Z", lines: ["Approved"] }, { on: "2026-12-08", by: "Ana", what: "Added to Payroll" }];
  s.runLog = { r1: [{ at: "2026-12-10T01:00:00.000Z", by: "Ana", what: "Pay run confirmed" }] };
  logBiz(s, NOW, { type: "Payroll settings", item: "Pay item", what: "Tool allowance is added" });
  const rows = payrollHistoryOf(s);
  assert.deepEqual(rows.map((r) => [r.type, r.emp, r.what]), [["Payroll settings", "", "Tool allowance is added"], ["Pay run", "", "Pay run confirmed"], ["Leave", "Mia Chen", "Annual leave"], ["Employee", "Mia Chen", "Added to Payroll"]]);
  assert.equal(rows[1].item, "Fortnightly, ending 15 Nov 2026");
});

test("the business's own history never goes to the browser, and a save can't change it", () => {
  const s = state();
  logBiz(s, NOW, { type: "Timesheet", item: "x", what: "y" });
  const sent = stateForBrowser(s);
  assert.equal(sent.bizLog, undefined);
  sent.bizLog = [{ at: NOW.now, by: "Mallory", type: "", item: "", what: "made up" }];
  assert.deepEqual(keepServerOwned(sent, s).bizLog, s.bizLog);
});

test("a draft pay run that was deleted is in the history; one put aside or confirmed isn't", () => {
  const run = { id: "a", ids: ["E001"], confirmed: {}, status: "draft" as const };
  const before = { ...state(), run };
  const gone = { ...state(), run: null };
  logSave(before, gone, NOW);
  assert.deepEqual(gone.bizLog?.map((b) => b.what), ["Draft deleted"]);
  const aside = { ...state(), run: { ...run, id: "b" }, parked: { c: run } };
  logSave(before, aside, NOW);
  assert.equal(aside.bizLog, undefined);
  const done = { ...state(), run: { ...run, status: "gross" as const } };
  logSave(before, done, NOW);
  assert.equal(done.bizLog, undefined);
});

/* ---------- the checklist ---------- */

test("a new business has every step to do, and a ready one has none", () => {
  const s = emptyState();
  const first = setupOf(s, { abn: null });
  assert.deepEqual(first.steps.map((x) => x.done), [false, false, false, false, false]);
  assert.equal(first.started, false);
  s.settings.payFrom = { name: "Acme", bsb: "062000", account: "12345678", bank: "CBA", userId: "", text: "", balance: false };
  s.settings.org = { accounts: { wages: "477", payable: "804", payg: "825", super: "826", superExp: "478" }, logo: "", salary: false, basis: true };
  s.calendars = [{ id: "c", name: "Fortnightly", freq: "fortnightly", start: "2026-12-14", pay: "2026-12-30" }];
  s.emps = [defaultState().emps[0]];
  s.stp = { payer: { branch: "001", contact: "Sam", phone: "0290000000", email: "sam@example.com", by: "employer", agent: "" } };
  const all = setupOf(s, { abn: "51 824 753 556" });
  assert.ok(all.ready);
  assert.equal(all.done, 5);
});

test("a step says what it still needs", () => {
  const s = emptyState();
  s.settings.org = { accounts: { wages: "477", payg: "825", super: "826", superExp: "478" }, logo: "", salary: false, basis: true };
  const by = Object.fromEntries(setupOf(s, { abn: "51824753556" }).steps.map((x) => [x.key, x.note]));
  assert.equal(by.accounts, "Still needs wages payable.");
  assert.equal(by.org, "Still needs the account wages are paid from.");
});
