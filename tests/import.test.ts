/**
 * Bulk import: reading the file, matching its columns, checking the rows and putting the people on file
 * (server/payroll/import.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkImportRow,
  checkImportRows,
  DEFAULT_CLASSIFICATION,
  defaultState,
  emptyState,
  employeeFileOf,
  guessMapping,
  historyOf,
  IMPORT_FIELDS,
  IMPORT_KEYS,
  IMPORT_MAX_ROWS,
  importPeopleToState,
  mappingOf,
  mapRows,
  onFileKeys,
  parseCsv,
  readImportFile,
  rosterOf,
  templateCsv,
  tidyImportValue,
  todoOf,
  type ImportFile,
  type ImportRow,
} from "../server/payroll/index.ts";
import { readDay } from "../src/lib/day-text.ts";

const TODAY = "2026-12-09";

/** A row with everything needed, to change one cell at a time. */
const row = (over: Partial<ImportRow> = {}): ImportRow => ({
  salutation: "",
  first: "Oliver",
  middle: "",
  last: "Grant",
  dob: "1992-04-15",
  gender: "",
  title: "",
  email: "",
  start: "2026-07-01",
  addr1: "10 Example Street",
  addr2: "",
  suburb: "Melbourne",
  state: "",
  postcode: "3000",
  mobile: "",
  cls: "",
  ...over,
});

const fileOf = (text: string): ImportFile => {
  const read = readImportFile(text);
  assert.ok(read.ok, read.ok ? "" : read.error);
  return read.file;
};

describe("parseCsv", () => {
  it("splits rows and cells, with Windows or Unix line ends", () => {
    assert.deepEqual(parseCsv("a,b\r\n1,2\n3,4"), [
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
    ]);
  });
  it("keeps commas, line breaks and doubled quotes inside quoted cells", () => {
    assert.deepEqual(parseCsv('name,address\n"Grant, Oliver","10 Example St\nMelbourne"\n"Say ""hi""",x'), [
      ["name", "address"],
      ["Grant, Oliver", "10 Example St\nMelbourne"],
      ['Say "hi"', "x"],
    ]);
  });
  it("drops the mark Excel puts at the start, and reads semicolons and tabs", () => {
    assert.deepEqual(parseCsv("﻿First Name;Last Name\nOliver;Grant"), [
      ["First Name", "Last Name"],
      ["Oliver", "Grant"],
    ]);
    assert.deepEqual(parseCsv("a\tb\n1\t2"), [
      ["a", "b"],
      ["1", "2"],
    ]);
  });
  it("keeps empty cells in their places", () => {
    assert.deepEqual(parseCsv("a,b,c\n1,,3\n,,"), [
      ["a", "b", "c"],
      ["1", "", "3"],
      ["", "", ""],
    ]);
  });
});

describe("readImportFile", () => {
  it("reads the headings and one row per employee, skipping empty lines", () => {
    const f = fileOf("First Name,Last Name\r\nOliver,Grant\r\n,\r\n\r\n  Mia , Chen \r\n");
    assert.deepEqual(f.headings, ["First Name", "Last Name"]);
    assert.deepEqual(f.rows, [
      ["Oliver", "Grant"],
      ["Mia", "Chen"],
    ]);
  });
  it("pads a short row and cuts a long one to the headings", () => {
    const f = fileOf("a,b,c\n1\n1,2,3,4");
    assert.deepEqual(f.rows, [
      ["1", "", ""],
      ["1", "2", "3"],
    ]);
  });
  it("refuses an empty file, one with no headings, and one with no employees", () => {
    for (const text of ["", "﻿", "\n\n", "justonething\nx", "First Name,Last Name\n"]) {
      const read = readImportFile(text);
      assert.equal(read.ok, false, JSON.stringify(text));
    }
  });
  it(`refuses more than ${IMPORT_MAX_ROWS} employees`, () => {
    const many = (n: number) => `First Name,Last Name\n${Array.from({ length: n }, (_, i) => `A${i},B`).join("\n")}`;
    assert.equal(readImportFile(many(IMPORT_MAX_ROWS)).ok, true);
    const over = readImportFile(many(IMPORT_MAX_ROWS + 1));
    assert.equal(over.ok, false);
    assert.match(over.ok ? "" : over.error, /501 employees/);
  });
});

describe("the template", () => {
  it("has every field as a heading, the optional ones marked, and one example row", () => {
    const text = templateCsv();
    assert.ok(text.startsWith("﻿"));
    const f = fileOf(text);
    assert.equal(f.headings.length, IMPORT_FIELDS.length);
    assert.equal(f.headings[1], "First Name");
    assert.equal(f.headings[2], "Middle Name (optional)");
    assert.equal(f.rows.length, 1);
  });
  it("comes back matched to every field, and its example row passes the checks", () => {
    const f = fileOf(templateCsv());
    const mapping = guessMapping(f.headings);
    assert.deepEqual(mappingOf(mapping), { matched: IMPORT_FIELDS.length, missing: [] });
    assert.deepEqual(
      IMPORT_KEYS.map((k) => mapping[k]),
      IMPORT_KEYS.map((_, i) => i),
    );
    const rows = mapRows(f, mapping, readDay);
    assert.equal(rows[0].dob, "1992-04-15");
    assert.equal(rows[0].start, "2026-07-01");
    assert.equal(rows[0].gender, "m");
    const checked = checkImportRows(rows, TODAY);
    assert.ok(checked.ok, JSON.stringify(checked));
  });
});

