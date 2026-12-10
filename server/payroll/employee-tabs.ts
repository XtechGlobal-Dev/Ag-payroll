/**
 * The tabs of an employee's own page (2026-12-10, user request: "as it works in Xero"): what each one shows
 * (`employeeTabsOf`) and what each Save does (`applyTab`). Pure: the server action loads the business's document,
 * calls `applyTab`, then saves it. A refused change leaves the document as it was.
 *
 * Some of what Xero keeps here isn't in Payroll's pay run figures (docs/PHASE3.md Part 5 lists the tax rules left
 * out on purpose). It is kept on file, and the page says it isn't used yet (`taxNotUsed`, the pay template's note).
 */
import { HOUR_TYPES } from "./award";
import { checkBank, maskAccount, showBsb } from "./bank";
import { money, r2 } from "./format";
import { ACCRUAL_METHODS, leaveDates, leaveInfo, LEAVE_TYPES, leavePeriods, requestableTypes } from "./leave-book";
import { dayMonthYear } from "./overview";
import { superRateFor } from "./tax-tables";
import { payslipsOf } from "./payslips";
import { logChange, AU_STATES, STATE_NAME } from "./profile";
import { checkNewEmployee, reopenFor, setEmployeeActive } from "./roster";
import { findFund, isAbn } from "./super-funds";
import { maskTfn, tfnCheck, tfnDigits } from "./tfn";
import type {
  AccrualMethod, AppState, Employee, EmployeeNote, EmployeeRecord, EmployeeTabKey, EmploymentRecord, EmploymentType, ExtraBank,
  LeaveRequest, LeaveTypeOn, MedicareExemption, OpeningBalances, OpeningKind, PayBasis, PayFrequency, Payslip, SuperMembership, TaxRecord, TemplateKind, TemplateLine,
} from "./types";

/* ---------- The lists the tabs choose from ---------- */

export const PAYEE_INCOME: Record<EmploymentRecord["payee"], readonly (readonly [string, string])[]> = {
  employee: [["SAW", "Salary and wages"], ["CHP", "Closely held payees"], ["WHM", "Working holiday maker"]],
  contractor: [["LAB", "Labour hire"], ["NON", "Non-employee"]],
};
export const END_REASONS = ["Resigned or retired", "Ill health", "Deceased", "Redundancy", "Dismissed", "Contract ended", "Transferred"] as const;

export const TFN_EXEMPTIONS: readonly (readonly [string, string, string])[] = [
  ["pensioner", "Pensioner", "Receives a pension, benefit or allowance"],
  ["under18", "Under 18", "Under 18, with an income below the annual tax threshold"],
  ["notquoted", "TFN not quoted", "Hasn't provided a TFN on their declaration"],
  ["awaiting", "Awaiting TFN", "Has applied for, or asked about, a TFN with the ATO"],
];
export const TAX_SCALES: { resident: readonly (readonly [string, string])[]; foreign: readonly (readonly [string, string])[] } = {
  resident: [["regular", "Regular"], ["horticulture", "Horticulturists or shearers"], ["actors", "Actors, variety artists and other entertainers"], ["seniors", "Seniors or pensioners"]],
  foreign: [["horticulture", "Horticulturists or shearers"], ["foreign", "Foreign"]],
};
export const ACTOR_CONDITIONS: readonly (readonly [string, string])[] = [["promo", "Promotional"], ["three", "3 or less performances per week"], ["none", "None of these"]];
export const MARITAL: readonly (readonly [string, string])[] = [["couple", "Couple"], ["illness", "Illness-separated couple"], ["single", "Single"]];
export const STUDY_LOANS = ["Higher Education Loan Program (HELP/HECS)", "VET Student Loan (VSL)", "Financial Supplement (FS)", "Student Start-up Loan (SSL)", "Trade Support Loan (TSL)"] as const;

export const EARNINGS_TYPES: readonly string[] = HOUR_TYPES.filter((t) => t.sec === "earn" && t.k !== "ord").map((t) => t.l);
export const DEDUCTION_TYPES = ["FBT", "Lease payments", "Other post-tax deductions", "Other pre-tax deductions", "Union fees/subscriptions"] as const;
export const SUPER_TYPES = ["Additional employer contribution (RESC)", "Pre-tax voluntary contribution (RESC)", "Post-tax voluntary contribution (employee)"] as const;
export const REIMBURSEMENT_TYPES = ["Other reimbursable costs", "Travel costs"] as const;
export const TEMPLATE_CALCS: Record<TemplateKind, readonly (readonly [string, string])[]> = {
  earn: [["award", "Use the award rate"], ["rate", "Enter rate"]],
  ded: [["fixed", "Fixed amount"], ["pre", "Pre-tax %"], ["post", "Post-tax %"]],
  super: [["fixed", "Fixed amount"], ["pct", "Percentage of earnings"]],
  reimb: [["fixed", "Fixed amount"]],
};
const TEMPLATE_TYPES: Record<TemplateKind, readonly string[]> = { earn: EARNINGS_TYPES, ded: DEDUCTION_TYPES, super: SUPER_TYPES, reimb: REIMBURSEMENT_TYPES };
export const templateTypes = (kind: TemplateKind): readonly string[] => TEMPLATE_TYPES[kind];

export const OPENING_KINDS: readonly (readonly [OpeningKind, string, string])[] = [
  ["earn", "Earnings", "Earnings type"],
  ["leave", "Paid leave", "Leave type"],
  ["ded", "Deductions", "Deduction type"],
  ["reimb", "Reimbursements", "Reimbursement type"],
  ["super", "Superannuation", "Superannuation fund"],
];
export function openingTypes(kind: OpeningKind, funds: readonly string[]): readonly string[] {
  if (kind === "earn") return ["Ordinary hours", ...EARNINGS_TYPES, "Redundancy"];
  if (kind === "leave") return LEAVE_TYPES.filter((t) => t.paid).map((t) => t.label);
  if (kind === "ded") return DEDUCTION_TYPES;
  if (kind === "reimb") return REIMBURSEMENT_TYPES;
  return funds.length ? funds : ["Fund details pending"];
}

