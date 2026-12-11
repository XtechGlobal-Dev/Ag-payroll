/**
 * The pay run and payslip screens laid out as Xero's (2026-12-11): what is typed for one pay alone, who is in the
 * run, its history, going back to draft, and what is left to set up for super.
 * Mia (E001) is paid fortnightly: 76 hours at $32.00 = $2,432.00, and nothing else unless a test adds it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compute, defaultState, emptyHours, keepServerOwned, logSave, noteRun, openCalendarId, payg, payInto, payPeopleOf, payRunsOf, revertRun, RUN_NOTE_MAX, runLogOf, sealRun, stateForBrowser, superSetupOf, syncPayslips,
  type AppState, type Employee, type TemplateLine,
} from "../server/payroll/index.ts";
import { addOnce, dropLine, generateExtra, generateFor, putLineBack, resetPayslip, setInRun, setOnce, setTaxMore } from "../src/state/transitions.ts";

const person = (s: AppState, id = "E001"): Employee => s.emps.find((e) => e.id === id)!;
const pay = (s: AppState, id = "E001") => payg(person(s, id), compute(person(s, id), s.settings), s.settings);
const gross = (s: AppState, id = "E001") => compute(person(s, id), s.settings).gross;
function draft(change?: (s: AppState) => void): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" });
  for (const e of s.emps) {
    e.hrs = { ...emptyHours(), ord: e.id === "E001" ? 76 : 20 };
    e.allow = {};
    e.bons = [];
    e.inc = e.id === "E001" || e.id === "E002";
  }
  change?.(s);
  generateFor(s, openCalendarId(s));
  s.sel = "E001";
  return s;
}
const confirm = (s: AppState) => {
  Object.assign(s.run!, { status: "gross", confirmed: Object.fromEntries(s.run!.ids.map((id) => [id, true])) });
  sealRun(s);
  syncPayslips(s);
};
const union: TemplateLine = { id: "t1", kind: "ded", type: "Union fees/subscriptions", calc: "fixed", value: 14.5, units: 0, desc: "" };
const withUnion = (s: AppState) => void (person(s).rec = { ...person(s).rec, template: [union] });
const ids = (s: AppState) => s.run!.ids;

describe("lines for one pay alone", () => {
  it("a deduction comes off the net pay: 2,432.00 - tax - 20.00", () => {
    const s = draft();
    const before = pay(s);
    assert.equal(gross(s), 2432);
    addOnce(s, "ded", "Union fees/subscriptions");
    setOnce(s, person(s).once![0].id, { value: 20 });
    assert.equal(pay(s).tax, before.tax);
    assert.equal(pay(s).net, before.net - 20);
    dropLine(s, person(s).once![0].id);
    assert.equal(person(s).once, undefined);
    assert.equal(pay(s).net, before.net);
  });
  it("a pay item adds its units at its own rate, or the one typed: 3 x $15 = $45, then 3 x $20 = $60", () => {
    const s = draft((x) => void (x.settings.items = [{ id: "i1", kind: "earn", name: "Tool allowance", how: "unit", rate: 15, ote: true, tax: true, account: "" }] as never));
    addOnce(s, "earn", "Tool allowance", "i1");
    const id = person(s).once![0].id;
    setOnce(s, id, { units: 3 });
    assert.equal(gross(s), 2432 + 45);
    setOnce(s, id, { calc: "rate", value: 20 });
    assert.equal(gross(s), 2432 + 60);
  });
  it("a pay template's line can be left out and put back, and the template stays", () => {
    const s = draft(withUnion);
    const net = pay(s).net;
    dropLine(s, "t1");
    assert.deepEqual(person(s).skip, ["t1"]);
    assert.equal(pay(s).net, net + 14.5);
    putLineBack(s, "t1");
    assert.equal(person(s).skip, undefined);
    assert.equal(pay(s).net, net);
    assert.deepEqual(person(s).rec!.template, [union]);
  });
  it("they are gone in the next pay run", () => {
    const s = draft(withUnion);
    addOnce(s, "reimb", "Travel costs");
    dropLine(s, "t1");
    setTaxMore(s, 50);
    confirm(s);
    generateFor(s, openCalendarId(s), { freq: "fortnightly", start: "2026-11-30", pay: "2026-12-16" });
    for (const k of ["once", "skip", "taxMore"] as const) assert.equal(person(s)[k], undefined);
  });
});

describe("the tax adjustment", () => {
  it("is dollars more or less, and never takes the tax below nothing or over the pay", () => {
    const s = draft();
    const { tax } = pay(s);
    setTaxMore(s, 30);
    assert.equal(pay(s).tax, tax + 30);
    assert.equal(pay(s).parts.find((x) => x.k === "typed")!.amt, 30);
    setTaxMore(s, -10.5);
    assert.equal(pay(s).tax, tax - 10.5);
    setTaxMore(s, -99999);
    assert.equal(pay(s).tax, 0);
    setTaxMore(s, 99999);
    assert.equal(pay(s).tax, 2432);
    assert.equal(pay(s).net, 0);
    setTaxMore(s, 0);
    assert.equal("taxMore" in person(s), false);
  });
  it("is not read as their usual tax for the year", () => {
    const s = draft();
    const year = pay(s).yearTax;
    setTaxMore(s, 30);
    assert.equal(pay(s).yearTax, year);
  });
});

describe("who is in the run", () => {
  it("takes someone out and back in, in the same order", () => {
    const s = draft();
    s.run!.confirmed.E001 = true;
    setInRun(s, "E001", false);
    assert.deepEqual(ids(s), ["E002"]);
    assert.equal(s.run!.confirmed.E001, undefined);
    setInRun(s, "E001", true);
    assert.deepEqual(ids(s), ["E001", "E002"]);
    assert.equal(gross(s), 2432);
  });
  it("someone who joins an unscheduled run starts at nothing, and gets their hours back when they leave", () => {
    const s = draft();
    generateExtra(s, "main", ["E001"], { start: "2026-11-16", pay: "2026-12-10" });
    setInRun(s, "E002", true);
    assert.equal(person(s, "E002").hrs.ord, 0);
    setInRun(s, "E002", false);
    assert.equal(person(s, "E002").hrs.ord, 20);
  });
  it("does nothing to a confirmed run", () => {
    const s = draft();
    confirm(s);
    setInRun(s, "E001", false);
    assert.deepEqual(ids(s), ["E001", "E002"]);
  });
});

describe("Reset payslip", () => {
  it("goes back to their usual pay with what was typed gone", () => {
    const s = draft(withUnion);
    const start = pay(s).net;
    const e = person(s);
    e.hrs.ord = 12;
    e.hrs.sat = 5;
    addOnce(s, "ded", "Union fees/subscriptions");
    dropLine(s, "t1");
    setTaxMore(s, 80);
    resetPayslip(s, "E001");
    assert.equal(person(s).hrs.ord, 76);
    assert.equal(person(s).hrs.sat, 0);
    assert.equal(pay(s).net, start);
    assert.ok(s.run!.edited?.E001);
  });
  it("keeps approved leave once: 7.6 hours of it and 68.4 worked", () => {
    const s = draft((x) => void (person(x).rec = { ...person(x).rec, leave: { types: [], requests: [{ id: "r1", kind: "leave", key: "pl", start: "2026-11-17", end: "2026-11-17", desc: "", hours: [7.6], total: 7.6, status: "approved", by: "Sam", on: "2026-11-17" }] } } as never));
    for (let i = 0; i < 2; i++) {
      assert.equal(person(s).hrs.pl, 7.6);
      assert.equal(Math.round(person(s).hrs.ord! * 100) / 100, 68.4);
      resetPayslip(s, "E001");
    }
  });
});

describe("a pay run's history", () => {
  const ctx = { now: "2026-12-11T02:00:00.000Z", who: "Sam" };
  const what = (s: AppState) => runLogOf(s, s.run!.id!).map((x) => x.what);
  it("is kept by the server, through a confirm and a revert to draft", () => {
    const s = defaultState();
    const before = { run: null, parked: undefined };
    Object.assign(s, draft());
    logSave(before, s, ctx);
    assert.deepEqual(what(s), ["Pay run created"]);
    logSave(JSON.parse(JSON.stringify(s)), s, ctx);
    assert.deepEqual(what(s), ["Pay run created"]);
    const was = JSON.parse(JSON.stringify(s)) as AppState;
    confirm(s);
    logSave(was, s, ctx);
    assert.deepEqual(what(s), ["Pay run confirmed", "Pay run created"]);
    const id = s.run!.id!;
    assert.equal(revertRun(s, id).ok, true);
    assert.notEqual(s.run!.id, id);
    logSave({ run: s.run, parked: undefined }, s, ctx);
    assert.deepEqual(what(s), ["Pay run confirmed", "Pay run created"]);
  });
  it("never comes from the browser", () => {
    const s = draft();
    assert.equal(noteRun(s, s.run!.id!, "  Checked   with Mia ", ctx).ok, true);
    const b = JSON.parse(JSON.stringify(stateForBrowser(s))) as AppState;
    assert.equal(b.runLog, undefined);
    b.runLog = { x: [{ at: "", by: "Nobody", what: "Note", text: "made up" }] };
    const saved = keepServerOwned(b, s);
    assert.deepEqual(runLogOf(saved, s.run!.id!)[0], { at: ctx.now, by: "Sam", what: "Note", text: "Checked with Mia" });
    assert.equal(saved.runLog!.x, undefined);
  });
  it("a note needs words, and not too many", () => {
    const s = draft();
    assert.equal(noteRun(s, s.run!.id!, "   ", ctx).ok, false);
    assert.equal(noteRun(s, s.run!.id!, "x".repeat(RUN_NOTE_MAX + 1), ctx).ok, false);
  });
});

describe("Revert to draft", () => {
  it("takes the payslips back, and only the open run can", () => {
    const s = draft();
    confirm(s);
    const id = s.run!.id!;
    assert.equal(payRunsOf(s).filter((r) => r.status === "confirmed").length, 1);
    generateFor(s, openCalendarId(s), { freq: "fortnightly", start: "2026-11-30", pay: "2026-12-16" });
    const no = revertRun(s, id);
    assert.ok(!no.ok && /Another pay run/.test(no.error));
    assert.equal(revertRun(s, "nothing").ok, false);
  });
});

describe("where the pay goes", () => {
  it("fixed amounts first, the rest to the main account, with the numbers masked", () => {
    const s = draft();
    const e = person(s);
    e.bank = { name: "Mia Chen", bsb: "062000", account: "12345678" };
    e.rec = { ...e.rec, banks: [{ id: "b1", text: "", name: "Savings", bsb: "012003", account: "99887766", amount: 250 }] };
    const { into } = payPeopleOf(s).E001;
    assert.equal(JSON.stringify(into).includes("12345678"), false);
    assert.deepEqual(payInto(into, 1000).map((x) => [x.name, x.amount]), [["Savings", 250], ["Mia Chen", 750]]);
    assert.deepEqual(payInto([], 1000), []);
  });
  it("family violence leave is never among the leave it names", () => {
    const s = draft();
    person(s).rec = { ...person(s).rec, leave: { types: [{ key: "al", method: "none" }, { key: "fdv", method: "none" }], requests: [] } } as never;
    assert.deepEqual(payPeopleOf(s).E001.leave.map((t) => t.key), ["al"]);
  });
});

describe("setting up super payments", () => {
  it("says what the business and its people have still to give", () => {
    const s = draft();
    const none = superSetupOf(s, { abn: null });
    assert.deepEqual([none.abn, none.contact, none.account], [true, true, true]);
    assert.deepEqual(none.people.map((x) => x.id), ["E001", "E002"]);
    s.settings.payFrom = { name: "Us", bsb: "062000", account: "12345678", bank: "CBA", userId: "", text: "", balance: false };
    s.stp = { ...s.stp, payer: { contact: "Sam Jones", phone: "0390000000", email: "pay@example.com" } } as never;
    const done = superSetupOf(s, { abn: "51 824 753 556" });
    assert.deepEqual([done.abn, done.contact, done.account], [false, false, false]);
  });
});
