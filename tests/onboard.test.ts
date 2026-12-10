/**
 * Self-onboarding: what an invited person sends from their own page, step by step as in Xero's flow, and how it
 * lands on their file (server/payroll/onboard.ts, super-funds.ts, bank.ts, and the invite's rules in invite.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activateInState,
  addInviteToState,
  addPersonToState,
  applyOnboardToEmployee,
  bankOf,
  checkActivation,
  checkBank,
  checkInvite,
  checkOnboardAll,
  checkOnboardStep,
  checkPersonal,
  cleanAnswers,
  cleanInvites,
  EMPTY_DRAFT,
  emptyState,
  employeeFileOf,
  findFund,
  findInvite,
  approveInvite,
  firmReviewOf,
  inviteFormOf,
  invitesOf,
  rejectInvite,
  switchInviteToManual,
  isAbn,
  keepServerOwned,
  maskAccount,
  onboardSummaryOf,
  publicValues,
  readDollars,
  reviewSections,
  saveDraftInState,
  searchFunds,
  setBankInState,
  setInviteKey,
  showBsb,
  stateForBrowser,
  submitOnboardInState,
  SUPER_FUNDS,
  superQuestions,
  taxQuestions,
  upgradeState,
  withStep,
  type OnboardAnswers,
  type OnboardDraft,
  type OnboardStep,
} from "../server/payroll";

const TODAY = "2026-12-09";
const HASH = "a".repeat(64);
const personal = { first: " Odette ", last: "Garrison", dob: "1994-07-13", gender: "f", addr1: "12 Harbour St", suburb: "Sydney", state: "NSW", postcode: "2000", mobile: "0400 111 222", email: "og@example.com" };
const tax = { hasTfn: "yes", tfn: "123 456 782", resident: "yes", industry: "no", help: "no", tft: "yes", extraTax: "no" };
const sup = { hasFund: "yes", fundType: "nominate", smsf: "no", fundUsi: "53226460365001", member: "A1234" };
const bank = { bankName: "Odette Garrison", bsb: "062-000", account: "1234 5678" };

/** Save the four steps in turn, as the page does; `over` changes a step's answers. */
function draftOf(over: Partial<Record<OnboardStep, Record<string, string>>> = {}): OnboardDraft {
  let d = EMPTY_DRAFT;
  const steps: [OnboardStep, Record<string, string>][] = [
    ["personal", { ...personal, ...over.personal }],
    ["tax", over.tax ?? tax],
    ["super", over.super ?? sup],
    ["bank", { ...bank, ...over.bank }],
  ];
  for (const [step, raw] of steps) {
    const c = checkOnboardStep(step, raw, TODAY, d.values);
    assert.ok(c.ok, `${step}: ${JSON.stringify(!c.ok && c.fieldErrors)}`);
    d = withStep(d, step, c.values);
  }
  return d;
}
function answersOf(over: Partial<Record<OnboardStep, Record<string, string>>> = {}): OnboardAnswers {
  const all = checkOnboardAll(draftOf(over), TODAY);
  assert.ok(all.ok);
  return all.answers;
}
const errorsOf = (step: OnboardStep, raw: Record<string, string>, kept: Record<string, string> = {}) => {
  const c = checkOnboardStep(step, raw, TODAY, kept);
  return c.ok ? {} : c.fieldErrors;
};

function invited() {
  const state = emptyState();
  const c = checkInvite({ payee: "employee", income: "SAW", first: "Odette", last: "Garrison", email: "og@example.com", due: "2026-12-20" }, TODAY);
  assert.ok(c.ok);
  const added = addInviteToState(state, c.input, { id: "inv1", today: TODAY, who: "Sam Lee", business: "Harbour Cafe", keyHash: HASH });
  assert.ok(added.ok);
  return state;
}

