/** What someone is paid when they leave (2026-12-11): the figures here are worked out by hand. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyTab, compute, defaultState, emptyHours, employeeTabsOf, finalTax, keepServerOwned, noticeWeeks, openCalendarId, payg, payInputsOf, portalPageOf, redundancyWeeks, sealRun, stateForBrowser, stpReportOf, suggestFinal, syncPayslips,
  type AppState, type Employee, type FinalPay, type PayLine, type Payslip,
} from "../server/payroll/index.ts";
import { generateFor, includedIds } from "../src/state/transitions.ts";

const ctx = { today: "2026-12-11", now: "2026-12-11T00:00:00Z", who: "Sam", newId: () => "f1" };
const person = (s: AppState, id = "E001"): Employee => s.emps.find((e) => e.id === id)!;
/** One employee, paid weekly: 38 hours at $40. */
function office(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "weekly", start: "2026-12-07", pay: "2026-12-16" });
  for (const e of s.emps) e.inc = e.id === "E001";
  const e = person(s);
  Object.assign(e, { type: "ft", basis: "hourly", hourly: 40, hpw: 38, resident: true, tft: true, help: true, medicare: "", started: "2022-01-10", loadOn: true, loadPct: 17.5, hrs: { ...emptyHours(), ord: 38 }, allow: {}, bons: [] });
  delete (e as { pay?: unknown }).pay;
  e.personal = { ...e.personal, dob: "1990-05-01" } as Employee["personal"];
  return s;
}
const line = (k: string, amt: number): PayLine => ({ k, l: k, h: 0, pct: 0, rate: 0, amt, ote: false, kind: "item", allowed: true, why: "", extra: 0, expr: "" });
const pay = (over: Partial<FinalPay> = {}): FinalPay => ({ id: "f", on: "2026-12-11", reason: "Resigned or retired", al: 0, load: false, lsl: 0, notice: 0, red: 0, genuine: false, ...over });
const tax = (f: FinalPay, lines: PayLine[], over: Partial<Parameters<typeof finalTax>[0]> = {}) =>
  finalTax({ f, lines, pay: "2026-12-16", ppy: 52, started: "2022-01-10", dob: "1990-05-01", resident: true, noTfn: null, normal: 1000, taxOf: (x) => Math.floor(x * 0.3), income: 50_000, ...over });

describe("tax on a final pay", () => {
  it("unused leave: the extra tax a year's pays would have, times the pays", () => {
    // $5,200 / 52 = $100 a pay; tax on $1,100 is $330, on $1,000 $300; $30 x 52 = $1,560
    assert.equal(tax(pay(), [line("fin-al", 5200)]).tax, 1560);
    // under $300, never over 32%: $250 / 52 = $4; 1004 x 0.3 = 301; $1 x 52 = $52, and 32% is $80
    assert.equal(tax(pay(), [line("fin-al", 250)]).tax, 52);
    // a steep step: $10 more tax x 52 = $520, so 32% of $250 = $80
    assert.equal(tax(pay(), [line("fin-al", 250)], { taxOf: (x) => (x > 1000 ? 310 : 300) }).tax, 80);
    // genuine redundancy: 32% of $5,200 = $1,664, lump sum A
    const r = tax(pay({ reason: "Redundancy", genuine: true }), [line("fin-al", 5200)]);
    assert.deepEqual([r.tax, r.lumpA, r.leave], [1664, true, 5200]);
    // no TFN: 47% of $5,200.50 = 2,444.2 -> $2,444
    assert.equal(tax(pay(), [line("fin-al", 5200.5)], { noTfn: 47 }).tax, 2444);
  });

  it("notice: 32%, or 17% from 60, and 47% over the cap", () => {
    const n = [line("fin-not", 10_000)];
    assert.deepEqual([tax(pay({ reason: "Dismissed" }), n).tax, tax(pay({ reason: "Dismissed" }), n).etpO], [3200, 10_000]);
    // 60 on 30 June 2027, the end of the financial year
    assert.equal(tax(pay(), n, { dob: "1967-06-30" }).tax, 1700);
    assert.equal(tax(pay(), n, { dob: "1967-07-01" }).tax, 3200);
    assert.equal(tax(pay(), n, { resident: false }).tax, 3000);
    assert.equal(tax(pay(), n, { noTfn: 45 }).tax, 4500);
    // $176,000 already paid this year: $4,000 at 32% and $6,000 at 47% = 1,280 + 2,820
    assert.equal(tax(pay(), n, { income: 176_000 }).tax, 4100);
    assert.match(tax(pay(), n, { dob: undefined }).missing, /date of birth/);
  });

  it("a genuine redundancy is tax free up to its limit, with the notice in it", () => {
    // four whole years: $13,598 + 4 x $6,801 = $40,802 free; $50,000 + $4,000 less that = $13,198 at 32% = 4,223.36
    const r = tax(pay({ reason: "Redundancy", genuine: true }), [line("fin-not", 4000), line("fin-red", 50_000)]);
    assert.deepEqual([r.free, r.etpR, r.etpO, r.tax, r.etpTax], [40_802, 13_198, 0, 4223, 4223]);
    // not genuine: nothing free
    assert.deepEqual([tax(pay({ reason: "Redundancy" }), [line("fin-red", 50_000)]).free, tax(pay({ reason: "Redundancy" }), [line("fin-red", 50_000)]).tax], [0, 16_000]);
    // past 67, and with no start date
    assert.equal(tax(pay({ reason: "Redundancy", genuine: true }), [line("fin-red", 50_000)], { dob: "1959-01-01" }).free, 0);
    assert.match(tax(pay({ reason: "Redundancy", genuine: true }), [line("fin-red", 50_000)], { started: "" }).missing, /start date/);
    // last financial year's limits: $13,100 + 4 x $6,552 = $39,308
    assert.equal(tax(pay({ reason: "Redundancy", genuine: true, on: "2026-06-12" }), [line("fin-red", 50_000)], { pay: "2026-06-17" }).free, 39_308);
  });
});

