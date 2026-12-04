/**
 * Leave comes out of worked hours (server/payroll/leave.ts, applied by setLeaveHours in src/state/transitions.ts).
 * Every case goes through the real transition the screen uses, then the engine's own ordinary hours check.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compute, defaultState, emptyHours, leaveAdjustment, type Employee, type Hours, type LineKey, type PayFrequency, type Settings } from "../server/payroll/index.ts";
import { setLeaveHours } from "../src/state/transitions.ts";

const settings = (freq: PayFrequency = "weekly"): Settings => ({ ...defaultState().settings, freq });

function emp(over: Partial<Omit<Employee, "hrs">> = {}, hrs: Partial<Hours> = {}): Employee {
  return {
    id: "T1", name: "Test Person", title: "", type: "ft", cls: "Retail Employee Level 1", basis: "hourly", salary: 0, hourly: 40, hpw: 38,
    loadOn: true, loadPct: 17.5, allow: {}, bons: [], tfn: "123456782", resident: true, tft: true, help: false, medicare: "none", fund: "", member: "", shown: [],
    ...over,
    hrs: { ...emptyHours(), ...hrs },
  };
}

/** Do what the Leave step does: set (or remove) a leave line through the real transition. */
function enter(e: Employee, s: Settings, k: LineKey, v: number, remove = false): Employee {
  const state = { ...defaultState(), settings: s, emps: [structuredClone(e)], sel: e.id, run: null };
  setLeaveHours(state, k, v, remove);
  return state.emps[0];
}

/** Type a value one keystroke at a time, the way NumberInput reports it ("7" then "7.6"). */
function typeKeys(e: Employee, s: Settings, k: LineKey, text: string): Employee {
  let cur = e;
  for (let i = 1; i <= text.length; i++) cur = enter(cur, s, k, Math.max(0, parseFloat(text.slice(0, i)) || 0));
  return cur;
}

const check = (e: Employee, s: Settings) => {
  const c = compute(e, s);
  return { counted: c.counted, expected: c.expected, first: c.checks[0]?.t };
};

