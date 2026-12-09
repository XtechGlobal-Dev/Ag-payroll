/**
 * Self-onboarding: what an invited person sends from their own page, and how it lands on their file
 * (server/payroll/onboard.ts, bank.ts, and the invite's link rules in invite.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addInviteToState,
  addPersonToState,
  applyOnboardToEmployee,
  bankOf,
  checkBank,
  checkInvite,
  checkOnboard,
  checkOnboardStep,
  checkPersonal,
  cleanAnswers,
  emptyState,
  employeeFileOf,
  findInvite,
  inviteFormOf,
  invitesOf,
  keepServerOwned,
  maskAccount,
  ONBOARD_INPUTS,
  onboardSummaryOf,
  setBankInState,
  setInviteKey,
  showBsb,
  stateForBrowser,
  stepOfErrors,
  submitOnboardInState,
  upgradeState,
} from "../server/payroll";

const TODAY = "2026-12-09";
const HASH = "a".repeat(64);
const good: Record<string, string> = {
  first: " Odette ",
  last: "Garrison",
  dob: "1994-07-13",
  addr1: "12 Harbour St",
  suburb: "Sydney",
  state: "NSW",
  postcode: "2000",
  mobile: "0400 111 222",
  email: "og@example.com",
  tfn: "123 456 782",
  resident: "yes",
  tft: "yes",
  fund: "Aware Super",
  member: "A1234",
  bname: "Odette Garrison",
  bsb: "062-000",
  bacc: "1234 5678",
  agree: "on",
};

function invited() {
  const state = emptyState();
  const c = checkInvite({ payee: "employee", income: "SAW", first: "Odette", last: "Garrison", email: "og@example.com", due: "2026-12-20" }, TODAY);
  assert.ok(c.ok);
  const added = addInviteToState(state, c.input, { id: "inv1", today: TODAY, who: "Sam Lee", business: "Harbour Cafe", keyHash: HASH });
  assert.ok(added.ok);
  return state;
}

describe("checkOnboard", () => {
  it("accepts a complete form and tidies it", () => {
    const c = checkOnboard(good, TODAY);
    assert.ok(c.ok);
    assert.equal(c.answers.on, TODAY);
    assert.equal(c.answers.tfn, "123456782");
    assert.equal(c.answers.resident, true);
    assert.equal(c.answers.tft, true);
    assert.equal(c.answers.fund, "Aware Super");
    assert.equal(c.answers.member, "A1234");
    assert.deepEqual(c.answers.bank, { name: "Odette Garrison", bsb: "062000", account: "12345678" });
    assert.equal(c.answers.personal.first, "Odette");
    assert.equal(c.answers.personal.email, "og@example.com");
    assert.equal(c.answers.personal.postcode, "2000");
  });

  it("needs everything a new employee has to give", () => {
    const c = checkOnboard({}, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(
      Object.keys(c.fieldErrors).sort(),
      ["addr1", "agree", "bacc", "bname", "bsb", "dob", "email", "first", "fund", "last", "member", "mobile", "postcode", "resident", "state", "suburb", "tfn", "tft"].sort(),
    );
    assert.deepEqual(c.fieldErrors.first, ["Enter your first name."]);
    // every name it can refuse is one of the page's inputs
    for (const name of Object.keys(c.fieldErrors)) assert.ok(ONBOARD_INPUTS.includes(name), name);
  });

  it("refuses a TFN that fails the check digit, and takes none when the box is ticked", () => {
    const bad = checkOnboard({ ...good, tfn: "123456789" }, TODAY);
    assert.ok(!bad.ok && bad.fieldErrors.tfn);
    const none = checkOnboard({ ...good, tfn: "123456789", notfn: "on" }, TODAY);
    assert.ok(none.ok);
    assert.equal(none.answers.tfn, "");
  });

  it("takes no super fund when the box is ticked", () => {
    const c = checkOnboard({ ...good, nofund: "on" }, TODAY);
    assert.ok(c.ok);
    assert.equal(c.answers.fund, "");
    assert.equal(c.answers.member, "");
    const half = checkOnboard({ ...good, member: "" }, TODAY);
    assert.ok(!half.ok && half.fieldErrors.member);
  });

  it("doesn't let a foreign resident claim the tax-free threshold", () => {
    const c = checkOnboard({ ...good, resident: "no", tft: "yes" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(Object.keys(c.fieldErrors), ["tft"]);
    assert.ok(checkOnboard({ ...good, resident: "no", tft: "no" }, TODAY).ok);
  });

  it("needs the declaration ticked", () => {
    const c = checkOnboard({ ...good, agree: "" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(Object.keys(c.fieldErrors), ["agree"]);
  });

  it("words a wrong mobile or email as needed, not optional", () => {
    const c = checkOnboard({ ...good, mobile: "12", email: "nope" }, TODAY);
    assert.ok(!c.ok);
    assert.ok(!c.fieldErrors.mobile[0].includes("leave it blank"));
    assert.ok(!c.fieldErrors.email[0].includes("leave it blank"));
  });

  it("refuses a date of birth in the future", () => {
    const c = checkOnboard({ ...good, dob: "2027-01-01" }, TODAY);
    assert.ok(!c.ok && c.fieldErrors.dob);
  });
});

describe("checkOnboardStep and stepOfErrors", () => {
  it("reports one step's problems only", () => {
    const raw = { ...good, tfn: "", bsb: "12" };
    assert.deepEqual(checkOnboardStep("personal", raw, TODAY), {});
    assert.deepEqual(Object.keys(checkOnboardStep("tax", raw, TODAY)), ["tfn"]);
    assert.deepEqual(checkOnboardStep("super", raw, TODAY), {});
    assert.deepEqual(Object.keys(checkOnboardStep("bank", raw, TODAY)), ["bsb"]);
  });

  it("a step is fine before the later ones are filled in", () => {
    const raw = { first: "Odette", last: "Garrison", dob: "1994-07-13", addr1: "12 Harbour St", suburb: "Sydney", state: "NSW", postcode: "2000", mobile: "0400111222", email: "og@example.com" };
    assert.deepEqual(checkOnboardStep("personal", raw, TODAY), {});
    assert.ok(Object.keys(checkOnboardStep("tax", raw, TODAY)).length > 0);
  });

  it("finds the first step with something wrong", () => {
    assert.equal(stepOfErrors({ bsb: ["x"], agree: ["x"] }), "bank");
    assert.equal(stepOfErrors({ tfn: ["x"], bsb: ["x"] }), "tax");
    assert.equal(stepOfErrors({ agree: ["x"] }), "check");
    assert.equal(stepOfErrors({}), "personal");
  });
});

describe("checkBank", () => {
  it("takes a BSB with or without its dash and an account number with spaces", () => {
    const c = checkBank({ name: " O Garrison ", bsb: "062 000", account: "12-345 678" });
    assert.ok(c.ok);
    assert.deepEqual(c.bank, { name: "O Garrison", bsb: "062000", account: "12345678" });
  });

  it("refuses a short BSB, letters, and an account number that is too short or too long", () => {
    for (const raw of [
      { name: "A", bsb: "06200", account: "12345678" },
      { name: "A", bsb: "06200a", account: "12345678" },
      { name: "A", bsb: "062000", account: "123" },
      { name: "A", bsb: "062000", account: "12345678901" },
      { name: "", bsb: "062000", account: "12345678" },
    ])
      assert.ok(!checkBank(raw).ok, JSON.stringify(raw));
  });

  it("shows a BSB with its dash and hides all but three digits of the account", () => {
    assert.equal(showBsb("062000"), "062-000");
    assert.equal(maskAccount("12345678"), "••••678");
    assert.equal(maskAccount(""), "••••");
  });
});

describe("an invite's answers", () => {
  it("are kept on the invite once, and turn its status to ready", () => {
    const state = invited();
    assert.equal(invitesOf(state, TODAY)[0].status, "waiting");
    assert.equal(invitesOf(state, "2026-12-21")[0].status, "overdue");
    const c = checkOnboard(good, TODAY);
    assert.ok(c.ok);
    assert.ok(submitOnboardInState(state, "inv1", c.answers));
    assert.equal(invitesOf(state, "2026-12-21")[0].status, "ready");
    // a second send changes nothing
    const again = checkOnboard({ ...good, fund: "Other Fund" }, TODAY);
    assert.ok(again.ok);
    assert.equal(submitOnboardInState(state, "inv1", again.answers), null);
    assert.equal(findInvite(state, "inv1")?.answers?.fund, "Aware Super");
    assert.equal(submitOnboardInState(state, "nope", c.answers), null);
  });

  it("survive a save and a load, and junk does not", () => {
    const state = invited();
    const c = checkOnboard(good, TODAY);
    assert.ok(c.ok);
    submitOnboardInState(state, "inv1", c.answers);
    const back = upgradeState(JSON.parse(JSON.stringify(state)));
    assert.deepEqual(back.invites?.[0].answers, c.answers);
    assert.equal(cleanAnswers(null), null);
    assert.equal(cleanAnswers({ on: "yesterday" }), null);
    const tidy = cleanAnswers({ on: TODAY, personal: { first: "A", junk: "x" }, tfn: "123456782999", bank: { bsb: "0620001", account: "x" } });
    assert.ok(tidy);
    assert.equal(tidy.tfn, "123456782");
    assert.equal(tidy.bank.bsb, "062000");
    assert.equal(tidy.personal.first, "A");
    assert.ok(!("junk" in tidy.personal));
  });

  it("can't get a new link once the details have arrived", () => {
    const state = invited();
    const other = "b".repeat(64);
    assert.equal(setInviteKey(state, "inv1", other)?.keyHash, other);
    assert.equal(setInviteKey(state, "nope", other), null);
    const c = checkOnboard(good, TODAY);
    assert.ok(c.ok);
    submitOnboardInState(state, "inv1", c.answers);
    assert.equal(setInviteKey(state, "inv1", HASH), null);
    assert.equal(findInvite(state, "inv1")?.keyHash, other);
  });

  it("start the Review form, and show masked on the Review page", () => {
    const state = invited();
    const invite = findInvite(state, "inv1");
    assert.ok(invite);
    assert.deepEqual(inviteFormOf(invite), { first: "Odette", last: "Garrison", email: "og@example.com" });
    assert.equal(onboardSummaryOf(invite), null);
    const c = checkOnboard(good, TODAY);
    assert.ok(c.ok);
    submitOnboardInState(state, "inv1", c.answers);
    assert.equal(inviteFormOf(invite).addr1, "12 Harbour St");
    const s = onboardSummaryOf(invite);
    assert.ok(s);
    assert.equal(s.tfnMask, "••• ••• 782");
    assert.deepEqual(s.bank, { name: "Odette Garrison", bsb: "062-000", account: "••••678" });
    assert.ok(!JSON.stringify(s).includes("123456782"));
    assert.ok(!JSON.stringify(s).includes("12345678"));
  });

  it("a summary without a TFN says so with an empty mask", () => {
    const state = invited();
    const c = checkOnboard({ ...good, notfn: "on" }, TODAY);
    assert.ok(c.ok);
    submitOnboardInState(state, "inv1", c.answers);
    assert.equal(onboardSummaryOf(findInvite(state, "inv1")!)?.tfnMask, "");
  });

  it("land on the new employee's file", () => {
    const state = invited();
    const c = checkOnboard({ ...good, resident: "no", tft: "no" }, TODAY);
    assert.ok(c.ok);
    submitOnboardInState(state, "inv1", c.answers);
    const invite = findInvite(state, "inv1")!;
    const p = checkPersonal(inviteFormOf(invite), TODAY);
    assert.ok(p.ok);
    const e = addPersonToState(state, p.input);
    applyOnboardToEmployee(e, invite.answers!);
    assert.equal(e.tfn, "123456782");
    assert.equal(e.resident, false);
    assert.equal(e.tft, false);
    assert.equal(e.fund, "Aware Super");
    assert.equal(e.member, "A1234");
    assert.deepEqual(e.bank, { name: "Odette Garrison", bsb: "062000", account: "12345678" });
    assert.equal(e.personal?.addr1, "12 Harbour St");
    const file = employeeFileOf(state, e.id, TODAY);
    assert.deepEqual(file?.bank, { name: "Odette Garrison", bsb: "062-000", account: "••••678" });
    assert.deepEqual(file?.entry.todo, ["pay"]);
  });
});

describe("an employee's bank account", () => {
  it("is saved, shown masked, and removed", () => {
    const state = emptyState();
    const p = checkPersonal({ first: "Sam", last: "Lee" }, TODAY);
    assert.ok(p.ok);
    const e = addPersonToState(state, p.input);
    assert.equal(bankOf(e), null);
    assert.equal(employeeFileOf(state, e.id, TODAY)?.bank, null);
    assert.ok(setBankInState(state, e.id, { name: "S Lee", bsb: "083004", account: "987654" }));
    assert.deepEqual(bankOf(e), { name: "S Lee", bsb: "083-004", account: "••••654" });
    assert.ok(setBankInState(state, e.id, null));
    assert.equal(e.bank, undefined);
    assert.equal(setBankInState(state, "nope", null), null);
  });
});

describe("what only the server keeps", () => {
  const filled = () => {
    const state = invited();
    const c = checkOnboard(good, TODAY);
    assert.ok(c.ok);
    submitOnboardInState(state, "inv1", c.answers);
    const p = checkPersonal({ first: "Sam", last: "Lee" }, TODAY);
    assert.ok(p.ok);
    const e = addPersonToState(state, p.input);
    setBankInState(state, e.id, { name: "S Lee", bsb: "083004", account: "987654" });
    return { state, id: e.id };
  };

  it("never goes to the pay run screen", () => {
    const { state, id } = filled();
    const sent = stateForBrowser(state);
    assert.equal(sent.invites, undefined);
    assert.equal(sent.emps.find((e) => e.id === id)?.bank, undefined);
    const text = JSON.stringify(sent);
    for (const secret of ["123456782", "987654", HASH]) assert.ok(!text.includes(secret), secret);
    // the document on file is untouched
    assert.equal(state.invites?.length, 1);
    assert.ok(state.emps.find((e) => e.id === id)?.bank);
  });

  it("is put back when the pay run screen saves", () => {
    const { state, id } = filled();
    const body = JSON.parse(JSON.stringify(stateForBrowser(state)));
    body.settings.pay = "2026-12-24";
    const out = keepServerOwned(upgradeState(body), state);
    assert.equal(out.settings.pay, "2026-12-24");
    assert.deepEqual(out.invites, state.invites);
    assert.deepEqual(out.emps.find((e) => e.id === id)?.bank, { name: "S Lee", bsb: "083004", account: "987654" });
  });

  it("can't be set or wiped from the browser", () => {
    const { state, id } = filled();
    const body = JSON.parse(JSON.stringify(state));
    body.invites = [{ ...body.invites[0], keyHash: "c".repeat(64), answers: undefined }];
    body.emps.find((e: { id: string }) => e.id === id).bank = { name: "X", bsb: "000000", account: "1111" };
    const out = keepServerOwned(upgradeState(body), state);
    assert.equal(out.invites?.[0].keyHash, HASH);
    assert.ok(out.invites?.[0].answers);
    assert.equal(out.emps.find((e) => e.id === id)?.bank?.account, "987654");
    // and with nothing on file, nothing the browser sends is kept
    const clean = keepServerOwned(upgradeState(JSON.parse(JSON.stringify(state))), emptyState());
    assert.equal(clean.invites, undefined);
    assert.ok(clean.emps.every((e) => !e.bank));
  });
});
