/**
 * An employee's own page (/o/[id]/employees/[employeeId], Payroll addition 2026-12-09): what it shows and the
 * checks for its Personal details form. Pure: the server action loads the business's pay run document, calls a
 * function here, then saves it.
 *
 * Personal details (date of birth, address, emergency contact) are a record only: none of them changes pay, so
 * saving them never touches an open pay run. The name, job title and email are the employee's own fields, the
 * same ones the Add / Edit dialog saves.
 */
import { EMPLOYMENT_TYPE_NAME } from "./award";
import { bankOf } from "./bank";
import { changeLines, employeeTabsOf, ytdGross, type EmployeeTabs } from "./employee-tabs";
import { dayMonthYear, fyStartOf } from "./overview";
import { extraLines } from "./onboard";
import { settingsFor } from "./calendars";
import { compute } from "./engine";
import { inParked, slipCount } from "./pay-runs";
import { payg } from "./payg";
import { addEmployeeToState, DEFAULT_CLASSIFICATION, FULL_TIME_HOURS, nameParts, rosterOf, type RosterEntry } from "./roster";
import { employeeNumber } from "./sample-data";
import { AU_STATES, STATE_NAME } from "./states";
import type { AppState, Employee, HistoryEntry, PersonalDetails } from "./types";

/** The Personal details form's "Title" list. */
export const SALUTATIONS = ["Mr", "Mrs", "Ms", "Miss", "Mx", "Dr"] as const;
export const GENDERS: readonly { code: string; label: string }[] = [
  { code: "f", label: "Female" },
  { code: "m", label: "Male" },
  { code: "x", label: "Non-binary" },
  { code: "n", label: "Prefer not to say" },
];
export { AU_STATES, STATE_NAME };

/** The Personal details form's fields, by input name. `title` is the job title; `email` the employee's email. */
export const PERSONAL_FIELDS = [
  "salutation",
  "first",
  "middle",
  "last",
  "dob",
  "title",
  "gender",
  "addr1",
  "addr2",
  "suburb",
  "state",
  "postcode",
  "mobile",
  "phone",
  "email",
  "ename",
  "erel",
  "ephone",
  "eemail",
] as const;

export interface PersonalInput {
  /** The full name: first, middle and last joined. */
  name: string;
  title: string;
  email: string;
  personal: PersonalDetails;
}

export type PersonalCheck = { ok: true; input: PersonalInput } | { ok: false; fieldErrors: Record<string, string[]> };

const text = (v: unknown, max = 120): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneOk = (s: string): boolean => /^\+?[\d\s()-]+$/.test(s) && s.replace(/\D/g, "").length >= 6 && s.replace(/\D/g, "").length <= 15;

/** A real calendar day written yyyy-mm-dd (31 February is not one). */
function isDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Whole years from a date of birth to `today` (both yyyy-mm-dd); null when the date isn't one or is in the future. */
export function ageOn(dob: string, today: string): number | null {
  if (!isDay(dob) || !isDay(today) || dob > today) return null;
  const years = +today.slice(0, 4) - +dob.slice(0, 4);
  return today.slice(5) < dob.slice(5) ? years - 1 : years;
}

