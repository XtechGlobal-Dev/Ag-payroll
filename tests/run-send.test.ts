/**
 * What happens to a confirmed pay run afterwards (2026-12-11): the lock once it is reported, the bank file, and
 * payslips by email.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { payslipEmail } from "../server/mail/payslip-email.ts";
import {
  abaFile, applySetting, applyStp, bankPlanOf, defaultState, emptyHours, keepServerOwned, losesReported, markSent, openCalendarId, payRunOf, payRunsOf, reopenRun, reportedFor, runMarksOf, runSendOf, sealRun, settingsPageOf, splitPay, stateForBrowser, syncPayslips,
  type AppState, type Employee, type PayFrom,
} from "../server/payroll/index.ts";
import { generateFor } from "../src/state/transitions.ts";

const who = { today: "2026-12-11", who: "Sam" };
const person = (s: AppState, id: string): Employee => s.emps.find((e) => e.id === id)!;
/** Mia and Leo, paid and confirmed. */
function paid(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" });
  for (const e of s.emps) {
    e.hrs = { ...emptyHours(), ord: e.id === "E001" ? 76 : 20 };
    e.inc = e.id === "E001" || e.id === "E002";
  }
  generateFor(s, openCalendarId(s));
  Object.assign(s.run!, { status: "gross", confirmed: { E001: true, E002: true } });
  sealRun(s);
  syncPayslips(s);
  return s;
}
/** What the pay run screen would save: the browser's copy, changed there. */
function saved(s: AppState, change: (b: AppState) => void): AppState {
  const b = JSON.parse(JSON.stringify(stateForBrowser(s))) as AppState;
  change(b);
  return keepServerOwned(b, s);
}

describe("a reported pay run", () => {
  it("can't be edited, and can't have its period generated again", () => {
    const s = paid();
    const id = s.run!.id!;
    assert.equal(losesReported(s, saved(s, reopenRun)), false);
    assert.equal(applyStp(s, "file", { runs: [id], ref: "" }, { ...who, abn: null }).ok, true);
    assert.equal(losesReported(s, saved(s, () => {})), false);
    assert.equal(losesReported(s, saved(s, reopenRun)), true);
    assert.equal(losesReported(s, saved(s, (b) => generateFor(b, openCalendarId(b)))), true);
    // the next period is free
    assert.equal(losesReported(s, saved(s, (b) => generateFor(b, openCalendarId(b), { freq: "fortnightly", start: "2026-11-30", pay: "2026-12-16" }))), false);
    const marks = stateForBrowser(s).marks!;
    assert.deepEqual(marks, [{ run: id, start: "2026-11-16", ids: ["E001", "E002"], filed: true }]);
    assert.equal(reportedFor({ marks }, "2026-11-16", ["E002"])?.run, id);
    assert.equal(reportedFor({ marks }, "2026-11-16", ["E003"]), undefined);
    // what the browser was told is never saved
    assert.equal(saved(s, () => {}).marks, undefined);
  });
  it("only a run with a mark is listed", () => assert.deepEqual(runMarksOf(paid()), []));
});

const FROM: PayFrom = { name: "Café Uno Pty Ltd", bsb: "062000", account: "12345678", bank: "CBA", userId: "301500", text: "", balance: false };