describe("guessMapping", () => {
  it("matches other usual headings, whatever their case and spacing", () => {
    const m = guessMapping(["SURNAME", "given name", "DOB", "E-mail", "Hire Date", "Street Address", "City", "Post Code", "Mobile", "Notes"]);
    assert.equal(m.last, 0);
    assert.equal(m.first, 1);
    assert.equal(m.dob, 2);
    assert.equal(m.email, 3);
    assert.equal(m.start, 4);
    assert.equal(m.addr1, 5);
    assert.equal(m.suburb, 6);
    assert.equal(m.postcode, 7);
    assert.equal(m.mobile, 8);
    assert.equal(m.middle, -1);
    assert.equal(m.salutation, -1);
  });
  it("gives a column to one field only, exact names first", () => {
    // "Title" is the salutation's own heading, so Job title doesn't take it; "Address" goes to line 1
    const m = guessMapping(["Title", "Address", "Address Line 1"]);
    assert.equal(m.salutation, 0);
    assert.equal(m.title, -1);
    assert.equal(m.addr1, 2);
  });
  it("says which required fields have no column", () => {
    const m = guessMapping(["First Name", "Last Name"]);
    const { matched, missing } = mappingOf(m);
    assert.equal(matched, 2);
    assert.deepEqual(
      missing.map((f) => f.key),
      ["dob", "start", "addr1", "suburb", "postcode"],
    );
  });
});

describe("tidyImportValue", () => {
  it("reads the usual ways of writing a title, gender, state and postcode", () => {
    assert.equal(tidyImportValue("salutation", "mr.", readDay), "Mr");
    assert.equal(tidyImportValue("gender", "Male", readDay), "m");
    assert.equal(tidyImportValue("gender", "F", readDay), "f");
    assert.equal(tidyImportValue("gender", "non-binary", readDay), "x");
    assert.equal(tidyImportValue("state", "victoria", readDay), "VIC");
    assert.equal(tidyImportValue("state", "nsw", readDay), "NSW");
    assert.equal(tidyImportValue("postcode", "800", readDay), "0800");
    assert.equal(tidyImportValue("first", "  Mary   Jane ", readDay), "Mary Jane");
  });
  it("reads dates day first, and keeps what it can't read for the Review step to mark", () => {
    assert.equal(tidyImportValue("dob", "15/04/1992", readDay), "1992-04-15");
    assert.equal(tidyImportValue("start", "1 Jul 2026", readDay), "2026-07-01");
    assert.equal(tidyImportValue("dob", "April 1992", readDay), "April 1992");
    assert.equal(tidyImportValue("dob", "31/02/1992", readDay), "31/02/1992");
    assert.equal(tidyImportValue("gender", "unknown", readDay), "unknown");
    assert.equal(tidyImportValue("dob", "", readDay), "");
  });
});

describe("mapRows", () => {
  it("takes each field from its chosen column and leaves the rest empty", () => {
    const f = fileOf("Surname,Given,Born\nGrant,Oliver,15/04/1992\nChen,Mia,02/01/2000");
    const m = guessMapping(f.headings);
    m.first = 1;
    m.dob = 2;
    const rows = mapRows(f, m, readDay);
    assert.equal(rows.length, 2);
    assert.deepEqual([rows[1].first, rows[1].last, rows[1].dob, rows[1].start, rows[1].addr1], ["Mia", "Chen", "2000-01-02", "", ""]);
  });
});

