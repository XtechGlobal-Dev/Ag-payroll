/**
 * What an employee's own page adds to their pay (2026-12-11): the Taxes tab, contractors and the pay template.
 * Hand-worked. The tax cases marked "ATO" are the worked examples printed in the 2026 instrument (F2026L00716).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compute, defaultState, payg, superHoliday, type Computation, type Employee, type EmploymentRecord, type PayFrequency, type Settings, type TaxRecord, type TemplateLine } from "../server/payroll/index.ts";

const settings = (freq: PayFrequency = "weekly", pay = "2026-12-02"): Settings => ({ ...defaultState().settings, pay, freq });
const gross = (amount: number, ote = amount): Computation => ({ gross: amount, ote, all: [], ppy: 52 }) as unknown as Computation;
const TAX: TaxRecord = { exemption: "", variation: false, variationPct: 0, scale: "regular", scaleDetail: "", offset: 0, extra: 0, loadingSuper: false };
const person = (tax: Partial<TaxRecord> = {}, over: Partial<Employee> = {}): Employee => {
  const e = defaultState().emps.find((x) => x.id === "E001")!;
  return { ...e, ...over, rec: { ...e.rec, ...over.rec, tax: { ...TAX, ...tax } } };
};
const work = (income: string, payee: EmploymentRecord["payee"] = "employee"): EmploymentRecord => ({ payee, income, country: "", abn: "", group: "", holiday: "", holidays: false, approveLeave: false, approveTimes: false, leaveBy: "", timesBy: "" });
const taxOf = (e: Employee, amount: number, s = settings()) => payg(e, gross(amount), s);
const line = (over: Partial<TemplateLine>): TemplateLine => ({ id: "t1", kind: "ded", type: "Union fees/subscriptions", calc: "fixed", value: 0, units: 0, desc: "", ...over });
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("study and training loans (Schedule 8)", () => {
  const loan = (p: ReturnType<typeof payg>) => p.parts.find((x) => x.k === "stsl")?.amt ?? 0;
  it("ATO: $2,608.36 a week with the threshold, $193 more", () => {
    const p = taxOf(person({}, { help: true }), 2608.36);
    assert.equal(loan(p), 193);
    assert.equal(p.tax, p.baseTax + 193);
  });
  it("ATO: $4,409.75 a fortnight with the threshold, $260", () => assert.equal(loan(taxOf(person({}, { help: true }), 4409.75, settings("fortnightly"))), 260));
  it("ATO: $10,627.88 a month without it, $979", () => assert.equal(loan(taxOf(person({}, { help: true, tft: false }), 10627.88, settings("monthly"))), 979));
  it("nothing under $1,337 a week, and 10% of everything from $3,577: 0.10 x 4,000.99 = $400", () => {
    assert.equal(loan(taxOf(person({}, { help: true }), 1336)), 0);
    assert.equal(loan(taxOf(person({}, { help: true }), 4000)), 400);
  });
  it("none with no TFN", () => assert.deepEqual(taxOf(person({}, { help: true, tfn: "" }), 3000).parts, []));
  it("a pay day before the table says so and takes none", () => {
    const p = taxOf(person({}, { help: true }), 3000, settings("weekly", "2025-09-01"));
    assert.equal(loan(p), 0);
    assert.match(p.missing, /study loan/);
  });
});

describe("the other scales", () => {
  it("ATO: seniors on $662.95 a week: single $2, illness-separated $6, couple $21", () => {
    for (const [scaleDetail, tax] of [["single", 2], ["illness", 6], ["couple", 21]] as const) assert.equal(taxOf(person({ scale: "seniors", scaleDetail }), 662.95).tax, tax);
  });
  it("seniors, single, full and half Medicare exemption on $1,000: 0.4277 x 1,000.99 - 314.6971 = $113", () => {
    for (const medicare of ["full", "half"] as const) assert.equal(taxOf(person({ scale: "seniors", scaleDetail: "single" }, { medicare }), 1000).tax, 113);
  });
  it("ATO: horticulture on $231.50: $30 resident, $69 foreign resident, $108 with no TFN", () => {
    assert.equal(taxOf(person({ scale: "horticulture" }, { tft: false }), 231.5).tax, 30);
    assert.equal(taxOf(person({ scale: "horticulture" }, { resident: false }), 231.5).tax, 69);
    assert.equal(taxOf(person({ scale: "horticulture" }, { tfn: "" }), 231.5).tax, 108);
  });
  it("ATO: a performer on $500.35 x 2 a week, threshold claimed: $83", () => assert.equal(taxOf(person({ scale: "actors", scaleDetail: "three" }), 1000.7).tax, 83));
  it("promotional work is 20%", () => assert.equal(taxOf(person({ scale: "actors", scaleDetail: "promo" }), 1000).tax, 200));
  it("a variation takes its percent, and no loan or offset", () => {
    const p = taxOf(person({ variation: true, variationPct: 12.5, scale: "", extra: 20 }, { help: true }), 3000);
    assert.equal(p.tax, 375);
    assert.deepEqual(p.parts, []);
  });
});

describe("working holiday makers (Schedule 15)", () => {
  const whm = (amt: number, paid: { pay: string; gross: number }[] = [], over: Partial<Employee> = {}) =>
    taxOf(person({}, { ...over, rec: { employment: work("WHM"), slips: paid.map((x) => ({ ...x, start: x.pay, end: x.pay, run: x.pay })) as never } }), amt);
  it("ATO: $680.70 is $102 and $2,825.75 is $424 at 15%", () => {
    assert.equal(whm(680.7).tax, 102);
    assert.equal(whm(2825.75).tax, 424);
  });
  it("ATO: $8,173.20 at 30%, once $45,001 was paid this year: $2,452", () => assert.equal(whm(8173.2, [{ pay: "2026-09-01", gross: 45001 }]).tax, 2452));
  it("last financial year's pay doesn't count", () => assert.equal(whm(680.7, [{ pay: "2026-06-30", gross: 90000 }]).tax, 102));
  it("no TFN: 45%, cents dropped", () => assert.equal(whm(680.7, [], { tfn: "" }).tax, 306));
});

describe("offsets and extra tax", () => {
  it("ATO: an offset of $1,645 takes $63 off a fortnight, and $1,365 takes $113 off a month", () => {
    assert.equal(taxOf(person({ offset: 1645 }), 3000, settings("fortnightly")).parts[0].amt, -63);
    assert.equal(taxOf(person({ offset: 1365 }), 6000, settings("monthly")).parts[0].amt, -113);
  });
  it("never more than the tax, and not without the threshold", () => {
    assert.equal(taxOf(person({ offset: 50000 }), 1000).tax, 0);
    assert.deepEqual(taxOf(person({ offset: 1645 }, { tft: false }), 1000).parts, []);
  });
  it("ATO: $563 a week with $50 extra: $33 + $50 = $83", () => assert.equal(taxOf(person({ extra: 50 }), 563).tax, 83));
});

describe("no TFN, with an exemption", () => {
  it("a pensioner is taxed as if they gave one", () => assert.equal(taxOf(person({ exemption: "pensioner" }, { tfn: "" }), 1000).tax, 138));
  it("waiting for one counts for 28 days from the day it was said", () => {
    const at = (exemptOn: string) => taxOf(person({ exemption: "awaiting", exemptOn }, { tfn: "" }), 1000).tax;
    assert.equal(at("2026-11-04"), 138);
    assert.equal(at("2026-11-03"), 470);
  });
  it("under 18: nothing up to $350 a week, then 47%; an adult gets 47%", () => {
    const kid = (amt: number, dob: string) => taxOf(person({ exemption: "under18" }, { tfn: "", personal: { dob } as never }), amt).tax;
    assert.equal(kid(350, "2010-01-01"), 0);
    assert.equal(kid(351, "2010-01-01"), 164); // 164.97, cents dropped
    assert.equal(kid(350, "2008-12-02"), 164); // 18 on the pay day: 164.50
  });
});

describe("contractors", () => {
  const contractor = (income: string, template: TemplateLine[] = []) => person({}, { rec: { employment: work(income, "contractor"), template } });
  it("no tax and no super for a non-employee, and no W1", () => {
    const p = taxOf(contractor("NON"), 1000);
    assert.deepEqual([p.tax, p.sup, p.net, p.w1], [0, 0, 1000, 0]);
  });
  it("labour hire is taxed; super only when their pay template has a line for it", () => {
    assert.deepEqual([taxOf(contractor("LAB"), 1000).tax, taxOf(contractor("LAB"), 1000).sup], [138, 0]);
    assert.equal(taxOf(contractor("LAB", [line({ kind: "super", type: "Superannuation guarantee (SG)", calc: "sg" })]), 1000).sup, 120);
  });
});

describe("the pay template", () => {
  const pay = (template: TemplateLine[], amount = 1000, s = settings()) => payg(person({}, { rec: { template } }), gross(amount), s);
  it("a deduction after tax comes off the net pay only", () => {
    const p = pay([line({ value: 20 })]);
    assert.deepEqual([p.taxable, p.tax, p.post, p.net, p.w1], [1000, 138, 20, 842, 1000]);
  });
  it("one before tax lowers the tax: $200 off leaves $800, taxed at $83", () => {
    // Scale 2, less than 865: 0.1790 x 800.99 - 60.8377 = 82.54
    const p = pay([line({ type: "Other pre-tax deductions", value: 200 })]);
    assert.deepEqual([p.taxable, p.tax, p.net, p.w1], [800, 83, 717, 800]);
  });
  it("percents: before tax is of the gross, after tax is of what is left", () => {
    assert.equal(pay([line({ calc: "pre", value: 10 })]).post, 100);
    assert.equal(pay([line({ calc: "post", value: 10 })]).post, 86.2); // 10% x (1,000 - 138)
  });
  it("never takes more than there is", () => assert.equal(pay([line({ value: 5000 })]).net, 0));
  it("a reimbursement is added to the net pay, with no tax or super", () => {
    const p = pay([line({ kind: "reimb", type: "Travel costs", value: 45.5 })]);
    assert.deepEqual([p.tax, p.sup, p.net], [138, 120, 907.5]);
  });
  it("super: sacrificed comes off before tax, their own after it, the employer's extra on top", () => {
    const p = pay([
      line({ kind: "super", type: "Pre-tax voluntary contribution (RESC)", value: 200 }),
      line({ kind: "super", type: "Post-tax voluntary contribution (employee)", value: 50 }),
      line({ kind: "super", type: "Additional employer contribution (RESC)", calc: "pct", value: 3 }),
    ]);
    // the guarantee is still 12% of the full $1,000
    assert.deepEqual([p.taxable, p.tax, p.net, p.sup, p.moreSuper], [800, 83, 667, 120, 280]);
    assert.equal(p.cost, 1150); // 1,000 + 120 + 30
  });
  it("a super guarantee line can pay more than 12%, never less", () => {
    const sg = (calc: string, value: number) => pay([line({ kind: "super", type: "Superannuation guarantee (SG)", calc, value })]).sup;
    assert.deepEqual([sg("sg", 0), sg("pct", 15), sg("pct", 5)], [120, 150, 120]);
  });
  it("nothing on a pay with no earnings", () => assert.deepEqual(pay([line({ value: 20 }), line({ kind: "reimb", value: 10 })], 0).adds, []));
  it("earnings lines go into the gross: 2 hours at their own $40, and a fixed pay item with no tax or super", () => {
    const s = { ...defaultState().settings, items: [{ id: "i1", kind: "earn" as const, name: "Tools", how: "fixed" as const, rate: 30, ote: false, tax: false, account: "" }] };
    const e = defaultState().emps[0];
    const c0 = compute(e, s);
    const withLines = { ...e, rec: { ...e.rec, template: [line({ id: "a", kind: "earn", type: "Saturday", calc: "rate", value: 40, units: 2 }), line({ id: "b", kind: "earn", type: "Tools", item: "i1", calc: "award", units: 1 })] } };
    const c = compute(withLines, s);
    assert.equal(Math.round((c.gross - c0.gross) * 100) / 100, 110);
    assert.equal(payg(withLines, c, s).noWhAmt - payg(e, c0, s).noWhAmt, 30);
  });
});

describe("when super is due (Payday Super)", () => {
  it("a public holiday for the whole of any one state isn't a business day: paid Thu 30 Jul 2026, due Tue 11 Aug", () => {
    assert.ok(superHoliday("2026-08-03")); // the NT's Picnic Day
    assert.equal(day(taxOf(person(), 1000, settings("weekly", "2026-07-30")).superDue), "2026-08-11");
  });
  it("over Christmas: paid Wed 23 Dec 2026, due Wed 6 Jan 2027", () => assert.equal(day(taxOf(person(), 1000, settings("weekly", "2026-12-23")).superDue), "2027-01-06"));
});