describe("what is suggested", () => {
  it("notice and redundancy by length of service", () => {
    assert.deepEqual([0, 1, 3, 5].map((y) => noticeWeeks(y, 30)), [1, 2, 3, 4]);
    assert.deepEqual([noticeWeeks(1, 50), noticeWeeks(2, 46), noticeWeeks(5, 45)], [2, 3, 4]);
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20].map(redundancyWeeks), [0, 4, 6, 7, 8, 10, 11, 13, 14, 16, 12, 12]);
  });
  it("leave left on the last day, without leave booked after it", () => {
    const types = [{ key: "al", method: "fixed", hours: 0, fullWeek: 38, opening: 100, payOut: false, on: "2026-01-01" }] as never;
    const requests = [["2026-03-02", 20], ["2026-12-21", 30]].map(([start, total], i) => ({ id: String(i), kind: "leave", key: "al", start, end: start, total, hours: [total], status: "approved" })) as never;
    const x = { e: { type: "ft", hpw: 38 } as const, on: "2026-12-11", started: "2022-01-10", types, requests, slips: [] };
    assert.deepEqual(suggestFinal({ ...x, reason: "Resigned or retired" }), { al: 80, lsl: 0, notice: 0, red: 0 });
    assert.deepEqual(suggestFinal({ ...x, reason: "Redundancy" }), { al: 80, lsl: 0, notice: 3, red: 8 });
    assert.equal(suggestFinal({ ...x, reason: "Transferred" }).al, 0);
    assert.deepEqual(suggestFinal({ ...x, e: { type: "cas", hpw: 0 }, reason: "Redundancy" }), { al: 0, lsl: 0, notice: 0, red: 0 });
  });
});

