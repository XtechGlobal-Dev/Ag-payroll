/**
 * "Invite to self-onboard" form checks (server/payroll/invite.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addInviteToState, addPersonToState, checkInvite, checkPersonal, cleanInvites, emptyState, findInvite, INCOME_TYPES, incomeLabel, inviteFormOf, invitesOf, markInviteEmailed, removeInviteFromState, switchInviteToManual, upgradeState, type InviteInput } from "../server/payroll";

const TODAY = "2026-12-09";
const good = { payee: "employee", income: "SAW", first: " Odette ", last: "Garrison", email: "og@example.com", due: "2026-12-20" };

describe("checkInvite", () => {
  it("accepts a complete invite and tidies the text", () => {
    const c = checkInvite(good, TODAY);
    assert.ok(c.ok);
    assert.deepEqual(c.input, {
      payee: "employee",
      income: "SAW",
      first: "Odette",
      last: "Garrison",
      email: "og@example.com",
      due: "2026-12-20",
      contact: { first: "", last: "", email: "", phone: "" },
    });
  });

  it("needs the income type, both names, the email and the due date", () => {
    const c = checkInvite({ payee: "employee" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(Object.keys(c.fieldErrors).sort(), ["due", "email", "first", "income", "last"]);
    assert.deepEqual(c.fieldErrors.first, ["Enter your employee's first name."]);
  });

  it("words the messages for a contractor", () => {
    const c = checkInvite({ payee: "contractor", income: "VOL" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(c.fieldErrors.email, ["Enter your contractor's email address."]);
  });

  it("only takes an income type that belongs to the payee type", () => {
    assert.ok(!checkInvite({ ...good, income: "VOL" }, TODAY).ok);
    assert.ok(!checkInvite({ ...good, payee: "contractor" }, TODAY).ok);
    assert.ok(checkInvite({ ...good, payee: "contractor", income: "VOL" }, TODAY).ok);
    for (const t of INCOME_TYPES.employee) assert.ok(checkInvite({ ...good, income: t.code }, TODAY).ok, t.code);
    for (const t of INCOME_TYPES.contractor) assert.ok(checkInvite({ ...good, payee: "contractor", income: t.code }, TODAY).ok, t.code);
  });

  it("refuses a payee type it doesn't know", () => {
    const c = checkInvite({ ...good, payee: "director" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(c.fieldErrors.payee, ["Choose employee or contractor."]);
  });

  it("refuses a badly formed email", () => {
    const c = checkInvite({ ...good, email: "og@example" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(Object.keys(c.fieldErrors), ["email"]);
  });

  it("takes today as the due date, and refuses yesterday and days that don't exist", () => {
    assert.ok(checkInvite({ ...good, due: TODAY }, TODAY).ok);
    const past = checkInvite({ ...good, due: "2026-12-08" }, TODAY);
    assert.ok(!past.ok);
    assert.deepEqual(past.fieldErrors.due, ["Choose today or a later date."]);
    for (const due of ["2027-02-31", "20-12-2026", "soon"]) assert.ok(!checkInvite({ ...good, due }, TODAY).ok, due);
  });

  it("keeps the contact person, whose details are all optional", () => {
    const c = checkInvite({ ...good, cfirst: "Sally", clast: "Martin", cemail: "sm@example.com", cphone: "+61 2 5550 1234" }, TODAY);
    assert.ok(c.ok);
    assert.deepEqual(c.input.contact, { first: "Sally", last: "Martin", email: "sm@example.com", phone: "+61 2 5550 1234" });
  });

  it("checks the contact person's email and phone when they are given", () => {
    const c = checkInvite({ ...good, cemail: "sally", cphone: "call me" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(Object.keys(c.fieldErrors).sort(), ["cemail", "cphone"]);
    assert.ok(!checkInvite({ ...good, cphone: "12345" }, TODAY).ok);
    assert.ok(checkInvite({ ...good, cphone: "(02) 5550-1234" }, TODAY).ok);
  });
});

describe("invites kept on the business's document", () => {
  const input = (over: Partial<InviteInput> = {}): InviteInput => ({
    payee: "employee",
    income: "SAW",
    first: "Rohan",
    last: "Sharma",
    email: "rohan@example.com",
    due: "2026-12-25",
    contact: { first: "", last: "", email: "", phone: "" },
    ...over,
  });
  const HASH = "a".repeat(64);
  const by = (id: string) => ({ id, today: TODAY, who: "Sam Tester", business: "Harbour Cafe", keyHash: HASH });
  const kept = { sentOn: TODAY, by: "Sam Tester", business: "Harbour Cafe", keyHash: HASH };

  it("keeps an invite with the day it was saved and who saved it", () => {
    const s = emptyState();
    const a = addInviteToState(s, input(), by("a1"));
    assert.ok(a.ok);
    assert.deepEqual(s.invites, [{ ...input(), id: "a1", ...kept }]);
    assert.equal(findInvite(s, "a1")?.email, "rohan@example.com");
    assert.equal(findInvite(s, "nope"), null);
    // nobody is put on file by an invite
    assert.equal(s.emps.length, 0);
  });

  it("refuses a second invite for the same email address, whatever its capitals", () => {
    const s = emptyState();
    addInviteToState(s, input(), by("a1"));
    const again = addInviteToState(s, input({ first: "Ro", email: "ROHAN@example.com" }), by("a2"));
    assert.ok(!again.ok);
    assert.deepEqual(Object.keys(again.fieldErrors), ["email"]);
    assert.equal(s.invites?.length, 1);
  });

  // 2026-12-10: before it, this invite was kept, and reviewing it put the same person on file twice
  it("refuses an invite to an email address that belongs to someone already on file, whatever its capitals", () => {
    const s = emptyState();
    const person = checkPersonal({ first: "Rohan", last: "Sharma", email: "Rohan@Example.com" }, TODAY);
    assert.ok(person.ok);
    addPersonToState(s, person.input);
    const refused = addInviteToState(s, input(), by("a1"));
    assert.ok(!refused.ok);
    assert.deepEqual(Object.keys(refused.fieldErrors), ["email"]);
    assert.match(refused.fieldErrors.email[0], /Rohan Sharma.*already on file/);
    assert.equal((s.invites ?? []).length, 0);
    // someone else's address is still fine, and so is an employee with no email on file
    const other = checkPersonal({ first: "No", last: "Email" }, TODAY);
    assert.ok(other.ok);
    addPersonToState(s, other.input);
    assert.ok(addInviteToState(s, input({ email: "anika@example.com" }), by("a2")).ok);
    assert.equal(s.invites?.length, 1);
  });

  it("lists them A to Z: invite sent, then in progress once they open their link (the due date changes nothing)", () => {
    const s = emptyState();
    addInviteToState(s, input(), by("a1"));
    addInviteToState(s, input({ first: "Anika", last: "Rao", email: "anika@example.com", due: "2026-12-10" }), by("a2"));
    assert.deepEqual(
      invitesOf(s).map((r) => [r.name, r.sentOn, r.due, r.status]),
      [
        ["Anika Rao", TODAY, "2026-12-10", "sent"],
        ["Rohan Sharma", TODAY, "2026-12-25", "sent"],
      ],
    );
    // they set their password on the link, or saved a step: in progress
    findInvite(s, "a2")!.account = { hash: "aa.bb", phone: "0400 000 000", at: TODAY };
    findInvite(s, "a1")!.draft = { values: { first: "Rohan" }, done: [] };
    assert.deepEqual(invitesOf(s).map((r) => r.status), ["progress", "progress"]);
    assert.deepEqual(invitesOf(emptyState()), []);
  });

  it("switch to manual: the invite is cancelled and the person goes on file from its name and email", () => {
    const s = emptyState();
    addInviteToState(s, input(), by("a1"));
    findInvite(s, "a1")!.draft = { values: { addr1: "1 Sydney Ave" }, done: ["personal"] };
    assert.ok(!switchInviteToManual(s, "zz", TODAY).ok);
    const moved = switchInviteToManual(s, "a1", TODAY);
    assert.ok(moved.ok);
    assert.equal(moved.employee.name, "Rohan Sharma");
    assert.equal(moved.employee.email, "rohan@example.com");
    // nothing they had typed comes along: the firm enters it by hand
    assert.equal(moved.employee.personal?.addr1, "");
    assert.equal(moved.employee.tfn, "");
    assert.equal(s.emps.length, 1);
    assert.equal(s.invites, undefined);
    // gone, so a second press changes nothing
    assert.ok(!switchInviteToManual(s, "a1", TODAY).ok);
    assert.equal(s.emps.length, 1);
  });

  it("takes an invite off the list, and leaves no empty list behind", () => {
    const s = emptyState();
    addInviteToState(s, input(), by("a1"));
    assert.equal(removeInviteFromState(s, "zz"), null);
    assert.equal(removeInviteFromState(s, "a1")?.first, "Rohan");
    assert.equal(s.invites, undefined);
    assert.equal(removeInviteFromState(s, "a1"), null);
  });

  it("review: the form starts from the invite, and saving puts the person on file", () => {
    const s = emptyState();
    const a = addInviteToState(s, input(), by("a1"));
    assert.ok(a.ok);
    const start = inviteFormOf(a.invite);
    assert.deepEqual(start, { first: "Rohan", last: "Sharma", email: "rohan@example.com" });
    assert.equal(incomeLabel(a.invite), "Salary and wages");
    const checked = checkPersonal(start, TODAY);
    assert.ok(checked.ok);
    const e = addPersonToState(s, checked.input);
    removeInviteFromState(s, "a1");
    assert.equal(e.name, "Rohan Sharma");
    assert.equal(e.email, "rohan@example.com");
    assert.equal(s.emps.length, 1);
    assert.equal(s.invites, undefined);
  });

  it("a saved document keeps real invites only", () => {
    const real = { ...input(), id: "a1", ...kept };
    // a hash that isn't one is dropped, so no link can match it
    assert.equal(cleanInvites([{ ...real, keyHash: "nope" }])[0].keyHash, "");
    assert.deepEqual(cleanInvites([real, null, "x", { id: "a2" }, { ...real }, { ...real, id: "a3", due: "2026-02-31" }]), [real]);
    assert.deepEqual(cleanInvites("nope"), []);
    const s = upgradeState({ ...emptyState(), invites: [real, { id: "bad" }] as never });
    assert.deepEqual(s.invites, [real]);
    const none = upgradeState({ ...emptyState(), invites: [{ id: "bad" }] as never });
    assert.equal(none.invites, undefined);
  });
});

describe("an invite's email", () => {
  it("keeps the day a mail server took it, through a save and a load", () => {
    const state = emptyState();
    const c = checkInvite(good, TODAY);
    assert.ok(c.ok);
    const added = addInviteToState(state, c.input, { id: "inv9", today: TODAY, who: "Sam Lee", business: "Harbour Cafe", keyHash: "a".repeat(64) });
    assert.ok(added.ok);
    assert.equal(added.invite.emailedOn, undefined);
    assert.equal(markInviteEmailed(state, "inv9", "2026-12-10")?.emailedOn, "2026-12-10");
    assert.equal(markInviteEmailed(state, "nope", "2026-12-10"), null);
    const back = upgradeState(JSON.parse(JSON.stringify(state)));
    assert.equal(back.invites?.[0].emailedOn, "2026-12-10");
    // anything that isn't a day is dropped
    assert.equal(cleanInvites([{ ...state.invites![0], emailedOn: "yesterday" }])[0].emailedOn, undefined);
  });
});
