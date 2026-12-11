/**
 * The tabs of an employee's own page (server/payroll/employee-tabs.ts, leave-book.ts, payslips.ts, files.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  accruedHours, applyTab, bankOfBsb, changeLines, checkFile, compute, defaultState, employeeFileOf, FILE_MAX_BYTES, keepServerOwned, leaveBalance, leaveDates, leaveDatesText, leavePage, leavePeriods, leaveWhen, yearlyHours,
  membershipsOf, openingAdvice, payg, stateForBrowser, syncPayslips, taxNotUsed, templatePay, templateSum, upgradeState, type AppState, type LeaveRequest, type LeaveTypeOn,
} from "../server/payroll/index.ts";

const TODAY = "2026-12-10";
let n = 0;
const ctx = { today: TODAY, now: "2026-12-10T03:00:00.000Z", who: "Sam", newId: () => `id${++n}` };
const emp = (s: AppState, id: string) => s.emps.find((e) => e.id === id)!;
const apply = (s: AppState, id: string, op: string, data: unknown) => applyTab(s, id, op, data, ctx);
/** A refused change leaves the document as it was. */
function refused(s: AppState, id: string, op: string, data: unknown): Record<string, string[]> {
  const before = JSON.stringify(s);
  const r = apply(s, id, op, data);
  assert.ok(!r.ok);
  assert.equal(JSON.stringify(s), before);
  return r.fieldErrors ?? {};
}
const confirmed = () => {
  const s = defaultState();
  s.run = { id: "r1", ids: ["E001", "E002"], confirmed: { E001: true, E002: true }, status: "gross" };
  return s;
};
/** Everyone in it is confirmed, but the run isn't: what an edit un-confirms. */
const open = () => {
  const s = confirmed();
  s.run!.status = "draft";
  return s;
};
const EMPLOYEE = { payee: "employee", income: "SAW", basis: "ft", hpw: "38", started: "2025-02-03", cls: "Retail Employee Level 2" };

describe("Employment", () => {
  it("needs an income type, a basis and a start date", () => {
    assert.deepEqual(Object.keys(refused(defaultState(), "E001", "employment", {})).sort(), ["basis", "income", "started"]);
  });
  it("saves, and leaves a confirmed run alone when nothing about pay changed", () => {
    const s = confirmed();
    assert.ok(apply(s, "E001", "employment", { ...EMPLOYEE, group: "Shop floor" }).ok);
    assert.equal(emp(s, "E001").started, "2025-02-03");
    assert.equal(emp(s, "E001").rec?.employment?.group, "Shop floor");
    assert.equal(s.run?.status, "gross");
  });
  it("a change of basis un-confirms them in an open run; a casual is paid by the hour", () => {
    const s = open();
    assert.ok(apply(s, "E001", "employment", { ...EMPLOYEE, basis: "cas" }).ok);
    assert.deepEqual(s.run?.confirmed, { E002: true });
    assert.deepEqual([emp(s, "E001").type, emp(s, "E001").basis, emp(s, "E001").loadOn], ["cas", "hourly", false]);
  });
  it("a part-timer's hours are under 38", () => assert.ok(refused(defaultState(), "E001", "employment", { ...EMPLOYEE, basis: "pt", hpw: "38" }).hpw));
  it("a contractor is paid in pay runs too, and becoming one un-confirms them in an open run", () => {
    const s = open();
    assert.ok(apply(s, "E001", "employment", { payee: "contractor", income: "NON", abn: "51 824 753 556", started: "2026-01-05" }).ok);
    assert.notEqual(emp(s, "E001").inc, false);
    assert.deepEqual(s.run?.confirmed, { E002: true });
    assert.ok(refused(defaultState(), "E001", "employment", { payee: "contractor", income: "NON", abn: "51824753557", started: "2026-01-05" }).abn);
  });
  it("ends employment on the day given, and takes them back", () => {
    const s = defaultState();
    assert.deepEqual(Object.keys(refused(s, "E001", "end", {})).sort(), ["on", "reason"]);
    assert.ok(apply(s, "E001", "end", { on: "2026-12-04", reason: "Redundancy" }).ok);
    assert.deepEqual([emp(s, "E001").inc, emp(s, "E001").leftOn, emp(s, "E001").rec?.ended?.reason], [false, "2026-12-04", "Redundancy"]);
    assert.ok(apply(s, "E001", "rejoin", {}).ok);
    assert.equal(emp(s, "E001").inc, true);
    assert.equal(emp(s, "E001").leftOn, undefined);
    assert.equal(emp(s, "E001").rec?.ended, undefined);
  });
  it("keeps several super funds, the first one being the pay run's", () => {
    const s = defaultState();
    assert.ok(refused(s, "E001", "super", { usi: "STA0100AU", member: "" }).member);
    assert.ok(apply(s, "E001", "super", { usi: "STA0100AU", member: "555" }).ok);
    assert.deepEqual(membershipsOf(emp(s, "E001")).map((m) => m.name), ["Sample Super Fund", "AustralianSuper"]);
    assert.ok(apply(s, "E001", "super-remove", { id: "main" }).ok);
    assert.deepEqual([emp(s, "E001").fund, emp(s, "E001").member], ["AustralianSuper", "555"]);
    // the Update dialog changes the first one
    emp(s, "E001").fund = "Rest";
    assert.equal(membershipsOf(emp(s, "E001"))[0].name, "Rest");
  });
});

