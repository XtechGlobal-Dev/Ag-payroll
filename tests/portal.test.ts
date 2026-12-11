/** The staff portal (2026-12-11): what an employee sees of their own pay, and what they may change. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyPortal, applyTab, approvalsFor, checkPassword, defaultState, emptyHours, invitePortal, portalPageOf, portalStatusOf, removePortal, rosterOf, stateForBrowser, type AppState, type Employee } from "../server/payroll/index.ts";

let n = 0;
const newId = () => `x${++n}`;
const at = { today: "2026-11-20", now: "2026-11-20T01:00:00Z", newId };
const ctx = { ...at, who: "Sam" };
const person = (s: AppState, id: string): Employee => s.emps.find((e) => e.id === id)!;
/** Mia and Leo, where Leo approves leave and timesheets. */
function business(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" });
  for (const e of s.emps) e.hrs = emptyHours();
  const leo = person(s, "E002");
  leo.rec = { ...leo.rec, employment: { approveLeave: true, approveTimes: true } as never };
  applyTab(s, "E001", "leave-type", { key: "al", method: "fixed", hours: "152", opening: "40", payOut: true } as never, ctx as never);
  for (const id of ["E001", "E002"]) invitePortal(person(s, id), "0".repeat(64), ctx);
  return s;
}
const mia = (s: AppState, op: string, data: unknown) => applyPortal(s, "E001", op, data, at);
const leo = (s: AppState, op: string, data: unknown) => applyPortal(s, "E002", op, data, at);
const ask = (s: AppState, key = "al") => mia(s, "leave-request", { kind: "leave", key, start: "2026-11-25", end: "2026-11-25", hours: ["7.6"], desc: "Dentist" });
const request = (s: AppState) => person(s, "E001").rec!.leave!.requests[0];

describe("the way in", () => {
  it("is none, invited, then active; a new link drops the password, and removing it drops everything", () => {
    const s = business();
    const e = person(s, "E001");
    assert.equal(portalStatusOf(e).state, "invited");
    Object.assign(e.rec!.portal!, { hash: "h", at: "2026-11-20", seen: "2026-11-21" });
    assert.deepEqual(portalStatusOf(e), { state: "active", on: "2026-11-20", seen: "2026-11-21" });
    invitePortal(e, "1".repeat(64), ctx);
    assert.equal(e.rec!.portal!.hash, undefined);
    assert.equal(removePortal(e, ctx), true);
    assert.equal(e.rec!.portal, undefined);
    assert.equal(removePortal(e, ctx), false);
  });
  it("the firm's browser never gets the hashes", () => {
    const s = business();
    for (const what of [stateForBrowser(s), rosterOf(s)]) assert.doesNotMatch(JSON.stringify(what), /0{64}/);
  });
  it("a password is 8 characters or more with a number", () => {
    assert.deepEqual(["", "short1", "longenough", "longenough1"].map((p) => checkPassword(p).ok), [false, false, false, true]);
  });
});

describe("their own page", () => {
  it("never carries a TFN, the hash of the link, or another person's record", () => {
    const s = business();
    const out = JSON.stringify(portalPageOf(s, person(s, "E001"), at.today));
    for (const e of s.emps) if (e.tfn) assert.equal(out.includes(e.tfn), false);
    assert.doesNotMatch(out, /0{64}/);
    assert.doesNotMatch(out, /E002/);
  });
  it("leave is always sent for approval, even when the page asks for more", () => {
    const s = business();
    assert.equal(mia(s, "leave-request", { kind: "cash", key: "al", start: "2026-11-25", end: "2026-11-25", hours: ["7.6"], desc: "", review: false }).ok, true);
    assert.deepEqual([request(s).status, request(s).kind], ["requested", "leave"]);
  });
  it("a request can be cancelled until it is answered", () => {
    const s = business();
    ask(s);
    const { id } = request(s);
    applyTab(s, "E001", "leave-approve", { id } as never, ctx as never);
    assert.equal(mia(s, "leave-cancel", { id }).ok, false);
    const t = business();
    ask(t);
    assert.equal(mia(t, "leave-cancel", { id: request(t).id }).ok, true);
    assert.equal(person(t, "E001").rec!.leave!.requests.length, 0);
  });
  it("contact details are saved, and nothing else in what was sent is", () => {
    const s = business();
    person(s, "E001").personal = { first: "Mia", last: "Chen" } as never;
    const { name, tfn } = person(s, "E001");
    const done = mia(s, "details", { mobile: "0411 222 333", first: "Someone", email: "x@example.com", rate: 999, tfn: "1" });
    assert.equal(done.ok, true, JSON.stringify(done));
    const e = person(s, "E001");
    assert.deepEqual([e.name, e.tfn], [name, tfn]);
    assert.match(String(e.personal!.mobile), /0411/);
    assert.notEqual(e.email, "x@example.com");
  });
  it("a timesheet can be filled in and sent, but not changed once it is approved, and never someone else's", () => {
    const s = business();
    const made = mia(s, "create", { start: "2026-11-16" });
    assert.equal(made.ok, true, JSON.stringify(made));
    const id = (made as { id: string }).id;
    assert.equal(leo(s, "save", { id, lines: [] }).ok, false);
    assert.equal(mia(s, "create", { start: "2026-11-16" }).ok, false);
    assert.equal(mia(s, "submit", { id, lines: [{ key: "ord", hours: ["7.6", ...Array(13).fill("")] }] }).ok, true);
    assert.equal(mia(s, "save", { id, lines: [] }).ok, false);
    assert.equal(mia(s, "approve", { kind: "times", id, emp: "E001" }).ok, false);
    assert.equal(leo(s, "approve", { kind: "times", id, emp: "E001" }).ok, true);
    assert.equal(mia(s, "draft", { id }).ok, false);
    assert.equal(mia(s, "delete", { id }).ok, false);
  });
  it("someone who has left can only look", () => {
    const s = business();
    person(s, "E001").inc = false;
    assert.equal(ask(s).ok, false);
    assert.equal(portalPageOf(s, person(s, "E001"), at.today).shut, true);
  });
});

describe("approving", () => {
  it("only someone who can approve, only for others, and only when it is theirs", () => {
    const s = business();
    ask(s);
    assert.deepEqual(approvalsFor(s, person(s, "E002")).map((a) => [a.emp, a.kind, a.note]), [["E001", "leave", "Dentist"]]);
    assert.deepEqual(approvalsFor(s, person(s, "E001")), []);
    const item = { kind: "leave", id: request(s).id, emp: "E001" };
    assert.equal(mia(s, "approve", item).ok, false);
    const employment = person(s, "E001").rec!.employment as { leaveBy?: string } | undefined;
    person(s, "E001").rec!.employment = { ...employment, leaveBy: "Demo Accountant" } as never;
    assert.deepEqual(approvalsFor(s, person(s, "E002")), []);
    person(s, "E001").rec!.employment = { ...employment, leaveBy: "" } as never;
    assert.equal(leo(s, "approve", item).ok, true);
    assert.equal(request(s).status, "approved");
    assert.equal(leo(s, "approve", item).ok, false);
  });
  it("family violence leave is never shown to a workmate", () => {
    const s = business();
    applyTab(s, "E001", "leave-type", { key: "fdv", method: "none", hours: "", opening: "76", payOut: false } as never, ctx as never);
    ask(s, "fdv");
    assert.equal(request(s).key, "fdv");
    assert.deepEqual(approvalsFor(s, person(s, "E002")), []);
  });
});
