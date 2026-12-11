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
export type LineKind = LineGroup | "load" | "bonus" | "allow" | "item";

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

/** Taxes tab: the answers beyond the pay run's own fields. The tax figures use them (`taxPlanOf`, 2026-12-11). */
export interface TaxRecord {
  exemption: string;
  /** The day the exemption was answered: waiting for a TFN only counts for 28 days. */
  exemptOn?: string;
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

/** One of Payroll's own leave types, or (from "x") one the firm added on Payroll settings. */
export type LeaveKey = "al" | "pl" | "cl" | "clu" | "csl" | "lsl" | "ucl" | "ppl" | "ul" | "fdv" | `x${string}`;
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
  /** Its name, for one the firm added. Filled in for the screens (`employeeTabsOf`); never saved. */
  label?: string;
}
export interface LeaveRequest {
  id: string;
  kind: "leave" | "cash";
  key: LeaveKey;
  /** As `LeaveTypeOn.label`. */
  label?: string;
  desc: string;
  start: string;
  end: string;
  /** Hours in each pay period the dates touch, in order. */
  hours: number[];
  total: number;
  /** "requested" is waiting for a review (Xero's "To review"). */
  status: "requested" | "approved" | "rejected";
  on: string;
  by: string;
  /** Who approved or rejected it, and the day. */
  decidedBy?: string;
  decidedOn?: string;
  /** Its pay period is over and nothing paid it: what is left of it goes in the next pay run. */
  late?: boolean;
}

/** A day of hours on each earnings rate, for one pay period (the Timesheets page). */
export interface TimesheetLine {
  key: LineKey;
  /** One figure a day of the period, in order. */
  hours: number[];
}
export type TimesheetStatus = "draft" | "pending" | "approved" | "declined";
export interface Timesheet {
  id: string;
  /** The employee's id. */
  emp: string;
  start: string;
  end: string;
  lines: TimesheetLine[];
  status: TimesheetStatus;
  /** The day it was made, and by whom. */
  on: string;
  by: string;
  decidedBy?: string;
  decidedOn?: string;
}

/** One pay frequency with its own period and pay day (Xero's pay calendars). */
export interface PayCalendar {
  id: string;
  name: string;
  freq: PayFrequency;
  start: string;
  pay: string;
}

/** What a pay item of the firm's own is in the report to the ATO (Xero's earnings categories). */
export type EarnCategory = "ord" | "ot" | "allow" | "bonus" | "dir" | "ppl" | "wc" | "lumpe" | "lumpw";

/**
 * A pay item the firm added (Xero's pay items): an earnings rate, a deduction or a reimbursement that a pay
 * template can use beside Payroll's own.
 */
export interface PayItem {
  id: string;
  kind: "earn" | "ded" | "reimb";
  name: string;
  /** Earnings: a rate for each hour or unit, a fixed amount, or a multiple of the ordinary rate. */
  how: "unit" | "fixed" | "multiple";
  /** Dollars, or how many times the ordinary rate. 0 for a deduction or a reimbursement. */
  rate: number;
  /** Earnings: what it is to the ATO (earn-category.ts). Absent on ones from before categories. */
  as?: EarnCategory;
  /** An allowance's kind ("CD"), or the year ("2024" for 2023–24) back pay under Lump sum E was for. */
  sub?: string;
  /** Earnings: counts for super. */
  ote: boolean;
  /** Earnings: PAYG is withheld from it. Deductions: it comes off before tax. */
  tax: boolean;
  /** Deductions: super is worked out on the pay less this. */
  noSuper?: boolean;
  /** Deductions: left out of gross wages (W1). Absent on ones from before 2026-12-11: those before tax are. */
  noW1?: boolean;
  account: string;
  /** Not offered any more; pay templates that have it keep it. */
  off?: boolean;
}

/** What a leave type of the firm's own goes on the pay run as. */
export type LeaveAs = "al" | "pl" | "lsl" | "ul";
/**
 * A leave type on Payroll settings (Xero's leave pay items): a change to one of Payroll's own, or (a key from
 * "x") one the firm added. Payroll's own that were never changed aren't listed.
 */
export interface LeaveItem {
  key: LeaveKey;
  /** Only the firm's own; Payroll's keep their names. */
  name?: string;
  as?: LeaveAs;
  /** Hours a year of a full-time employee: what Assign leave type starts with. */
  hours: number;
  /** Its balance is on payslips. */
  show: boolean;
  off?: boolean;
}

/** Payroll settings' Organisation tab. */
export type OrgAccount = "bank" | "payg" | "wages" | "payable" | "super" | "superExp";
export interface OrgSettings {
  accounts: Partial<Record<OrgAccount, string>>;
  /** A small PNG or JPEG data URL for payslips; "" for none. */
  logo: string;
  /** On payslips: the annual salary of someone on one, and the employment basis. */
  salary: boolean;
  basis: boolean;
}

