/**
 * Dashboard "Active employees" panel and "Add employee" form (server/payroll/roster.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addEmployeeToState, checkNewEmployee, compute, defaultState, emptyState, rosterOf, setEmployeeActive, summariseRun, type NewEmployeeInput } from "../server/payroll/index.ts";

const form = (over: Record<string, string> = {}) => ({ name: "Sam Lee", title: "", type: "ft", cls: "", basis: "hourly", salary: "", hourly: "30", hpw: "", tfn: "", fund: "", member: "", ...over });

function valid(over: Record<string, string> = {}): NewEmployeeInput {
  const r = checkNewEmployee(form(over));
  assert.ok(r.ok, JSON.stringify(!r.ok && r.fieldErrors));
  return r.input;
}

describe("checkNewEmployee", () => {
  it("fills the defaults: Level 1, 38 hours for full-time", () => {
    const i = valid();
    assert.equal(i.cls, "Retail Employee Level 1");
    assert.equal(i.hpw, 38);
    assert.equal(i.hourly, 30);
    assert.equal(i.salary, 0);
  });

  it("needs a name and a pay amount for the chosen basis", () => {
    const r = checkNewEmployee(form({ name: " ", hourly: "" }));
    assert.equal(r.ok, false);
    assert.ok(!r.ok && r.fieldErrors.name && r.fieldErrors.hourly);
    const s = checkNewEmployee(form({ basis: "salary", salary: "abc" }));
    assert.ok(!s.ok && s.fieldErrors.salary);
    assert.equal(valid({ basis: "salary", salary: "$63,232" }).salary, 63232);
  });

  it("casuals are hourly with no set weekly hours", () => {
    const i = valid({ type: "cas", basis: "salary", salary: "50000", hpw: "20" });
    assert.equal(i.basis, "hourly");
    assert.equal(i.hpw, 0);
    assert.equal(i.salary, 0);
  });

  it("part-timers need agreed hours under 38; full-time is at most 38", () => {
    assert.ok(!checkNewEmployee(form({ type: "pt" })).ok);
    assert.ok(!checkNewEmployee(form({ type: "pt", hpw: "38" })).ok);
    assert.equal(valid({ type: "pt", hpw: "20" }).hpw, 20);
    assert.ok(!checkNewEmployee(form({ hpw: "40" })).ok);
  });

  it("a TFN is optional but must pass the check digit when given", () => {
    assert.equal(valid({ tfn: "123 456 782" }).tfn, "123456782");
    const r = checkNewEmployee(form({ tfn: "123456789" }));
    assert.ok(!r.ok && r.fieldErrors.tfn);
  });

  it("rejects an unknown employment type", () => {
    const r = checkNewEmployee(form({ type: "contractor" }));
    assert.ok(!r.ok && r.fieldErrors.type);
  });
});

describe("addEmployeeToState", () => {
  it("adds an active employee with the next free ID; no run means nothing else changes", () => {
    const s = defaultState();
    const e = addEmployeeToState(s, valid());
    assert.equal(e.id, "E005");
    assert.equal(e.inc, true);
    assert.equal(s.run, null);
    assert.equal(s.sel, "E001");
    const roster = rosterOf(s);
    assert.equal(roster.active.length, 5);
    assert.equal(roster.active.at(-1)!.base, compute(e, s.settings).base);
  });

  it("joins an open pay run and puts it back to draft", () => {
    const s = defaultState();
    s.run = { ids: ["E001", "E002"], confirmed: { E001: true, E002: true }, status: "gross" };
    const e = addEmployeeToState(s, valid({ type: "cas", hourly: "28" }));
    assert.deepEqual(s.run.ids, ["E001", "E002", e.id]);
    assert.equal(s.run.status, "draft");
    assert.equal(e.loadOn, false);
    const roster = rosterOf(s);
    assert.equal(roster.active.find((x) => x.id === e.id)!.inRun, true);
    assert.equal(roster.active.find((x) => x.id === "E003")!.inRun, false);
  });

  it("counts employees left out of new pay runs as inactive", () => {
    const s = defaultState();
    s.emps[1].inc = false;
    const roster = rosterOf(s);
    assert.equal(roster.active.length, 3);
    assert.equal(roster.inactive, 1);
  });
});

describe("setEmployeeActive", () => {
  it("switches an employee off and on; the open run keeps them", () => {
    const s = defaultState();
    s.run = { ids: ["E001", "E002"], confirmed: {}, status: "draft" };
    assert.equal(setEmployeeActive(s, "E002", false)?.inc, false);
    let roster = rosterOf(s);
    assert.equal(roster.all.length, 4);
    assert.equal(roster.active.length, 3);
    assert.equal(roster.all.find((x) => x.id === "E002")!.active, false);
    assert.deepEqual(s.run.ids, ["E001", "E002"]);
    setEmployeeActive(s, "E002", true);
    roster = rosterOf(s);
    assert.equal(roster.inactive, 0);
  });

  it("returns null for an id that is not on file", () => {
    assert.equal(setEmployeeActive(defaultState(), "E999", false), null);
  });
});

describe("emptyState (a new company)", () => {
  it("starts with no employees and the same pay settings", () => {
    const s = emptyState();
    assert.deepEqual(s.emps, []);
    assert.equal(s.run, null);
    assert.deepEqual(s.settings, defaultState().settings);
    assert.deepEqual(rosterOf(s), { all: [], active: [], inactive: 0 });
    const run = summariseRun(s);
    assert.equal(run.totals.gross, 0);
    assert.equal(run.readiness, 0);
  });

  it("the first employee added gets E001", () => {
    const s = emptyState();
    assert.equal(addEmployeeToState(s, valid()).id, "E001");
  });
});
