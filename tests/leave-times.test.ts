/**
 * Leave, timesheets, public holidays and pay frequencies, and what each puts in a pay run (2026-12-11).
 * The sample business is paid fortnightly from Mon 16 Nov 2026, so its open pay period ends Sun 29 Nov.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applySetting, applySheet, applyTab, bringIn, calendarOf, calendarsOf, defaultState, emptyHours, holidaysIn, leaveBalance, leaveStage, leavePeriods, missingNow, missingSheets, periodOf,
  readHours, sheetFileOf, sheetsPageOf, showSheetHours, stateForBrowser, syncPayslips, takeOutAll, waitingOf, type AppState, type Employee,
} from "../server/payroll/index.ts";
import { generateFor } from "../src/state/transitions.ts";

let n = 0;
const newId = () => `x${++n}`;
const ctx = { today: "2026-11-20", now: "2026-11-20T01:00:00Z", who: "Sam", newId };
const person = (s: AppState, id: string): Employee => s.emps.find((e) => e.id === id)!;
/** A draft run for Mia (full-time, 76 hours a fortnight, $32 an hour) and Leo (part-time), nothing else on it. */
function business(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" });
  for (const e of s.emps) e.hrs = { ...emptyHours(), ord: e.id === "E001" ? 76 : 40 };
  s.run = { id: "r1", ids: ["E001", "E002"], status: "draft", confirmed: {} };
  return s;
}
type Op = Parameters<typeof applyTab>[2];
const tab = (s: AppState, id: string, op: string, data: unknown) => applyTab(s, id, op as Op, data as never, ctx as never);
const annual = (s: AppState, id: string, opening = "40") => tab(s, id, "leave-type", { key: "al", method: "fixed", hours: "152", opening, payOut: true });
const ask = (s: AppState, id: string, start: string, end: string, hours: string[], review = false) => tab(s, id, "leave-request", { kind: "leave", key: "al", start, end, hours, desc: "", review });
const requests = (s: AppState, id: string) => person(s, id).rec!.leave!.requests;
/** Confirms the run and keeps its payslips, as a save does. */
const confirm = (s: AppState) => {
  Object.assign(s.run!, { status: "gross", confirmed: Object.fromEntries(s.run!.ids.map((id) => [id, true])) });
  syncPayslips(s);
};