/** The business's own account, for the bank file that pays wages (aba.ts). */
export interface PayFrom extends BankDetails {
  /** The bank's three letters, like CBA. */
  bank: string;
  /** The direct entry user ID the bank gave the business; "" when it has none. */
  userId: string;
  /** What staff see on their statement when their own account has no text. */
  text: string;
  /** The file ends with one line that takes the whole amount out of the business's account. */
  balance: boolean;
}

/** A super fund the business pays into (Payroll settings, Superannuation). */
export interface FundItem {
  id: string;
  name: string;
  abn: string;
  usi: string;
  /** The employer's number with the fund. */
  employer: string;
  /** A self-managed fund's electronic service address and bank account. */
  smsf?: { esa: string; bank: BankDetails };
}

/** A holiday group of the firm's own, beside the states. Its id takes a state's place in `HolidayChange.state`. */
export interface HolidayGroup {
  id: string;
  name: string;
}

/** A public holiday the firm added, or took out of the calendar's own (`on` false), for a state. */
export interface HolidayChange {
  date: string;
  name: string;
  state: string;
  on: boolean;
}

/** A confirmed pay, kept as it was paid. */
export interface Payslip {
  run: string;
  start: string;
  end: string;
  pay: string;
  freq: PayFrequency;
  /** `account`: the line's own account code, when its pay item or template line has one. */
  lines: { l: string; h: number; rate: number; amt: number; account?: string }[];
  /** An unscheduled pay (2026-12-11): it can share its pay period with an ordinary one. */
  extra?: true;
  /** What tax was worked out on, what super was, and the pay in the parts the ATO's report asks for (stp-file.ts). Absent before 2026-12-11. */
  taxable?: number;
  ote?: number;
  stp?: Record<string, number>;
  /** The annual salary they were on; absent for an hourly rate and on payslips from before 2026-12-11. */
  salary?: number;
  /** Leave balances at the end of the period, for the types whose balance is on payslips: hours built up in it, taken in it, and left. */
  balances?: { l: string; built: number; took: number; left: number }[];
  gross: number;
  tax: number;
  net: number;
  sup: number;
  fund: string;
  member: string;
  cls: string;
  typeLabel: string;
  /** What came off the pay or was added to it besides the tax (2026-12-11; absent on older payslips). */
  adds?: PayAdd[];
  /** Hours of each leave request in it, by the request's id. Absent on payslips from before 2026-12-11. */
  leave?: Record<string, number>;
  /** Hours taken of each kind of leave, and hours each leave type built up. */
  took?: Partial<Record<LeaveKey, number>>;
  accrued?: Partial<Record<LeaveKey, number>>;
  /** The timesheet its hours came from. */
  sheet?: string;
  /** When it was last typed in (ISO). */
  edited?: string;
  /** It paid their final pay: which one, the tax on it, and how much of it was tax free. */
  final?: { id: string; tax: number; free: number };
}

/** A deduction, reimbursement or extra super on a pay. */
export interface PayAdd {
  l: string;
  /** The line it is from, while the pay is worked out; payslips don't keep it. */
  id?: string;
  /** "pre" comes off before tax and "post" after it; "reimb" is added; "super" is paid to the fund on top. */
  kind: "pre" | "post" | "reimb" | "super";
  amt: number;
  /** It also goes to their super fund (a sacrifice, or their own contribution). */
  fund?: boolean;
  /** Super isn't worked out on it. */
  noSuper?: boolean;
  /** It comes off gross wages (W1). Absent: one before tax does. */
  w1?: boolean;
  /** Its account codes, when the pay template has them: the expense or control account, and super's liability. */
  account?: string;
  liability?: string;
  expr: string;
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
  /** The firm's own pay item, when the type is one. */
  item?: string;
  /** Account codes from Accountant Genie's chart: the expense (or control) account, and super's liability. */
  account?: string;
  liability?: string;
}

export type OpeningKind = "earn" | "leave" | "ded" | "reimb" | "super";
export interface OpeningBalances {
  date: string;
  tax: number;
  /** `contrib`: a super line's contribution type. */
  lines: { kind: OpeningKind; type: string; amount: number; contrib?: string }[];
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
/** Someone's way in to the staff portal (server/payroll/portal.ts). Only hashes of their link and password are kept. */
export interface PortalAccess {
  keyHash: string;
  /** The day they were invited, and by whom. */
  on: string;
  by: string;
  /** Their password's hash, once they have chosen one, and the day. */
  hash?: string;
  at?: string;
  /** The day they last signed in. */
  seen?: string;
  /** Wrong passwords in a row, and the lock they end in. */
  fails?: number;
  lockedUntil?: string;
}

/** What someone who is leaving is paid on top of their ordinary pay (final-pay.ts). Every figure is in hours. */
export interface FinalPay {
  id: string;
  /** Their last day, and why they left. */
  on: string;
  reason: string;
  al: number;
  /** Leave loading is paid on it. */
  load: boolean;
  lsl: number;
  notice: number;
  red: number;
  /** A genuine redundancy, or leaving because of invalidity: taxed less. */
  genuine: boolean;
}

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
  final?: FinalPay;
  portal?: PortalAccess;
}

