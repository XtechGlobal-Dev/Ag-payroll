/**
 * Unscheduled pay runs, the deduction options, the report to the ATO and the ledger journal (2026-12-11).
 * The sample business is paid fortnightly from Mon 16 Nov 2026 and Mia (E001) works 76 hours.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyJournal, applySetting, applyStp, calendarsOf, compute, defaultState, emptyHours, extraPeriods, journalOf, keepServerOwned, openParked, payg, payRunOf, payRunsOf, portalPageOf, sealRun, stateForBrowser, stpReportOf, stpReportRows, syncPayslips, taxTreatmentOf, undoExtra,
  type AppState, type Employee,
} from "../server/payroll/index.ts";
import { discardRun, editRun, generateExtra, generateFor, removeFromRun } from "../src/state/transitions.ts";

let n = 0;
const newId = () => `x${++n}`;
const who = { today: "2026-12-11", who: "Sam", abn: "51824753556" };
const person = (s: AppState, id = "E001"): Employee => s.emps.find((e) => e.id === id)!;
const own = { start: "2026-11-16", pay: "2026-12-02" };
function business(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", ...own });
  for (const e of s.emps) {
    e.hrs = { ...emptyHours(), ord: e.id === "E001" ? 76 : 20 };
    e.allow = {};
    e.bons = [];
    e.inc = e.id === "E001" || e.id === "E002";
  }
  return s;
}
const confirm = (s: AppState) => {
  Object.assign(s.run!, { status: "gross", confirmed: Object.fromEntries(s.run!.ids.map((id) => [id, true])) });
  sealRun(s);
  syncPayslips(s);
};
const bonus = (amt: number) => [{ t: "perf" as const, how: "amt" as const, amt, pct: 5, sales: "" as const, thr: "" as const, mon: 12 }];
const extra = (s: AppState, ids = ["E001"], dates = { start: "2026-11-16", pay: "2026-12-10" }) => generateExtra(s, "main", ids, dates);

describe("unscheduled pay runs", () => {
  it("can be for a pay period up to eight back and two ahead", () => {
    const list = extraPeriods({ freq: "fortnightly", ...own });
    assert.equal(list.length, 11);
    assert.deepEqual(list[2], { start: "2026-11-16", end: "2026-11-29", pay: "2026-12-02" });
    assert.equal(list[0].start, "2026-12-14");
    assert.equal(list[10].start, "2026-07-27");
  });
  it("starts with nothing on anyone, and gives their hours back when it is discarded", () => {
    const s = business();
    extra(s);
    assert.deepEqual(s.run!.ids, ["E001"]);
    assert.equal(person(s).hrs.ord, 0);
    assert.equal(person(s, "E002").hrs.ord, 20);
    assert.equal(s.settings.pay, "2026-12-10");
    assert.deepEqual([calendarsOf(s)[0].start, calendarsOf(s)[0].pay], [own.start, own.pay]);
    discardRun(s);
    assert.equal(s.run, null);
    assert.equal(person(s).hrs.ord, 76);
    assert.equal(s.settings.pay, own.pay);
    assert.equal(s.settings.back, undefined);
  });
  it("puts the ordinary draft aside, which comes back after it", () => {
    const s = business();
    generateFor(s, "main");
    extra(s);
    assert.deepEqual(Object.keys(s.parked ?? {}), ["main"]);
    assert.deepEqual(payRunsOf(s).map((r) => [r.extra, r.wages > 0]).sort(), [[false, true], [true, false]]);
    person(s).bons = bonus(500);
    assert.equal(openParked(s, "main").ok, true);
    assert.equal(person(s).hrs.ord, 76);
    assert.deepEqual(Object.keys(s.parked ?? {}), ["x:main"]);
    assert.equal(openParked(s, "x:main").ok, true);
    assert.equal(person(s).bons![0].amt, 500);
    assert.equal(person(s).hrs.ord, 0);
    discardRun(s);
    assert.deepEqual([s.run?.status, s.run?.ids, s.run?.extra], ["draft", ["E001", "E002"], undefined]);
    assert.equal(person(s).hrs.ord, 76);
  });
  it("someone taken out of it has their own hours back", () => {
    const s = business();
    extra(s, ["E001", "E002"]);
    s.sel = "E001";
    removeFromRun(s);
    assert.equal(person(s).hrs.ord, 76);
    assert.equal(person(s, "E002").hrs.ord, 0);
  });
  it("is taxed together with the pay for the same period, and keeps both payslips", () => {
    const s = business();
    generateFor(s, "main");
    confirm(s);
    const [first] = person(s).rec!.slips!;
    const both = business();
    generateFor(both, "main");
    person(both).bons = bonus(500);
    confirm(both);
    const together = person(both).rec!.slips![0];

    extra(s);
    person(s).bons = bonus(500);
    const ordinary = calendarsOf(s)[0];
    assert.equal(ordinary.start, "2026-11-30");
    confirm(s);
    const slips = person(s).rec!.slips!;
    assert.equal(slips.length, 2);
    const second = slips.find((x) => x.extra)!;
    assert.equal(second.gross, 500);
    assert.equal(first.tax + second.tax, together.tax);
    assert.equal(second.sup, 60);
    assert.deepEqual(payRunsOf(s).map((r) => [r.extra, r.latest]), [[true, false], [false, true]]);
    // the next ordinary run takes up where the calendar was
    generateFor(s, "main");
    assert.equal(person(s).hrs.ord, 76);
    assert.equal(person(s).rec!.slips!.length, 2);
  });
  it("an ordinary pay is taxed together with an unscheduled one paid first", () => {
    const s = business();
    extra(s);
    person(s).bons = bonus(500);
    confirm(s);
    const first = person(s).rec!.slips![0];
    generateFor(s, "main");
    confirm(s);
    const second = person(s).rec!.slips!.find((x) => !x.extra)!;
    const both = business();
    generateFor(both, "main");
    person(both).bons = bonus(500);
    confirm(both);
    assert.equal(first.tax + second.tax, person(both).rec!.slips![0].tax);
  });
  it("the pay run screen taxes it the same before the server has the payslips", () => {
    const s = stateForBrowser(structuredClone(business()));
    generateFor(s, "main");
    Object.assign(s.run!, { status: "gross" });
    sealRun(s);
    extra(s);
    person(s).bons = bonus(500);
    const e = person(s);
    const alone = structuredClone(e);
    alone.pay!.pays = [];
    const tax = (x: Employee) => payg(x, compute(x, s.settings), s.settings).tax;
    assert.ok(tax(e) > tax(alone));
  });
  it("leaves the fixed lines of a pay template out", () => {
    const s = business();
    person(s).rec = { template: [{ id: "t1", kind: "ded", type: "Union fees/subscriptions", calc: "fixed", units: 0, value: 25, desc: "", item: "", account: "", liability: "" } as never] };
    extra(s);
    person(s).bons = bonus(500);
    confirm(s);
    assert.equal(person(s).rec!.slips![0].adds, undefined);
  });
  it("Edit pay run opens it again", () => {
    const s = business();
    extra(s);
    person(s).bons = bonus(500);
    confirm(s);
    editRun(s);
    assert.equal(s.run!.status, "draft");
    assert.equal(person(s).bons![0].amt, 500);
    syncPayslips(s);
    assert.equal(person(s).rec?.slips, undefined);
  });
  it("is taken back once it has left the screen, leaving the ordinary pay", () => {
    const s = business();
    extra(s);
    person(s).bons = bonus(500);
    confirm(s);
    const id = s.run!.id!;
    assert.equal(undoExtra(s, id).ok, false);
    generateFor(s, "main");
    confirm(s);
    assert.equal(applyStp(s, "file", { runs: [id] }, who).ok, true);
    assert.equal(undoExtra(s, id).ok, false);
    applyStp(s, "unfile", { run: id }, who);
    assert.equal(undoExtra(s, s.run!.id!).ok, false);
    assert.equal(undoExtra(s, id).ok, true);
    assert.deepEqual(person(s).rec!.slips!.map((x) => !!x.extra), [false]);
  });
  it("changing the pay frequency waits until it is done", () => {
    const s = business();
    extra(s);
    const bad = applySetting(s, "calendar", { id: "main", freq: "weekly", ...own }, newId);
    assert.equal(bad.ok, false);
    assert.equal(applySetting(s, "calendar", { id: "main", freq: "fortnightly", start: "2026-11-30", pay: "2026-12-16" }, newId).ok, true);
    assert.equal(s.settings.start, "2026-11-16");
    assert.deepEqual(s.settings.back, { start: "2026-11-30", pay: "2026-12-16" });
  });
});

describe("deduction options", () => {
  const line = (item: string) => ({ id: "t1", kind: "ded", type: "Car lease", calc: "fixed", units: 0, value: 100, desc: "", item }) as never;
  const add = (s: AppState, more: object) => {
    assert.equal(applySetting(s, "item", { kind: "ded", name: "Car lease", ...more }, () => "i1").ok, true);
    person(s).rec = { template: [line("i1")] };
    return payg(person(s), compute(person(s), s.settings), s.settings);
  };
  it("reduces super only when it says so", () => {
    const plain = add(business(), { tax: false });
    const less = add(business(), { tax: false, noSuper: true });
    assert.equal(plain.sup - less.sup, 12);
    assert.equal(plain.tax, less.tax);
  });
  it("is in W1 or out of it, whatever it does to the tax", () => {
    const w1 = (more: object) => add(business(), more).w1;
    const gross = w1({ tax: false, noW1: false });
    assert.equal(gross - w1({ tax: false, noW1: true }), 100);
    assert.equal(w1({ tax: true, noW1: false }), gross);
    assert.equal(gross - w1({ tax: true, noW1: true }), 100);
  });
});

/** Mia's pay confirmed, with a bonus, annual leave and a sacrifice into her fund. */
function paid(): AppState {
  const s = business();
  const e = person(s);
  e.hrs = { ...emptyHours(), ord: 60.8, al: 15.2, ot1: 2 };
  e.bons = bonus(200);
  e.allow = { laundry: 2 };
  e.rec = { template: [{ id: "t1", kind: "super", type: "Pre-tax voluntary contribution (RESC)", calc: "fixed", units: 0, value: 50, desc: "" } as never] };
  person(s, "E002").inc = false;
  generateFor(s, "main");
  confirm(s);
  return s;
}