describe("leave goes into the pay run", () => {
  it("approved leave puts its hours on, takes them off ordinary hours and un-confirms the person", () => {
    const s = business();
    annual(s, "E001");
    s.run!.confirmed.E001 = true;
    assert.equal(ask(s, "E001", "2026-11-18", "2026-11-19", ["15.2"]).ok, true);
    assert.deepEqual([person(s, "E001").hrs.al, person(s, "E001").hrs.ord], [15.2, 60.8]);
    assert.equal(s.run!.confirmed.E001, undefined);
  });
  it("a request to review puts nothing in until it is approved, and rejecting it takes it out again", () => {
    const s = business();
    annual(s, "E001");
    ask(s, "E001", "2026-11-18", "2026-11-18", ["7.6"], true);
    const id = requests(s, "E001")[0].id;
    assert.equal(leaveStage(requests(s, "E001")[0], ctx.today), "review");
    assert.deepEqual([person(s, "E001").hrs.al, person(s, "E001").hrs.ord], [0, 76]);
    assert.equal(tab(s, "E001", "leave-approve", { id }).ok, true);
    assert.deepEqual([person(s, "E001").hrs.al, person(s, "E001").hrs.ord], [7.6, 68.4]);
    assert.equal(tab(s, "E001", "leave-reject", { id, reason: "" }).ok, true);
    assert.deepEqual([person(s, "E001").hrs.al, person(s, "E001").hrs.ord], [0, 76]);
  });
  it("only the hours of the open period go in: Thu 26 Nov to Wed 2 Dec is two days now, three in the next", () => {
    const s = business();
    annual(s, "E001");
    assert.deepEqual(leavePeriods(s.settings, "2026-11-26", "2026-12-02", 7.6).map((p) => p.hours), [15.2, 22.8]);
    ask(s, "E001", "2026-11-26", "2026-12-02", ["15.2", "22.8"]);
    assert.equal(person(s, "E001").hrs.al, 15.2);
    confirm(s);
    Object.assign(s.settings, { start: "2026-11-30", pay: "2026-12-16" });
    generateFor(s, "main");
    assert.equal(person(s, "E001").hrs.al, 22.8);
  });
  it("bringing in twice changes nothing the second time", () => {
    const s = business();
    annual(s, "E001");
    ask(s, "E001", "2026-11-18", "2026-11-18", ["7.6"]);
    assert.deepEqual(bringIn(s), []);
    assert.equal(person(s, "E001").hrs.al, 7.6);
    takeOutAll(s);
    assert.deepEqual([person(s, "E001").hrs.al, person(s, "E001").hrs.ord], [0, 76]);
  });
  it("a confirmed run is left alone, so leave approved after it is not yet paid", () => {
    const s = business();
    annual(s, "E001");
    confirm(s);
    ask(s, "E001", "2026-11-18", "2026-11-18", ["7.6"]);
    assert.equal(s.run!.status, "gross");
    assert.equal(person(s, "E001").hrs.al, 0);
    assert.equal(leaveStage(requests(s, "E001")[0], "2026-12-11", person(s, "E001").rec!.slips), "unpaid");
  });
  it("paid leave is taken, and the balance goes by the pay run: 40 + 152/26 - 7.6 = 38.2462", () => {
    const s = business();
    annual(s, "E001");
    ask(s, "E001", "2026-11-20", "2026-11-20", ["7.6"]);
    confirm(s);
    const e = person(s, "E001");
    assert.equal(leaveStage(requests(s, "E001")[0], "2026-12-11", e.rec!.slips), "taken");
    // on the last day of that pay period, so nothing is estimated by the calendar
    assert.equal(leaveBalance(e.rec!.leave!.types, e.rec!.leave!.requests, "al", "2026-11-29", e, "", e.rec!.slips), 38.2462);
  });
});

describe("public holidays", () => {
  it("New South Wales in 2026", () => {
    assert.deepEqual(holidaysIn("NSW", 2026).map((h) => h.date), ["2026-01-01", "2026-01-26", "2026-04-03", "2026-04-04", "2026-04-05", "2026-04-06", "2026-04-25", "2026-04-27", "2026-06-08", "2026-10-05", "2026-12-25", "2026-12-26", "2026-12-28"]);
  });
  it("one the firm adds goes on the pay of those who get it, as a day not worked", () => {
    const s = business();
    person(s, "E001").rec = { ...person(s, "E001").rec, employment: { payee: "employee", income: "SAW", country: "", abn: "", group: "", holiday: "NSW", holidays: true, approveLeave: false, approveTimes: false, leaveBy: "", timesBy: "" } };
    assert.equal(applySetting(s, "holiday", { name: "Show day", date: "2026-11-20", states: ["NSW"] }, newId).ok, true);
    assert.deepEqual([person(s, "E001").hrs.phnw, person(s, "E001").hrs.ord], [7.6, 68.4]);
    assert.equal(person(s, "E002").hrs.phnw, 0);
    assert.equal(applySetting(s, "holiday-remove", { date: "2026-11-20", state: "NSW" }, newId).ok, true);
    assert.deepEqual([person(s, "E001").hrs.phnw, person(s, "E001").hrs.ord], [0, 76]);
  });
  it("isn't counted in leave", () => assert.equal(leavePeriods({ freq: "fortnightly", start: "2026-11-16" }, "2026-12-24", "2026-12-25", 7.6, ["2026-12-25"])[0].hours, 7.6));
});

