/**
 * Allowances, bonus types and the leading hand all-purpose allowance (Gross Pay Run Classic artifact), worked out
 * by hand from the default rates in server/payroll/award.ts:
 * leading hand $38/week (all-purpose, ÷ 38 into the hourly rate), first aid $16/week, cold work $0.70/hr (both OTE);
 * overtime meal $23, laundry $1.25/shift capped at $6.25/week, vehicle $0.88/km (no super).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compute,
  defaultState,
  emptyHours,
  stepStates,
  upgradeState,
  type AppState,
  type Bonus,
  type Employee,
  type Hours,
  type PayFrequency,
  type Settings,
} from "../server/payroll/index.ts";

const settings = (freq: PayFrequency = "weekly", over: Partial<Settings> = {}): Settings => ({ ...defaultState().settings, freq, ...over });

function emp(over: Partial<Omit<Employee, "hrs">> = {}, hrs: Partial<Hours> = {}): Employee {
  return {
    id: "T1", name: "Test Person", title: "", type: "ft", cls: "Retail Employee Level 1", basis: "hourly", salary: 0, hourly: 30, hpw: 38,
    loadOn: true, loadPct: 17.5, allow: {}, bons: [], tfn: "123456782", resident: true, tft: true, help: false, medicare: "none", fund: "", member: "", shown: [],
    ...over,
    hrs: { ...emptyHours(), ...hrs },
  };
}

const bonus = (b: Partial<Bonus>): Bonus => ({ t: "perf", how: "amt", amt: 0, pct: 5, sales: 0, thr: 0, mon: 12, ...b });
const line = (e: Employee, s: Settings, k: string) => compute(e, s).all.find((l) => l.k === k);

describe("allowances", () => {
  it("Mia's sample fortnight: first aid 2 x 16 = 32 (super), meal 23, laundry 10 x 1.25 = 12.50, vehicle 50 x 0.88 = 44 (no super)", () => {
    const s = settings("fortnightly");
    const e = emp({}, { ord: 76 });
    e.allow = { fa: 2, meal: 1, laundry: 10, car: 50 };
    const c = compute(e, s);
    assert.equal(line(e, s, "al-fa")?.amt, 32);
    assert.equal(line(e, s, "al-fa")?.ote, true);
    assert.equal(line(e, s, "al-meal")?.amt, 23);
    assert.equal(line(e, s, "al-laundry")?.amt, 12.5); // cap is 6.25 x 2 weeks = 12.50, not exceeded
    assert.equal(line(e, s, "al-car")?.amt, 44);
    assert.equal(c.gross, 2391.5); // 76 x 30 = 2,280 + 32 + 23 + 12.50 + 44
    assert.equal(c.ote, 2312); // 2,280 + 32
    assert.equal(c.nonOte, 79.5); // 23 + 12.50 + 44
  });

  it("laundry stops at $6.25 a week: 10 shifts in a weekly run pay 6.25, not 12.50", () => {
    const e = emp({}, { ord: 38 });
    e.allow = { laundry: 10 };
    const L = line(e, settings("weekly"), "al-laundry")!;
    assert.equal(L.amt, 6.25);
    assert.match(L.expr, /capped at \$6\.25 × 1 wks/);
  });

  it("monthly laundry cap is 6.25 x 52/12 weeks = 27.08", () => {
    const e = emp({}, { ord: 164.67 });
    e.allow = { laundry: 30 }; // 37.50 before the cap
    assert.equal(line(e, settings("monthly"), "al-laundry")?.amt, 27.08);
  });

  it("cold work 10 hrs x 0.70 = 7.00, counts for super", () => {
    const e = emp({}, { ord: 38 });
    e.allow = { cold: 10 };
    const L = line(e, settings(), "al-cold")!;
    assert.equal(L.amt, 7);
    assert.equal(L.ote, true);
  });

  it("a company rate replaces the default: first aid at $20 x 2 weeks = 40", () => {
    const e = emp({}, { ord: 38 });
    e.allow = { fa: 2 };
    assert.equal(line(e, settings("weekly", { allowRates: { fa: 20 } }), "al-fa")?.amt, 40);
  });

  it("no units, no line", () => {
    const c = compute(emp({ allow: { fa: 0 } }, { ord: 38 }), settings());
    assert.equal(c.allows.length, 0);
  });
});

describe("leading hand (all-purpose)", () => {
  it("adds 38 / 38 = $1.00 to the rate, so Saturday is 31 x 125% = 38.75: 30 x 31 + 8 x 38.75 = 1,240", () => {
    const s = settings();
    const e = emp({ allow: { lh: 1 } }, { ord: 30, sat: 8 });
    const c = compute(e, s);
    assert.equal(c.base0, 30);
    assert.equal(c.base, 31);
    assert.equal(line(e, s, "sat")?.rate, 38.75);
    assert.equal(c.gross, 1240);
    assert.equal(c.lhPaid, 40); // 30 x 1.00 + 8 x 1.00 x 125%
    assert.equal(c.allows.length, 0); // it's in the rate, not a separate line
  });

  it("lifts the casual loading too: (30 + 1) x 125% = 38.75 x 20 = 775", () => {
    const c = compute(emp({ type: "cas", hpw: 0, loadOn: false, allow: { lh: 1 } }, { ord: 20 }), settings());
    assert.equal(c.gross, 775);
  });

  it("always divides by 38, even for a part-timer on 20 hrs", () => {
    const c = compute(emp({ type: "pt", hpw: 20, allow: { lh: 1 } }, { ord: 20 }), settings());
    assert.equal(c.base, 31);
  });

  it("uses the company rate: $45.60 / 38 = $1.20", () => {
    const c = compute(emp({ allow: { lh: 1 } }, { ord: 38 }), settings("weekly", { allowRates: { lh: 45.6 } }));
    assert.equal(c.base, 31.2);
  });

  it("the salary check still compares against the salary ($79,040 weekly = $40/hr): passes", () => {
    const c = compute(emp({ basis: "salary", salary: 79040, allow: { lh: 1 } }, { ord: 38 }), settings());
    assert.equal(c.base, 41);
    assert.equal(c.gross, 1558); // 38 x 41
    assert.equal(c.sal?.ok, true); // 38 x 40 = 1,520 = 79,040 / 52
  });
});

describe("bonus types", () => {
  it("% of salary: 10% of $52,000 = 5,200; for 6 months, 2,600", () => {
    const s = settings();
    assert.equal(compute(emp({ basis: "salary", salary: 52000, bons: [bonus({ how: "pct", pct: 10 })] }, { ord: 38 }), s).bonuses[0].amt, 5200);
    const half = compute(emp({ basis: "salary", salary: 52000, bons: [bonus({ how: "pct", pct: 10, mon: 6 })] }, { ord: 38 }), s).bonuses[0];
    assert.equal(half.amt, 2600);
    assert.match(half.expr, /× 6 ÷ 12 months/);
  });

  it("% of salary for hourly staff uses rate x 52 x weekly hours: 30 x 52 x 20 = 31,200 x 5% = 1,560", () => {
    const c = compute(emp({ type: "pt", hpw: 20, bons: [bonus({ how: "pct", pct: 5 })] }, { ord: 20 }), settings());
    assert.equal(c.bonuses[0].amt, 1560);
  });

  it("casuals (no weekly hours) count 38: 30 x 52 x 38 = 59,280 x 5% = 2,964", () => {
    const c = compute(emp({ type: "cas", hpw: 0, loadOn: false, bons: [bonus({ how: "pct", pct: 5 })] }, { ord: 20 }), settings());
    assert.equal(c.bonuses[0].amt, 2964);
  });

  it("% of salary ignores the leading hand: still 59,280 x 5% = 2,964", () => {
    const c = compute(emp({ allow: { lh: 1 }, bons: [bonus({ how: "pct", pct: 5 })] }, { ord: 38 }), settings());
    assert.equal(c.bonuses[0].amt, 2964);
  });

  it("commission: (28,000 − 20,000) x 5% = 400, super applies", () => {
    const L = compute(emp({ bons: [bonus({ t: "comm", how: "comm", sales: 28000, thr: 20000, pct: 5 })] }, { ord: 38 }), settings()).bonuses[0];
    assert.equal(L.amt, 400);
    assert.equal(L.ote, true);
  });

  it("sales under the threshold pay nothing, so there is no line", () => {
    const c = compute(emp({ bons: [bonus({ t: "comm", how: "comm", sales: 15000, thr: 20000 })] }, { ord: 38 }), settings());
    assert.equal(c.bonuses.length, 0);
  });

  it("fixed amount pro-rated: $1,200 for 3 of 12 months = 300; blank months means 12", () => {
    assert.equal(compute(emp({ bons: [bonus({ amt: 1200, mon: 3 })] }, { ord: 38 }), settings()).bonuses[0].amt, 300);
    assert.equal(compute(emp({ bons: [bonus({ amt: 1200, mon: "" })] }, { ord: 38 }), settings()).bonuses[0].amt, 1200);
  });

  it("a bonus for overtime only gets no super", () => {
    const c = compute(emp({ bons: [bonus({ t: "ot", amt: 100 })] }, { ord: 38 }), settings());
    assert.equal(c.gross, 1240); // 1,140 + 100
    assert.equal(c.nonOte, 100);
  });

  it("a new bonus with a blank amount adds nothing", () => {
    const c = compute(emp({ bons: [bonus({ amt: "" })] }, { ord: 38 }), settings());
    assert.equal(c.bonuses.length, 0);
    assert.equal(c.gross, 1140);
  });

  it("an employee with only a bonus has step 5 done", () => {
    const e = emp({ bons: [bonus({ amt: 50 })] });
    assert.equal(stepStates(e, compute(e, settings()), null)[4], "done");
  });
});

describe("upgrading saved documents", () => {
  const legacy = (bonusAmt: number): AppState => {
    const s = defaultState();
    const e = s.emps[0] as Employee & { bonus?: number };
    delete (e as Partial<Employee>).allow;
    delete (e as Partial<Employee>).bons;
    e.bonus = bonusAmt;
    return s;
  };

  it("a single bonus amount becomes one performance bonus, and allowances start empty", () => {
    const e = upgradeState(legacy(300)).emps[0] as Employee & { bonus?: number };
    assert.deepEqual(e.bons, [{ t: "perf", how: "amt", amt: 300, pct: 5, sales: 0, thr: 0, mon: 12 }]);
    assert.deepEqual(e.allow, {});
    assert.equal("bonus" in e, false);
  });

  it("no bonus, no bonus line; sample allowances are never added to saved data", () => {
    const e = upgradeState(legacy(0)).emps[0];
    assert.deepEqual(e.bons, []);
    assert.deepEqual(e.allow, {});
  });

  it("current documents are left as they are", () => {
    const s = defaultState();
    const before = JSON.stringify(s);
    assert.equal(JSON.stringify(upgradeState(s)), before);
  });
});