describe("Activate your account", () => {
  it("needs a password of 8 characters with a number, a phone number and the tick", () => {
    assert.ok(checkActivation({ password: "sunny-day7", phone: "0400 000 000", agree: "on" }).ok);
    const c = checkActivation({ password: "longbutnonumber", phone: "12", agree: "" });
    assert.ok(!c.ok);
    assert.deepEqual(Object.keys(c.fieldErrors).sort(), ["agree", "password", "phone"]);
    assert.ok(!checkActivation({ password: "abc1", phone: "0400000000", agree: "on" }).ok);
  });

  it("is kept on the invite once, and survives a save and a load", () => {
    const state = invited();
    const account = { hash: "c2FsdA.aGFzaA", phone: "0400 000 000", at: "2026-12-09T01:00:00.000Z" };
    assert.ok(activateInState(state, "inv1", account));
    assert.equal(activateInState(state, "inv1", account), null);
    const back = upgradeState(JSON.parse(JSON.stringify(state)));
    assert.deepEqual(back.invites?.[0].account, account);
    assert.equal(cleanInvites([{ ...back.invites![0], account: { hash: "not a hash" } }])[0].account, undefined);
  });
});

describe("personal details", () => {
  it("are tidied and need everything Xero asks for", () => {
    const c = checkOnboardStep("personal", personal, TODAY);
    assert.ok(c.ok);
    assert.equal(c.values.first, "Odette");
    const e = errorsOf("personal", {});
    assert.deepEqual(Object.keys(e).sort(), ["addr1", "dob", "email", "first", "gender", "last", "mobile", "postcode", "state", "suburb"]);
    assert.deepEqual(e.first, ["First name is required"]);
  });
  it("keep the optional title, a mobile typed after +61, and name the address and postcode as the form does", () => {
    const c = checkOnboardStep("personal", { ...personal, salutation: "Ms", mobile: "+61 412 345 678" }, TODAY);
    assert.ok(c.ok);
    assert.equal(c.values.salutation, "Ms");
    assert.equal(c.values.mobile, "+61 412 345 678");
    const none = checkOnboardStep("personal", personal, TODAY);
    assert.ok(none.ok && none.values.salutation === "");
    assert.deepEqual(errorsOf("personal", { ...personal, salutation: "Sir" }).salutation, ["Choose a title from the list"]);
    const e = errorsOf("personal", { ...personal, addr1: "", postcode: "" });
    assert.deepEqual(e.addr1, ["Address is required"]);
    assert.deepEqual(e.postcode, ["Postcode is required"]);
    const rows = reviewSections({ ...personal, first: "Odette", salutation: "Ms" });
    assert.equal(rows[0].rows[0][1], "Ms Odette Garrison");
    assert.deepEqual(rows[2].rows.map((r) => r[0]), ["Mobile number", "Email"]);
  });
  it("word a wrong mobile or email as needed, not optional, and refuse a birthday in the future", () => {
    const e = errorsOf("personal", { ...personal, mobile: "12", email: "nope", dob: "2027-01-01" });
    assert.ok(!e.mobile[0].includes("leave it blank"));
    assert.ok(!e.email[0].includes("leave it blank"));
    assert.ok(e.dob);
  });
});