describe("timesheets", () => {
  const day = [8, 8, 8, 8, 8, 0, 0, 8, 8, 8, 8, 8, 0, 0].map(String);
  const make = (s: AppState, emp = "E002", start = "2026-11-16") => applySheet(s, "create", { emp, start }, ctx);
  it("reads hours as 7.5 or 7:30", () => {
    assert.deepEqual([readHours("7.5"), readHours("7:30"), readHours(""), readHours("25"), readHours("a")], [7.5, 7.5, null, NaN, NaN]);
    assert.equal(showSheetHours(7.5, true), "7:30");
  });
  it("an approved one replaces the hours in the pay run, and puts them back when it is a draft again", () => {
    const s = business();
    const made = make(s);
    assert.ok(made.ok && made.id);
    const id = made.ok ? made.id : "";
    assert.equal(applySheet(s, "approve", { id, lines: [{ key: "ord", hours: day }, { key: "sun", hours: ["", "", "", "", "", "", "4"] }] }, ctx).ok, true);
    assert.deepEqual([person(s, "E002").hrs.ord, person(s, "E002").hrs.sun], [80, 4]);
    assert.equal(applySheet(s, "draft", { id }, ctx).ok, true);
    assert.deepEqual([person(s, "E002").hrs.ord, person(s, "E002").hrs.sun], [40, 0]);
  });
  it("is processed once the pay run is confirmed, and can't be changed then", () => {
    const s = business();
    const made = make(s);
    const id = made.ok ? made.id! : "";
    applySheet(s, "approve", { id, lines: [{ key: "ord", hours: day }] }, ctx);
    confirm(s);
    assert.equal(sheetFileOf(s, id)!.stage, "processed");
    assert.equal(applySheet(s, "delete", { id }, ctx).ok, false);
  });
  it("refuses a second one for the period, a day that doesn't start one, over 24 hours, and none at all", () => {
    const s = business();
    const made = make(s);
    const id = made.ok ? made.id! : "";
    assert.equal(make(s).ok, false);
    assert.equal(make(s, "E002", "2026-12-01").ok, false);
    assert.equal(applySheet(s, "save", { id, lines: [{ key: "ord", hours: ["20"] }, { key: "sat", hours: ["5"] }] }, ctx).ok, false);
    assert.equal(applySheet(s, "submit", { id }, ctx).ok, false);
  });
  it("a change to an approved one makes it a draft again", () => {
    const s = business();
    const made = make(s);
    const id = made.ok ? made.id! : "";
    applySheet(s, "approve", { id, lines: [{ key: "ord", hours: day }] }, ctx);
    applySheet(s, "save", { id, lines: [{ key: "ord", hours: ["8"] }] }, ctx);
    assert.equal(sheetFileOf(s, id)!.stage, "draft");
    assert.equal(person(s, "E002").hrs.ord, 40);
  });
  it("misses people paid by the hour who have none, not the salaried", () => {
    const s = business();
    make(s);
    const names = missingSheets(sheetsPageOf(s, ctx.today), "2026-11-16", "2026-11-29")!.map((p) => p.id);
    assert.ok(names.includes("E003") && !names.includes("E001") && !names.includes("E002"));
    assert.equal(missingSheets(sheetsPageOf(s, ctx.today), "2026-11-17", "2026-11-29"), null);
    // with no dates chosen: the pay period everyone is in now
    assert.deepEqual(missingNow(sheetsPageOf(s, ctx.today), ctx.today).map((m) => [m.who.id, m.start, m.pay]), names.map((id) => [id, "2026-11-16", "2026-12-02"]));
  });
  it("each row has its pay day, and the hours they usually work", () => {
    const s = business();
    make(s);
    Object.assign(person(s, "E002"), { hpw: 24 });
    const [row] = sheetsPageOf(s, ctx.today).rows;
    assert.deepEqual([row.pay, row.usual, row.type], ["2026-12-02", 48, "Part-time"]);
    // the next fortnight is paid a fortnight later
    applySheet(s, "create", { emp: "E001", start: "2026-11-30" }, ctx);
    assert.equal(sheetsPageOf(s, ctx.today).rows.find((r) => r.emp === "E001")!.pay, "2026-12-16");
    Object.assign(person(s, "E002"), { type: "cas" });
    assert.equal(sheetsPageOf(s, ctx.today).rows.find((r) => r.emp === "E002")!.usual, null);
  });
});

