/** Domain types for the gross pay run (General Retail Industry Award 2020). */

import type { Invite } from "./invite";

export type EmploymentType = "ft" | "pt" | "cas";
export type PayBasis = "salary" | "hourly";
export type PayFrequency = "weekly" | "fortnightly" | "monthly";
export type MedicareExemption = "none" | "full" | "half";

/** Keys of the award rate table (percent of the base hourly rate). */
export type RateKey = "ord" | "eve" | "sat" | "sun" | "ph" | "ot1" | "ot2" | "otsun" | "otph";
export type RateTable = Record<RateKey, number>;
export interface Rates {
  perm: RateTable;
  cas: RateTable;
}
export type RateGroup = keyof Rates;

/** Keys of every earnings and leave line an employee can have. */
export type LineKey =
  | "ord" | "eve" | "sat" | "sun" | "phw"
  | "ot1" | "ot2" | "otsun" | "otph"
  | "al" | "pl" | "cl" | "fdv" | "lsl" | "phnw"
  | "ul" | "ucl";

export type LineGroup = "work" | "ot" | "leave" | "unpaid";
export type LineKind = LineGroup | "load" | "bonus" | "allow";

/** Award allowances (Classic artifact). `lh` is all-purpose: it is added to the hourly rate, not paid as a line. */
export type AllowKey = "lh" | "fa" | "cold" | "meal" | "laundry" | "car";
export interface AllowanceType {
  k: AllowKey;
  l: string;
  /** Unit the employee's figure is counted in ("weeks", "hrs"…); for the all-purpose one, "applies". */
  u: string;
  /** Default dollar rate per `per`. Overridden company-wide by `settings.allowRates`. */
  rate: number;
  per: string;
  /** Counts as ordinary time earnings (super applies). */
  ote: boolean;
  /** All-purpose: weekly rate ÷ 38 added to the hourly rate. */
  ap?: boolean;
  /** Most it can come to per week (laundry). */
  cap?: number;
  h: string;
}
/** Units per allowance for one employee this period (1 = applies, for the all-purpose one). */
export type Allowances = Partial<Record<AllowKey, number>>;

export type BonusType = "perf" | "comm" | "xmas" | "ot";
export type BonusMethod = "amt" | "pct" | "comm";
/** A bonus field the person may leave blank, as in the artifact ("" months means 12). */
export type BlankableNumber = number | "";
export interface Bonus {
  t: BonusType;
  how: BonusMethod;
  amt: BlankableNumber;
  pct: BlankableNumber;
  sales: BlankableNumber;
  thr: BlankableNumber;
  mon: BlankableNumber;
}
export type BonusField = "amt" | "pct" | "sales" | "thr" | "mon";

export interface HourType {
  k: LineKey;
  sec: "earn" | "leave";
  grp: string;
  l: string;
  h: string;
  rk?: RateKey;
  g: LineGroup;
  /** How the line behaves for casuals: not available, unpaid, or paid. */
  cas?: "no" | "unpaid" | "yes";
}

export type Hours = Record<LineKey, number>;

/**
 * An employee's personal details (Payroll addition, the employee's own page). Every part is optional text; none of
 * it changes pay. `first`, `middle` and `last` are how `Employee.name` was typed there, kept so a two-word
 * last name splits the same way next time; they are ignored once the name no longer matches them.
 */
export interface PersonalDetails {
  salutation: string;
  first: string;
  middle: string;
  last: string;
  /** Date of birth, yyyy-mm-dd. */
  dob: string;
  gender: string;
  addr1: string;
  addr2: string;
  suburb: string;
  state: string;
  postcode: string;
  mobile: string;
  phone: string;
  /** Emergency contact. */
  ename: string;
  erel: string;
  ephone: string;
  eemail: string;
}

/** A bank account: the name it is in, the BSB (6 digits) and the account number (digits only). */
export interface BankDetails {
  name: string;
  bsb: string;
  account: string;
}

/**
 * What an employee answered when onboarding themselves that Payroll's tax figures don't use yet (the ATO's
 * schedules for shearing and crops and for performers, additional withholding) and their super fund's identifiers.
 * Kept on file for the firm to see and act on.
 */
export interface OnboardExtras {
  noTfnReason?: string;
  work?: string;
  actorPay?: string;
  performances?: string;
  /** Dollars to withhold from each pay on top of the tax. */
  extraTax?: number;
  fundAbn?: string;
  fundUsi?: string;
  /** A self-managed fund's electronic service address and bank account. */
  smsf?: { esa: string; bank: BankDetails };
}

/** One line of an employee's history: a change made on the Employees pages, the day it was made and who made it. */
export interface HistoryEntry {
  /** yyyy-mm-dd. */
  on: string;
  /** The person's name as Accountant Genie gave it. */
  by: string;
  what: string;
  /** The moment it was made (ISO), when it was recorded. */
  at?: string;
  /** The tab of the employee's page it belongs to; absent for a change every tab lists ("Added to Payroll"). */
  tab?: EmployeeTabKey;
  /** What changed, a line each ("Changed 'job title' from 'Clerk' to 'Manager'"). Never a TFN or an account number. */
  lines?: string[];
}