describe("Taxes", () => {
  const RESIDENT = { resident: true, scale: "regular", tft: true, loadOn: true };
  it("needs a TFN or an exemption, and a scale", () => {
    assert.deepEqual(Object.keys(refused(defaultState(), "E003", "tax", { resident: true })).sort(), ["scale", "tfn"]);
    assert.ok(refused(defaultState(), "E003", "tax", { ...RESIDENT, tfn: "123456789" }).tfn);
  });
  it("a blank TFN keeps the one on file, and an exemption takes it off", () => {
    const s = defaultState();
    assert.ok(apply(s, "E001", "tax", RESIDENT).ok);
    assert.equal(emp(s, "E001").tfn, "123456782");
    assert.ok(apply(s, "E001", "tax", { ...RESIDENT, exemption: "pensioner" }).ok);
    assert.equal(emp(s, "E001").tfn, "");
  });
  it("a foreign resident can't claim the threshold", () => {
    const s = open();
    assert.ok(apply(s, "E001", "tax", { resident: false, scale: "foreign", tft: true, offsetOn: true }).ok);
    assert.deepEqual([emp(s, "E001").resident, emp(s, "E001").tft, s.run?.confirmed], [false, false, { E002: true }]);
    assert.ok(refused(s, "E001", "tax", { resident: false, scale: "regular" }).scale);
  });
  it("the pay run uses all of it, but for a loan on a pay day before Payroll's loan table", () => {
    const s = defaultState();
    assert.ok(apply(s, "E001", "tax", { ...RESIDENT, help: true, extraOn: true, extra: "20" }).ok);
    assert.deepEqual(taxNotUsed(emp(s, "E001"), "2026-12-16"), []);
    assert.equal(taxNotUsed(emp(s, "E001"), "2025-09-23").length, 1);
    assert.ok(refused(s, "E001", "tax", { ...RESIDENT, variation: true, variationPct: "101" }).variationPct);
  });
  it("history never holds the TFN", () => {
    const s = defaultState();
    assert.ok(apply(s, "E003", "tax", { ...RESIDENT, tfn: "123 456 782" }).ok);
    assert.equal(emp(s, "E003").tfn, "123456782");
    assert.ok(!JSON.stringify(emp(s, "E003").history).includes("456"));
  });
});