describe("tax details: which question shows after which answer (Xero's branching)", () => {
  it("asks only the TFN question first", () => {
    assert.deepEqual(taxQuestions({}), ["hasTfn"]);
    assert.deepEqual(errorsOf("tax", {}), { hasTfn: ["Indicate if you can provide a TFN"] });
  });
  it("no TFN: the reason and residency, nothing else", () => {
    assert.deepEqual(taxQuestions({ hasTfn: "no" }), ["hasTfn", "noTfnReason", "resident"]);
    assert.deepEqual(taxQuestions({ hasTfn: "no", noTfnReason: "declined", resident: "yes", industry: "no" }), ["hasTfn", "noTfnReason", "resident"]);
    assert.deepEqual(Object.keys(errorsOf("tax", { hasTfn: "no" })).sort(), ["noTfnReason", "resident"]);
  });
  it("a TFN: the number, then residency", () => {
    assert.deepEqual(taxQuestions({ hasTfn: "yes" }), ["hasTfn", "tfn", "resident"]);
    assert.deepEqual(errorsOf("tax", { hasTfn: "yes" }).tfn, ["Tax file number is required"]);
    for (const tfn of ["12345", "123456789", "12345678a", "1234567821"]) assert.deepEqual(errorsOf("tax", { hasTfn: "yes", tfn }).tfn, ["Enter a valid tax file number"], tfn);
    assert.equal(errorsOf("tax", { hasTfn: "yes", tfn: "123456782" }).tfn, undefined);
  });
  it("foreign resident: shearing or crops; if not, the study loan; then additional tax, never the threshold", () => {
    const base = { hasTfn: "yes", resident: "no" };
    assert.deepEqual(taxQuestions(base), ["hasTfn", "tfn", "resident", "shearing"]);
    assert.deepEqual(taxQuestions({ ...base, shearing: "yes" }), ["hasTfn", "tfn", "resident", "shearing", "extraTax"]);
    assert.deepEqual(taxQuestions({ ...base, shearing: "no" }), ["hasTfn", "tfn", "resident", "shearing", "help", "extraTax"]);
  });
  it("resident, no special industry: study loan, tax-free threshold, additional tax", () => {
    assert.deepEqual(taxQuestions({ hasTfn: "yes", resident: "yes" }), ["hasTfn", "tfn", "resident", "industry"]);
    assert.deepEqual(taxQuestions({ hasTfn: "yes", resident: "yes", industry: "no" }), ["hasTfn", "tfn", "resident", "industry", "help", "tft", "extraTax"]);
  });
  it("resident in horticulture or entertainment: the type of work decides the rest", () => {
    const base = { hasTfn: "yes", resident: "yes", industry: "yes" };
    assert.deepEqual(taxQuestions(base).slice(4), ["workType"]);
    assert.deepEqual(taxQuestions({ ...base, workType: "shearing" }).slice(4), ["workType", "extraTax"]);
    assert.deepEqual(taxQuestions({ ...base, workType: "actor" }).slice(4), ["workType", "actorPay"]);
    assert.deepEqual(taxQuestions({ ...base, workType: "actor", actorPay: "performance" }).slice(4), ["workType", "actorPay", "performances"]);
    assert.deepEqual(taxQuestions({ ...base, workType: "actor", actorPay: "performance", performances: "4plus" }).slice(4), ["workType", "actorPay", "performances", "tft", "extraTax"]);
    assert.deepEqual(taxQuestions({ ...base, workType: "actor", actorPay: "performance", performances: "under4" }).slice(4), ["workType", "actorPay", "performances", "extraTax"]);
    assert.deepEqual(taxQuestions({ ...base, workType: "actor", actorPay: "promotional" }).slice(4), ["workType", "actorPay", "extraTax"]);
    assert.deepEqual(taxQuestions({ ...base, workType: "actor", actorPay: "neither" }).slice(4), ["workType", "actorPay", "tft", "extraTax"]);
  });
  it("additional tax: Yes asks the amount, in dollars with up to 2 decimals", () => {
    const base = { ...tax, extraTax: "yes" };
    assert.deepEqual(errorsOf("tax", base).extraAmount, ["Indicate the amount you'd like withheld per payslip"]);
    for (const extraAmount of ["-5", "1.234", "abc"]) assert.deepEqual(errorsOf("tax", { ...base, extraAmount }).extraAmount, ["Enter a valid dollar amount (up to 2 decimal places)"], extraAmount);
    const ok = checkOnboardStep("tax", { ...base, extraAmount: "$25.5" }, TODAY);
    assert.ok(ok.ok);
    assert.equal(ok.values.extraAmount, "25.50");
    assert.equal(readDollars("0"), 0);
    assert.equal(readDollars("1,000.00"), 1000);
  });
  it("drops answers to questions no longer asked, and keeps a saved TFN when it is left blank", () => {
    const c = checkOnboardStep("tax", { ...tax, tfn: "", industry: "no", workType: "actor", actorPay: "neither" }, TODAY, { tfn: "123456782" });
    assert.ok(c.ok);
    assert.equal(c.values.tfn, "123456782");
    assert.equal(c.values.workType, "");
    assert.equal(c.values.actorPay, "");
  });
});