/** Check the Personal details form. The first and last names are needed; everything else may be blank. */
export function checkPersonal(raw: Record<string, unknown>, today: string): PersonalCheck {
  const errors: Record<string, string[]> = {};
  const salutation = text(raw.salutation, 20);
  const first = text(raw.first, 60);
  const middle = text(raw.middle, 60);
  const last = text(raw.last, 60);
  const dob = String(raw.dob ?? "").trim();
  const gender = String(raw.gender ?? "").trim();
  const state = String(raw.state ?? "").trim().toUpperCase();
  const postcode = text(raw.postcode, 10);
  const mobile = text(raw.mobile, 30);
  const phone = text(raw.phone, 30);
  const email = text(raw.email, 120);
  const ephone = text(raw.ephone, 30);
  const eemail = text(raw.eemail, 120);

  if (!first) errors.first = ["Enter their first name."];
  if (!last) errors.last = ["Enter their last name."];
  if (dob) {
    const age = ageOn(dob, today);
    if (!isDay(dob)) errors.dob = ["Enter a date, day first, like 24/03/1990."];
    else if (age === null) errors.dob = ["A date of birth can't be in the future."];
    else if (age > 120) errors.dob = ["Check the year of birth."];
  }
  if (salutation && !(SALUTATIONS as readonly string[]).includes(salutation)) errors.salutation = ["Choose from the list."];
  if (gender && !GENDERS.some((g) => g.code === gender)) errors.gender = ["Choose from the list."];
  if (state && !(AU_STATES as readonly string[]).includes(state)) errors.state = ["Choose a state or territory."];
  if (postcode && !/^\d{4}$/.test(postcode)) errors.postcode = ["A postcode has 4 digits."];
  if (mobile && !phoneOk(mobile)) errors.mobile = ["Enter a phone number with 6 to 15 digits, or leave it blank."];
  if (phone && !phoneOk(phone)) errors.phone = ["Enter a phone number with 6 to 15 digits, or leave it blank."];
  if (email && !EMAIL.test(email)) errors.email = ["Enter an email address like name@example.com, or leave it blank."];
  if (ephone && !phoneOk(ephone)) errors.ephone = ["Enter a phone number with 6 to 15 digits, or leave it blank."];
  if (eemail && !EMAIL.test(eemail)) errors.eemail = ["Enter an email address like name@example.com, or leave it blank."];

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    input: {
      name: [first, middle, last].filter(Boolean).join(" "),
      title: text(raw.title, 80),
      email,
      personal: {
        salutation,
        first,
        middle,
        last,
        dob,
        gender,
        addr1: text(raw.addr1),
        addr2: text(raw.addr2),
        suburb: text(raw.suburb, 60),
        state,
        postcode,
        mobile,
        phone,
        ename: text(raw.ename, 80),
        erel: text(raw.erel, 60),
        ephone,
        eemail,
      },
    },
  };
}

/** Save the Personal details form onto the employee. Returns them, or null when the id is not on file. */
export function updatePersonalInState(state: AppState, id: string, input: PersonalInput): Employee | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  e.name = input.name;
  e.title = input.title;
  if (input.email) e.email = input.email;
  else delete e.email;
  e.personal = input.personal;
  return e;
}

/**
 * The New employee page's Save: put someone on file from their personal details alone. They start full-time at
 * Level 1 with no pay rate, TFN or super fund, which the Employees list then asks for ("Add pay rate"…), and are set
 * on their own page. As with every new employee, they join an open pay run, which goes back to draft.
 */
export function addPersonToState(state: AppState, input: PersonalInput): Employee {
  const e = addEmployeeToState(state, {
    name: input.name,
    title: input.title,
    email: input.email,
    type: "ft",
    cls: DEFAULT_CLASSIFICATION,
    basis: "hourly",
    salary: 0,
    hourly: 0,
    hpw: FULL_TIME_HOURS,
    tfn: "",
    fund: "",
    member: "",
  });
  if (!input.email) delete e.email;
  e.personal = input.personal;
  return e;
}

/** The Personal details form's starting values, by field name. */
export function personalFormOf(e: Employee): Record<string, string> {
  const p = e.personal;
  const str = (v: unknown): string => (typeof v === "string" ? v : "");
  const n = nameParts(e);
  return {
    salutation: str(p?.salutation),
    first: n.first,
    middle: n.middle,
    last: n.last,
    dob: p && isDay(str(p.dob)) ? p.dob : "",
    title: e.title,
    gender: str(p?.gender),
    addr1: str(p?.addr1),
    addr2: str(p?.addr2),
    suburb: str(p?.suburb),
    state: str(p?.state),
    postcode: str(p?.postcode),
    mobile: str(p?.mobile),
    phone: str(p?.phone),
    email: e.email ?? "",
    ename: str(p?.ename),
    erel: str(p?.erel),
    ephone: str(p?.ephone),
    eemail: str(p?.eemail),
  };
}

const PERSONAL_LABEL: Record<string, string> = {
  salutation: "title", first: "first name", middle: "middle name", last: "last name", dob: "date of birth", title: "job title", gender: "gender", addr1: "address", addr2: "address line 2",
  suburb: "suburb", state: "state", postcode: "postcode", mobile: "mobile number", phone: "phone number", email: "email", ename: "emergency contact", erel: "emergency contact's relationship", ephone: "emergency contact's phone", eemail: "emergency contact's email",
};
/** What a Save of the Personal details form changed, as History lists it. */
export function personalChanges(before: Record<string, string>, after: Record<string, string>): string[] {
  const shown = (k: string, v: string): string => (k === "gender" ? (GENDERS.find((g) => g.code === v)?.label ?? v) : k === "dob" && isDay(v) ? dayMonthYear(v) : v);
  return changeLines(PERSONAL_FIELDS.map((k) => [PERSONAL_LABEL[k], shown(k, before[k] ?? ""), shown(k, after[k] ?? "")] as const));
}