describe("a final pay in a pay run", () => {
  const end = (s: AppState, over: Record<string, unknown> = {}) => applyTab(s, "E001", "end", { on: "2026-12-11", reason: "Resigned or retired", al: "50", load: true, notice: "1", ...over }, ctx);

  it("is checked, and a leaver with one is in the next run", () => {
    const s = office();
    assert.deepEqual((end(s, { al: "x", notice: "99" }) as { fieldErrors: unknown }).fieldErrors, { al: ["Enter a number of 0 or more."], notice: ["That is over 52. Check it."] });
    assert.equal(person(s).inc, true);
    assert.equal(end(s).ok, true);
    assert.deepEqual(person(s).rec!.final, { id: "f1", on: "2026-12-11", reason: "Resigned or retired", al: 50, load: true, lsl: 0, notice: 38, red: 0, genuine: false });
    assert.equal(person(s).inc, false);
    assert.deepEqual(includedIds(s), ["E001"]);
    // nothing typed, nothing to pay
    const t = office();
    end(t, { al: "", notice: "" });
    assert.deepEqual(includedIds(t), []);
    const d = office();
    end(d, { reason: "Deceased" });
    assert.equal(person(d).rec!.final, undefined);
  });

  it("is paid on top of their hours, with its own tax, and super on the notice only", () => {
    const s = office();
    const before = payg(person(s), compute(person(s), s.settings), s.settings);
    end(s);
    const c = compute(person(s), s.settings);
    const p = payg(person(s), c, s.settings);
    // 38 x $40 = $1,520; 50 x $40 = $2,000 + 17.5% = $350; notice 38 x $40 = $1,520
    assert.deepEqual(c.items.map((x) => [x.k, x.amt]), [["fin-al", 2000], ["fin-load", 350], ["fin-not", 1520]]);
    assert.equal(c.gross, 5390);
    assert.equal(p.superBase, 3040);
    assert.equal(p.sup, 364.8);
    assert.equal(p.taxable, 1520);
    // the ordinary pay's tax is what it was; the notice is 32% of $1,520 = $486
    assert.equal(p.final!.etpTax, 486);
    assert.equal(p.tax, before.tax + p.final!.tax);
    // leave: $2,350 / 52 = $45 a pay. Scale 2 from 1 July 2026, with no study loan:
    const weekly = (g: number) => payg({ ...person(s), help: false, hrs: { ...emptyHours(), ord: 0 }, rec: undefined, pay: undefined } as Employee, { ...c, all: [], items: [], gross: g, ote: 0 }, s.settings).tax;
    assert.equal(p.final!.tax - p.final!.etpTax, (weekly(1565) - weekly(1520)) * 52);
    assert.equal(p.w1, 5390);
    assert.equal(p.net, Math.round((5390 - p.tax) * 100) / 100);
    const part = p.parts.find((x) => x.k === "final")!;
    assert.equal(part.amt, p.final!.tax);
  });

  it("is paid once: the payslip says so, and the next run leaves them out", () => {
    const s = office();
    end(s);
    generateFor(s, openCalendarId(s));
    Object.assign(s.run!, { status: "gross", confirmed: { E001: true } });
    sealRun(s);
    syncPayslips(s);
    const slip = person(s).rec!.slips![0] as Payslip;
    assert.equal(slip.final!.id, "f1");
    assert.equal(slip.took!.al, 50);
    assert.equal(slip.gross, 5390);
    assert.equal(slip.stp!.LU, 2350);
    assert.equal(slip.stp!["E:O"], 1520);
    assert.equal(slip.stp!["T:E"], 486);
    assert.equal(slip.stp!.G, 1520);
    assert.equal(payInputsOf(person(s)).final, undefined);
    assert.equal(employeeTabsOf(s, person(s)).finalPaid, true);
    // in the browser too, where the next run is made
    const b = JSON.parse(JSON.stringify(stateForBrowser(s))) as AppState;
    assert.ok(person(b).pay!.final, "the confirmed run on the screen still shows what it paid");
    generateFor(b, openCalendarId(b), { freq: "weekly", start: "2026-12-14", pay: "2026-12-23" });
    assert.deepEqual(b.run!.ids, []);
    assert.equal(person(keepServerOwned(b, s)).rec!.final!.id, "f1");
    const r = stpReportOf(s, s.run!.id!, null as never);
    if (r) assert.equal(r.w1, 5390);
    assert.ok(!JSON.stringify(portalPageOf(s, person(s), ctx.today)).includes('"free"'));
  });

  it("a run that starts after they left pays nothing else", () => {
    const s = office();
    end(s);
    s.settings.start = "2026-12-14";
    s.settings.pay = "2026-12-23";
    generateFor(s, openCalendarId(s));
    const c = compute(person(s), s.settings);
    assert.equal(person(s).hrs.ord, 0);
    assert.equal(c.gross, 3870);
    assert.deepEqual(c.checks.map((x) => x.t), ["info"]);
  });

  it("waits for the run their last day is in", () => {
    const s = office();
    end(s, { on: "2026-12-18" });
    assert.equal(compute(person(s), s.settings).gross, 1520);
    assert.deepEqual(includedIds(s), ["E001"]);
  });

  it("can be changed or removed, and goes when they come back", () => {
    const s = office();
    assert.equal(applyTab(s, "E001", "final", { al: "10" }, ctx).ok, false);
    end(s);
    assert.equal(applyTab(s, "E001", "final", { al: "10" }, ctx).ok, true);
    assert.deepEqual([person(s).rec!.final!.al, person(s).rec!.final!.notice], [10, 0]);
    assert.equal(applyTab(s, "E001", "final", {}, ctx).ok, false);
    assert.equal(applyTab(s, "E001", "final-remove", {}, ctx).ok, true);
    assert.equal(person(s).rec!.final, undefined);
    end(s);
    applyTab(s, "E001", "rejoin", {}, ctx);
    assert.equal(person(s).rec?.final, undefined);
  });
});