/** The bank a BSB belongs to, from its first two digits; "" when it isn't one of the large ones. */
export function bankOfBsb(bsb: string): string {
  const BANKS: Record<string, string> = { "01": "ANZ", "03": "Westpac", "06": "Commonwealth Bank", "08": "NAB", "10": "BankSA", "11": "St.George Bank", "12": "Bank of Queensland", "18": "Macquarie Bank", "19": "Bank of Melbourne", "30": "Bankwest", "34": "HSBC", "48": "Suncorp Bank", "63": "Bendigo Bank", "73": "Westpac" };
  const d = bsb.replace(/\D/g, "");
  return d.length === 6 ? BANKS[d.slice(0, 2)] ?? "" : "";
}

/** How many bank accounts one employee can be paid into. */
export const BANKS_MAX = 4;
export const NOTE_MAX = 300;

/* ---------- Reading what is on file ---------- */

export function employmentOf(e: Employee): EmploymentRecord {
  return { payee: "employee", income: "SAW", country: "", abn: "", group: "", holiday: "", holidays: false, approveLeave: false, approveTimes: false, leaveBy: "", timesBy: "", ...e.rec?.employment };
}
export function taxRecordOf(e: Employee): TaxRecord {
  return { exemption: "", variation: false, variationPct: 0, scale: "", scaleDetail: "", offset: 0, extra: e.onboarded?.extraTax ?? 0, loadingSuper: false, ...e.rec?.tax };
}

/** The super funds they belong to. The pay run and the Update dialog hold the first one, so theirs wins. */
export function membershipsOf(e: Employee): SuperMembership[] {
  const list = e.rec?.supers ?? [];
  if (!e.fund.trim()) return [];
  const first = list[0];
  if (first && first.name === e.fund && first.member === e.member) return list;
  return [{ id: first?.id ?? "main", name: e.fund, abn: e.onboarded?.fundAbn ?? "", usi: e.onboarded?.fundUsi ?? "", member: e.member }, ...list.slice(1)];
}

/** What is on their Taxes tab that the pay run's tax doesn't use yet, in words; empty when it uses everything. */
export function taxNotUsed(e: Employee): string[] {
  const t = taxRecordOf(e);
  const out: string[] = [];
  if (employmentOf(e).income === "WHM") out.push("the working holiday maker rates");
  if (t.variation) out.push("the withholding variation");
  else {
    if (t.scale === "horticulture") out.push("the horticulturists and shearers scale");
    if (t.scale === "actors") out.push("the entertainers scale");
    if (t.scale === "seniors") out.push("the seniors and pensioners scale");
    if (e.help) out.push("the study or training loan");
    if (t.offset > 0) out.push("the tax offset");
    if (t.extra > 0) out.push("the extra tax each pay");
  }
  if (t.exemption && t.exemption !== "notquoted") out.push("the TFN exemption (tax is taken at the no-TFN rate)");
  return out;
}

export interface BankRow {
  id: string;
  text: string;
  name: string;
  bsb: string;
  /** Masked: the last three digits. "" for a new account. */
  account: string;
  amount: number;
}

export interface EmployeeTabs {
  employment: EmploymentRecord & { basis: EmploymentType; hpw: number; started: string; cls: string };
  ended: { on: string; reason: string } | null;
  supers: SuperMembership[];
  /** Groups other employees are in, and who else can approve. */
  groups: string[];
  approvers: { leave: string[]; times: string[] };
  tax: TaxRecord & { tfnMask: string; hasTfn: boolean; resident: boolean; tft: boolean; help: boolean; medicare: MedicareExemption; loadOn: boolean };
  taxNotUsed: string[];
  leave: { types: LeaveTypeOn[]; requests: LeaveRequest[] };
  banks: BankRow[];
  slips: Payslip[];
  pay: { basis: PayBasis; salary: number; hourly: number; hpw: number; type: EmploymentType };
  superPct: number;
  template: TemplateLine[];
  opening: OpeningBalances | null;
  notes: EmployeeNote[];
  schedule: { freq: PayFrequency; start: string };
}

export function employeeTabsOf(state: AppState, e: Employee): EmployeeTabs {
  const rec = e.rec ?? {};
  const others = state.emps.filter((x) => x.id !== e.id);
  const primary: BankRow[] = e.bank?.account || rec.bankText ? [{ id: "main", text: rec.bankText ?? "", name: e.bank?.name ?? "", bsb: showBsb(e.bank?.bsb ?? ""), account: e.bank?.account ? maskAccount(e.bank.account) : "", amount: 0 }] : [];
  return {
    employment: { ...employmentOf(e), basis: e.type, hpw: e.hpw, started: e.started ?? "", cls: e.cls },
    ended: rec.ended ?? null,
    supers: membershipsOf(e),
    groups: [...new Set(state.emps.map((x) => x.rec?.employment?.group ?? "").filter(Boolean))].sort(),
    approvers: { leave: others.filter((x) => x.rec?.employment?.approveLeave).map((x) => x.name), times: others.filter((x) => x.rec?.employment?.approveTimes).map((x) => x.name) },
    tax: { ...taxRecordOf(e), tfnMask: maskTfn(e.tfn), hasTfn: tfnCheck(e.tfn).s === "ok", resident: e.resident, tft: e.tft, help: e.help, medicare: e.medicare || "none", loadOn: e.loadOn },
    taxNotUsed: taxNotUsed(e),
    leave: { types: rec.leave?.types ?? [], requests: rec.leave?.requests ?? [] },
    banks: [...primary, ...(rec.banks ?? []).map((b) => ({ id: b.id, text: b.text, name: b.name, bsb: showBsb(b.bsb), account: maskAccount(b.account), amount: b.amount }))],
    slips: payslipsOf(state, e),
    pay: { basis: e.basis, salary: e.salary, hourly: e.hourly, hpw: e.hpw, type: e.type },
    superPct: superRateFor(state.settings.pay),
    template: rec.template ?? [],
    opening: rec.opening ?? null,
    notes: rec.notes ?? [],
    schedule: { freq: state.settings.freq, start: state.settings.start },
  };
}

