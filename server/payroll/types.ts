/** Domain types for the gross pay run (General Retail Industry Award 2020). */

export type EmploymentType = "ft" | "pt" | "cas";
export type PayBasis = "salary" | "hourly";
export type PayFrequency = "weekly" | "fortnightly" | "monthly";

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
export type LineKind = LineGroup | "load" | "bonus";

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

export interface Employee {
  id: string;
  name: string;
  title: string;
  type: EmploymentType;
  cls: string;
  basis: PayBasis;
  salary: number;
  hourly: number;
  hpw: number;
  loadOn: boolean;
  loadPct: number;
  bonus: number;
  tfn: string;
  resident: boolean;
  tft: boolean;
  help: boolean;
  fund: string;
  member: string;
  shown: LineKey[];
  inc?: boolean;
  hrs: Hours;
}

export interface Settings {
  freq: PayFrequency;
  start: string;
  pay: string;
  rates: Rates;
}

export interface PayRun {
  ids: string[];
  confirmed: Record<string, boolean>;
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

export interface Computation {
  base: number;
  baseRows: BaseRow[];
  hpw: number;
  ppy: number;
  weeks: number;
  salaried: boolean;
  lines: PayLine[];
  all: PayLine[];
  loading: PayLine | null;
  bonus: PayLine | null;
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