describe("several pay frequencies", () => {
  const add = (s: AppState) => applySetting(s, "calendar", { name: "Office", freq: "monthly", start: "2026-12-01", pay: "2026-12-15" }, newId);
  it("adds one; everyone stays on the first until they are moved", () => {
    const s = business();
    assert.equal(add(s).ok, true);
    assert.deepEqual(calendarsOf(s).map((c) => c.name), ["Fortnightly", "Office"]);
    assert.equal(calendarOf(s, person(s, "E001")).name, "Fortnightly");
  });
  it("a pay run on one pays only its people, with its dates", () => {
    const s = business();
    add(s);
    const office = s.calendars![1].id;
    person(s, "E002").cal = office;
    generateFor(s, office);
    assert.deepEqual(s.run!.ids, ["E002"]);
    assert.deepEqual([s.settings.freq, s.settings.start, s.settings.pay], ["monthly", "2026-12-01", "2026-12-15"]);
    const main = s.calendars![0];
    assert.deepEqual([main.freq, main.start], ["fortnightly", "2026-11-16"]);
    generateFor(s, main.id);
    assert.equal(s.run!.ids.includes("E002"), false);
    assert.equal(s.settings.start, "2026-11-16");
  });
  it("one with people on it, or the one on screen, can't be removed", () => {
    const s = business();
    add(s);
    const [main, office] = s.calendars!;
    assert.equal(applySetting(s, "calendar-remove", { id: main.id }, newId).ok, false);
    person(s, "E002").cal = office.id;
    assert.equal(applySetting(s, "calendar-remove", { id: office.id }, newId).ok, false);
    delete person(s, "E002").cal;
    assert.equal(applySetting(s, "calendar-remove", { id: office.id }, newId).ok, true);
  });
  it("a month from the 1st", () => assert.deepEqual(periodOf({ freq: "monthly", start: "2026-12-01" }, "2027-02-10"), { start: "2027-02-01", end: "2027-02-28" }));
});

describe("pay items", () => {
  it("needs a name of its own and, for earnings, an amount", () => {
    const s = business();
    const item = (d: object) => applySetting(s, "item", { kind: "earn", name: "Tool money", as: "ord", how: "unit", rate: "25", ote: true, tax: true, ...d }, newId).ok;
    assert.deepEqual([item({ rate: "" }), item({ name: "Saturday" }), item({ kind: "x" }), item({}), item({})], [false, false, false, true, false]);
    assert.equal(s.settings.items!.length, 1);
  });
});