describe("superannuation: Xero's branching", () => {
  it("no existing fund, or the employer's default fund: nothing more to give", () => {
    assert.deepEqual(superQuestions({}), ["hasFund"]);
    assert.deepEqual(errorsOf("super", {}), { hasFund: ["Indicate if you have an existing super fund"] });
    assert.deepEqual(superQuestions({ hasFund: "no" }), ["hasFund"]);
    assert.deepEqual(superQuestions({ hasFund: "yes" }), ["hasFund", "fundType"]);
    assert.deepEqual(superQuestions({ hasFund: "yes", fundType: "default" }), ["hasFund", "fundType"]);
    assert.ok(checkOnboardStep("super", { hasFund: "no" }, TODAY).ok);
  });
  it("their own fund: self-managed or not decides the fields", () => {
    assert.deepEqual(superQuestions({ hasFund: "yes", fundType: "nominate" }), ["hasFund", "fundType", "smsf"]);
    assert.deepEqual(superQuestions({ hasFund: "yes", fundType: "nominate", smsf: "no" }).slice(3), ["fundUsi", "member"]);
    assert.deepEqual(superQuestions({ hasFund: "yes", fundType: "nominate", smsf: "yes" }).slice(3), ["smsfName", "smsfAbn", "smsfEsa", "smsfMember", "smsfAccName", "smsfBsb", "smsfAccount"]);
  });
  it("a listed fund needs picking and a member number of up to 20 characters", () => {
    const e = errorsOf("super", { hasFund: "yes", fundType: "nominate", smsf: "no" });
    assert.deepEqual(e, { fundUsi: ["Fund is required"], member: ["Member number is required"] });
    assert.deepEqual(errorsOf("super", { ...sup, member: "x".repeat(21) }).member, ["Member number can't exceed 20 characters"]);
  });
  it("a self-managed fund: Xero's messages", () => {
    const base = { hasFund: "yes", fundType: "nominate", smsf: "yes" };
    const e = errorsOf("super", base);
    assert.deepEqual(Object.keys(e).sort(), ["smsfAbn", "smsfAccName", "smsfAccount", "smsfBsb", "smsfEsa", "smsfName"]);
    const bad = errorsOf("super", { ...base, smsfName: "Sharma Family SMSF", smsfAbn: "12345678901", smsfEsa: "!!bad alias!!", smsfMember: "x".repeat(24), smsfAccName: "Sharma SMSF", smsfBsb: "12-", smsfAccount: "1234567890123" });
    assert.deepEqual(bad.smsfAbn, ["Enter a valid Fund ABN"]);
    assert.deepEqual(bad.smsfEsa, ["Electronic service address must contain only alphanumeric characters"]);
    assert.deepEqual(bad.smsfMember, ["Member number can't exceed 20 characters"]);
    assert.deepEqual(bad.smsfBsb, ["BSB number must be 6 digits"]);
    assert.deepEqual(bad.smsfAccount, ["Bank account number must be up to 9 digits"]);
    const ok = checkOnboardStep("super", { ...base, smsfName: "Sharma Family SMSF", smsfAbn: "65 714 394 898", smsfEsa: "SMSFDATA", smsfAccName: "Sharma SMSF", smsfBsb: "062-000", smsfAccount: "123456" }, TODAY);
    assert.ok(ok.ok);
  });
  it("the fund list: real ABNs, and a search by name or USI", () => {
    for (const f of SUPER_FUNDS) assert.ok(isAbn(f.abn), f.name);
    assert.equal(isAbn("12345678901"), false);
    assert.deepEqual(searchFunds("australiansuper").map((f) => f.usi), ["STA0100AU"]);
    assert.deepEqual(searchFunds("HST0100").map((f) => f.name), ["HESTA"]);
    assert.deepEqual(searchFunds("zzzznotafund"), []);
    assert.deepEqual(searchFunds(""), []);
    assert.equal(findFund("STA0100AU")?.abn, "65714394898");
  });
});