describe("Leave", () => {
  const AL: LeaveTypeOn = { key: "al", method: "fixed", hours: 152, fullWeek: 0, opening: 10, payOut: true, on: "2026-01-01" };
  it("accrues by the calendar: 152 hours over 365 days", () => {
    assert.equal(accruedHours(AL, "2027-01-01", { type: "ft", hpw: 38 }), 152);
    assert.equal(accruedHours(AL, "2025-12-01", { type: "ft", hpw: 38 }), 0);
    // half a full-time week accrues half
    assert.equal(accruedHours({ ...AL, method: "ordinary", fullWeek: 38 }, "2027-01-01", { type: "pt", hpw: 19 }), 76);
    assert.equal(accruedHours({ ...AL, method: "ordinary", fullWeek: 38 }, "2027-01-01", { type: "cas", hpw: 0 }), 0);
    assert.equal(accruedHours({ ...AL, method: "manual" }, "2027-01-01", { type: "ft", hpw: 38 }), 0);
  });
  it("assigns a type, approves leave off its balance, and gives it back on reject", () => {
    const s = defaultState();
    assert.deepEqual(Object.keys(refused(s, "E001", "leave-type", {})).sort(), ["key", "method"]);
    assert.ok(apply(s, "E001", "leave-type", { key: "al", method: "fixed", hours: "152", opening: "20", payOut: true }).ok);
    assert.ok(refused(s, "E001", "leave-type", { key: "al", method: "none" }).key);
    const ask = { kind: "leave", key: "al", start: "2026-12-10", end: "2026-12-11", hours: ["15.2"] };
    assert.ok(apply(s, "E001", "leave-request", ask).ok);
    const book = () => emp(s, "E001").rec!.leave!;
    assert.equal(leaveBalance(book().types, book().requests, "al", TODAY, emp(s, "E001")), 4.8);
    assert.ok(!apply(s, "E001", "leave-type-remove", { key: "al" }).ok);
    assert.ok(apply(s, "E001", "leave-request", { ...ask, id: book().requests[0].id, hours: ["7.6"] }).ok);
    assert.equal(book().requests.length, 1);
    assert.ok(apply(s, "E001", "leave-reject", { id: book().requests[0].id }).ok);
    assert.equal(leaveBalance(book().types, book().requests, "al", TODAY, emp(s, "E001")), 20);
    assert.ok(apply(s, "E001", "leave-type-remove", { key: "al" }).ok);
  });
  it("paid leave needs the type; unpaid doesn't; casuals get no annual leave", () => {
    const ask = { kind: "leave", start: "2026-12-10", end: "2026-12-10", hours: ["7.6"] };
    assert.ok(refused(defaultState(), "E001", "leave-request", { ...ask, key: "al" }).key);
    assert.ok(apply(defaultState(), "E001", "leave-request", { ...ask, key: "ul" }).ok);
    assert.ok(refused(defaultState(), "E003", "leave-type", { key: "al", method: "none" }).key);
    assert.ok(refused(defaultState(), "E001", "leave-request", { ...ask, key: "ul", hours: ["7.6", "7.6"] }).hours);
    assert.ok(refused(defaultState(), "E001", "leave-request", { ...ask, key: "ul", end: "2026-12-09" }).end);
  });
  it("an opening balance can be below zero", () => {
    const s = defaultState();
    assert.ok(apply(s, "E001", "leave-type", { key: "pl", method: "none", opening: "-15.2" }).ok);
    assert.equal(emp(s, "E001").rec!.leave!.types[0].opening, -15.2);
  });
  it("splits dates over the pay periods, weekdays only", () => {
    const p = leavePeriods({ freq: "weekly", start: "2026-11-16" }, "2026-12-11", "2026-12-15", 7.6);
    assert.deepEqual(p.map((x) => [x.label, x.hours]), [["Week ending 13 Dec 2026", 7.6], ["Week ending 20 Dec 2026", 15.2]]);
    // before the saved period, and by the month
    assert.equal(leavePeriods({ freq: "fortnightly", start: "2026-11-16" }, "2026-11-10", "2026-11-10", 7.6)[0].start, "2026-11-02");
    assert.deepEqual(leavePeriods({ freq: "monthly", start: "2026-11-01" }, "2027-01-31", "2027-02-01", 1).map((x) => x.end), ["2027-01-31", "2027-02-28"]);
    assert.deepEqual(leavePeriods({ freq: "weekly", start: "2026-11-16" }, "2026-01-01", "2028-01-01", 1), []);
  });
  it("writes dates as people do", () => {
    assert.equal(leaveDates("2026-11-19", "2026-11-20"), "19–20 Nov 2026");
    assert.equal(leaveDates("2026-11-28", "2026-12-02"), "28 Nov – 2 Dec 2026");
    assert.equal(leaveDates("2026-12-28", "2027-01-02"), "28 Dec 2026 – 2 Jan 2027");
  });
  it("says the dates in words, as a calendar page, and how far off they are", () => {
    assert.equal(leaveDatesText("2027-01-04", "2027-01-15"), "4 to 15 Jan 2027");
    assert.equal(leaveDatesText("2026-09-21", "2026-10-02"), "21 Sep to 2 Oct 2026");
    assert.deepEqual(leavePage("2026-12-11", "2026-12-11"), { month: "Dec", days: "11" });
    assert.deepEqual(leavePage("2027-01-04", "2027-01-15"), { month: "Jan", days: "4–15" });
    assert.deepEqual(leavePage("2026-09-21", "2026-10-02"), { month: "Sep–Oct", days: "21–2" });
    const r = (start: string, end: string, more: Partial<LeaveRequest> = {}): LeaveRequest => ({ id: "r", kind: "leave", key: "al", desc: "", start, end, hours: [1], total: 1, status: "approved", on: start, by: "x", ...more });
    const at = (x: LeaveRequest) => leaveWhen(x, "2026-12-11");
    assert.equal(at(r("2026-12-11", "2026-12-11")), "On leave now");
    assert.equal(at(r("2026-12-12", "2026-12-13")), "Starts tomorrow");
    assert.equal(at(r("2027-01-04", "2027-01-15")), "Starts in 24 days");
    assert.equal(at(r("2026-12-01", "2026-12-10")), "Finished");
    assert.equal(at(r("2026-12-11", "2026-12-11", { kind: "cash" })), "Today");
    assert.equal(at(r("2026-12-11", "2026-12-11", { status: "rejected" })), "");
  });
  it("says what a balance builds up in a year", () => {
    const t: LeaveTypeOn = { key: "al", method: "fixed", hours: 152, fullWeek: 38, opening: 0, payOut: false, on: "2026-12-11" };
    assert.equal(yearlyHours(t, { type: "ft", hpw: 38 }), 152);
    assert.equal(yearlyHours({ ...t, method: "ordinary" }, { type: "pt", hpw: 19 }), 76);
    assert.equal(yearlyHours({ ...t, method: "ordinary" }, { type: "cas", hpw: 0 }), 0);
    assert.equal(yearlyHours({ ...t, method: "manual" }, { type: "ft", hpw: 38 }), 0);
  });
});