/* ---------- Saving ---------- */

export interface TabContext {
  /** yyyy-mm-dd. */
  today: string;
  /** ISO. */
  now: string;
  who: string;
  newId: () => string;
}
export type TabResult = { ok: true; notice: string } | { ok: false; error?: string; fieldErrors?: Record<string, string[]> };

type Data = Record<string, unknown>;
type Errors = Record<string, string[]>;

const str = (v: unknown, max = 120): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const rows = (v: unknown, max: number): Data[] => (Array.isArray(v) ? v.slice(0, max).map((x) => (x && typeof x === "object" ? (x as Data) : {})) : []);
const on = (v: unknown): boolean => v === true;
/** Dollars, hours or a percent as typed: null when blank, NaN when it isn't a number of 0 or more. */
function num(v: unknown): number | null {
  const s = String(v ?? "").replace(/[$,%\s]/g, "");
  return !s ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
function isDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const refused = (fieldErrors: Errors): TabResult => ({ ok: false, error: "Nothing was saved. Fix the fields marked below.", fieldErrors });
const done = (notice: string): TabResult => ({ ok: true, notice });
const labelIn = (list: readonly (readonly [string, string, ...string[]])[], k: string): string => list.find(([c]) => c === k)?.[1] ?? "";
const yes = (b: boolean): string => (b ? "Selected" : "Unselected");
const DAY_HINT = "Enter a date, day first, like 24/03/2026.";

/** History's detail lines: each value that differs, as "Added", "Changed" or "Removed". */
export function changeLines(pairs: readonly (readonly [label: string, before: string, after: string])[]): string[] {
  return pairs
    .filter(([, a, b]) => a !== b)
    .map(([l, a, b]) => (!a ? `Added '${l}' – ${b}` : !b ? `Removed '${l}'` : `Changed '${l}' from ${a} to ${b}`));
}

function patch(e: Employee, part: Partial<EmployeeRecord>): void {
  e.rec = { ...e.rec, ...part };
}
function log(e: Employee, ctx: TabContext, tab: EmployeeTabKey, what: string, lines: string[] = []): void {
  logChange(e, ctx.today, ctx.who, what, { at: ctx.now, tab, ...(lines.length ? { lines } : {}) });
}
const DRAFT = " The open pay run is back in draft: check their pay there.";

/* ----- Employment ----- */

function saveEmployment(state: AppState, e: Employee, d: Data, ctx: TabContext): TabResult {
  const err: Errors = {};
  const payee = d.payee === "contractor" ? "contractor" : "employee";
  const income = str(d.income, 10);
  const basisRaw = str(d.basis, 4);
  const basis: EmploymentType = payee === "contractor" ? e.type : basisRaw === "pt" || basisRaw === "cas" ? basisRaw : "ft";
  const started = str(d.started, 10);
  const country = income === "WHM" ? str(d.country, 60) : "";
  const abn = income === "NON" ? str(d.abn, 20).replace(/\s/g, "") : "";
  const holiday = payee === "contractor" ? "" : str(d.holiday, 4);
  if (!PAYEE_INCOME[payee].some(([c]) => c === income)) err.income = ["Select an income type."];
  if (payee === "employee" && !["ft", "pt", "cas"].includes(basisRaw)) err.basis = ["Select an employment basis."];
  if (income === "WHM" && !country) err.country = ["Enter the country they come from."];
  if (income === "NON" && !isAbn(abn)) err.abn = [abn ? "That ABN isn't valid. Check its 11 digits." : "Enter the contractor's ABN."];
  if (!started) err.started = ["Enter the day they started."];
  else if (!isDay(started)) err.started = [DAY_HINT];
  if (holiday && !(AU_STATES as readonly string[]).includes(holiday)) err.holiday = ["Choose from the list."];
  let hpw = e.hpw;
  if (payee === "employee" && basis !== "cas") {
    const v = num(d.hpw);
    if (basis === "ft" && v === null) hpw = 38;
    else if (v === null || Number.isNaN(v) || v <= 0 || v > 38 || (basis === "pt" && v >= 38)) err.hpw = [basis === "pt" ? "Enter their agreed weekly hours, more than 0 and under 38." : "Full-time is up to 38 ordinary hours a week."];
    else hpw = r2(v);
  } else if (payee === "employee") hpw = 0;
  if (Object.keys(err).length) return refused(err);
  if (payee === "contractor" && state.run?.ids.includes(e.id)) return { ok: false, error: `${e.name} is in the pay run, and pay runs can't pay contractors. Take them out of it on the pay run screen first.` };

  const was = employmentOf(e);
  const next: EmploymentRecord = {
    payee, income, country, abn, holiday,
    group: str(d.group, 60),
    holidays: !!holiday && on(d.holidays),
    approveLeave: on(d.approveLeave),
    approveTimes: on(d.approveTimes),
    leaveBy: str(d.leaveBy, 80),
    timesBy: str(d.timesBy, 80),
  };
  const cls = str(d.cls, 80);
  const NAME: Record<EmploymentType, string> = { ft: "Full-time", pt: "Part-time", cas: "Casual" };
  const incomeName = (r: EmploymentRecord) => labelIn(PAYEE_INCOME[r.payee], r.income);
  const lines = changeLines([
    ["employment type", was.payee, next.payee],
    ["income type", incomeName(was), incomeName(next)],
    ["employment basis", NAME[e.type], NAME[basis]],
    ["hours a week", String(e.hpw), String(hpw)],
    ["start date", e.started ? dayMonthYear(e.started) : "", dayMonthYear(started)],
    ["classification", e.cls, cls],
    ["country of origin", was.country, country],
    ["ABN", was.abn, abn],
    ["employee group", was.group, next.group],
    ["holiday group", was.holiday && STATE_NAME[was.holiday as keyof typeof STATE_NAME], holiday && STATE_NAME[holiday as keyof typeof STATE_NAME]],
    ["include holidays in payslips", yes(was.holidays), yes(next.holidays)],
    ["can approve leave", yes(was.approveLeave), yes(next.approveLeave)],
    ["can approve timesheets", yes(was.approveTimes), yes(next.approveTimes)],
    ["leave approver", was.leaveBy, next.leaveBy],
    ["timesheet approver", was.timesBy, next.timesBy],
  ]);
  const payChanged = e.type !== basis || e.hpw !== hpw;
  if (e.type !== basis) {
    // casuals are paid by the hour and get no leave loading (as on step 1 of the pay run)
    e.loadOn = basis !== "cas";
    if (basis === "cas") e.basis = "hourly";
    e.type = basis;
  }
  e.hpw = hpw;
  e.cls = cls;
  e.started = started;
  patch(e, { employment: next });
  if (payee === "contractor" && e.inc !== false) {
    setEmployeeActive(state, e.id, false);
    lines.push("Left out of pay runs");
  }
  log(e, ctx, "employment", "Employment information", lines);
  const reopened = payChanged && reopenFor(state, e.id);
  return done(`${e.name}'s employment information is saved.${payee === "contractor" ? " Contractors are left out of pay runs." : ""}${reopened ? DRAFT : ""}`);
}

function endEmployment(state: AppState, e: Employee, d: Data, ctx: TabContext): TabResult {
  const date = str(d.on, 10);
  const reason = str(d.reason, 40);
  const err: Errors = {};
  if (!isDay(date)) err.on = [date ? DAY_HINT : "Enter their last day."];
  else if (e.started && date < e.started) err.on = ["This is before they started."];
  if (!(END_REASONS as readonly string[]).includes(reason)) err.reason = ["Select a reason."];
  if (Object.keys(err).length) return { ok: false, fieldErrors: err };
  setEmployeeActive(state, e.id, false, date);
  e.leftOn = date;
  patch(e, { ended: { on: date, reason } });
  log(e, ctx, "employment", "Employment ended", [`Last day – ${dayMonthYear(date)}`, `Reason – ${reason}`]);
  return done(`${e.name}'s employment is ended. They are under Past, and left out of new pay runs.`);
}

function rejoin(state: AppState, e: Employee, ctx: TabContext): TabResult {
  if (employmentOf(e).payee === "contractor") return { ok: false, error: "Contractors can't be paid in pay runs. Change them to an employee first." };
  setEmployeeActive(state, e.id, true);
  log(e, ctx, "employment", "Included in pay runs again");
  return done(`${e.name} is included in new pay runs again.`);
}

function setMemberships(e: Employee, list: SuperMembership[]): void {
  patch(e, { supers: list });
  e.fund = list[0]?.name ?? "";
  e.member = list[0]?.member ?? "";
  // the fund numbers from their self-onboarding belonged to the fund before
  if (e.onboarded && list[0]?.usi !== e.onboarded.fundUsi) {
    delete e.onboarded.fundAbn;
    delete e.onboarded.fundUsi;
  }
}

function saveSuper(e: Employee, d: Data, ctx: TabContext): TabResult {
  const err: Errors = {};
  const listed = findFund(str(d.usi, 20));
  const name = listed?.name ?? str(d.name, 80);
  const member = str(d.member, 40);
  if (!name) err.fund = ["Select a fund, or type its name."];
  if (!member) err.member = ["Enter the member number."];
  else if (member.length > 20) err.member = ["A member number has 1 to 20 characters."];
  const list = [...membershipsOf(e)];
  const id = str(d.id, 40);
  const at = id ? list.findIndex((m) => m.id === id) : -1;
  if (id && at < 0) return { ok: false, error: "That membership is gone. Reload the page." };
  if (list.some((m, i) => i !== at && m.name.toLowerCase() === name.toLowerCase() && m.member === member)) err.member = ["They already have this membership."];
  if (Object.keys(err).length) return { ok: false, fieldErrors: err };
  const next: SuperMembership = { id: id || ctx.newId(), name, abn: listed?.abn ?? (at >= 0 && list[at].name === name ? list[at].abn : ""), usi: listed?.usi ?? (at >= 0 && list[at].name === name ? list[at].usi : ""), member };
  if (at >= 0) list[at] = next;
  else list.push(next);
  setMemberships(e, list);
  log(e, ctx, "employment", `Superannuation membership, ${name}`, [at >= 0 ? "Changed superannuation membership" : "Added superannuation membership", `'member number' – ${member}`]);
  return done(`${name} is saved.`);
}

function removeSuper(e: Employee, d: Data, ctx: TabContext): TabResult {
  const list = membershipsOf(e);
  const gone = list.find((m) => m.id === str(d.id, 40));
  if (!gone) return { ok: false, error: "That membership is gone. Reload the page." };
  setMemberships(e, list.filter((m) => m !== gone));
  log(e, ctx, "employment", `Superannuation membership, ${gone.name}`, ["Removed superannuation membership"]);
  return done(`${gone.name} is removed.`);
}

/* ----- Taxes ----- */

function saveTax(state: AppState, e: Employee, d: Data, ctx: TabContext): TabResult {
  const err: Errors = {};
  const exemption = str(d.exemption, 12);
  const typed = tfnDigits(str(d.tfn, 20));
  const was = taxRecordOf(e);
  const notQuoted = exemption === "notquoted";
  const resident = d.resident !== false;
  const variation = !notQuoted && on(d.variation);
  const scale = variation || notQuoted ? "" : str(d.scale, 20);
  if (exemption && !TFN_EXEMPTIONS.some(([k]) => k === exemption)) err.exemption = ["Choose from the list."];
  if (typed && tfnCheck(typed).s !== "ok") err.tfn = ["Enter a valid TFN or select an exemption."];
  else if (!typed && !exemption && tfnCheck(e.tfn).s !== "ok") err.tfn = ["Enter a valid TFN or select an exemption."];
  else if (typed && exemption) err.tfn = ["Give a TFN or an exemption, not both."];
  if (!variation && !notQuoted && !TAX_SCALES[resident ? "resident" : "foreign"].some(([k]) => k === scale)) err.scale = ["Select a tax scale."];
  const details = scale === "actors" ? ACTOR_CONDITIONS : scale === "seniors" ? MARITAL : null;
  const scaleDetail = details ? str(d.scaleDetail, 12) : "";
  if (details && !details.some(([k]) => k === scaleDetail)) err.scaleDetail = [scale === "actors" ? "Select their working conditions." : "Select their marital status."];
  const amount = (key: string, turnedOn: boolean, msg: string, max = Infinity): number => {
    if (!turnedOn) return 0;
    const v = num(d[key]);
    if (v === null || Number.isNaN(v) || v <= 0 || v > max) {
      err[key] = [msg];
      return 0;
    }
    return r2(v);
  };
  const free = !variation && !notQuoted;
  const variationPct = amount("variationPct", variation, "Enter the approved percentage, up to 100.", 100);
  // what a choice rules out is put back to "no", as the page greys it out
  const tft = free && resident && scale !== "horticulture" && on(d.tft);
  const help = free && on(d.help);
  const offset = amount("offset", tft && on(d.offsetOn), "Enter the offset for the year, in dollars.");
  const extra = amount("extra", free && on(d.extraOn), "Enter the extra tax for each pay, in dollars.");
  const loadOn = e.type !== "cas" && on(d.loadOn);
  const medicare: MedicareExemption = free && resident && (d.medicare === "full" || d.medicare === "half") ? d.medicare : "none";
  if (Object.keys(err).length) return refused(err);

  const tfn = exemption ? "" : typed || e.tfn;
  const next: TaxRecord = { exemption, variation, variationPct, scale, scaleDetail, offset, extra, loadingSuper: loadOn && on(d.loadingSuper) };
  const scaleName = (k: string) => labelIn([...TAX_SCALES.resident, ...TAX_SCALES.foreign], k);
  const RES = (b: boolean) => (b ? "Australian resident" : "Foreign resident");
  const $ = (n: number) => (n ? money(n) : "");
  const lines = [
    ...(tfn !== e.tfn ? [!e.tfn ? "Added 'tax file number'" : !tfn ? "Removed 'tax file number'" : "Changed 'tax file number'"] : []),
    ...changeLines([
      ["TFN exemption", labelIn(TFN_EXEMPTIONS, was.exemption), labelIn(TFN_EXEMPTIONS, exemption)],
      ["residency status", RES(e.resident), RES(resident)],
      ["has approved withholding variation", yes(was.variation), yes(variation)],
      ["withholding variation", was.variationPct ? `${was.variationPct}%` : "", variationPct ? `${variationPct}%` : ""],
      ["tax scale type", scaleName(was.scale), scaleName(scale)],
      ["study or training loans", yes(e.help), yes(help)],
      ["claim the tax-free threshold", yes(e.tft), yes(tft)],
      ["Medicare levy exemption", e.medicare || "none", medicare],
      ["other tax offset", $(was.offset), $(offset)],
      ["extra tax each pay", $(was.extra), $(extra)],
      ["eligible for leave loading", yes(e.loadOn), yes(loadOn)],
      ["superannuation on leave loading", yes(was.loadingSuper), yes(next.loadingSuper)],
    ]),
  ];
  const payChanged = tfn !== e.tfn || resident !== e.resident || tft !== e.tft || medicare !== (e.medicare || "none") || loadOn !== e.loadOn;
  Object.assign(e, { tfn, resident, tft, help, medicare, loadOn });
  patch(e, { tax: next });
  log(e, ctx, "taxes", "Tax details", lines);
  return done(`${e.name}'s tax details are saved.${payChanged && reopenFor(state, e.id) ? DRAFT : ""}`);
}

/* ----- Leave ----- */

const bookOf = (e: Employee) => ({ types: e.rec?.leave?.types ?? [], requests: e.rec?.leave?.requests ?? [] });

function saveLeaveType(e: Employee, d: Data, ctx: TabContext): TabResult {
  const err: Errors = {};
  const info = leaveInfo(str(d.key, 4));
  const method = ACCRUAL_METHODS.find(([k]) => k === d.method)?.[0] as AccrualMethod | undefined;
  if (!info || (e.type === "cas" && info.noCasual)) err.key = ["Select a leave type."];
  if (!method) err.method = ["Select how it is calculated."];
  const read = (key: string, msg: string, needed: boolean): number => {
    const v = num(d[key]);
    if (v === null && !needed) return 0;
    if (v === null || Number.isNaN(v)) err[key] = [msg];
    return v ?? 0;
  };
  const hours = method && method !== "none" ? read("hours", "Enter the hours.", true) : 0;
  const fullWeek = method === "ordinary" ? read("fullWeek", "Enter a full-time week's hours.", true) : 0;
  if (method === "ordinary" && !err.fullWeek && !(fullWeek > 0)) err.fullWeek = ["Enter a full-time week's hours."];
  // a balance can be below zero
  const below = /^\s*[-−]/.test(String(d.opening ?? ""));
  const size = num(String(d.opening ?? "").replace(/^\s*[-−]/, ""));
  if (size !== null && Number.isNaN(size)) err.opening = ["Enter the opening balance in hours."];
  if (Object.keys(err).length || !info || !method) return { ok: false, fieldErrors: err };
  const book = bookOf(e);
  const at = book.types.findIndex((t) => t.key === info.key);
  const editing = on(d.edit);
  if (at >= 0 && !editing) return { ok: false, fieldErrors: { key: ["They already have this leave type."] } };
  const opening = (below ? -1 : 1) * (size ?? 0);
  const old = at >= 0 ? book.types[at] : null;
  const t: LeaveTypeOn = { key: info.key, method, hours, fullWeek, opening, payOut: on(d.payOut), on: old && old.opening === opening ? old.on : ctx.today };
  const types = [...book.types];
  if (at >= 0) types[at] = t;
  else types.push(t);
  types.sort((a, b) => LEAVE_TYPES.findIndex((x) => x.key === a.key) - LEAVE_TYPES.findIndex((x) => x.key === b.key));
  patch(e, { leave: { ...book, types } });
  const how = (x: LeaveTypeOn | null) => (x ? labelIn(ACCRUAL_METHODS, x.method) : "");
  log(e, ctx, "leave", `Leave type, ${info.label}`, changeLines([
    ["leave calculation method", how(old), how(t)],
    ["hours", old?.hours ? String(old.hours) : "", t.hours ? String(t.hours) : ""],
    ["opening balance", old ? String(old.opening) : "", String(t.opening)],
    ["on termination unused balance is", old ? (old.payOut ? "Paid out" : "Not paid out") : "", t.payOut ? "Paid out" : "Not paid out"],
  ]));
  return done(`${info.label} is ${old ? "saved" : "assigned"}.`);
}

function removeLeaveType(e: Employee, d: Data, ctx: TabContext): TabResult {
  const book = bookOf(e);
  const t = book.types.find((x) => x.key === d.key);
  if (!t) return { ok: false, error: "That leave type is gone. Reload the page." };
  const label = leaveInfo(t.key)?.label ?? t.key;
  if (book.requests.some((r) => r.key === t.key && r.status === "approved")) return { ok: false, error: `${label} has approved requests. Reject them first.` };
  patch(e, { leave: { ...book, types: book.types.filter((x) => x !== t) } });
  log(e, ctx, "leave", `Leave type, ${label}`, ["Removed leave type"]);
  return done(`${label} is removed.`);
}

function saveLeaveRequest(state: AppState, e: Employee, d: Data, ctx: TabContext): TabResult {
  const err: Errors = {};
  const book = bookOf(e);
  const kind = d.kind === "cash" ? "cash" : "leave";
  const id = str(d.id, 40);
  const old = id ? book.requests.find((r) => r.id === id) : undefined;
  if (id && !old) return { ok: false, error: "That request is gone. Reload the page." };
  const info = requestableTypes(book.types, e.type === "cas").find((t) => t.key === d.key && (kind === "leave" || (t.cash && book.types.some((x) => x.key === t.key))));
  if (!info) err.key = ["Choose a leave type."];
  const start = str(d.start, 10);
  const end = kind === "cash" ? start : str(d.end, 10);
  if (!isDay(start)) err.start = [start ? DAY_HINT : "Choose a date."];
  if (kind === "leave" && !isDay(end)) err.end = [end ? DAY_HINT : "Choose a date."];
  else if (!err.start && end < start) err.end = ["This is before the start date."];
  const given = Array.isArray(d.hours) ? d.hours.slice(0, 60).map((h) => num(h)) : [];
  const hours = given.map((h) => (h === null || Number.isNaN(h) ? 0 : h));
  if (given.some((h) => Number.isNaN(h))) err.hours = ["Enter the hours as a number."];
  if (!err.start && !err.end) {
    const periods = kind === "cash" ? 1 : leavePeriods(state.settings, start, end, 0).length;
    if (!periods) err.end = ["A request covers up to a year."];
    else if (hours.length !== periods) err.hours = ["The dates changed. Check the hours."];
  }
  const total = Math.round(hours.reduce((s, h) => s + h, 0) * 10000) / 10000;
  if (!err.hours && !(total > 0)) err.hours = [kind === "cash" ? "Enter the hours to cash out." : "Enter the hours of leave."];
  if (Object.keys(err).length || !info) return { ok: false, fieldErrors: err };
  const r: LeaveRequest = { id: old?.id ?? ctx.newId(), kind, key: info.key, desc: str(d.desc, 120), start, end, hours, total, status: "approved", on: old?.on ?? ctx.today, by: old?.by ?? ctx.who };
  patch(e, { leave: { ...book, requests: old ? book.requests.map((x) => (x === old ? r : x)) : [r, ...book.requests] } });
  log(e, ctx, "leave", kind === "cash" ? `Cash out, ${info.label}` : `Leave request, ${info.label}`, [`${old ? "Changed" : "Approved"} – ${leaveDates(start, end)}, ${total} hours`]);
  return done(`${kind === "cash" ? "The cash out" : "The leave"} is ${old ? "saved" : "approved"}.`);
}

function rejectLeave(e: Employee, d: Data, ctx: TabContext): TabResult {
  const book = bookOf(e);
  const r = book.requests.find((x) => x.id === d.id);
  if (!r) return { ok: false, error: "That request is gone. Reload the page." };
  patch(e, { leave: { ...book, requests: book.requests.map((x) => (x === r ? { ...r, status: "rejected" as const } : x)) } });
  log(e, ctx, "leave", `Leave request, ${leaveInfo(r.key)?.label ?? ""}`, [`Rejected – ${leaveDates(r.start, r.end)}, ${r.total} hours`]);
  return done("The request is rejected.");
}

/* ----- Bank accounts ----- */

function saveBanks(e: Employee, d: Data, ctx: TabContext): TabResult {
  const list = rows(d.accounts, BANKS_MAX);
  const extras = e.rec?.banks ?? [];
  if (!list.length) {
    if (!e.bank && !extras.length) return { ok: false, error: "There is no account to save." };
    delete e.bank;
    patch(e, { banks: undefined, bankText: undefined });
    log(e, ctx, "bank", "Bank accounts", ["Removed bank accounts"]);
    return done(`${e.name}'s bank accounts are removed.`);
  }
  const err: Errors = {};
  const out = list.map((a, i) => {
    const id = str(a.id, 40);
    // a blank number keeps the one on file: the page only ever has its last three digits
    const kept = id === "main" ? e.bank?.account : extras.find((x) => x.id === id)?.account;
    const typed = str(a.account, 20);
    const checked = checkBank({ name: a.name, bsb: a.bsb, account: typed || kept || "" }, { name: `name_${i}`, bsb: `bsb_${i}`, account: `account_${i}` });
    if (!checked.ok) Object.assign(err, checked.fieldErrors);
    let amount = 0;
    if (i > 0) {
      const v = num(a.amount);
      if (v === null || Number.isNaN(v) || v <= 0) err[`amount_${i}`] = ["Enter how much of each pay goes here."];
      else amount = r2(v);
    }
    return { id: i === 0 ? "main" : id && id !== "main" ? id : ctx.newId(), text: str(a.text, 18), amount, bank: checked.ok ? checked.bank : null };
  });
  if (Object.keys(err).length) return refused(err);
  const shown = (b: { bsb: string; account: string } | undefined) => (b ? `${showBsb(b.bsb)} ${maskAccount(b.account)}` : "");
  const next = out.slice(1).map((a): ExtraBank => ({ id: a.id, text: a.text, amount: a.amount, ...a.bank! }));
  const lines = changeLines([
    ["primary account", shown(e.bank), shown(out[0].bank!)],
    ["statement text", e.rec?.bankText ?? "", out[0].text],
    ...[1, 2, 3].map((i) => [`account ${i + 1}`, extras[i - 1] ? `${shown(extras[i - 1])}, ${money(extras[i - 1].amount)}` : "", next[i - 1] ? `${shown(next[i - 1])}, ${money(next[i - 1].amount)}` : ""] as const),
  ]);
  e.bank = out[0].bank!;
  patch(e, { bankText: out[0].text || undefined, banks: next.length ? next : undefined });
  log(e, ctx, "bank", "Bank accounts", lines);
  return done(`${e.name}'s bank accounts are saved.`);
}

/* ----- Pay template ----- */

function saveTemplate(state: AppState, e: Employee, d: Data, ctx: TabContext): TabResult {
  const err: Errors = {};
  // the Update dialog's own checks, so a rate is refused here for the same reasons as there
  const checked = checkNewEmployee({ name: "Employee", type: e.type, basis: d.basis, salary: d.salary, hourly: d.hourly, hpw: d.hpw });
  if (!checked.ok) for (const k of ["salary", "hourly", "hpw"]) if (checked.fieldErrors[k]) err[k] = checked.fieldErrors[k];
  const lines = rows(d.lines, 40).map((x, i): TemplateLine => {
    const kind = (["earn", "ded", "super", "reimb"] as const).find((k) => k === x.kind) ?? "earn";
    const type = str(x.type, 80);
    const calc = TEMPLATE_CALCS[kind].find(([c]) => c === x.calc)?.[0] ?? TEMPLATE_CALCS[kind][0][0];
    const read = (key: "value" | "units"): number => {
      const v = num(x[key]);
      const pct = key === "value" && ["pre", "post", "pct"].includes(calc);
      if (v === null || Number.isNaN(v) || v <= 0 || (pct && v > 100)) err[`${key}_${i}`] = [pct ? "Enter a percentage, up to 100." : key === "units" ? "Enter the hours." : "Enter an amount."];
      return v !== null && !Number.isNaN(v) ? r2(v) : 0;
    };
    if (!TEMPLATE_TYPES[kind].includes(type)) err[`type_${i}`] = ["Choose from the list."];
    return { id: str(x.id, 40) || ctx.newId(), kind, type, calc, value: calc === "award" ? 0 : read("value"), units: kind === "earn" ? read("units") : 0, desc: str(x.desc, 80) };
  });
  if (Object.keys(err).length || !checked.ok) return refused(err);
  const { basis, salary, hourly, hpw } = checked.input;
  const was = e.rec?.template ?? [];
  const rate = (b: PayBasis, s: number, h: number) => (b === "salary" ? `${money(s)} a year` : h ? `${money(h)} an hour` : "");
  const words = (list: TemplateLine[]) => list.map((l) => `${l.type} ${l.calc === "award" ? `${l.units} hours` : ["pre", "post", "pct"].includes(l.calc) ? `${l.value}%` : money(l.value)}`).join(", ");
  const group = (k: TemplateKind) => [words(was.filter((l) => l.kind === k)), words(lines.filter((l) => l.kind === k))] as const;
  const changed = changeLines([
    ["ordinary hours", rate(e.basis, e.salary, e.hourly), rate(basis, salary, hourly)],
    ["hours per week", String(e.hpw || ""), String(hpw || "")],
    ["earnings lines", ...group("earn")],
    ["deduction lines", ...group("ded")],
    ["superannuation lines", ...group("super")],
    ["reimbursement lines", ...group("reimb")],
  ]);
  const payChanged = e.basis !== basis || e.hpw !== hpw || (basis === "salary" ? e.salary !== salary : e.hourly !== hourly);
  e.basis = basis;
  e.hpw = hpw;
  if (basis === "salary") e.salary = salary;
  else e.hourly = hourly;
  patch(e, { template: lines.length ? lines : undefined });
  log(e, ctx, "template", "Pay template", changed);
  return done(`${e.name}'s pay template is saved.${payChanged && reopenFor(state, e.id) ? DRAFT : ""}`);
}

/* ----- Opening balances ----- */

function saveOpening(e: Employee, d: Data, ctx: TabContext): TabResult {
  const err: Errors = {};
  const date = str(d.date, 10);
  if (!isDay(date)) err.date = [date ? DAY_HINT : "Enter the start date."];
  const read = (v: unknown, key: string): number => {
    const n = num(v);
    if (n !== null && Number.isNaN(n)) err[key] = ["Enter an amount."];
    return n !== null && !Number.isNaN(n) ? r2(n) : 0;
  };
  const tax = read(d.tax, "tax");
  const lines = rows(d.lines, 60).map((x, i) => {
    const kind = OPENING_KINDS.find(([k]) => k === x.kind)?.[0] ?? "earn";
    const type = str(x.type, 80);
    if (!type) err[`type_${i}`] = ["Choose from the list."];
    const amount = read(x.amount, `amount_${i}`);
    if (!(amount > 0) && !err[`amount_${i}`]) err[`amount_${i}`] = ["Enter an amount."];
    return { kind, type, amount };
  });
  if (Object.keys(err).length) return refused(err);
  const was = e.rec?.opening;
  const words = (o: OpeningBalances | undefined, k: OpeningKind) => (o?.lines ?? []).filter((l) => l.kind === k).map((l) => `${l.type} ${money(l.amount)}`).join(", ");
  const next: OpeningBalances = { date, tax, lines };
  patch(e, { opening: next });
  log(e, ctx, "opening", "Opening balances", changeLines([
    ["opening balance date", was ? dayMonthYear(was.date) : "", dayMonthYear(date)],
    ...OPENING_KINDS.map(([k, label]) => [label.toLowerCase(), words(was, k), words(next, k)] as const),
    ["total tax", was?.tax ? money(was.tax) : "", tax ? money(tax) : ""],
  ]));
  return done(`${e.name}'s opening balances are saved.`);
}

/* ----- Notes ----- */

function addNote(e: Employee, d: Data, ctx: TabContext): TabResult {
  const text = String(d.text ?? "").trim();
  if (!text) return { ok: false, fieldErrors: { text: ["Type the note first."] } };
  if (text.length > NOTE_MAX) return { ok: false, fieldErrors: { text: [`A note has up to ${NOTE_MAX} characters.`] } };
  patch(e, { notes: [{ id: ctx.newId(), at: ctx.now, by: ctx.who, text }, ...(e.rec?.notes ?? [])].slice(0, 500) });
  return done("The note is added.");
}

export const TAB_OPS = ["employment", "end", "rejoin", "super", "super-remove", "tax", "leave-type", "leave-type-remove", "leave-request", "leave-reject", "banks", "template", "opening", "note"] as const;
export type TabOp = (typeof TAB_OPS)[number];

/** Make one tab's change on the business's document. `data` is what the page sent: nothing in it is trusted. */
export function applyTab(state: AppState, id: string, op: string, data: unknown, ctx: TabContext): TabResult {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return { ok: false, error: "Employee not found. Reload the page." };
  const d: Data = data && typeof data === "object" ? (data as Data) : {};
  switch (op as TabOp) {
    case "employment": return saveEmployment(state, e, d, ctx);
    case "end": return endEmployment(state, e, d, ctx);
    case "rejoin": return rejoin(state, e, ctx);
    case "super": return saveSuper(e, d, ctx);
    case "super-remove": return removeSuper(e, d, ctx);
    case "tax": return saveTax(state, e, d, ctx);
    case "leave-type": return saveLeaveType(e, d, ctx);
    case "leave-type-remove": return removeLeaveType(e, d, ctx);
    case "leave-request": return saveLeaveRequest(state, e, d, ctx);
    case "leave-reject": return rejectLeave(e, d, ctx);
    case "banks": return saveBanks(e, d, ctx);
    case "template": return saveTemplate(state, e, d, ctx);
    case "opening": return saveOpening(e, d, ctx);
    case "note": return addNote(e, d, ctx);
    default: return { ok: false, error: "That can't be done here. Reload the page." };
  }
}

/** "Opening balances decision tool": whether they need opening balances, and the start date if so. */
export function openingAdvice(fyStart: string, lastPaid: string, isNew: boolean, first: string): { needed: boolean; title: string; text: string } {
  const end = `${+fyStart.slice(0, 4) + 1}-06-30`;
  if (!isNew && lastPaid >= fyStart && lastPaid <= end)
    return { needed: true, title: `Opening balances are required for ${first}`, text: `Use ${dayMonthYear(lastPaid)} as the start date, and enter what they were paid from ${dayMonthYear(fyStart)} up to then.` };
  return { needed: false, title: `Opening balances are not required for ${first}`, text: `${first} hasn't been paid in that tax year by other software, so opening balances don't apply.` };
}

/** Gross pay this financial year: their payslips since `from`, and opening earnings from before Payroll. */
export function ytdGross(slips: readonly Payslip[], opening: OpeningBalances | null | undefined, from: string, today: string): number {
  const before = opening && opening.date >= from && opening.date <= today ? opening.lines.filter((l) => l.kind === "earn" || l.kind === "leave").reduce((s, l) => s + l.amount, 0) : 0;
  return r2(before + slips.filter((s) => s.pay >= from && s.pay <= today).reduce((s, x) => s + x.gross, 0));
}