/** An address typed on one line, split into the form's fields. */
export interface AddressParts {
  addr1: string;
  suburb: string;
  state: string;
  postcode: string;
}

const STREET_WORD =
  "street|st|road|rd|avenue|ave|av|drive|dr|court|ct|place|pl|lane|ln|way|crescent|cres|parade|pde|highway|hwy|boulevard|blvd|terrace|tce|close|cl|circuit|cct|square|sq|grove|gr|esplanade|esp|walk|rise|row|mews|loop|track|trail|quay|promenade";

/**
 * The Personal details form's "Address search": reads an address typed on one line, such as
 * "11 Sample Street, Lakelands WA 6180", into the street line, suburb, state and postcode. It only reads what was
 * typed; no address list is looked up, so nothing proves the address exists. Null when it can't be read: it needs
 * the state (short or in full) and the 4-digit postcode at the end, and a comma or a street word (Street, Rd…)
 * between the street and the suburb.
 */
export function parseAddress(typed: string): AddressParts | null {
  const s = String(typed ?? "").replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim().replace(/,$/, "");
  const names = AU_STATES.map((c) => `${c}|${STATE_NAME[c]}`).join("|");
  const tail = new RegExp(`^(.+?),? (${names}),? (\\d{4})(?:,? australia)?$`, "i").exec(s);
  if (!tail) return null;
  const stateRaw = tail[2].toUpperCase();
  const state = AU_STATES.find((c) => c === stateRaw || STATE_NAME[c].toUpperCase() === stateRaw);
  if (!state) return null;
  const front = tail[1];
  let addr1 = "";
  let suburb = "";
  const comma = front.lastIndexOf(", ");
  if (comma > 0) {
    addr1 = front.slice(0, comma);
    suburb = front.slice(comma + 2);
  } else {
    const m = new RegExp(`^(.*\\b(?:${STREET_WORD})\\.?) (.+)$`, "i").exec(front);
    if (!m) return null;
    addr1 = m[1];
    suburb = m[2];
  }
  addr1 = addr1.trim();
  suburb = suburb.trim();
  if (!addr1 || !suburb || /\d/.test(suburb)) return null;
  return { addr1, suburb, state, postcode: tail[3] };
}

/** The longest photo that is saved: a 192px JPEG is about 10 to 20 thousand characters as a data URL. */
export const PHOTO_MAX_CHARS = 90_000;

/** A photo as the page sends it: a JPEG, PNG or WebP data URL, small enough to keep in the pay run document. */
export function checkPhoto(raw: unknown): { ok: true; photo: string } | { ok: false; error: string } {
  const photo = String(raw ?? "");
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) return { ok: false, error: "Choose a JPEG, PNG or WebP picture." };
  if (photo.length > PHOTO_MAX_CHARS) return { ok: false, error: "That picture is too big to keep. Choose a smaller one." };
  return { ok: true, photo };
}

/** Put a photo on the employee's file, or take it off (`photo` ""). Null when the id is not on file. */
export function setPhotoInState(state: AppState, id: string, photo: string): Employee | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  if (photo) e.photo = photo;
  else delete e.photo;
  return e;
}

/** How many history lines an employee keeps; the oldest drop off. */
export const HISTORY_MAX = 100;

/** Add a line to the top of an employee's history. `on` is yyyy-mm-dd; `by` the person's name. */
export function logChange(e: Employee, on: string, by: string, what: string, more: Pick<HistoryEntry, "at" | "tab" | "lines"> = {}): void {
  const line: HistoryEntry = { on, by: text(by, 80) || "Someone", what: text(what, 200), ...more };
  e.history = [line, ...(Array.isArray(e.history) ? e.history : [])].slice(0, HISTORY_MAX);
}

/** Their history as the page lists it: only well-formed lines, newest first. */
export function historyOf(e: Employee): HistoryEntry[] {
  return (Array.isArray(e.history) ? e.history : []).filter((h) => h && isDay(String(h.on)) && typeof h.by === "string" && typeof h.what === "string");
}

