/**
 * "Invite to self-onboard" form checks (server/payroll/invite.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkInvite, INCOME_TYPES } from "../server/payroll";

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