describe("leave comes out of worked hours", () => {
  it("full-time weekly: 38 worked + 7.6 annual leave becomes 30.4 + 7.6", () => {
    const s = settings("weekly");
    const after = enter(emp({}, { ord: 38 }), s, "al", 7.6);
    assert.equal(after.hrs.ord, 30.4);
    assert.equal(after.hrs.al, 7.6);
    assert.deepEqual(check(after, s), { counted: 38, expected: 38, first: "ok" });
  });

  it("full-time fortnightly: 76 worked + 7.6 leave becomes 68.4", () => {
    const s = settings("fortnightly");
    const after = enter(emp({}, { ord: 76 }), s, "al", 7.6);
    assert.equal(after.hrs.ord, 68.4);
    assert.deepEqual(check(after, s), { counted: 76, expected: 76, first: "ok" });
  });

  it("full-time monthly: expected 164.67 (38 x 52 / 12), leave comes off it", () => {
    const s = settings("monthly");
    const after = enter(emp({}, { ord: 164.67 }), s, "al", 7.6);
    assert.equal(after.hrs.ord, 157.07);
    assert.deepEqual(check(after, s), { counted: 164.67, expected: 164.67, first: "ok" });
  });

  it("part-time uses the agreed hours (20 a week, 40 a fortnight)", () => {
    const w = enter(emp({ type: "pt", hpw: 20 }, { ord: 20 }), settings("weekly"), "pl", 4);
    assert.equal(w.hrs.ord, 16);
    const f = enter(emp({ type: "pt", hpw: 20 }, { ord: 40 }), settings("fortnightly"), "pl", 8);
    assert.equal(f.hrs.ord, 32);
    assert.equal(check(f, settings("fortnightly")).first, "ok");
  });

  it("full-time with hours per week left at 0 still uses 38", () => {
    const after = enter(emp({ hpw: 0 }, { ord: 38 }), settings("weekly"), "al", 7.6);
    assert.equal(after.hrs.ord, 30.4);
  });

  it("casuals are never changed (no set hours)", () => {
    const s = settings("weekly");
    for (const k of ["al", "pl", "fdv", "lsl", "ul"] as LineKey[]) {
      const after = enter(emp({ type: "cas", hpw: 0, hourly: 30 }, { ord: 20 }), s, k, 8);
      assert.equal(after.hrs.ord, 20, `casual ${k}`);
    }
  });

  it("part-time with no agreed hours is left alone", () => {
    assert.equal(leaveAdjustment(emp({ type: "pt", hpw: 0 }, { ord: 10 }), settings(), "al", 4), null);
  });

  it("hours already taken off by hand are not taken again", () => {
    const after = enter(emp({}, { ord: 30.4 }), settings(), "al", 7.6);
    assert.equal(after.hrs.ord, 30.4);
  });

  it("a short week is not changed (leave fills the gap)", () => {
    const after = enter(emp({}, { ord: 30 }), settings(), "al", 7.6);
    assert.equal(after.hrs.ord, 30);
    assert.equal(check(after, settings()).counted, 37.6);
  });

  it("only the part that goes over comes off", () => {
    const after = enter(emp({}, { ord: 34 }), settings(), "al", 7.6);
    assert.equal(after.hrs.ord, 30.4);
  });

  it("reducing leave puts the hours back (7.6 to 3.8)", () => {
    const after = enter(emp({}, { ord: 30.4, al: 7.6 }), settings(), "al", 3.8);
    assert.equal(after.hrs.ord, 34.2);
    assert.equal(check(after, settings()).first, "ok");
  });

  it("removing the leave line puts all the hours back", () => {
    const start = emp({ shown: ["al"] }, { ord: 30.4, al: 7.6 });
    const after = enter(start, settings(), "al", 0, true);
    assert.equal(after.hrs.ord, 38);
    assert.equal(after.hrs.al, 0);
    assert.ok(!after.shown.includes("al"));
  });

  it("an already double-counted week (38 + 7.6) is fixed by retyping the leave: 0, then 7.6", () => {
    const s = settings();
    const zero = enter(emp({}, { ord: 38, al: 7.6 }), s, "al", 0);
    assert.equal(zero.hrs.ord, 38, "going to 0 must not add more worked hours");
    const fixed = enter(zero, s, "al", 7.6);
    assert.equal(fixed.hrs.ord, 30.4);
    assert.equal(check(fixed, s).first, "ok");
  });

  it("ordinary hours at penalty rates count towards the week (weekday 30 + Saturday 8)", () => {
    const after = enter(emp({}, { ord: 30, sat: 8 }), settings(), "al", 7.6);
    assert.equal(after.hrs.ord, 22.4);
    assert.equal(after.hrs.sat, 8, "penalty hours are never moved");
    assert.equal(check(after, settings()).counted, 38);
  });

  it("never goes below 0 weekday hours; the check still warns about the rest", () => {
    const after = enter(emp({}, { ord: 4, sat: 34 }), settings(), "al", 7.6);
    assert.equal(after.hrs.ord, 0);
    const c = check(after, settings());
    assert.equal(c.counted, 41.6);
    assert.equal(c.first, "warn");
  });

  it("unpaid leave comes out too", () => {
    const after = enter(emp({}, { ord: 38 }), settings(), "ul", 7.6);
    assert.equal(after.hrs.ord, 30.4);
    assert.equal(check(after, settings()).first, "ok");
  });

  it("public holiday not worked counts as a leave day", () => {
    const after = enter(emp({}, { ord: 38 }), settings(), "phnw", 7.6);
    assert.equal(after.hrs.ord, 30.4);
  });

  it("two leave lines in one week, then removing one", () => {
    const s = settings();
    const one = enter(emp({ shown: ["al", "pl"] }, { ord: 38 }), s, "al", 7.6);
    const two = enter(one, s, "pl", 7.6);
    assert.equal(two.hrs.ord, 22.8);
    const back = enter(two, s, "al", 0, true);
    assert.equal(back.hrs.ord, 30.4);
    assert.equal(check(back, s).first, "ok");
  });

  it("overtime is on top of the week and is never touched", () => {
    const after = enter(emp({}, { ord: 38, ot1: 3, ot2: 1 }), settings(), "al", 7.6);
    assert.equal(after.hrs.ord, 30.4);
    assert.equal(after.hrs.ot1, 3);
    assert.equal(after.hrs.ot2, 1);
  });

  it("typing one key at a time ends where typing it at once does, and backspacing undoes it", () => {
    const s = settings();
    const start = emp({}, { ord: 38 });
    const typed = typeKeys(start, s, "al", "7.6");
    assert.equal(typed.hrs.ord, 30.4);
    const tens = typeKeys(start, s, "al", "15.2");
    assert.equal(tens.hrs.ord, 22.8);
    let back = enter(typed, s, "al", 7); // "7.6" -> "7."
    back = enter(back, s, "al", 0); // -> ""
    assert.equal(back.hrs.ord, 38);
  });

  it("quarter hours: 7.25 hrs leave leaves 30.75 worked", () => {
    assert.equal(enter(emp({}, { ord: 38 }), settings(), "al", 7.25).hrs.ord, 30.75);
  });

  it("earnings lines never move weekday hours", () => {
    for (const k of ["ord", "sat", "sun", "eve", "phw", "ot1", "ot2"] as LineKey[]) {
      assert.equal(leaveAdjustment(emp({}, { ord: 38 }), settings(), k, 5), null, k);
    }
  });

  it("salaried full-time: same hours, and the salary check still balances", () => {
    const s = settings("weekly");
    const after = enter(emp({ basis: "salary", salary: 79040 }, { ord: 38 }), s, "al", 7.6);
    assert.equal(after.hrs.ord, 30.4);
    const c = compute(after, s);
    assert.equal(c.base, 40);
    assert.equal(c.sal?.ok, true);
  });
});
