import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addPersonToState,
  applyStpDetails,
  applyTab,
  checkPersonal,
  checkStpDetails,
  employeeTabsOf,
  employmentOf,
  emptyState,
  exemptionOf,
  incomeNameOf,
  incomeSetOf,
  payeeOf,
  rosterOf,
  stpFormOf,
  taxRecordOf,
  todoOf,
  upgradeState,
  type Employee,
} from "../server/payroll";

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
    // the exemptions are the Taxes tab's own list
    for (const code of ["pensioner", "under18", "notquoted", "awaiting"]) assert.ok(checkStpDetails(form({ exemption: code }), e).ok, code);
    const old = checkStpDetails(form({ exemption: "waiting" }), e);
    assert.ok(!old.ok && old.fieldErrors.exemption);
  });

  it("refuses a TFN that fails the check, both a TFN and an exemption, and an income type from the other list", () => {
    const { e } = onFile();
    const bad = checkStpDetails(form({ tfn: "123456789" }), e);
    assert.ok(!bad.ok && bad.fieldErrors.tfn);
    const both = checkStpDetails(form({ tfn: TFN, exemption: "pensioner" }), e);
    assert.ok(!both.ok && both.fieldErrors.exemption);
    // an income type from the contractor list isn't an employee's, and the other way round
    assert.ok(!checkStpDetails(form({ income: "LAB", tfn: TFN }), e).ok);
    const mixed = checkStpDetails(form({ payee: "contractor", tfn: TFN }), e);
    assert.ok(!mixed.ok && mixed.fieldErrors.income);
    const none = checkStpDetails(form({ payee: "", tfn: TFN }), e);
    assert.ok(!none.ok && none.fieldErrors.payee);
  });

  it("a contractor is kept on the record their Employment tab shows, and is left out of pay runs", () => {
    const { state, e } = onFile();
    e.tfn = TFN;
    const c = checkStpDetails(form({ payee: "contractor", income: "LAB" }), e);
    assert.ok(c.ok);
    const done = applyStpDetails(state, e.id, c.input);
    assert.equal(done?.reopened, false);
    assert.equal(done?.leftOut, true);
    assert.equal(e.inc, false);
    assert.equal(employmentOf(e).payee, "contractor");
    assert.equal(employmentOf(e).income, "LAB");
    assert.equal(payeeOf(e), "contractor");
    assert.equal(incomeNameOf(e), "Labour hire");
    const f = stpFormOf(state, e.id);
    assert.equal(f?.payee, "contractor");
    assert.equal(f?.income, "LAB");
    assert.equal(rosterOf(state).all[0].stp, false);
    // the Employment tab reads the same record
    assert.equal(employeeTabsOf(state, e).employment.payee, "contractor");
    // back to an employee: the record follows, and they stay left out until they are included again
    const back = checkStpDetails(form(), e);
    assert.ok(back.ok);
    assert.equal(applyStpDetails(state, e.id, back.input)?.leftOut, false);
    assert.equal(payeeOf(e), "employee");
    assert.equal(incomeNameOf(e), "Salary and wages");
    assert.equal(e.inc, false);
  });

  it("someone in the pay run can't be made a contractor", () => {
    const { state, e } = onFile();
    e.tfn = TFN;
    state.run = { ids: [e.id], confirmed: { [e.id]: true }, status: "gross" };
    const c = checkStpDetails(form({ payee: "contractor", income: "LAB" }), e, true);
    assert.ok(!c.ok);
    assert.match(c.fieldErrors.payee[0], /Robin Mishra is in the pay run/);
    assert.ok(checkStpDetails(form(), e, true).ok);
  });

  it("keeps what the Employment tab holds beside the two answers", () => {
    const { state, e } = onFile();
    e.tfn = TFN;
    e.rec = { employment: { ...employmentOf(e), income: "WHM", country: "France", group: "Front of house", holiday: "NSW", holidays: true } };
    const same = checkStpDetails(form({ income: "WHM" }), e);
    assert.ok(same.ok);
    applyStpDetails(state, e.id, same.input);
    assert.deepEqual({ ...employmentOf(e) }, { ...employmentOf(e), income: "WHM", country: "France", group: "Front of house", holiday: "NSW", holidays: true });
    // another income type: the country went with the working holiday maker type, the rest stays
    const other = checkStpDetails(form({ income: "SAW" }), e);
    assert.ok(other.ok);
    applyStpDetails(state, e.id, other.input);
    assert.equal(employmentOf(e).country, "");
    assert.equal(employmentOf(e).group, "Front of house");
    assert.equal(employmentOf(e).holiday, "NSW");
  });

  it("a blank TFN keeps the one on file, and an exemption is refused while one is on file", () => {
    const { state, e } = onFile();
    e.tfn = TFN;
    const kept = checkStpDetails(form(), e);
    assert.ok(kept.ok);
    assert.equal(kept.input.tfn, "");
    applyStpDetails(state, e.id, kept.input);
    assert.equal(e.tfn, TFN);
    assert.equal(incomeSetOf(e), "SAW");
    const ex = checkStpDetails(form({ exemption: "notquoted" }), e);
    assert.ok(!ex.ok && ex.fieldErrors.exemption);
  });

  it("saves the income type and the TFN, and a new TFN puts an open pay run back to draft", () => {
    const { state, e } = onFile();
    state.run = { ids: [e.id], confirmed: { [e.id]: true }, status: "gross" };
    const c = checkStpDetails(form({ income: "WHM", tfn: TFN }), e, true);
    assert.ok(c.ok);
    const done = applyStpDetails(state, e.id, c.input);
    assert.ok(done?.reopened);
    assert.equal(e.tfn, TFN);
    assert.equal(incomeSetOf(e), "WHM");
    assert.equal(state.run.status, "draft");
    assert.equal(state.run.confirmed[e.id], undefined);
    // saving the same again changes no tax, so the run is left alone
    state.run.status = "gross";
    assert.equal(applyStpDetails(state, e.id, { payee: "employee", income: "WHM", tfn: "", exemption: "" })?.reopened, false);
    assert.equal(state.run.status, "gross");
    assert.equal(applyStpDetails(state, "nope", c.input), null);
  });

  it("an exemption is kept where the Taxes tab keeps it, and the list stops asking for a TFN", () => {
    const { state, e } = onFile();
    assert.ok(todoOf(e).includes("tfn"));
    const c = checkStpDetails(form({ exemption: "awaiting" }), e);
    assert.ok(c.ok);
    applyStpDetails(state, e.id, c.input);
    assert.equal(e.tfn, "");
    assert.equal(taxRecordOf(e).exemption, "awaiting");
    assert.equal(exemptionOf(e), "awaiting");
    assert.ok(!todoOf(e).includes("tfn"));
    assert.equal(stpFormOf(state, e.id)?.exemption, "awaiting");
    // a TFN given later replaces the exemption
    const later = checkStpDetails(form({ tfn: TFN }), e);
    assert.ok(later.ok);
    applyStpDetails(state, e.id, later.input);
    assert.equal(taxRecordOf(e).exemption, "");
    assert.equal(exemptionOf(e), "");
  });

  it("an exemption chosen on the Taxes tab also stops the list asking for a TFN", () => {
    const { state, e } = onFile();
    const tab = employeeTabsOf(state, e);
    const saved = applyTab(state, e.id, "tax", { ...tab.tax, tfn: "", exemption: "pensioner", scale: "regular", resident: true }, { today: TODAY, now: `${TODAY}T00:00:00.000Z`, who: "Tester", newId: () => "n1" });
    assert.ok(saved.ok, JSON.stringify(saved));
    assert.ok(!todoOf(e).includes("tfn"));
    assert.equal(stpFormOf(state, e.id)?.exemption, "pensioner");
  });

  it("reads the reason given at self-onboarding as an exemption, until the Update page answers it", () => {
    const { state, e } = onFile();
    e.onboarded = { noTfnReason: "I receive a pension, benefit, or allowance", work: "shearing" };
    assert.equal(exemptionOf(e), "pensioner");
    e.onboarded.noTfnReason = "I am waiting to receive my TFN from the ATO";
    assert.equal(exemptionOf(e), "awaiting");
    e.onboarded.noTfnReason = "I choose not to provide my TFN";
    assert.equal(exemptionOf(e), "notquoted");
    assert.ok(!todoOf(e).includes("tfn"));
    const c = checkStpDetails(form({ tfn: TFN }), e);
    assert.ok(c.ok);
    applyStpDetails(state, e.id, c.input);
    // the reason is answered; the rest of what they said stays
    assert.deepEqual(e.onboarded, { work: "shearing" });
  });

  it("Update opens the page until the income type and TFN are in, and the form never carries the TFN", () => {
    const { state, e } = onFile();
    assert.equal(rosterOf(state).all[0].stp, true);
    e.tfn = TFN;
    // the TFN is there, but no income type has been saved yet (the tabs show Salary and wages meanwhile)
    assert.equal(rosterOf(state).all[0].stp, true);
    assert.equal(stpFormOf(state, e.id)?.income, "");
    assert.equal(employmentOf(e).income, "SAW");
    const c = checkStpDetails(form(), e);
    assert.ok(c.ok);
    applyStpDetails(state, e.id, c.input);
    const row = rosterOf(state).all[0];
    assert.equal(row.stp, false);
    // still missing a pay rate and a super fund: those are set elsewhere
    assert.deepEqual(row.todo, ["pay", "fund"]);
    const f = stpFormOf(state, e.id);
    assert.ok(f);
    assert.equal(f.tfnMask, "••• ••• 782");
    assert.ok(!JSON.stringify(f).includes(TFN));
    assert.equal(stpFormOf(state, "nope"), null);
  });

  it("moves what the Update page kept on the employee before the merge into the tabs' record", () => {
    const { state, e } = onFile();
    Object.assign(e, { payee: "contractor", income: "LAB" });
    upgradeState(state);
    assert.equal((e as Employee & { payee?: unknown }).payee, undefined);
    assert.equal((e as Employee & { income?: unknown }).income, undefined);
    assert.equal(payeeOf(e), "contractor");
    assert.equal(incomeSetOf(e), "LAB");
    // an income type that isn't in the tabs' list is not "set": the Update page asks again
    const { state: s2, e: e2 } = onFile();
    Object.assign(e2, { income: "FEI" });
    upgradeState(s2);
    assert.equal(incomeSetOf(e2), "");
    assert.equal(rosterOf(s2).all[0].stp, true);
  });
});