export type RemoveResult = { ok: true; employee: Employee } | { ok: false; error: string };

/**
 * Delete an employee from the business's file (the Personal details form's Delete). Someone in the saved pay run
 * (open or confirmed) can't be deleted: their pay is in its figures, so they are taken out of it on the pay run
 * screen first.
 */
export function removeEmployeeFromState(state: AppState, id: string): RemoveResult {
  const at = state.emps.findIndex((x) => x.id === id);
  if (at < 0) return { ok: false, error: "Employee not found. Reload the page." };
  const e = state.emps[at];
  if (state.run?.ids.includes(id))
    return {
      ok: false,
      error:
        state.run.status === "gross"
          ? `${e.name} is in the confirmed pay run, so they can't be deleted. Leave them out of pay runs instead.`
          : `${e.name} is in the open pay run. Take them out of it on the pay run screen first, or leave them out of pay runs instead.`,
    };
  if (inParked(state, id)) return { ok: false, error: `${e.name} is in a draft pay run that isn't finished. Open it from Pay employees and take them out of it first.` };
  // a past pay is a record that has to be kept
  const pays = slipCount(state, id);
  if (pays) return { ok: false, error: `${e.name} has ${pays === 1 ? "a payslip" : `${pays} payslips`}, which have to be kept, so they can't be deleted. End their employment instead.` };
  state.emps.splice(at, 1);
  if (state.timesheets) state.timesheets = state.timesheets.filter((t) => t.emp !== id);
  // their ID is never given to someone new
  const seq = Math.max(state.empSeq ?? 0, employeeNumber(e.id));
  if (seq > 0) state.empSeq = seq;
  return { ok: true, employee: e };
}

/** Everything the employee's page shows. */
export interface EmployeeFile {
  /** Their row on the Employees page (name, pay, TFN mask, what is missing, the Edit dialog's values). */
  entry: RosterEntry;
  personal: Record<string, string>;
  history: HistoryEntry[];
  /** Employment tab. */
  typeLabel: string;
  /** The day they started work, yyyy-mm-dd; "" when it was never given. */
  started: string;
  /** Taxes tab: the TFN declaration as the pay run's step 2 holds it. */
  tax: { scale: string; why: string; resident: boolean; tft: boolean; help: boolean; medicare: "none" | "full" | "half"; member: string };
  /** Gross pay since 1 July: their payslips (a confirmed run's, kept since 2026-12-10) and any opening earnings. */
  ytd: { from: string; amount: number };
  /** Bank accounts tab: the account they are paid into, its number masked; null when none is on file. */
  bank: { name: string; bsb: string; account: string } | null;
  /** What they answered when onboarding themselves that the tax figures don't use yet, as label and value. */
  onboarded: [string, string][];
  /** The other tabs: employment, taxes, leave, bank accounts, payslips, pay template, opening balances, notes. */
  tabs: EmployeeTabs;
  /** Everyone else on file, for the name's chooser. */
  others: { id: string; name: string; active: boolean }[];
}

/** `today` is yyyy-mm-dd. Null when the id is not on file. */
export function employeeFileOf(state: AppState, id: string, today: string): EmployeeFile | null {
  const e = state.emps.find((x) => x.id === id);
  const roster = rosterOf(state, today);
  const entry = roster.all.find((x) => x.id === id);
  if (!e || !entry) return null;
  const settings = settingsFor(state, e);
  const p = payg(e, compute(e, settings), settings);
  const from = fyStartOf(today);
  const tabs = employeeTabsOf(state, e);
  return {
    entry,
    personal: personalFormOf(e),
    history: historyOf(e),
    typeLabel: EMPLOYMENT_TYPE_NAME[e.type],
    started: e.started ?? "",
    tax: { scale: p.how.name, why: p.missing || p.how.why, resident: e.resident, tft: e.tft, help: e.help, medicare: e.medicare || "none", member: e.member },
    ytd: { from, amount: ytdGross(tabs.slips, tabs.opening, from, today) },
    bank: bankOf(e),
    onboarded: e.onboarded ? extraLines(e.onboarded) : [],
    tabs,
    others: roster.all.filter((x) => x.id !== id).map((x) => ({ id: x.id, name: x.name, active: x.active })),
  };
}