describe("bank details", () => {
  it("Xero's rules and messages", () => {
    assert.deepEqual(errorsOf("bank", {}), { bankName: ["Account name is required"], bsb: ["BSB number is required"], account: ["Bank account number is required"] });
    const e = errorsOf("bank", { bankName: "A".repeat(40), bsb: "12-", account: "abc" });
    assert.deepEqual(e.bankName, ["Account name must be less than 32 characters"]);
    assert.deepEqual(e.bsb, ["BSB number must be 6 digits"]);
    assert.deepEqual(e.account, ["Bank account number must be up to 9 digits"]);
    assert.ok(errorsOf("bank", { ...bank, bankName: "Rohan <script>" }).bankName);
    assert.ok(errorsOf("bank", { ...bank, account: "1234567890" }).account);
    const ok = checkOnboardStep("bank", bank, TODAY);
    assert.ok(ok.ok);
    assert.deepEqual(ok.values, { bankName: "Odette Garrison", bsb: "062000", account: "12345678" });
  });
  it("a blank account number is refused even when one is saved (the saved one is shown in its box)", () => {
    const c = checkOnboardStep("bank", { ...bank, account: "" }, TODAY, { account: "999888" });
    assert.ok(!c.ok);
    assert.deepEqual(c.fieldErrors.account, ["Bank account number is required"]);
  });
});