/**
 * What a pay works from beyond an employee's own fields: the part of their record the pay run needs, with no bank
 * account, note or payslip in it. The server builds it from `rec` (`payInputsOf`); the pay run screen, which never
 * gets `rec`, is sent this instead.
 */
export interface PayInputs {
  /** A contractor's income type, "LAB" or "NON"; "" for an employee. */
  contractor: string;
  /** A working holiday maker. */
  whm: boolean;
  tax: TaxRecord;
  /** The Taxes tab has been saved, so its answer about super on leave loading counts. */
  taxSaved: boolean;
  lines: TemplateLine[];
  leave: LeaveRequest[];
  /** Hours of each late request (`LeaveRequest.late`) that confirmed pay runs have paid already. */
  settled: Record<string, number>;
  /** Whose public holidays go on their payslips; "" for none. */
  holiday: string;
  /** Taxable pay earlier this financial year, by pay day (working holiday makers' rates depend on it). */
  paid: { pay: string; amt: number }[];
  /** They are leaving, and no confirmed pay run has paid this yet. */
  final?: FinalPay;
  /** Their confirmed pays: an unscheduled pay (`extra`) is taxed together with any other for its pay period. */
  pays?: { start: string; taxable: number; tax: number; extra?: boolean }[];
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
  /** The pay run screen's copy of what `rec` adds to a pay; never saved. */
  pay?: PayInputs;
  /** The pay calendar they are paid on; absent for the business's first one. */
  cal?: string;
  /** Leave cashed out in the open pay run (put there by its approved request). */
  cash?: { req: string; key: "al" | "pl"; h: number }[];
  /** Lines for this pay alone, added on the payslip; the pay template's lines left out of it; and dollars more (or less) tax. */
  once?: TemplateLine[];
  skip?: string[];
  taxMore?: number;
  hrs: Hours;
}

export interface Settings {
  freq: PayFrequency;
  start: string;
  pay: string;
  rates: Rates;
  /** Company-wide allowance rates that differ from the defaults in `ALLOWANCE_TYPES`. */
  allowRates?: Partial<Record<AllowKey, number>>;
  /** The pay calendar the dates above belong to; absent for the business's first one. */
  cal?: string;
  /**
   * An unscheduled pay run is on the pay run screen: the dates above are its own, and these are the pay calendar's
   * (unscheduled.ts). Pays are worked out as unscheduled ones while it is here.
   */
  back?: { start: string; pay: string };
  /** The firm's own pay items, and its changes to the public holidays. Kept by the server alone. */
  items?: PayItem[];
  holidays?: HolidayChange[];
  groups?: HolidayGroup[];
  leaveItems?: LeaveItem[];
  /** Leave loading for new employees; absent for 17.5%. */
  loadPct?: number;
  /** The browser never gets these two. */
  org?: OrgSettings;
  funds?: FundItem[];
  /** The account wages are paid from. The browser never gets it. */
  payFrom?: PayFrom;
}

/** What approved leave, public holidays and a timesheet put on one employee in a pay run, so it can be taken out again. */
export interface Brought {
  /** What was asked for, so a later check can tell whether it changed. */
  key: string;
  /** Hours added to each leave line, with how much weekday ordinary time each one took away. */
  leave?: Partial<Record<LineKey, { h: number; ord: number }>>;
  /** Hours of each request, by id. */
  reqs?: Record<string, number>;
  /** Hours of public holidays. */
  hol?: number;
  /** The timesheet, and the hours that were there before it. */
  sheet?: { id: string; was: Partial<Record<LineKey, number>> };
}

/** What is typed for one pay: an unscheduled pay run has its own. */
export type TypedPay = Pick<Employee, "hrs" | "allow" | "bons" | "shown" | "once" | "skip" | "taxMore">;