/** The tabs of an employee's own page that keep a history. */
export type EmployeeTabKey = "details" | "employment" | "taxes" | "leave" | "bank" | "payslips" | "template" | "opening";

/** A super fund an employee belongs to. The first one is also `Employee.fund` and `Employee.member`. */
export interface SuperMembership {
  id: string;
  name: string;
  abn: string;
  usi: string;
  member: string;
}

/** Employment tab: what it holds beyond the pay run's own fields. */
export interface EmploymentRecord {
  payee: "employee" | "contractor";
  income: string;
  /** Working holiday makers: the country they come from. */
  country: string;
  abn: string;
  group: string;
  /** Whose public holidays they get: a state's code, or "". */
  holiday: string;
  holidays: boolean;
  approveLeave: boolean;
  approveTimes: boolean;
  leaveBy: string;
  timesBy: string;
}

/** Taxes tab: the answers Payroll's tax figures don't use yet (see `taxNotUsed`). */
export interface TaxRecord {
  exemption: string;
  variation: boolean;
  variationPct: number;
  scale: string;
  /** The actors' working conditions, or the seniors' marital status. */
  scaleDetail: string;
  offset: number;
  extra: number;
  loadingSuper: boolean;
}

/** A second, third or fourth bank account: a fixed amount of each pay goes into it. */
export interface ExtraBank extends BankDetails {
  id: string;
  text: string;
  amount: number;
}

export type LeaveKey = "al" | "pl" | "cl" | "clu" | "csl" | "lsl" | "ucl" | "ppl" | "ul" | "fdv";
export type AccrualMethod = "fixed" | "manual" | "none" | "ordinary";
export interface LeaveTypeOn {
  key: LeaveKey;
  method: AccrualMethod;
  /** Hours a year (fixed and ordinary), or a pay period (manual). */
  hours: number;
  /** "ordinary": the hours a full-time employee works a week. */
  fullWeek: number;
  opening: number;
  payOut: boolean;
  /** The day the opening balance was true; leave accrues from it. */
  on: string;
}
export interface LeaveRequest {
  id: string;
  kind: "leave" | "cash";
  key: LeaveKey;
  desc: string;
  start: string;
  end: string;
  /** Hours in each pay period the dates touch, in order. */
  hours: number[];
  total: number;
  status: "approved" | "rejected";
  on: string;
  by: string;
}

/** A confirmed pay, kept as it was paid. */
export interface Payslip {
  run: string;
  start: string;
  end: string;
  pay: string;
  freq: PayFrequency;
  lines: { l: string; h: number; rate: number; amt: number }[];
  gross: number;
  tax: number;
  net: number;
  sup: number;
  fund: string;
  member: string;
  cls: string;
  typeLabel: string;
}

export type TemplateKind = "earn" | "ded" | "super" | "reimb";
export interface TemplateLine {
  id: string;
  kind: TemplateKind;
  type: string;
  calc: string;
  value: number;
  units: number;
  desc: string;
}

export type OpeningKind = "earn" | "leave" | "ded" | "reimb" | "super";
export interface OpeningBalances {
  date: string;
  tax: number;
  lines: { kind: OpeningKind; type: string; amount: number }[];
}

export interface EmployeeNote {
  id: string;
  at: string;
  by: string;
  text: string;
}

/**
 * What the employee's own page keeps beyond the pay run's fields (2026-12-10, the ten tabs). Only the server holds
 * it whole: the pay run screen never receives it and can't change it (`stateForBrowser`, `keepServerOwned`).
 */
export interface EmployeeRecord {
  employment?: EmploymentRecord;
  tax?: TaxRecord;
  supers?: SuperMembership[];
  /** The primary account's statement text. */
  bankText?: string;
  banks?: ExtraBank[];
  leave?: { types: LeaveTypeOn[]; requests: LeaveRequest[] };
  slips?: Payslip[];
  template?: TemplateLine[];
  opening?: OpeningBalances;
  notes?: EmployeeNote[];
  ended?: { on: string; reason: string };
}