describe("checkImportRow", () => {
  it("passes a full row and gives the person, with the usual classification", () => {
    const c = checkImportRow(row({ salutation: "Mr", gender: "m", state: "VIC", email: "oliver@example.com", mobile: "0491 570 156" }), TODAY);
    assert.ok(c.ok, JSON.stringify(c));
    assert.equal(c.person.input.name, "Oliver Grant");
    assert.equal(c.person.start, "2026-07-01");
    assert.equal(c.person.cls, DEFAULT_CLASSIFICATION);
    assert.equal(c.person.input.personal.dob, "1992-04-15");
    assert.equal(c.person.input.personal.postcode, "3000");
  });
  it("marks every required cell that is empty", () => {
    const c = checkImportRow(row({ first: "", dob: "", start: "", addr1: " ", suburb: "", postcode: "" }), TODAY);
    assert.equal(c.ok, false);
    if (c.ok) return;
    assert.equal(c.missing, true);
    assert.deepEqual(Object.keys(c.errors).sort(), ["addr1", "dob", "first", "postcode", "start", "suburb"]);
  });
  it("marks a wrong cell without calling it missing", () => {
    const c = checkImportRow(row({ dob: "April 1992", email: "not-an-email", postcode: "30", gender: "unknown", state: "Texas" }), TODAY);
    assert.equal(c.ok, false);
    if (c.ok) return;
    assert.equal(c.missing, false);
    assert.deepEqual(Object.keys(c.errors).sort(), ["dob", "email", "gender", "postcode", "state"]);
  });
  it("wants a start date that is a real day, after the date of birth, in a sensible year", () => {
    const bad = (start: string) => {
      const c = checkImportRow(row({ start }), TODAY);
      return c.ok ? "" : (c.errors.start ?? "");
    };
    assert.match(bad("01/07/2026"), /day first/);
    assert.match(bad("2026-02-30"), /day first/);
    assert.match(bad("1990-01-01"), /after the date of birth/);
    assert.match(bad("2040-01-01"), /year/);
    assert.equal(bad("2027-03-01"), "");
  });
  it("keeps a classification from the file", () => {
    const c = checkImportRow(row({ cls: "Retail Employee Level 4" }), TODAY);
    assert.ok(c.ok);
    assert.equal(c.person.cls, "Retail Employee Level 4");
  });
});

describe("checkImportRows", () => {
  it("passes every row or none, and counts the rows to fix", () => {
    const good = checkImportRows([row(), row({ first: "Mia", last: "Chen" })], TODAY);
    assert.ok(good.ok);
    assert.equal(good.people.length, 2);

    const mixed = checkImportRows([row(), row({ first: "Mia", last: "Chen", dob: "" }), row({ first: "Ari", last: "Lee", postcode: "3" })], TODAY);
    assert.equal(mixed.ok, false);
    if (mixed.ok) return;
    assert.equal(mixed.bad, 2);
    assert.equal(mixed.missing, 1);
    assert.deepEqual(mixed.errors[0], {});
    assert.ok(mixed.errors[1].dob);
    assert.ok(mixed.errors[2].postcode);
  });
  it("marks someone who is in the file twice, on the second row", () => {
    const c = checkImportRows([row(), row({ first: "oliver", last: "GRANT" })], TODAY);
    assert.equal(c.ok, false);
    if (c.ok) return;
    assert.deepEqual(c.errors[0], {});
    assert.match(c.errors[1].first ?? "", /twice/);
    assert.equal(c.missing, 0);
  });
  it("marks someone who is already on file", () => {
    const state = emptyState();
    const first = checkImportRows([row()], TODAY);
    assert.ok(first.ok);
    importPeopleToState(state, first.people, { today: TODAY, who: "Sam" });
    const again = checkImportRows([row(), row({ first: "Mia", last: "Chen" })], TODAY, onFileKeys(state));
    assert.equal(again.ok, false);
    if (again.ok) return;
    assert.match(again.errors[0].first ?? "", /already an employee/);
    assert.deepEqual(again.errors[1], {});
    assert.equal(again.bad, 1);
  });
  it("refuses an empty list", () => {
    assert.equal(checkImportRows([], TODAY).ok, false);
  });
});

describe("importPeopleToState", () => {
  it("puts each person on file with their start date, and nothing about pay", () => {
    const state = emptyState();
    const checked = checkImportRows([row({ cls: "Retail Employee Level 3" }), row({ first: "Mia", last: "Chen", start: "2026-08-03" })], TODAY);
    assert.ok(checked.ok);
    const added = importPeopleToState(state, checked.people, { today: TODAY, who: "Sam" });
    assert.equal(added.length, 2);
    assert.equal(state.emps.length, 2);
    const [oliver, mia] = state.emps;
    assert.equal(oliver.name, "Oliver Grant");
    assert.equal(oliver.cls, "Retail Employee Level 3");
    assert.equal(oliver.started, "2026-07-01");
    assert.equal(mia.cls, DEFAULT_CLASSIFICATION);
    assert.equal(mia.started, "2026-08-03");
    assert.notEqual(oliver.id, mia.id);
    assert.deepEqual(todoOf(oliver), ["pay", "tfn", "fund"]);
    assert.equal(historyOf(oliver)[0].what, "Added to Payroll by bulk import");
    assert.equal(historyOf(oliver)[0].by, "Sam");

    assert.equal(rosterOf(state).all.length, 2);
    assert.equal(employeeFileOf(state, mia.id, TODAY)?.started, "2026-08-03");
  });
  it("adds them to an open pay run, which goes back to draft", () => {
    const state = defaultState();
    state.run = { ids: ["E001", "E002"], confirmed: { E001: true, E002: true }, status: "gross" };
    const checked = checkImportRows([row(), row({ first: "Mia", last: "Chen" })], TODAY);
    assert.ok(checked.ok);
    const [a, b] = importPeopleToState(state, checked.people, { today: TODAY, who: "Sam" });
    assert.deepEqual(state.run.ids, ["E001", "E002", a.id, b.id]);
    assert.equal(state.run.status, "draft");
  });
});