describe("the next pay run", () => {
  const slips = (s: AppState, id: string) => (person(s, id).rec?.slips ?? []).map((x) => x.start);
  const next = { freq: "fortnightly" as const, start: "2026-11-30", pay: "2026-12-16" };
  it("keeps the confirmed run's payslips", () => {
    const s = business();
    confirm(s);
    generateFor(s, "main", next);
    syncPayslips(s);
    assert.deepEqual(slips(s, "E001"), ["2026-11-16"]);
    assert.deepEqual([s.settings.start, s.settings.pay, s.run!.status], ["2026-11-30", "2026-12-16", "draft"]);
    confirm(s);
    assert.deepEqual(slips(s, "E001"), ["2026-11-30", "2026-11-16"]);
  });
  it("the same period again replaces its payslips", () => {
    const s = business();
    confirm(s);
    generateFor(s, "main", { ...next, start: "2026-11-16" });
    syncPayslips(s);
    assert.deepEqual(slips(s, "E001"), []);
  });
  it("another pay frequency's run leaves them alone, though it starts the same day, and the paid one waits on its next period", () => {
    const s = business();
    applySetting(s, "calendar", { name: "Office", freq: "monthly", start: "2026-11-16", pay: "2026-12-15" }, newId);
    const office = s.calendars![1].id;
    person(s, "E002").cal = office;
    s.run!.ids = ["E001"];
    confirm(s);
    generateFor(s, office);
    syncPayslips(s);
    assert.deepEqual(slips(s, "E001"), ["2026-11-16"]);
    assert.deepEqual([s.calendars![0].start, s.calendars![0].pay], ["2026-11-30", "2026-12-16"]);
  });
  it("new dates on Payroll settings put a confirmed run away with its payslips kept", () => {
    const s = business();
    confirm(s);
    const save = (start: string, pay: string) => applySetting(s, "calendar", { id: "main", name: "Fortnightly", freq: "fortnightly", start, pay }, newId);
    // what the page shows is the next period, so saving it as it is changes nothing
    assert.equal(save("2026-11-30", "2026-12-16").ok, true);
    assert.equal(s.run!.status, "gross");
    assert.equal(save("2026-12-07", "2026-12-23").ok, true);
    syncPayslips(s);
    assert.equal(s.run, null);
    assert.deepEqual(slips(s, "E001"), ["2026-11-16"]);
  });
  it("leave that was never paid goes in it when asked, once", () => {
    const s = business();
    annual(s, "E001");
    confirm(s);
    ask(s, "E001", "2026-11-18", "2026-11-18", ["7.6"]);
    const id = requests(s, "E001")[0].id;
    const late = (on: boolean) => applyTab(s, "E001", "leave-late", { id, on }, { ...ctx, today: "2026-12-11" });
    generateFor(s, "main", next);
    assert.equal(person(s, "E001").hrs.al, 0);
    assert.equal(late(true).ok, true);
    assert.deepEqual([person(s, "E001").hrs.al, person(s, "E001").hrs.ord], [7.6, 68.4]);
    assert.equal(late(false).ok, true);
    assert.deepEqual([person(s, "E001").hrs.al, person(s, "E001").hrs.ord], [0, 76]);
    late(true);
    confirm(s);
    assert.equal(leaveStage(requests(s, "E001")[0], "2026-12-11", person(s, "E001").rec!.slips), "taken");
    assert.equal(late(false).ok, false);
    // the hours come off the balance once: 40 + 2 x 5.8462 (152 / 26) - 7.6
    const e = person(s, "E001");
    assert.equal(leaveBalance(e.rec!.leave!.types, e.rec!.leave!.requests, "al", "2026-12-13", e, "", e.rec!.slips), 44.0924);
    generateFor(s, "main", { freq: "fortnightly", start: "2026-12-14", pay: "2026-12-30" });
    assert.equal(person(s, "E001").hrs.al, 0);
  });
  it("and once too on the pay run screen, which never gets the payslips", () => {
    const s = business();
    annual(s, "E001");
    confirm(s);
    ask(s, "E001", "2026-11-18", "2026-11-18", ["7.6"]);
    applyTab(s, "E001", "leave-late", { id: requests(s, "E001")[0].id, on: true }, { ...ctx, today: "2026-12-11" });
    const b = stateForBrowser(s);
    generateFor(b, "main", next);
    assert.equal(person(b, "E001").hrs.al, 7.6);
    b.run!.status = "gross";
    generateFor(b, "main", { freq: "fortnightly", start: "2026-12-14", pay: "2026-12-30" });
    assert.equal(person(b, "E001").hrs.al, 0);
  });
});

describe("the Overview's waiting for approval", () => {
  it("lists leave saved for review and timesheets sent in, until they are settled", () => {
    const s = business();
    annual(s, "E001");
    ask(s, "E001", "2026-11-18", "2026-11-18", ["7.6"], true);
    const made = applySheet(s, "create", { emp: "E002", start: "2026-11-16" }, ctx);
    const id = made.ok ? made.id! : "";
    applySheet(s, "submit", { id, lines: [{ key: "ord", hours: ["8"] }] }, ctx);
    const w = waitingOf(s);
    assert.deepEqual([w.leave.length, w.sheets.length], [1, 1]);
    assert.match(w.leave[0].line, /7\.6 h$/);
    tab(s, "E001", "leave-approve", { id: requests(s, "E001")[0].id });
    applySheet(s, "approve", { id, lines: [{ key: "ord", hours: ["8"] }] }, ctx);
    assert.deepEqual(waitingOf(s), { leave: [], sheets: [] });
  });
});
