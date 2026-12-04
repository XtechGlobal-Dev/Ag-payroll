/**
 * Gross pay, worked out by hand from the award percentages (General Retail Industry Award 2020 defaults in
 * server/payroll/award.ts): permanent ord 100, eve 125, sat 125, sun 150, ph 225, ot first 3 hrs 150, after 200;
 * casual ord 125, sat 150, sun 175. Annual leave loading 17.5%. Paid leave at the base rate.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compute, defaultState, emptyHours, listEmployees, summariseRun, type Employee, type Hours, type PayFrequency, type Settings } from "../server/payroll/index.ts";

const settings = (freq: PayFrequency = "weekly"): Settings => ({ ...defaultState().settings, freq });

function emp(over: Partial<Omit<Employee, "hrs">> = {}, hrs: Partial<Hours> = {}): Employee {
  return {
    id: "T1", name: "Test Person", title: "", type: "ft", cls: "Retail Employee Level 1", basis: "hourly", salary: 0, hourly: 40, hpw: 38,
    loadOn: true, loadPct: 17.5, allow: {}, bons: [], tfn: "123456782", resident: true, tft: true, help: false, medicare: "none", fund: "", member: "", shown: [],
    ...over,
    hrs: { ...emptyHours(), ...hrs },
  };
}

const amount = (e: Employee, s: Settings, k: string) => compute(e, s).all.find((l) => l.k === k)?.amt ?? 0;

describe("gross pay with leave", () => {
  it("4 days worked + 1 day annual leave at $40: 1,216 + 304 + loading 53.20 = 1,573.20", () => {
    const s = settings();
    const e = emp({}, { ord: 30.4, al: 7.6 });
    const c = compute(e, s);
    assert.equal(amount(e, s, "ord"), 1216); // 30.4 x 40
    assert.equal(amount(e, s, "al"), 304); // 7.6 x 40
    assert.equal(amount(e, s, "load"), 53.2); // 304 x 17.5%
    assert.equal(c.gross, 1573.2);
    assert.equal(c.ote, 1573.2);
    assert.equal(c.nonOte, 0);
  });

  it("the double-counted week pays a day twice (38 + 7.6 = 1,877.20), which is why the check warns", () => {
    const c = compute(emp({}, { ord: 38, al: 7.6 }), settings());
    assert.equal(c.gross, 1877.2); // 1,520 + 304 + 53.20
    assert.equal(c.checks[0].t, "warn");
  });

  it("a leave week pays the same as a worked week, plus the loading", () => {
    const worked = compute(emp({}, { ord: 38 }), settings()).gross;
    const leave = compute(emp({}, { ord: 30.4, al: 7.6 }), settings()).gross;
    assert.equal(worked, 1520);
    assert.equal(+(leave - worked).toFixed(2), 53.2);
  });

  it("no loading when the employee isn't eligible", () => {
    assert.equal(compute(emp({ loadOn: false }, { ord: 30.4, al: 7.6 }), settings()).gross, 1520);
  });

  it("personal leave has no loading", () => {
    assert.equal(compute(emp({}, { ord: 30.4, pl: 7.6 }), settings()).gross, 1520);
  });

  it("unpaid leave pays $0 but still counts towards the week", () => {
    const c = compute(emp({}, { ord: 30.4, ul: 7.6 }), settings());
    assert.equal(c.gross, 1216);
    assert.equal(c.counted, 38);
    assert.equal(c.checks[0].t, "ok");
  });

  it("overtime on top: 3 hrs at 150% + 1 hr at 200% = 260, no super", () => {
    const c = compute(emp({}, { ord: 30.4, al: 7.6, ot1: 3, ot2: 1 }), settings());
    assert.equal(c.gross, 1833.2); // 1,573.20 + 180 + 80
    assert.equal(c.ote, 1573.2);
    assert.equal(c.nonOte, 260);
  });

  it("penalty rates: Saturday 125%, Sunday 150%, public holiday 225%", () => {
    const s = settings();
    const e = emp({}, { ord: 14.8, sat: 7.6, sun: 7.6, phw: 7.6 });
    assert.equal(amount(e, s, "sat"), 380); // 7.6 x 50
    assert.equal(amount(e, s, "sun"), 456); // 7.6 x 60
    assert.equal(amount(e, s, "phw"), 684); // 7.6 x 90
    assert.equal(compute(e, s).gross, 2112); // 592 + 380 + 456 + 684
  });

  it("part-time $33: 16 weekday + 4 evening (125%) + 4 personal leave = 825", () => {
    const c = compute(emp({ type: "pt", hpw: 24, hourly: 33 }, { ord: 16, eve: 4, pl: 4 }), settings());
    assert.equal(c.gross, 825); // 528 + 165 + 132
    assert.equal(c.checks[0].t, "ok");
  });

  it("casual $30: weekday 125%, Saturday 150%, Sunday 175% = 1,425", () => {
    const c = compute(emp({ type: "cas", hpw: 0, hourly: 30, loadOn: false }, { ord: 20, sat: 8, sun: 6 }), settings());
    assert.equal(c.gross, 1425); // 750 + 360 + 315
  });

  it("casuals get no annual leave pay", () => {
    const e = emp({ type: "cas", hpw: 0, hourly: 30 }, { ord: 20, al: 8 });
    assert.equal(amount(e, settings(), "al"), 0);
    assert.equal(compute(e, settings()).gross, 750);
  });

  it("salaried weekly $79,040 (= $40/hr): a leave day keeps the salary plus loading", () => {
    const c = compute(emp({ basis: "salary", salary: 79040 }, { ord: 30.4, al: 7.6 }), settings());
    assert.equal(c.base, 40);
    assert.equal(c.gross, 1573.2);
    assert.equal(c.sal?.ok, true);
  });

  it("salaried monthly $63,232: base $32.00, month of 164.67 ordinary hrs", () => {
    const c = compute(emp({ basis: "salary", salary: 63232 }, { ord: 164.67 }), settings("monthly"));
    assert.equal(c.base, 32);
    assert.equal(c.expected, 164.67);
    assert.equal(c.checks[0].t, "ok");
  });

  it("bonus is paid and counts for super", () => {
    const c = compute(emp({ bons: [{ t: "perf", how: "amt", amt: 300, pct: 5, sales: 0, thr: 0, mon: 12 }] }, { ord: 38 }), settings());
    assert.equal(c.gross, 1820);
    assert.equal(c.ote, 1820);
  });
});

describe("sample data (regression: the figures the pay run screen shows)", () => {
  const st = defaultState(); // fortnightly
  const g = (id: string) => compute(st.emps.find((e) => e.id === id)!, st.settings);

  // Rule changed with the Classic artifact (2026-12-02): the samples now carry its allowances and bonuses.
  // Before: Mia $3,048.80 (OTE $2,840.80), Leo $1,485.00, Priya $2,040.00. Each part is worked by hand in tests/extras.test.ts.
  it("Mia Chen $3,160.30 (super on $2,872.80, no super $287.50)", () => {
    const c = g("E001");
    assert.equal(c.gross, 3160.3); // 3,048.80 + first aid 32 + meal 23 + laundry 12.50 + vehicle 44
    assert.equal(c.ote, 2872.8); // 2,840.80 + first aid 32
    assert.equal(c.nonOte, 287.5); // 208 overtime + 79.50 expense allowances
  });
  it("Leo Park $1,885.00 (1,485 + $400 commission, super applies)", () => {
    const c = g("E002");
    assert.equal(c.gross, 1885);
    assert.equal(c.ote, 1885);
  });
  it("Zara Ali $1,425.00", () => assert.equal(g("E003").gross, 1425));
  it("Priya Shah $2,108.00 (leading hand: base $30 + $1.00 = $31)", () => {
    const c = g("E004");
    assert.equal(c.base, 31);
    assert.equal(c.gross, 2108); // 60 x 31 + 8 LSL x 31 + 8 unpaid x 0
  });
  it("dashboard breakdown adds up to gross for everyone", () => {
    const run = summariseRun(st);
    for (const e of run.employees) {
      const sum = +(e.parts.ordinary + e.parts.penalty + e.parts.overtime + e.parts.other).toFixed(2);
      assert.equal(sum, e.gross, e.name);
    }
    assert.equal(run.totals.gross, +listEmployees(st).reduce((s, e) => s + compute(e, st.settings).gross, 0).toFixed(2));
  });
});
