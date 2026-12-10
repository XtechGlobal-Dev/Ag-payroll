import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addPersonToState, applyStpDetails, checkPersonal, checkStpDetails, emptyState, exemptionOf, rosterOf, stpFormOf, todoOf } from "../server/payroll";

const TODAY = "2026-12-10";
/** A TFN that passes the ATO's check. */
const TFN = "123456782";

function onFile() {
  const state = emptyState();
  const p = checkPersonal({ first: "Robin", last: "Mishra", email: "robin@example.com" }, TODAY);
  assert.ok(p.ok);
  const e = addPersonToState(state, p.input);
  return { state, e };
}
const form = (over: Record<string, string> = {}) => ({ payee: "employee", income: "SAW", tfn: "", exemption: "", scale: "regular", ...over });

describe("the Update page (STP details)", () => {
  it("needs an income type, a tax scale type, and a TFN or an exemption", () => {
    const { e } = onFile();
    const none = checkStpDetails(form({ income: "", scale: "" }), e);
    assert.ok(!none.ok);
    assert.deepEqual(Object.keys(none.fieldErrors).sort(), ["income", "scale", "tfn"]);
    assert.ok(checkStpDetails(form({ tfn: "123 456 782" }), e).ok);
    assert.ok(checkStpDetails(form({ exemption: "waiting" }), e).ok);
  });

  it("refuses a TFN that fails the check, both a TFN and an exemption, and an income type from the other list", () => {
    const { e } = onFile();
    const bad = checkStpDetails(form({ tfn: "123456789" }), e);
    assert.ok(!bad.ok && bad.fieldErrors.tfn);
    const both = checkStpDetails(form({ tfn: TFN, exemption: "pension" }), e);
    assert.ok(!both.ok && both.fieldErrors.exemption);
    // an income type from the contractor list isn't an employee's, and the other way round
    assert.ok(!checkStpDetails(form({ income: "LAB", tfn: TFN }), e).ok);
    const mixed = checkStpDetails(form({ payee: "contractor", tfn: TFN }), e);
    assert.ok(!mixed.ok && mixed.fieldErrors.income);
    const none = checkStpDetails(form({ payee: "", tfn: TFN }), e);
    assert.ok(!none.ok && none.fieldErrors.payee);
  });

  it("Contractor can be chosen: it is kept on the file with a contractor's income type, and changes no tax", () => {
    const { state, e } = onFile();
    e.tfn = TFN;
    state.run = { ids: [e.id], confirmed: { [e.id]: true }, status: "gross" };
    const c = checkStpDetails(form({ payee: "contractor", income: "LAB" }), e);
    assert.ok(c.ok);
    assert.equal(applyStpDetails(state, e.id, c.input)?.reopened, false);
    assert.equal(e.payee, "contractor");
    assert.equal(e.income, "LAB");
    assert.equal(state.run.status, "gross");
    const f = stpFormOf(state, e.id);
    assert.equal(f?.payee, "contractor");
    assert.equal(f?.income, "LAB");
    const row = rosterOf(state).all[0];
    assert.equal(row.payee, "Contractor");
    assert.equal(row.income, "Labour hire");
    assert.equal(row.stp, false);
    // back to an employee
    const back = checkStpDetails(form(), e);
    assert.ok(back.ok);
    applyStpDetails(state, e.id, back.input);
    assert.equal(e.payee, undefined);
    assert.equal(rosterOf(state).all[0].payee, "Employee");
  });

  it("a blank TFN keeps the one on file, and an exemption is refused while one is on file", () => {
    const { state, e } = onFile();
    e.tfn = TFN;
    const kept = checkStpDetails(form(), e);
    assert.ok(kept.ok);
    assert.equal(kept.input.tfn, "");
    applyStpDetails(state, e.id, kept.input);
    assert.equal(e.tfn, TFN);
    assert.equal(e.income, "SAW");
    const ex = checkStpDetails(form({ exemption: "declined" }), e);
    assert.ok(!ex.ok && ex.fieldErrors.exemption);
  });

  it("saves the income type and the TFN, and a new TFN puts an open pay run back to draft", () => {
    const { state, e } = onFile();
    state.run = { ids: [e.id], confirmed: { [e.id]: true }, status: "gross" };
    const c = checkStpDetails(form({ income: "WHM", tfn: TFN }), e);
    assert.ok(c.ok);
    const done = applyStpDetails(state, e.id, c.input);
    assert.ok(done?.reopened);
    assert.equal(e.tfn, TFN);
    assert.equal(e.income, "WHM");
    assert.equal(state.run.status, "draft");
    assert.equal(state.run.confirmed[e.id], undefined);
    // saving the same again changes no tax, so the run is left alone
    state.run.status = "gross";
    assert.equal(applyStpDetails(state, e.id, { payee: "employee", income: "WHM", tfn: "", exemption: "" })?.reopened, false);
    assert.equal(state.run.status, "gross");
    assert.equal(applyStpDetails(state, "nope", c.input), null);
  });

  it("an exemption is kept as the reason for no TFN, and the list stops asking for a TFN", () => {
    const { state, e } = onFile();
    assert.ok(todoOf(e).includes("tfn"));
    const c = checkStpDetails(form({ exemption: "waiting" }), e);
    assert.ok(c.ok);
    applyStpDetails(state, e.id, c.input);
    assert.equal(e.tfn, "");
    assert.equal(exemptionOf(e), "waiting");
    assert.ok(!todoOf(e).includes("tfn"));
    assert.equal(stpFormOf(state, e.id)?.exemption, "waiting");
    // a TFN given later replaces the exemption
    const later = checkStpDetails(form({ tfn: TFN }), e);
    assert.ok(later.ok);
    applyStpDetails(state, e.id, later.input);
    assert.equal(e.onboarded, undefined);
    assert.equal(exemptionOf(e), "");
  });

  it("Update opens the page until the income type and TFN are in, and the form never carries the TFN", () => {
    const { state, e } = onFile();
    assert.equal(rosterOf(state).all[0].stp, true);
    e.tfn = TFN;
    // the TFN is there, but no income type yet
    assert.equal(rosterOf(state).all[0].stp, true);
    e.income = "SAW";
    const row = rosterOf(state).all[0];
    assert.equal(row.stp, false);
    assert.equal(row.income, "Salary and wages");
    // still missing a pay rate and a super fund: that is the Edit dialog's job
    assert.deepEqual(row.todo, ["pay", "fund"]);
    const f = stpFormOf(state, e.id);
    assert.ok(f);
    assert.equal(f.tfnMask, "••• ••• 782");
    assert.ok(!JSON.stringify(f).includes(TFN));
    assert.equal(stpFormOf(state, "nope"), null);
  });
});