describe("Bank accounts", () => {
  const MAIN = { id: "main", text: "Pay", name: "Mia Chen", bsb: "062-000", account: "12345678" };
  it("keeps up to four, each extra with an amount, and never sends a number back whole", () => {
    const s = defaultState();
    assert.deepEqual(Object.keys(refused(s, "E001", "banks", { accounts: [MAIN, { name: "Mia", bsb: "1", account: "12ab" }] })).sort(), ["account_1", "amount_1", "bsb_1"]);
    assert.ok(apply(s, "E001", "banks", { accounts: [MAIN, { name: "Savings", bsb: "082001", account: "87654321", amount: "50" }] }).ok);
    const file = JSON.stringify(employeeFileOf(s, "E001", TODAY));
    for (const secret of ["12345678\"", "87654321"]) assert.ok(!file.includes(secret));
    // a blank number keeps the one on file
    const kept = emp(s, "E001").rec!.banks![0].id;
    assert.ok(apply(s, "E001", "banks", { accounts: [{ ...MAIN, account: "" }, { id: kept, name: "Savings", bsb: "082001", account: "", amount: "75" }] }).ok);
    assert.deepEqual([emp(s, "E001").bank!.account, emp(s, "E001").rec!.banks![0].account, emp(s, "E001").rec!.banks![0].amount], ["12345678", "87654321", 75]);
    assert.ok(apply(s, "E001", "banks", { accounts: [] }).ok);
    assert.equal(emp(s, "E001").bank, undefined);
  });
  it("names the bank from the BSB", () => assert.deepEqual([bankOfBsb("062-000"), bankOfBsb("082001"), bankOfBsb("99"), bankOfBsb("990000")], ["Commonwealth Bank", "NAB", "", ""]));
});