describe("the bank file", () => {
  const business = "Café Uno";
  it("splits a pay: fixed amounts into the other accounts first, the rest into the main one", () => {
    const e = { bank: { name: "Mia", bsb: "063111", account: "1111" }, rec: { banks: [{ id: "b", name: "Mia savings", bsb: "063112", account: "2222", text: "Savings", amount: 300 }] } };
    assert.deepEqual(splitPay(e, 1000.5).map((x) => [x.account, x.amount]), [["2222", 300], ["1111", 700.5]]);
    // never more than the pay
    assert.deepEqual(splitPay(e, 120).map((x) => [x.account, x.amount]), [["2222", 120]]);
    assert.deepEqual(splitPay({}, 120), []);
  });
  it("leaves out people with no account, and says so", () => {
    const s = paid();
    const file = payRunOf(s, s.run!.id!)!;
    person(s, "E001").bank = { name: "Mia", bsb: "063111", account: "11112222" };
    const plan = bankPlanOf(s, file.pays, FROM, business);
    const net = (id: string) => file.pays.find((p) => p.id === id)!.slip.net;
    assert.deepEqual(plan.payments.map((p) => [p.id, p.amount]), [["E001", net("E001")]]);
    assert.equal(plan.total, net("E001"));
    assert.deepEqual(plan.out.map((x) => [x.id, x.amount, x.why]), [["E002", net("E002"), "No bank account on file"]]);
    person(s, "E002").bank = { name: "Leo", bsb: "063111", account: "1234567890" };
    assert.match(bankPlanOf(s, file.pays, FROM, business).out[0].why, /too long/);
  });
  it("is the banks' own layout, to the character", () => {
    const pay = { id: "E001", name: "Mia", title: "Mia O’Brien–Çelik", bsb: "063111", account: "11112222", amount: 1234.56, text: "Café Uno" };
    const lines = abaFile(FROM, business, "2026-12-16", [pay]).split("\r\n");
    assert.equal(lines.pop(), "");
    assert.deepEqual(lines.map((l) => l.length), [120, 120, 120]);
    assert.equal(lines[0], "0" + " ".repeat(17) + "01" + "CBA" + " ".repeat(7) + "Cafe Uno Pty Ltd          " + "301500" + "PAYROLL     " + "161226" + " ".repeat(40));
    assert.equal(lines[1], "1" + "063-111" + " 11112222" + " " + "53" + "0000123456" + "Mia O'Brien Celik               " + "Cafe Uno          " + "062-000" + " 12345678" + "Cafe Uno        " + "00000000");
    assert.equal(lines[2], "7" + "999-999" + " ".repeat(12) + "0000123456" + "0000123456" + "0000000000" + " ".repeat(24) + "000001" + " ".repeat(40));
  });
  it("balances itself when the bank wants that", () => {
    const pay = { id: "E001", name: "Mia", title: "Mia", bsb: "063111", account: "11112222", amount: 100, text: "" };
    const lines = abaFile({ ...FROM, balance: true }, business, "2026-12-16", [pay, { ...pay, amount: 50.05 }]).split("\r\n");
    assert.equal(lines[3].slice(0, 30), "1062-000 12345678 13" + "0000015005");
    assert.equal(lines[4].slice(20, 80).replace(/ /g, "."), "0000000000" + "0000015005" + "0000015005" + ".".repeat(24) + "000003");
  });
  it("the account it pays from is checked, masked on the page and kept from the browser's pay run", () => {
    const s = paid();
    const save = (p: Record<string, unknown>) => applySetting(s, "org", { accounts: {}, basis: true, payFrom: p }, () => "x");
    const bad = save({ name: "Us", bsb: "06", account: "1234567890", bank: "Commonwealth" });
    assert.ok(!bad.ok && bad.fieldErrors?.pbsb && bad.fieldErrors.pbank);
    assert.equal(save({ name: "Us", bsb: "062-000", account: "12345678", bank: "cba" }).ok, true);
    assert.deepEqual(s.settings.payFrom, { name: "Us", bsb: "062000", account: "12345678", bank: "CBA", userId: "", text: "", balance: false });
    const row = settingsPageOf(s).payFrom;
    assert.equal(row.account, "");
    assert.equal(row.kept, "••••678");
    // a blank number keeps the one on file
    assert.equal(save({ name: "Us two", bsb: "062-000", account: "", bank: "CBA" }).ok, true);
    assert.equal(s.settings.payFrom!.account, "12345678");
    // a save that says nothing about it leaves it alone
    applySetting(s, "org", { accounts: {}, basis: true }, () => "x");
    assert.equal(s.settings.payFrom!.name, "Us two");
    assert.equal(stateForBrowser(s).settings.payFrom, undefined);
    assert.equal(saved(s, () => {}).settings.payFrom!.account, "12345678");
    save({ name: "", bsb: "", account: "", bank: "" });
    assert.equal(s.settings.payFrom, undefined);
  });
  it("what was sent is kept by the server, and the page shows no account number", () => {
    const s = paid();
    const id = s.run!.id!;
    person(s, "E001").bank = { name: "Mia", bsb: "063111", account: "11112222" };
    person(s, "E001").email = "mia@example.com";
    s.settings.payFrom = FROM;
    markSent(s, id, { bank: { on: "2026-12-11", by: "Sam" } });
    markSent(s, id, { mail: { E001: "2026-12-11" } });
    const view = runSendOf(s, payRunOf(s, id)!, "Us", true);
    assert.deepEqual(view.bank.made, { on: "2026-12-11", by: "Sam" });
    assert.deepEqual(view.mail.people.map((p) => [p.id, p.ok, p.sent]), [["E002", false, ""], ["E001", true, "2026-12-11"]]);
    assert.equal(JSON.stringify(view).includes("11112222") || JSON.stringify(view).includes("12345678"), false);
    assert.equal(stateForBrowser(s).sent, undefined);
    assert.deepEqual(saved(s, (b) => void (b.sent = { x: {} })).sent, s.sent);
  });
});

describe("a payslip by email", () => {
  it("says what the payslip says, escaped, and nothing that is only for the firm", () => {
    const s = paid();
    const { slip } = payRunOf(s, payRunsOf(s)[0].id)!.pays[0];
    const m = payslipEmail({ to: "mia@example.com", first: "Mia", name: "Mia <b>", employer: { name: "Uno & Co", abn: "51824753556", salary: false, basis: true }, slip: { ...slip, lines: [{ l: "Weekday ordinary", h: 8, rate: 30, amt: 240, account: "477-SECRET" }], fund: "Rest", member: "M1" } });
    assert.equal(m.to, "mia@example.com");
    assert.match(m.subject, /^Your payslip from Uno & Co, /);
    assert.match(m.text, /Net pay: \$/);
    assert.match(m.text, /Weekday ordinary \(8 × \$30\.00\): \$240\.00/);
    assert.match(m.text, /Superannuation, Rest \(member M1\)/);
    assert.ok(m.html!.includes("Mia &lt;b&gt;") && m.html!.includes("Uno &amp; Co") && !m.html!.includes("<b>"));
    assert.ok(!/SECRET/.test(m.text + m.html));
  });
});