export interface Employee {
  id: string;
  name: string;
  title: string;
  /** Work email (Payroll addition, Employees page). Optional: employees saved before it have none. */
  email?: string;
  type: EmploymentType;
  cls: string;
  basis: PayBasis;
  salary: number;
  hourly: number;
  hpw: number;
  loadOn: boolean;
  loadPct: number;
  /** Allowance units this period (Classic artifact). */
  allow: Allowances;
  /** Bonuses this period (Classic artifact; replaces the single `bonus` amount, see `upgradeState`). */
  bons: Bonus[];
  tfn: string;
  resident: boolean;
  tft: boolean;
  help: boolean;
  /** Medicare levy variation declaration: a full exemption gives Scale 5, half gives Scale 6 (with the tax-free threshold). */
  medicare: MedicareExemption;
  fund: string;
  member: string;
  shown: LineKey[];
  inc?: boolean;
  /**
   * The day they were left out of new pay runs from the Employees page (yyyy-mm-dd); the Past tab shows it as
   * their termination date. Absent while they are included, and when they were left out some other way.
   */
  leftOn?: string;
  /** Personal details from the employee's own page; absent until they are saved there. */
  personal?: PersonalDetails;
  /** The day they started work, yyyy-mm-dd (from the bulk import's "Start date"); absent when it was never given. */
  started?: string;
  /** The bank account they are paid into (from their self-onboarding, or their Bank accounts tab); absent until one is given. */
  bank?: BankDetails;
  /** What they answered when onboarding themselves that the tax figures don't use yet; absent otherwise. */
  onboarded?: OnboardExtras;
  /** Their photo as a small data URL (the browser shrinks it to 192px before it is sent); absent until one is uploaded. */
  photo?: string;
  /** Changes made on the Employees pages, newest first (recorded from 2026-12-09; nothing earlier). */
  history?: HistoryEntry[];
  /** The rest of their own page's tabs. Kept by the server alone. */
  rec?: EmployeeRecord;
  hrs: Hours;
}

export interface Settings {
  freq: PayFrequency;
  start: string;
  pay: string;
  rates: Rates;
  /** Company-wide allowance rates that differ from the defaults in `ALLOWANCE_TYPES`. */
  allowRates?: Partial<Record<AllowKey, number>>;
}

export interface PayRun {
  /** Made when the run is generated, so its payslips follow it when its dates change; absent on runs from before 2026-12-10. */
  id?: string;
  ids: string[];
  confirmed: Record<string, boolean>;
  /** "gross" = every employee confirmed (shown as "Confirmed"; the stored value is kept so saved runs still load). */
  status: "draft" | "gross";
}

export interface PaneState {
  open: boolean;
  flow: boolean;
  w: number;
  /** Flow steps the user opened or closed, by step number. Unset steps follow the current step. */
  fopen?: Record<string, boolean>;
}

export type View = "runs" | "wizard";

/** Everything the pay run screen needs. Saved as one document by the backend store. */
export interface AppState {
  settings: Settings;
  emps: Employee[];
  /** People invited from the Employees page who are not on file yet (the Onboarding tab). Absent when there are none. */
  invites?: Invite[];
  /**
   * The highest employee number ever taken off file ("E007" is 7), so a deleted employee's ID is never given to
   * someone new (2026-12-10). Absent until someone is deleted; "Reset sample data" starts it again.
   */
  empSeq?: number;
  sel: string;
  view: View;
  run: PayRun | null;
  step: number;
  showIssues: boolean;
  pane: PaneState;
}

export interface PayLine {
  k: string;
  l: string;
  h: number;
  pct: number;
  rate: number;
  amt: number;
  ote: boolean;
  kind: LineKind;
  allowed: boolean;
  why: string;
  extra: number;
  expr: string;
}

export type CheckLevel = "ok" | "warn" | "bad" | "info";
export interface Check {
  t: CheckLevel;
  m: string;
}

export interface BaseRow {
  label: string;
  formula: string;
  value: string;
  why: string;
}

export interface SalaryCheck {
  per: number;
  bh: number;
  atBase: number;
  ded: number;
  exp: number;
  diff: number;
  ok: boolean;
}

export interface AllPurpose {
  on: boolean;
  /** Weekly allowance rate. */
  rate: number;
  /** Added to every hourly rate: rate ÷ 38. */
  amt: number;
}

export interface Computation {
  /** Base hourly rate before any all-purpose allowance (used for salary checks and % of salary bonuses). */
  base0: number;
  /** Rate every line is built from: `base0` plus the all-purpose allowance. */
  base: number;
  ap: AllPurpose;
  baseRows: BaseRow[];
  hpw: number;
  ppy: number;
  weeks: number;
  salaried: boolean;
  lines: PayLine[];
  all: PayLine[];
  loading: PayLine | null;
  bonuses: PayLine[];
  allows: PayLine[];
  /** Bonuses then allowances, in that order. */
  extras: PayLine[];
  /** What the all-purpose allowance adds across this period's lines (shown only; already inside the line rates). */
  lhPaid: number;
  gross: number;
  ote: number;
  nonOte: number;
  expected: number | null;
  counted: number;
  ordW: number;
  paidL: number;
  unpaidH: number;
  otH: number;
  checks: Check[];
  sal: SalaryCheck | null;
  cas: boolean;
}

export type StepState = "done" | "warn" | "todo";
export type EmployeeStatus = "ok" | "warn" | "bad";

export interface TfnResult {
  s: "ok" | "none" | "bad";
  l: string;
  n: string;
}
