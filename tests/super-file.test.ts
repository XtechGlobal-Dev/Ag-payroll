/** The super file a clearing house takes (2026-12-11): 133 columns, each in its own place. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultState, emptyHours, openCalendarId, sealRun, superFileOf, SAFF_COLUMNS, syncPayslips, type AppState, type Employee } from "../server/payroll/index.ts";
import { generateFor } from "../src/state/transitions.ts";

const ORG = { name: "Café Uno, Pty Ltd", abn: "51824753556" };
const person = (s: AppState, id: string): Employee => s.emps.find((e) => e.id === id)!;

function paid(): AppState {
  const s = defaultState();
  Object.assign(s.settings, { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02" });
  for (const e of s.emps) {
    e.hrs = { ...emptyHours(), ord: 20 };
    e.inc = e.id === "E001" || e.id === "E002";
  }
  Object.assign(person(s, "E001"), { name: "Mia Chen", fund: "Own Fund", member: "M123", email: "mia@example.com", personal: { dob: "1990-05-01", gender: "f", middle: "", addr1: "1 High St", addr2: "", suburb: "Carlton", postcode: "3053", state: "VIC", phone: "", mobile: "0400 000 000" } });
  s.settings.funds = [{ id: "fund1", name: "Own Fund", kind: "regulated", usi: "ABC0001AU", abn: "65714394898", employer: "" }] as never;
  generateFor(s, openCalendarId(s));
  Object.assign(s.run!, { status: "gross", confirmed: { E001: true, E002: true } });
  sealRun(s);
  syncPayslips(s);
  return s;
}
function ready(): AppState {
  const s = paid();
  s.settings.payFrom = { name: "Us", bsb: "062000", account: "12345678", bank: "CBA", userId: "", text: "", balance: false };
  s.stp = { ...s.stp, payer: { contact: "Sam Jones", phone: "0390000000", email: "pay@example.com" } } as never;
  return s;
}

describe("the super file", () => {
  it("has the format's 133 columns, with the ones that matter where they should be", () => {
    assert.equal(SAFF_COLUMNS.length, 133);
    const at = (n: number) => SAFF_COLUMNS[n - 1];
    assert.deepEqual([at(1), at(6), at(34), at(54), at(58), at(60), at(63)], ["ID", "ABN", "TFN", "Member Client Identifier", "Pay Period Start Date", "Superannuation Guarantee Amount", "Salary Sacrificed Amount"]);
  });
  it("says what the business needs first", () => {
    const r = superFileOf(paid(), "x", { name: "Us", abn: null });
    assert.ok(!r.ok && /ABN/.test(r.error) && /account it pays from/.test(r.error));
  });
  it("has a line for each person who is ready, and says who isn't", () => {
    const s = ready();
    const r = superFileOf(s, s.run!.id!, ORG);
    assert.ok(r.ok, r.ok ? "" : r.error);
    const lines = r.file.text.split("\r\n");
    assert.deepEqual(lines[0].split(",").slice(0, 4), ["VERSION", "1.0", "NEGATIVES SUPPORTED", "false"]);
    const rows = lines.slice(1, -1).map((l) => l.split(","));
    assert.deepEqual([...new Set(rows.map((x) => x.length))], [133]);
    assert.equal(rows.length, 3);
    const row = rows[2];
    const at = (n: number) => row[n - 1];
    const slip = person(s, "E001").rec!.slips![0];
    assert.deepEqual([at(6), at(19), at(37), at(38), at(54), at(58), at(60)], ["51824753556", "ABC0001AU", "Chen", "Mia", "M123", "2026-11-16", slip.sup.toFixed(2)]);
    // Payroll never hands out a whole TFN
    assert.equal(at(34), "");
    assert.equal(r.file.text.includes(person(s, "E001").tfn || "no-tfn"), false);
    assert.deepEqual(r.file.out.map((x) => x.id), ["E002"]);
  });
});
