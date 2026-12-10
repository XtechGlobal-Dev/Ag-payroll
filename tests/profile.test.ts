/**
 * The employee's own page: personal details and what the page shows (server/payroll/profile.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addPersonToState,
  ageOn,
  checkPersonal,
  checkPhoto,
  compute,
  defaultState,
  employeeFileOf,
  HISTORY_MAX,
  historyOf,
  keepServerOwned,
  latestBirthDay,
  logChange,
  MIN_AGE,
  nameParts,
  parseAddress,
  personalFormOf,
  PHOTO_MAX_CHARS,
  removeEmployeeFromState,
  rosterOf,
  setPhotoInState,
  todoOf,
  updatePersonalInState,
  upgradeState,
} from "../server/payroll/index.ts";

const TODAY = "2026-12-09";

describe("checkPersonal", () => {
  it("needs the first and last names only, and joins the name's parts", () => {
    const none = checkPersonal({}, TODAY);
    assert.ok(!none.ok);
    assert.deepEqual(Object.keys(none.fieldErrors), ["first", "last"]);
    assert.ok(checkPersonal({ first: "Sam", last: "Lee" }, TODAY).ok);

    const c = checkPersonal({ first: " Anna ", middle: "Maria", last: "van der Berg", title: " Store  manager " }, TODAY);
    assert.ok(c.ok);
    assert.equal(c.input.name, "Anna Maria van der Berg");
    assert.equal(c.input.title, "Store manager");
    assert.equal(c.input.email, "");
    assert.equal(c.input.personal.last, "van der Berg");
  });

  it("refuses a date of birth that isn't a day, is in the future or is over 120 years ago", () => {
    const bad = (dob: string) => {
      const c = checkPersonal({ first: "Sam", last: "Lee", dob }, TODAY);
      return !c.ok && !!c.fieldErrors.dob;
    };
    assert.ok(bad("1990-02-31"));
    assert.ok(bad("2026-12-10"));
    assert.ok(bad("1900-01-01"));
    assert.ok(checkPersonal({ first: "Sam", last: "Lee", dob: "1990-03-24" }, TODAY).ok);
  });

  // user decision 2026-12-10: before it, any date up to today was taken (a newborn passed)
  it("refuses a date of birth under the minimum age of 13, to the day", () => {
    assert.equal(MIN_AGE, 13);
    const check = (dob: string) => checkPersonal({ first: "Sam", last: "Lee", dob }, TODAY);
    // 13 today, and 13 yesterday
    assert.ok(check("2013-12-09").ok);
    assert.ok(check("2013-12-08").ok);
    // 13 tomorrow, 12, and born today
    for (const dob of ["2013-12-10", "2014-06-01", TODAY]) {
      const c = check(dob);
      assert.ok(!c.ok);
      assert.match(c.fieldErrors.dob[0], /at least 13/);
    }
    // a blank date of birth is still fine on the firm's form
    assert.ok(check("").ok);
  });

  it("gives the date pickers the latest date of birth that passes", () => {
    assert.equal(latestBirthDay(TODAY), "2013-12-09");
    assert.ok(checkPersonal({ first: "Sam", last: "Lee", dob: latestBirthDay(TODAY) }, TODAY).ok);
    // 29 February, 13 years after which there is none
    assert.equal(latestBirthDay("2028-02-29"), "2015-02-28");
    assert.ok(checkPersonal({ first: "Sam", last: "Lee", dob: "2015-02-28" }, "2028-02-29").ok);
    assert.equal(latestBirthDay("not a day"), "not a day");
  });

  it("checks the state, postcode, phones and emails only when they are filled in", () => {
    const c = checkPersonal({ first: "Sam", last: "Lee", state: "XX", postcode: "200", mobile: "12", phone: "call me", email: "sam@", ephone: "1", eemail: "x" }, TODAY);
    assert.ok(!c.ok);
    assert.deepEqual(Object.keys(c.fieldErrors).sort(), ["eemail", "email", "ephone", "mobile", "phone", "postcode", "state"]);

    const ok = checkPersonal({ first: "Sam", last: "Lee", state: "nsw", postcode: "2000", mobile: "0412 345 678", phone: "(02) 9999 0000", email: "sam@example.com", gender: "x", salutation: "Mx" }, TODAY);
    assert.ok(ok.ok);
    assert.equal(ok.input.personal.state, "NSW");
    assert.ok(!checkPersonal({ first: "Sam", last: "Lee", gender: "other" }, TODAY).ok);
    // the title comes from the list
    assert.ok(!checkPersonal({ first: "Sam", last: "Lee", salutation: "Sir" }, TODAY).ok);
  });
});

describe("ageOn", () => {
  it("counts whole years, turning over on the birthday", () => {
    assert.equal(ageOn("1990-12-10", TODAY), 35);
    assert.equal(ageOn("1990-12-09", TODAY), 36);
    assert.equal(ageOn("2026-12-09", TODAY), 0);
    assert.equal(ageOn("2027-01-01", TODAY), null);
    assert.equal(ageOn("", TODAY), null);
  });
});

describe("updatePersonalInState", () => {
  it("saves the name, job title, email and details without touching pay or an open pay run", () => {
    const s = defaultState();
    const e = s.emps[0];
    s.run = { ids: [e.id], confirmed: { [e.id]: true }, status: "gross" };
    const before = compute(e, s.settings).gross;
    const c = checkPersonal({ first: "Anna", last: "van der Berg", email: "anna@example.com", dob: "1990-03-24", suburb: "Newtown", state: "NSW", postcode: "2042" }, TODAY);
    assert.ok(c.ok);
    assert.equal(updatePersonalInState(s, e.id, c.input), e);
    assert.equal(e.name, "Anna van der Berg");
    assert.equal(e.email, "anna@example.com");
    assert.equal(e.personal?.suburb, "Newtown");
    assert.equal(compute(e, s.settings).gross, before);
    assert.equal(s.run.status, "gross");
    assert.equal(s.run.confirmed[e.id], true);
    assert.equal(updatePersonalInState(s, "nobody", c.input), null);

    // a blank email removes the one on file
    const blank = checkPersonal({ first: "Anna", last: "van der Berg" }, TODAY);
    assert.ok(blank.ok);
    updatePersonalInState(s, e.id, blank.input);
    assert.equal(e.email, undefined);
  });

  it("keeps a two-word last name in the list, until the name is changed somewhere else", () => {
    const s = defaultState();
    const e = s.emps[0];
    const c = checkPersonal({ first: "Anna", middle: "Maria", last: "van der Berg" }, TODAY);
    assert.ok(c.ok);
    updatePersonalInState(s, e.id, c.input);
    assert.deepEqual(nameParts(e), { first: "Anna", middle: "Maria", last: "van der Berg" });
    const row = rosterOf(s).all[0];
    assert.equal(row.first, "Anna Maria");
    assert.equal(row.last, "van der Berg");
    assert.equal(personalFormOf(e).last, "van der Berg");

    e.name = "Anna Berg";
    assert.deepEqual(nameParts(e), { first: "Anna", middle: "", last: "Berg" });
  });
});

describe("employeeFileOf", () => {
  it("is null for someone not on file", () => {
    assert.equal(employeeFileOf(defaultState(), "nobody", TODAY), null);
  });

  it("counts earnings this year only from a confirmed run they are in, paid this financial year", () => {
    const s = defaultState();
    const e = s.emps[0];
    s.settings.pay = "2026-12-04";
    assert.equal(employeeFileOf(s, e.id, TODAY)?.ytd.amount, 0);

    s.run = { ids: [e.id], confirmed: {}, status: "draft" };
    assert.equal(employeeFileOf(s, e.id, TODAY)?.ytd.amount, 0);

    s.run.status = "gross";
    const file = employeeFileOf(s, e.id, TODAY);
    assert.equal(file?.ytd.from, "2026-07-01");
    assert.equal(file?.ytd.amount, compute(e, s.settings).gross);
    assert.ok(file && file.ytd.amount > 0);
    assert.equal(file?.others.length, s.emps.length - 1);

    // paid before 1 July, or not paid yet: not this year's earnings
    s.settings.pay = "2026-06-30";
    assert.equal(employeeFileOf(s, e.id, TODAY)?.ytd.amount, 0);
    s.settings.pay = "2026-12-12";
    assert.equal(employeeFileOf(s, e.id, TODAY)?.ytd.amount, 0);

    // someone outside the run earned nothing in it
    assert.equal(employeeFileOf(s, s.emps[1].id, TODAY)?.ytd.amount, 0);
  });
});

describe("parseAddress (Address search)", () => {
  it("reads an address typed on one line", () => {
    assert.deepEqual(parseAddress("11 Sample Street, Lakelands WA 6180"), { addr1: "11 Sample Street", suburb: "Lakelands", state: "WA", postcode: "6180" });
    assert.deepEqual(parseAddress("  Unit 4, 12 King St , Newtown, nsw, 2042 "), { addr1: "Unit 4, 12 King St", suburb: "Newtown", state: "NSW", postcode: "2042" });
    assert.deepEqual(parseAddress("11 Sample Street Lakelands Western Australia 6180, Australia"), { addr1: "11 Sample Street", suburb: "Lakelands", state: "WA", postcode: "6180" });
    assert.deepEqual(parseAddress("3 Ocean Rd. Port Macquarie NSW 2444"), { addr1: "3 Ocean Rd.", suburb: "Port Macquarie", state: "NSW", postcode: "2444" });
  });

  it("gives nothing when the state, the postcode or the split between street and suburb is missing", () => {
    assert.equal(parseAddress(""), null);
    assert.equal(parseAddress("11 Sample Street, Lakelands"), null);
    assert.equal(parseAddress("11 Sample Street, Lakelands WA"), null);
    assert.equal(parseAddress("11 Sample Street, Lakelands WA 618"), null);
    assert.equal(parseAddress("Lakelands WA 6180"), null);
    assert.equal(parseAddress("11 Sample Lakelands WA 6180"), null);
  });
});

describe("photo", () => {
  const tiny = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
  it("takes a small JPEG, PNG or WebP data URL and nothing else", () => {
    assert.deepEqual(checkPhoto(tiny), { ok: true, photo: tiny });
    assert.ok(checkPhoto("data:image/png;base64,iVBORw0KGgo=").ok);
    assert.ok(!checkPhoto("").ok);
    assert.ok(!checkPhoto("https://example.com/me.jpg").ok);
    assert.ok(!checkPhoto("data:image/svg+xml;base64,PHN2Zz4=").ok);
    assert.ok(!checkPhoto("data:text/html;base64,PGI+").ok);
    assert.ok(!checkPhoto("data:image/jpeg;base64," + "A".repeat(PHOTO_MAX_CHARS)).ok);
  });

  it("is kept on the employee, shown in the list, and taken off again", () => {
    const s = defaultState();
    const e = s.emps[0];
    assert.equal(rosterOf(s).all[0].photo, "");
    assert.equal(setPhotoInState(s, e.id, tiny), e);
    assert.equal(rosterOf(s).all[0].photo, tiny);
    setPhotoInState(s, e.id, "");
    assert.equal(e.photo, undefined);
    assert.equal(setPhotoInState(s, "nobody", tiny), null);
  });
});

describe("history", () => {
  it("lists changes newest first and keeps only the latest hundred", () => {
    const s = defaultState();
    const e = s.emps[0];
    assert.deepEqual(employeeFileOf(s, e.id, TODAY)?.history, []);
    logChange(e, "2026-12-08", "Sanant Saini", "Added to Payroll");
    logChange(e, TODAY, "", "Personal details updated");
    assert.deepEqual(employeeFileOf(s, e.id, TODAY)?.history, [
      { on: TODAY, by: "Someone", what: "Personal details updated" },
      { on: "2026-12-08", by: "Sanant Saini", what: "Added to Payroll" },
    ]);
    for (let i = 0; i < HISTORY_MAX + 5; i++) logChange(e, TODAY, "A", `Change ${i}`);
    assert.equal(historyOf(e).length, HISTORY_MAX);
    assert.equal(historyOf(e)[0].what, `Change ${HISTORY_MAX + 4}`);
  });

  it("skips lines that aren't well formed", () => {
    const s = defaultState();
    const e = s.emps[0];
    e.history = [{ on: "yesterday", by: "A", what: "x" }, { on: TODAY, by: "A", what: "ok" }];
    assert.deepEqual(historyOf(e), [{ on: TODAY, by: "A", what: "ok" }]);
  });
});

describe("removeEmployeeFromState (Delete)", () => {
  it("takes someone off file when they are in no pay run", () => {
    const s = defaultState();
    const [a, b] = s.emps;
    const before = s.emps.length;
    const done = removeEmployeeFromState(s, a.id);
    assert.ok(done.ok);
    assert.equal(done.employee, a);
    assert.equal(s.emps.length, before - 1);
    assert.equal(s.emps[0], b);
    assert.equal(employeeFileOf(s, a.id, TODAY), null);
  });

  it("refuses someone in the saved pay run, open or confirmed, and someone not on file", () => {
    const s = defaultState();
    const [a, b] = s.emps;
    s.run = { ids: [a.id], confirmed: {}, status: "draft" };
    const open = removeEmployeeFromState(s, a.id);
    assert.ok(!open.ok && /open pay run/.test(open.error));
    s.run.status = "gross";
    const confirmed = removeEmployeeFromState(s, a.id);
    assert.ok(!confirmed.ok && /confirmed pay run/.test(confirmed.error));
    assert.ok(s.emps.includes(a));
    // someone outside the run can still be deleted
    assert.ok(removeEmployeeFromState(s, b.id).ok);
    assert.ok(!removeEmployeeFromState(s, "nobody").ok);
  });

  // 2026-12-10: before it, deleting the newest employee handed their ID to the next person added
  it("never gives a deleted employee's ID to someone new", () => {
    const person = (first: string) => {
      const c = checkPersonal({ first, last: "Lee" }, TODAY);
      assert.ok(c.ok);
      return c.input;
    };
    const s = defaultState();
    assert.equal(s.empSeq, undefined);
    const five = addPersonToState(s, person("Five"));
    assert.equal(five.id, "E005");
    assert.ok(removeEmployeeFromState(s, "E005").ok);
    assert.equal(s.empSeq, 5);
    assert.equal(addPersonToState(s, person("Six")).id, "E006");
    // deleting someone from the middle doesn't bring the number down
    assert.ok(removeEmployeeFromState(s, "E002").ok);
    assert.equal(s.empSeq, 5);
    assert.equal(addPersonToState(s, person("Seven")).id, "E007");
    // everyone deleted: the next person is still new
    for (const e of [...s.emps]) assert.ok(removeEmployeeFromState(s, e.id).ok);
    assert.equal(s.emps.length, 0);
    assert.equal(s.empSeq, 7);
    assert.equal(addPersonToState(s, person("Eight")).id, "E008");
  });

  it("keeps that number when the pay run screen saves the document, and drops one that isn't a number", () => {
    const saved = defaultState();
    saved.empSeq = 9;
    // a tab opened before the Delete sends the document without it, or with an older one
    const stale = JSON.parse(JSON.stringify(defaultState()));
    assert.equal(keepServerOwned(upgradeState(stale), saved).empSeq, 9);
    const older = { ...JSON.parse(JSON.stringify(defaultState())), empSeq: 4 };
    assert.equal(keepServerOwned(upgradeState(older), saved).empSeq, 9);
    const newer = { ...JSON.parse(JSON.stringify(defaultState())), empSeq: 12 };
    assert.equal(keepServerOwned(upgradeState(newer), saved).empSeq, 12);
    for (const junk of [-3, 2.5, "7", null, Number.NaN]) {
      const doc = { ...JSON.parse(JSON.stringify(defaultState())), empSeq: junk };
      assert.equal("empSeq" in upgradeState(doc), false);
    }
    assert.equal("empSeq" in keepServerOwned(upgradeState(JSON.parse(JSON.stringify(defaultState()))), defaultState()), false);
  });
});

describe("addPersonToState (the New employee page)", () => {
  const input = () => {
    const checked = checkPersonal({ salutation: "Ms", first: "Sam", last: "Lee", title: "Barista", email: "sam@example.com", suburb: "Perth", state: "WA" }, TODAY);
    assert.ok(checked.ok);
    return checked.input;
  };

  it("puts someone on file from their personal details, with pay, TFN and super still to add", () => {
    const s = defaultState();
    const before = s.emps.length;
    const e = addPersonToState(s, input());
    assert.equal(s.emps.length, before + 1);
    assert.equal(e.name, "Sam Lee");
    assert.equal(e.title, "Barista");
    assert.equal(e.email, "sam@example.com");
    assert.equal(e.personal?.suburb, "Perth");
    assert.equal(e.inc, true);
    assert.deepEqual([e.type, e.basis, e.hourly, e.salary, e.hpw], ["ft", "hourly", 0, 0, 38]);
    assert.deepEqual(todoOf(e), ["pay", "tfn", "fund"]);
    const file = employeeFileOf(s, e.id, TODAY);
    assert.deepEqual([file?.personal.first, file?.personal.last, file?.personal.salutation], ["Sam", "Lee", "Ms"]);
  });

  it("leaves no empty email on file", () => {
    const s = defaultState();
    const e = addPersonToState(s, { ...input(), email: "" });
    assert.ok(!("email" in e));
  });

  it("joins an open pay run, which goes back to draft, and the engine asks for the pay rate", () => {
    const s = defaultState();
    s.run = { ids: [s.emps[0].id], confirmed: { [s.emps[0].id]: true }, status: "gross" };
    const e = addPersonToState(s, input());
    assert.ok(s.run.ids.includes(e.id));
    assert.equal(s.run.status, "draft");
    const c = compute(e, s.settings);
    assert.equal(c.gross, 0);
    assert.ok(c.checks.some((k) => k.t === "bad" && /Base rate is [$]0/.test(k.m)));
  });

  it("a pay rate takes the to-do away", () => {
    const s = defaultState();
    const e = addPersonToState(s, input());
    e.hourly = 26.55;
    assert.deepEqual(todoOf(e), ["tfn", "fund"]);
    e.basis = "salary";
    assert.deepEqual(todoOf(e), ["pay", "tfn", "fund"]);
    e.salary = 60000;
    assert.deepEqual(todoOf(e), ["tfn", "fund"]);
  });
});