describe("the report to the ATO", () => {
  it("splits the pay into the ATO's parts, which add up to it", () => {
    const s = paid();
    const slip = person(s).rec!.slips![0];
    const r = stpReportOf(s, s.run!.id!, who.abn)!;
    const [p] = r.payees;
    assert.equal(p.ytdGross, slip.gross);
    const amt = (c: string) => p.parts.find((x) => x.code === c)?.amt ?? 0;
    assert.equal(amt("BC"), 200);
    assert.equal(amt("A:LD"), 2.5);
    assert.equal(amt("SS:S"), 50);
    assert.ok(amt("OT") > 0 && amt("LO") > 0);
    assert.equal(r.w1, slip.gross - 50);
    assert.equal(p.ytdResc, 50);
    assert.equal(p.ytdSuper, slip.sup);
  });
  it("adds up the year, and never holds a TFN", () => {
    const s = paid();
    const first = person(s).rec!.slips![0];
    extra(s);
    person(s).bons = bonus(500);
    confirm(s);
    const r = stpReportOf(s, s.run!.id!, who.abn)!;
    assert.equal(r.payees[0].gross, 500);
    assert.equal(r.payees[0].ytdGross, Math.round((first.gross + 500) * 100) / 100);
    assert.equal(JSON.stringify(r).includes(person(s).tfn.replace(/\s/g, "")), false);
    assert.equal(stpReportRows(r)[0].length, stpReportRows(r)[1].length);
  });
  it("special leave is reported as gross pay", () => {
    const s = business();
    person(s).hrs = { ...emptyHours(), ord: 68.4, fdv: 7.6 };
    generateFor(s, "main");
    confirm(s);
    const slip = person(s).rec!.slips![0];
    assert.deepEqual(slip.stp, { G: slip.gross });
  });
  it("has to be complete and declared before it is ready to lodge", () => {
    const s = paid();
    const id = s.run!.id!;
    const report = () => stpReportOf(s, id, who.abn)!;
    assert.ok(report().problems.some((p) => p.tab === "setup"));
    assert.equal(applyStp(s, "ready", { run: id, declared: true }, who).ok, false);
    assert.equal(applyStp(s, "payer", { contact: "Sam", phone: "1", email: "x", branch: "1" }, who).ok, false);
    assert.equal(applyStp(s, "payer", { contact: "Sam Lee", phone: "03 9000 0000", email: "sam@example.com", branch: "1", by: "employer" }, who).ok, true);
    const e = person(s);
    e.started = "2025-01-06";
    e.fund ||= "A fund";
    e.rec!.employment = { payee: "employee", income: "SAW", country: "", abn: "", group: "", holiday: "", holidays: false, approveLeave: false, approveTimes: false, leaveBy: "", timesBy: "" };
    e.personal = { salutation: "", first: "Mia", middle: "", last: "Nguyen", dob: "1994-07-13", gender: "", addr1: "1 Smith St", addr2: "", suburb: "Fitzroy", state: "VIC", postcode: "3065", mobile: "", phone: "", ename: "", erel: "", ephone: "", eemail: "" };
    assert.deepEqual(report().problems, []);
    assert.equal(applyStp(s, "ready", { run: id }, who).ok, false);
    assert.equal(applyStp(s, "ready", { run: id, declared: true }, who).ok, true);
    assert.equal(payRunsOf(s)[0].ready, true);
    assert.equal(s.stp!.payer!.branch, "001");
    assert.equal(applyStp(s, "file", { runs: [id] }, who).ok, true);
    assert.deepEqual([payRunsOf(s)[0].ready, !!payRunsOf(s)[0].filed], [false, true]);
  });
  it("the tax treatment code follows the tax answers", () => {
    const e = { ...person(business()), rec: undefined, resident: true, tft: true, help: false, medicare: "none" } as unknown as Employee;
    const code = (part: object) => taxTreatmentOf({ ...e, ...part } as Employee, "2026-12-02");
    assert.equal(code({}), "RTXXXX");
    assert.equal(code({ tft: false, help: true }), "RNSXXX");
    assert.equal(code({ medicare: "half" }), "RTXXHX");
    assert.equal(code({ resident: false, tft: false }), "FFXXXX");
    assert.equal(code({ tfn: "" }), "NAXXXX");
    assert.equal(code({ rec: { employment: { payee: "contractor", income: "LAB" } } }), "DZXXXX");
  });
  it("what only the firm uses doesn't reach the staff portal", () => {
    const s = paid();
    const text = JSON.stringify(portalPageOf(s, person(s), "2026-12-11" as never));
    assert.equal(/"stp"|"taxable"|"account"/.test(text), false);
  });
});