describe("Payslips", () => {
  it("a confirmed run leaves everyone in it a payslip, with the engine's figures", () => {
    const s = confirmed();
    syncPayslips(s);
    const e = emp(s, "E001");
    const c = compute(e, s.settings);
    const [slip] = e.rec!.slips!;
    assert.deepEqual([slip.gross, slip.net, slip.end], [c.gross, payg(e, c, s.settings).net, "2026-11-29"]);
    assert.equal(Math.round(slip.lines.reduce((t, l) => t + l.amt, 0) * 100) / 100, c.gross);
    assert.equal(emp(s, "E003").rec, undefined);
  });
  it("goes when the run is back in draft, and stays when the next one is generated", () => {
    const s = confirmed();
    syncPayslips(s);
    s.run!.status = "draft";
    syncPayslips(s);
    assert.equal(emp(s, "E001").rec, undefined);
    s.run!.status = "gross";
    syncPayslips(s);
    s.settings.start = "2026-11-30";
    s.settings.pay = "2026-12-16";
    s.run = { id: "r2", ids: ["E001"], confirmed: {}, status: "draft" };
    syncPayslips(s);
    assert.deepEqual(emp(s, "E001").rec!.slips!.map((x) => x.run), ["r1"]);
    s.run.status = "gross";
    syncPayslips(s);
    assert.deepEqual(emp(s, "E001").rec!.slips!.map((x) => x.run), ["r2", "r1"]);
  });
  it("a run whose dates change, or that is generated again, never leaves two payslips", () => {
    const s = confirmed();
    syncPayslips(s);
    s.settings.start = "2026-11-17";
    syncPayslips(s);
    assert.equal(emp(s, "E001").rec!.slips!.length, 1);
    s.run = { id: "r9", ids: ["E001"], confirmed: {}, status: "gross" };
    syncPayslips(s);
    assert.equal(emp(s, "E001").rec!.slips!.length, 1);
  });
  it("family violence leave is never named on one", () => {
    const s = confirmed();
    emp(s, "E001").hrs.fdv = 8;
    syncPayslips(s);
    assert.ok(!/fdv|violence|special/i.test(JSON.stringify(emp(s, "E001").rec!.slips)));
  });
});

describe("Pay template and opening balances", () => {
  it("sets the pay rate, and asks for a real one", () => {
    const s = open();
    assert.ok(refused(s, "E002", "template", { basis: "hourly", hourly: "33.505", hpw: "20" }).hourly);
    assert.ok(apply(s, "E002", "template", { basis: "hourly", hourly: "34.50", hpw: "22", lines: [{ kind: "ded", type: "Union fees/subscriptions", calc: "fixed", value: "12" }] }).ok);
    assert.deepEqual([emp(s, "E002").hourly, emp(s, "E002").hpw, s.run?.confirmed, emp(s, "E002").rec!.template!.length], [34.5, 22, { E001: true }, 1]);
    assert.deepEqual(Object.keys(refused(s, "E002", "template", { basis: "hourly", hourly: "34.50", hpw: "22", lines: [{ kind: "ded", type: "Nope", calc: "pre", value: "120" }] })).sort(), ["type_0", "value_0"]);
  });
  it("what ordinary hours come to each pay is what the pay run pays", () => {
    const ft = { type: "ft", basis: "salary", salary: 92000, hourly: 0, hpw: 38 } as const;
    assert.deepEqual(templatePay(ft, "fortnightly"), { rate: 46.56, amount: 3538.56 }); // 92,000 / 52 / 38 = 46.56; x 76 hours
    assert.equal(templatePay(ft, "monthly").amount, 7667.04); // x 164.67 hours
    assert.equal(templatePay({ ...ft, hpw: 0 }, "weekly").amount, 1769.28); // full-time with no hours set: 38
    assert.deepEqual(templatePay({ type: "pt", basis: "hourly", salary: 0, hourly: 34.5, hpw: 22 }, "weekly"), { rate: 34.5, amount: 759 });
    assert.deepEqual(templatePay({ type: "cas", basis: "hourly", salary: 0, hourly: 28.5, hpw: 0 }, "weekly"), { rate: 28.5, amount: null });
    const s = confirmed();
    const e = emp(s, "E001");
    e.hrs = { ord: 76 } as typeof e.hrs;
    assert.equal(templatePay(e, "fortnightly").amount, compute({ ...e, bons: [], allow: {} } as typeof e, { ...s.settings, freq: "fortnightly" }).gross);
  });
  it("what the template's other lines come to each pay", () => {
    const lines = [
      { kind: "ded", calc: "fixed", value: 180, units: 0 }, { kind: "ded", calc: "pre", value: 5, units: 0 }, { kind: "ded", calc: "post", value: 2, units: 0 },
      { kind: "earn", calc: "rate", value: 40, units: 3 }, { kind: "earn", calc: "award", value: 0, units: 2 }, { kind: "super", calc: "pct", value: 3, units: 0 },
    ] as const;
    assert.deepEqual(templateSum(lines, "ded", 1000), { amount: 230, also: "2% after tax" });
    assert.deepEqual(templateSum(lines, "ded", null), { amount: 180, also: "5% of pay + 2% after tax" });
    assert.deepEqual(templateSum(lines, "earn", 1000), { amount: 120, also: "2 hours at the award rate" });
    assert.deepEqual(templateSum(lines, "super", 1000), { amount: 30, also: "" });
    assert.deepEqual(templateSum(lines, "reimb", 1000), { amount: 0, also: "" });
  });
  it("opening earnings count in the year they are for", () => {
    const s = defaultState();
    assert.ok(refused(s, "E001", "opening", { date: "", lines: [{ kind: "earn", type: "", amount: "x" }] }).date);
    assert.ok(apply(s, "E001", "opening", { date: "2026-11-01", tax: "900", lines: [{ kind: "earn", type: "Ordinary hours", amount: "5,000" }, { kind: "ded", type: "FBT", amount: "10" }] }).ok);
    assert.equal(employeeFileOf(s, "E001", TODAY)!.ytd.amount, 5000);
    assert.equal(employeeFileOf(s, "E001", "2027-07-02")!.ytd.amount, 0);
  });
  it("the decision tool", () => {
    assert.equal(openingAdvice("2026-07-01", "", true, "Mia").needed, false);
    assert.equal(openingAdvice("2026-07-01", "2026-09-30", false, "Mia").needed, true);
    assert.equal(openingAdvice("2026-07-01", "2026-06-30", false, "Mia").needed, false);
  });
});

