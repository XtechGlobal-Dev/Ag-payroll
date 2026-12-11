/** A confirmed pay run is locked: later changes are for the next pay (2026-12-11, from the test round). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addEmployeeToState, applyPayRates, checkNewEmployee, defaultState, isStaleRun, keepServerOwned, payslipsOf, rosterOf, sealedView, sealRun, stateForBrowser, summariseRun, syncPayslips, type AppState } from "../server/payroll/index.ts";
import { addEmployee, confirmAll, editRun, generateFor, generateRun, markDraft, removeFromRun, setRate } from "../src/state/transitions.ts";

const copy = (s: AppState): AppState => JSON.parse(JSON.stringify(s));
/** What a save does, then what the next load gives. */
const saved = (s: AppState): AppState => {
  sealRun(s);
  syncPayslips(s);
  return copy(s);
};
const run = (): AppState => {
  const s = defaultState();
  generateRun(s, ["E001", "E002"]);
  confirmAll(s);
  return saved(s);
};
const slip = (s: AppState, id: string) => payslipsOf(s, s.emps.find((e) => e.id === id)!)[0];

describe("a confirmed pay run", () => {
  it("keeps its figures and payslips when someone's pay rate changes", () => {
    let s = run();
    const was = { totals: summariseRun(s).totals, slip: slip(s, "E002") };
    assert.ok(was.slip.gross > 0);
    applyPayRates(s, { E002: 99 });
    s = saved(s);
    assert.equal(s.run!.status, "gross");
    assert.deepEqual(summariseRun(s).totals, was.totals);
    assert.deepEqual(slip(s, "E002"), was.slip);
    // the new rate is on file, for the next pay
    assert.equal(rosterOf(s).all.find((e) => e.id === "E002")!.rate, 99);
    generateFor(s, "main", { freq: "fortnightly", start: "2026-11-30", pay: "2026-12-16" });
    assert.ok(summariseRun(s).employees.find((e) => e.id === "E002")!.gross > was.slip.gross);
    assert.deepEqual(slip(saved(s), "E002"), was.slip);
  });

  it("keeps the award rates it was paid at", () => {
    const s = run();
    const was = summariseRun(s).totals;
    setRate(s, "perm", "ord", 250);
    assert.equal(s.run!.status, "gross");
    assert.deepEqual(summariseRun(saved(s)).totals, was);
  });

  it("isn't joined, left or edited", () => {
    const s = run();
    const c = checkNewEmployee({ name: "Ana Cruz", type: "cas", hourly: "30" });
    assert.ok(c.ok);
    addEmployeeToState(s, c.input);
    addEmployee(s);
    Object.assign(s, { sel: "E001", view: "wizard" });
    removeFromRun(s);
    markDraft(s);
    assert.deepEqual(s.run!.ids, ["E001", "E002"]);
    assert.deepEqual(s.run!.confirmed, { E001: true, E002: true });
    assert.equal(s.run!.status, "gross");
  });

  it("goes back to draft only when asked, and takes its payslips back until it is confirmed again", () => {
    let s = run();
    applyPayRates(s, { E002: 99 });
    const before = slip(s, "E002");
    const id = s.run!.id;
    editRun(s);
    assert.equal(s.run!.status, "draft");
    assert.deepEqual(s.run!.confirmed, {});
    s = saved(s);
    assert.equal(s.run!.paid, undefined);
    assert.equal(slip(s, "E002"), undefined);
    confirmAll(s);
    s = saved(s);
    // now at the new rate
    assert.ok(slip(s, "E002").gross > before.gross);
    assert.notEqual(s.run!.id, id);
    assert.equal(payslipsOf(s, s.emps.find((e) => e.id === "E002")!).length, 1);
  });

  it("can't be undone by a tab left open on the draft, or on the run before", () => {
    const s = defaultState();
    generateRun(s, ["E001"]);
    const draft = copy(s);
    confirmAll(s);
    const gross = saved(s);
    assert.ok(isStaleRun(draft, gross));
    assert.ok(!isStaleRun(draft, draft));
    const again = copy(gross);
    editRun(again);
    assert.ok(!isStaleRun(again, gross), "Edit pay run itself is saved");
    assert.ok(isStaleRun(gross, again), "the tab that still has it confirmed isn't");
    const next = copy(gross);
    generateFor(next, "main", { freq: "fortnightly", start: "2026-11-30", pay: "2026-12-16" });
    assert.ok(!isStaleRun(next, gross));
    assert.ok(isStaleRun(gross, next));
  });

  it("holds no bank account or record in its own copy, and the browser can't change it", () => {
    const s = defaultState();
    s.emps[0].bank = { name: "Mia Chen", bsb: "062000", account: "99887766" };
    generateRun(s, ["E001"]);
    confirmAll(s);
    const file = saved(s);
    const sent = copy(stateForBrowser(file));
    assert.ok(!JSON.stringify(sent).includes("99887766"));
    sent.run!.paid!.emps.E001.salary = 1;
    assert.deepEqual(keepServerOwned(sent, file).run!.paid, file.run!.paid);
    assert.equal(sealedView(file).emps[0].bank!.account, "99887766");
  });
});