describe("saving and sending", () => {
  it("lists saved steps in order, never sends the TFN back, and sends their own account number whole", () => {
    let d = withStep(EMPTY_DRAFT, "tax", { hasTfn: "no" });
    d = withStep(d, "personal", { first: "Odette" });
    assert.deepEqual(d.done, ["personal", "tax"]);
    const v = publicValues(draftOf().values);
    assert.equal(v.tfn, undefined);
    assert.equal(v.tfnEnd, "782");
    assert.equal(v.account, "12345678");
    assert.equal(v.accountEnd, undefined);
    const fund = publicValues({ smsfAccount: "55501234" });
    assert.equal(fund.smsfAccount, undefined);
    assert.equal(fund.smsfAccountEnd, "234");
  });
  it("Submit needs every step saved and checks each again", () => {
    const all = checkOnboardAll(draftOf(), TODAY);
    assert.ok(all.ok);
    const missing = checkOnboardAll({ ...draftOf(), done: ["personal", "tax", "super"] }, TODAY);
    assert.ok(!missing.ok);
    assert.equal(missing.step, "bank");
    const d = draftOf();
    const broken = checkOnboardAll({ ...d, values: { ...d.values, bsb: "12" } }, TODAY);
    assert.ok(!broken.ok);
    assert.equal(broken.step, "bank");
  });
  it("the answers carry everything asked", () => {
    const a = answersOf();
    assert.equal(a.tfn, "123456782");
    assert.equal(a.resident, true);
    assert.equal(a.tft, true);
    assert.equal(a.help, false);
    assert.equal(a.fund, "Aware Super");
    assert.equal(a.fundUsi, "53226460365001");
    assert.equal(a.fundAbn, "53226460365");
    assert.equal(a.member, "A1234");
    assert.deepEqual(a.bank, { name: "Odette Garrison", bsb: "062000", account: "12345678" });
    assert.equal(a.personal.first, "Odette");
    const performer = answersOf({ tax: { hasTfn: "yes", tfn: "123456782", resident: "yes", industry: "yes", workType: "actor", actorPay: "performance", performances: "under4", extraTax: "yes", extraAmount: "40" } });
    assert.equal(performer.work, "actor");
    assert.equal(performer.performances, "under4");
    assert.equal(performer.tft, false);
    assert.equal(performer.extraTax, 40);
    const noTfn = answersOf({ tax: { hasTfn: "no", noTfnReason: "waiting", resident: "yes" }, super: { hasFund: "no" } });
    assert.equal(noTfn.tfn, "");
    assert.equal(noTfn.noTfnReason, "waiting");
    assert.equal(noTfn.fund, "");
  });
  it("the Review lists only the questions asked, with the TFN masked and their own account number whole", () => {
    const v = publicValues(draftOf().values);
    const s = reviewSections(v);
    assert.deepEqual(s.map((x) => x.title), ["Basic information", "Address", "Contact information", "Tax details", "Superannuation details", "Bank details"]);
    const tax = s.find((x) => x.title === "Tax details")!.rows.map((r) => r[0]);
    assert.deepEqual(tax, ["Tax file number", "Australian resident for tax purposes", "Horticulture or arts and entertainment", "Student loan", "Claim the tax free threshold", "Additional tax withheld"]);
    assert.ok(!JSON.stringify(s).includes("123456782"));
    assert.deepEqual(s.find((x) => x.title === "Bank details")!.rows.at(-1), ["Bank account number", "12345678"]);
  });
  it("a draft is kept on the invite until they send, then goes", () => {
    const state = invited();
    assert.ok(saveDraftInState(state, "inv1", draftOf()));
    assert.deepEqual(upgradeState(JSON.parse(JSON.stringify(state))).invites?.[0].draft?.done, ["personal", "tax", "super", "bank"]);
    assert.ok(submitOnboardInState(state, "inv1", answersOf()));
    assert.equal(findInvite(state, "inv1")?.draft, undefined);
    assert.equal(saveDraftInState(state, "inv1", draftOf()), null);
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
    assert.equal(invitesOf(state)[0].status, "sent");
    const c = { answers: answersOf() };
    assert.ok(submitOnboardInState(state, "inv1", c.answers));
    assert.equal(invitesOf(state)[0].status, "ready");
    // a second send changes nothing
    const again = { answers: answersOf({ super: { hasFund: "no" } }) };
    assert.equal(submitOnboardInState(state, "inv1", again.answers), null);
    assert.equal(findInvite(state, "inv1")?.answers?.fund, "Aware Super");
    assert.equal(submitOnboardInState(state, "nope", c.answers), null);
  });

  it("survive a save and a load, and junk does not", () => {
    const state = invited();
    const c = { answers: answersOf() };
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
    const c = { answers: answersOf() };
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
    const c = { answers: answersOf() };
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
    const c = { answers: answersOf({ tax: { hasTfn: "no", noTfnReason: "declined", resident: "yes" } }) };
    submitOnboardInState(state, "inv1", c.answers);
    assert.equal(onboardSummaryOf(findInvite(state, "inv1")!)?.tfnMask, "");
  });

  it("the firm's Review lists them in Xero's groups, with the TFN and the account number masked", () => {
    const state = invited();
    const invite = findInvite(state, "inv1")!;
    assert.equal(firmReviewOf(invite), null);
    submitOnboardInState(state, "inv1", answersOf());
    const r = firmReviewOf(invite);
    assert.ok(r);
    assert.equal(r.first, "Odette");
    assert.equal(r.super, "existing");
    assert.equal(r.hasTfn, true);
    assert.deepEqual(r.groups.map((g) => [g.title, g.cards.map((c) => c.title)]), [
      ["Personal information", ["Basic information", "Address", "Contact details", "Emergency contact"]],
      ["Tax information", ["Tax details"]],
      ["Superannuation", ["Superannuation details"]],
      ["Bank information", ["Bank details"]],
    ]);
    const rows = Object.fromEntries(r.groups.flatMap((g) => g.cards.filter((c) => c.title !== "Emergency contact").flatMap((c) => c.rows)));
    assert.equal(rows["Tax file number"], "••• ••• 782");
    assert.equal(rows["Tax scale type"], "Regular");
    assert.equal(rows["Fund name"], "Aware Super");
    assert.equal(rows["Bank account number"], "••••678");
    assert.equal(rows["BSB number"], "062-000");
    assert.equal(rows["Address line 1"], "12 Harbour St");
    assert.ok(!JSON.stringify(r).includes("123456782"));
    assert.ok(!JSON.stringify(r).includes("12345678"));
    // their own page doesn't ask for an emergency contact
    assert.ok(r.groups[0].cards[3].rows.every(([, v]) => v === ""));
  });

  it("the firm's Review says when there is no TFN and no fund of their own", () => {
    const state = invited();
    submitOnboardInState(state, "inv1", answersOf({ tax: { hasTfn: "no", noTfnReason: "declined", resident: "yes" }, super: { hasFund: "no" } }));
    const r = firmReviewOf(findInvite(state, "inv1")!);
    assert.ok(r);
    assert.equal(r.hasTfn, false);
    assert.equal(r.super, "default");
    const tax = Object.fromEntries(r.groups[1].cards[0].rows);
    assert.equal(tax["Tax file number"], "Not provided");
    assert.ok(tax["TFN exemption"]);
  });

  it("save and continue puts them on file with all of it; before their details arrive it is refused", () => {
    const state = invited();
    const early = approveInvite(state, "inv1", TODAY);
    assert.ok(!early.ok);
    assert.equal(state.emps.length, 0);
    submitOnboardInState(state, "inv1", answersOf());
    // details that have arrived are reviewed, not switched to manual
    assert.ok(!switchInviteToManual(state, "inv1", TODAY).ok);
    const moved = approveInvite(state, "inv1", TODAY);
    assert.ok(moved.ok);
    assert.equal(moved.employee.tfn, "123456782");
    assert.equal(moved.employee.fund, "Aware Super");
    assert.equal(moved.employee.personal?.addr1, "12 Harbour St");
    assert.deepEqual(moved.employee.bank, { name: "Odette Garrison", bsb: "062000", account: "12345678" });
    assert.equal(state.invites, undefined);
    assert.ok(!approveInvite(state, "inv1", TODAY).ok);
    assert.equal(state.emps.length, 1);
  });

  it("reject and discard deletes what they sent and puts them on file from the invite's name and email alone", () => {
    const state = invited();
    assert.ok(!rejectInvite(state, "inv1", TODAY).ok);
    submitOnboardInState(state, "inv1", answersOf());
    const moved = rejectInvite(state, "inv1", TODAY);
    assert.ok(moved.ok);
    assert.equal(moved.employee.name, "Odette Garrison");
    assert.equal(moved.employee.email, "og@example.com");
    assert.equal(moved.employee.tfn, "");
    assert.equal(moved.employee.fund, "");
    assert.equal(moved.employee.bank, undefined);
    assert.equal(moved.employee.personal?.addr1, "");
    assert.equal(state.invites, undefined);
    assert.ok(!JSON.stringify(state).includes("123456782"));
    assert.ok(!rejectInvite(state, "inv1", TODAY).ok);
    assert.equal(state.emps.length, 1);
  });

  it("land on the new employee's file", () => {
    const state = invited();
    const c = { answers: answersOf({ tax: { hasTfn: "yes", tfn: "123456782", resident: "no", shearing: "no", help: "no", extraTax: "no" } }) };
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
    const c = { answers: answersOf() };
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