describe("the ledger journal", () => {
  const codes = { wages: "600", superExp: "610", payg: "630", super: "822", payable: "824" };
  it("balances, with what is owed on the right", () => {
    const s = paid();
    s.settings.org = { accounts: codes, logo: "", salary: false, basis: true };
    const slip = person(s).rec!.slips![0];
    const j = journalOf(s, payRunOf(s, s.run!.id!)!);
    const of = (code: string) => j.lines.filter((l) => l.code === code).reduce((x, l) => x + l.debit - l.credit, 0);
    const cents = (x: number) => Math.round(x * 100);
    assert.equal(cents(of("600")), cents(slip.gross));
    assert.equal(cents(of("610")), cents(slip.sup));
    assert.equal(cents(of("630")), -cents(slip.tax));
    assert.equal(cents(of("822")), -cents(slip.sup + 50));
    assert.equal(cents(of("824")), -cents(slip.net));
    assert.equal(cents(j.lines.reduce((x, l) => x + l.debit - l.credit, 0)), 0);
    assert.deepEqual(j.missing, []);
  });
  it("says what has no account", () => {
    const s = paid();
    const j = journalOf(s, payRunOf(s, s.run!.id!)!);
    assert.deepEqual(j.missing.map((m) => m.what).sort(), ["PAYG tax", "Superannuation expense", "Superannuation payable", "Wages", "Wages payable"]);
  });
  it("is marked as entered, which a pay run tab can't undo", () => {
    const s = paid();
    const id = s.run!.id!;
    const is = (x: string) => x === id;
    assert.equal(applyJournal(s, "enter", { run: "nope" }, who, is).ok, false);
    assert.equal(applyJournal(s, "enter", { run: id }, who, is).ok, true);
    const tab = stateForBrowser(structuredClone(s));
    assert.equal(tab.books, undefined);
    assert.deepEqual(keepServerOwned(tab, s).books, s.books);
    assert.equal(applyJournal(s, "unenter", { run: id }, who, is).ok, true);
    assert.equal(s.books, undefined);
  });
});