describe("Notes, files and who sees what", () => {
  it("a note has 1 to 300 characters", () => {
    const s = defaultState();
    assert.ok(refused(s, "E001", "note", { text: "  " }).text);
    assert.ok(refused(s, "E001", "note", { text: "x".repeat(301) }).text);
    assert.ok(apply(s, "E001", "note", { text: "Asked about leave" }).ok);
    assert.equal(emp(s, "E001").rec!.notes![0].by, "Sam");
  });
  it("only known kinds of file, up to the limit, with a plain name", () => {
    assert.ok(!checkFile("run.exe", 10).ok && !checkFile("page.html", 10).ok && !checkFile("a.pdf", FILE_MAX_BYTES + 1).ok && !checkFile("a.pdf", 0).ok);
    const f = checkFile("..\\..\\my <contract>.PDF", 10);
    assert.ok(f.ok && f.name === "my contract.PDF" && f.type === "application/pdf");
  });
  it("the pay run screen never gets the record, and can't wipe it", () => {
    const s = defaultState();
    apply(s, "E001", "note", { text: "Private" });
    apply(s, "E001", "end", { on: "2026-12-04", reason: "Redundancy" });
    const body = JSON.parse(JSON.stringify(stateForBrowser(s))) as AppState;
    assert.ok(!JSON.stringify(body.emps).includes("Private"));
    body.emps[0].rec = { notes: [{ id: "x", at: "", by: "x", text: "forged" }] };
    body.emps[0].history = [];
    const out = keepServerOwned(upgradeState(body), s);
    assert.equal(out.emps[0].rec!.notes![0].text, "Private");
    assert.equal(out.emps[0].history!.length, 1);
  });
  it("an unknown change or employee is refused", () => {
    refused(defaultState(), "E001", "drop", {});
    refused(defaultState(), "E999", "note", { text: "x" });
    refused(defaultState(), "E001", "banks", null);
  });
  it("history says what changed", () => assert.deepEqual(changeLines([["a", "", "1"], ["b", "1", ""], ["c", "1", "2"], ["d", "1", "1"]]), ["Added 'a' – 1", "Removed 'b'", "Changed 'c' from 1 to 2"]));
});