export interface PayRun {
  /**
   * An unscheduled pay run (unscheduled.ts): its dates, and what was typed for each person before it, to be put
   * back when it leaves the pay run screen. `typed` is its own, while it is the one put aside.
   */
  extra?: { start: string; pay: string; was?: Record<string, TypedPay>; typed?: Record<string, TypedPay> };
  /** Made when the run is generated, so its payslips follow it when its dates change; absent on runs from before 2026-12-10. */
  id?: string;
  /** The id of the run this one took the place of, so a tab still showing that one can't save over it. */
  was?: string;
  /** The id it was confirmed under before "Edit pay run": those payslips are taken back. */
  redo?: string;
  /** The id it had before it was put aside: its history is under it. */
  old?: string;
  /** When each person's pay was last typed in (ISO), by employee id. */
  edited?: Record<string, string>;
  ids: string[];
  confirmed: Record<string, boolean>;
  /** "gross" = every employee confirmed (shown as "Confirmed"; the stored value is kept so saved runs still load). */
  status: "draft" | "gross";
  /** By employee id. */
  brought?: Record<string, Brought>;
  /** A confirmed run's own copy of what its figures come from (locked-run.ts), by employee id. */
  paid?: { emps: Record<string, Employee>; settings: Pick<Settings, "rates" | "allowRates" | "items"> };
}

export interface PaneState {
  open: boolean;
  flow: boolean;
  w: number;
  /** Flow steps the user opened or closed, by step number. Unset steps follow the current step. */
  fopen?: Record<string, boolean>;
}

/** A pay run marked as reported to the ATO (Payroll sends nothing itself). */
export interface StpFiling {
  on: string;
  by: string;
  /** The receipt number, when it was typed. */
  ref: string;
}
/** One employee's year end: what was typed for it, and the finalisation. */
export interface StpYear {
  /** Reportable fringe benefits; reportable super, when it differs from the payslips'. */
  rfba?: number;
  resc?: number;
  final?: { on: string; by: string; /** The figures as they were finalised. */ key: string };
}
export interface StpState {
  /** By pay run id. */
  filed?: Record<string, StpFiling>;
  /** By the year a tax year ends in ("2027" is 2026/27), then by employee. */
  years?: Record<string, Record<string, StpYear>>;
  /** The Superannuation page: pay runs whose super has been paid to the funds, by pay run id. */
  superPaid?: Record<string, { on: string; by: string }>;
  /** Pay runs whose report has been checked and declared, waiting to be lodged. By pay run id. */
  ready?: Record<string, { on: string; by: string }>;
  payer?: StpPayer;
}
/** Who the ATO hears from (the Single Touch Payroll page's Setup tab). */
export interface StpPayer {
  /** The ABN's branch number. */
  branch: string;
  contact: string;
  phone: string;
  email: string;
  /** Who lodges it: the business, or its registered agent (with their agent number). */
  by: "employer" | "agent";
  agent: string;
}

/** What has been done with a confirmed pay run, for the pay run screen (run-marks.ts). Never saved. */
export interface RunMark {
  run: string;
  start: string;
  /** Who it paid. */
  ids: string[];
  extra?: true;
  /** Reported to the ATO; its super paid; its journal entered. */
  filed?: true;
  sup?: true;
  books?: true;
}

/** What was sent out of a confirmed pay run. */
export interface RunSent {
  /** Its bank file was made. */
  bank?: { on: string; by: string };
  /** Payslips emailed: the day, by employee id. */
  mail?: Record<string, string>;
}

/** One line of a pay run's history (run-log.ts). */
/** One line of the business's own history (history.ts): a change that isn't in an employee's or a pay run's. */
export interface BizEvent {
  /** The moment (ISO), and who. */
  at: string;
  by: string;
  /** "Payroll settings", "Timesheet"… */
  type: string;
  /** What was changed: its name. */
  item: string;
  /** The employee it was about, by name; they may be off file now. */
  emp?: string;
  what: string;
}
export interface RunEvent {
  /** The moment (ISO), and who. */
  at: string;
  by: string;
  what: string;
  /** What a note says, or more about it. */
  text?: string;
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
  /** The pay calendars, once there is more than one. The open one's dates are also in `settings`. */
  calendars?: PayCalendar[];
  /** The browser only gets the approved ones. */
  timesheets?: Timesheet[];
  /** Draft pay runs put aside while another is on the screen, by their calendar ("x:" first for an unscheduled one). */
  parked?: Record<string, PayRun>;
  /** Single Touch Payroll. Kept by the server alone. */
  stp?: StpState;
  /** Pay runs whose journal has been entered in Accountant Genie, by pay run id. Kept by the server alone. */
  books?: Record<string, { on: string; by: string }>;
  /** Bank files made and payslips emailed, by pay run id. Kept by the server alone. */
  sent?: Record<string, RunSent>;
  /** Each pay run's history, by its id. Kept by the server alone. */
  runLog?: Record<string, RunEvent[]>;
  /** The business's own history, newest first. Kept by the server alone. */
  bizLog?: BizEvent[];
  /** Only on the pay run screen; never saved. */
  marks?: RunMark[];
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
  /** No PAYG is withheld from it (a pay item the firm set up that way). */
  untaxed?: boolean;
  /** Its own account code (the pay template's). */
  account?: string;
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
  /** The pay template's own earnings lines, and leave cashed out (also in `all`). */
  items: PayLine[];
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
