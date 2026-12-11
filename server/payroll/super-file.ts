/**
 * A pay run's super as the file a clearing house takes (2026-12-11, from Xero's super payments): the SuperStream
 * Alternative File Format, "SAFF" 1.0. Pure. Payroll still pays nothing: the file is uploaded to the business's own
 * clearing house, which pays the funds.
 *
 * Its 133 columns, in order, are SuperChoice's copy of the ATO's own v1.0 workbook; the rules about what may be left
 * out are SuperChoice's and Wrkr's (the ATO's site refuses automated reading). Column names repeat, so a row is
 * filled by place. The TFN column is left empty: Payroll never hands out a whole TFN.
 */
import { membershipsOf } from "./employee-tabs";
import { r2 } from "./format";
import { payInputsOf } from "./pay-inputs";
import { withSlips } from "./pay-runs";
import { nameParts } from "./roster";
import { stpPayerOf } from "./stp-file";
import { SUPER_FUNDS } from "./super-funds";
import { superOn } from "./super-page";
import type { AppState, BankDetails, Employee, Payslip } from "./types";

const GROUPS: readonly (readonly [at: number, name: string])[] = [
  [1, "LINE ID"], [2, "HEADER"], [6, "SENDER"], [13, "PAYER"], [18, "PAYEE/RECEIVER"], [30, "EMPLOYER"], [34, "SUPER FUND MEMBER COMMON"], [58, "SUPER FUND MEMBER CONTRIBUTIONS"], [68, "SUPER FUND MEMBER REGISTRATION"], [84, "DEFINED BENEFITS CONTRIBUTIONS"], [100, "DEFINED BENEFITS REGISTRATION"],
];
const salary = (n: number): string[] => [`Defined Benefit Annual Salary ${n}`, `Defined Benefit Annual Salary ${n} Start Date`, `Defined Benefit Annual Salary ${n} End Date`];
export const SAFF_COLUMNS: readonly string[] = [
  "ID", "SourceEntityID", "SourceEntityIDType", "SourceElectronicServiceAddress", "ElectronicErrorMessaging",
  "ABN", "Organisational Name Text", "Family Name", "Given Name", "Other Given Name", "E-mail Address Text", "Telephone Minimal Number",
  "ABN", "Organisational Name Text", "BSB Number", "Account Number", "Account Name Text",
  "ABN", "USI", "Organisational Name Text", "TargetElectronicServiceAddress", "Payment Method Code", "Transaction Date", "Payment/Customer Reference Number", "Bpay Biller Code", "Payment Amount", "BSB Number", "Account Number", "Account Name Text",
  "ABN", "Location ID", "Organisational Name Text", "Superannuation Fund Generated Employer Identifier",
  "TFN", "Person Name Title Text", "Person Name Suffix text", "Family Name", "Given Name", "Other Given Name", "Sex Code", "Birth Date", "Address Usage Code", "Address Details Line 1 Text", "Address Details Line 2 Text", "Address Details Line 3 Text", "Address Details Line 4 Text", "Locality Name Text", "Postcode Text", "State or Territory Code", "Country Code", "E-mail Address Text", "Telephone Minimal Number Landline", "Telephone Minimal Number Mobile", "Member Client Identifier", "Payroll Number Identifier", "Employment End Date", "Employment End Reason Text",
  "Pay Period Start Date", "Pay Period End Date", "Superannuation Guarantee Amount", "Award or Productivity Amount", "Personal Contributions Amount", "Salary Sacrificed Amount", "Voluntary Amount", "Spouse Contributions Amount", "Child Contributions Amount", "Other Third Party Contributions Amount",
  "Employment Start Date", "At Work Indicator", "Annual Salary for Benefits Amount", "Annual Salary for Contributions Amount", "Annual Salary for Contributions Effective Start Date", "Annual Salary for Contributions Effective End Date", "Annual Salary for Insurance Amount", "Weekly Hours Worked Number", "Occupation Description", "Insurance Opt Out Indicator", "Fund Registration Date", "Benefit Category Text", "Employment Status Code", "Super Contribution Commence Date", "Super Contribution Cease Date", "Member Registration Amendment Reason Text",
  "Defined Benefit Member Pre Tax Contribution", "Defined Benefit Member Post Tax Contribution", "Defined Benefit Employer Contribution", "Defined Benefit Notional Member Pre Tax Contribution", "Defined Benefit Notional Member Post Tax Contribution", "Defined Benefit Notional Employer Contribution", "Ordinary Time Earnings", "Actual Periodic Salary or Wages Earned", "Superannuable Allowances Paid", "Notional Superannuable Allowances", "Service Fraction", "Service Fraction Effective Date", "Full Time Hours", "Contracted Hours", "Actual Hours Paid", "Employee Location Identifier",
  "Service Fraction", "Service Fraction Start Date", "Service Fraction End Date", "Defined Benefit Employer Rate", "Defined Benefit Employer Rate Start Date", "Defined Benefit Employer Rate End Date", "Defined Benefit Member Rate", "Defined Benefit Member Rate Start Date", "Defined Benefit Member Rate End Date",
  ...[1, 2, 3, 4, 5].flatMap(salary),
  "Leave Without Pay Code", "Leave Without Pay Code Start Date", "Leave Without Pay Code End Date", "Annual Salary for Insurance Effective Date", "Annual Salary for Benefits Effective Date", "Employee Status Effective Date", "Employee Benefit Category Effective Date", "Employee Location Identifier", "Employee Location Identifier Start Date", "Employee Location Identifier End Date",
];

/** A value in the file: no commas, quotes or line breaks, and nothing a spreadsheet would run. */
const plain = (v: string, max = 200): string => v.replace(/[",\r\n\t]/g, " ").replace(/ +/g, " ").trim().replace(/^[=+@-]+/, "").slice(0, max).trim();
const digits = (v: string): string => v.replace(/\D/g, "");
const amount = (n: number): string => (n > 0 ? r2(n).toFixed(2) : "");
const SEX: Record<string, string> = { m: "1", f: "2" };

interface Fund {
  abn: string;
  usi: string;
  employer: string;
  smsf?: { esa: string; bank: BankDetails };
}
/** The fund a payslip's super goes to, with its numbers: the business's own funds, the employee's membership, then the ones Payroll knows. */
function fundOf(state: AppState, e: Employee, name: string): Fund {
  const same = (x: { name: string }) => x.name.toLowerCase() === name.toLowerCase();
  const own = state.settings.funds?.find(same);
  const mine = membershipsOf(e).find(same);
  const known = SUPER_FUNDS.find(same);
  const smsf = own?.smsf ?? (mine && !mine.usi && e.fund === mine.name ? e.onboarded?.smsf : undefined);
  return { abn: own?.abn || mine?.abn || known?.abn || "", usi: smsf ? "" : own?.usi || mine?.usi || known?.usi || "", employer: own?.employer ?? "", ...(smsf ? { smsf } : {}) };
}

/** What each kind of contribution on a payslip comes to. They add up to `superOn`. */
export function contributionsOf(s: Pick<Payslip, "sup" | "adds">): { sg: number; personal: number; sacrificed: number; extra: number } {
  const sum = (kind: string) => r2((s.adds ?? []).reduce((n, a) => n + (a.fund && a.kind === kind ? a.amt : 0), 0));
  return { sg: s.sup, personal: sum("post"), sacrificed: sum("pre"), extra: sum("super") };
}

export interface SuperFile {
  name: string;
  text: string;
  people: number;
  /** Who isn't in it, and what their file needs. */
  out: { id: string; name: string; needs: string[] }[];
}

/** What someone's file still needs before their super can go in. */
function needsOf(state: AppState, e: Employee, fund: string, member: string): string[] {
  const f = fundOf(state, e, fund);
  const p = e.personal;
  const { first, last } = nameParts(e);
  return [
    !fund && "a super fund",
    fund && !f.smsf && !f.usi && "their fund's USI",
    fund && !f.abn && "their fund's ABN",
    fund && !member && !f.smsf && "a member number",
    (!first || !last) && "a first and last name",
    !p?.dob && "a date of birth",
    !(p?.addr1 && p.suburb && p.state && p.postcode) && "an address",
  ].filter((x): x is string => !!x);
}

export interface SuperSetup {
  /** What the business itself has still to give. */
  abn: boolean;
  contact: boolean;
  account: boolean;
  /** People in pay runs whose super can't go in the file yet. */
  people: { id: string; name: string; needs: string[] }[];
}
/** What is left to set up before a super file can be made for everyone (the card at the top of the Superannuation page). */
export function superSetupOf(state: AppState, org: { abn: string | null }): SuperSetup {
  const payer = stpPayerOf(state);
  return {
    abn: digits(org.abn ?? "").length !== 11,
    contact: !(payer.contact && payer.phone && payer.email),
    account: !state.settings.payFrom,
    people: state.emps
      // a contractor gets super only with a line for it on their pay template
      .filter((e) => e.inc !== false && !(payInputsOf(e).contractor && !payInputsOf(e).lines.some((l) => l.kind === "super")))
      .map((e) => ({ id: e.id, name: e.name || "Unnamed employee", needs: needsOf(state, e, e.fund ?? "", e.member ?? "") }))
      .filter((x) => x.needs.length),
  };
}

/** One confirmed pay run's file, or what the business needs before there can be one. */
export function superFileOf(state: AppState, run: string, org: { name: string; abn: string | null }): { ok: true; file: SuperFile } | { ok: false; error: string } {
  const abn = digits(org.abn ?? "");
  const payer = stpPayerOf(state);
  const from = state.settings.payFrom;
  const short = [
    abn.length !== 11 && "the business's ABN (in Accountant Genie)",
    !(payer.contact && payer.phone && payer.email) && "a contact's name, phone and email (Single Touch Payroll, Setup)",
    !from && "the account it pays from (Payroll settings, Organisation)",
  ].filter(Boolean);
  if (short.length || !from) return { ok: false, error: `The file also needs ${short.join(", and ")}.` };
  const contact = payer.contact.trim().split(/\s+/);

  const out: SuperFile["out"] = [];
  const rows: string[][] = [];
  let pay = "";
  for (const e of [...withSlips(state).emps].sort((a, b) => a.name.localeCompare(b.name))) {
    const s = e.rec?.slips?.find((x) => x.run === run);
    if (!s || !(superOn(s) > 0)) continue;
    pay = s.pay;
    const fund = s.fund || e.fund;
    const member = (s.fund ? s.member : e.member) || "";
    const f = fundOf(state, e, fund);
    const p = e.personal;
    const { first, last } = nameParts(e);
    const needs = needsOf(state, e, fund, member);
    if (needs.length || !p) {
      out.push({ id: e.id, name: e.name || "Unnamed employee", needs });
      continue;
    }
    const c = contributionsOf(s);
    const row = new Array<string>(SAFF_COLUMNS.length).fill("");
    /** Fills the columns from `at` (counted from 1, as the format does). */
    const put = (at: number, ...vals: string[]) => vals.forEach((v, i) => (row[at - 1 + i] = plain(v)));
    put(1, String(rows.length + 1));
    put(6, abn, org.name, contact.length > 1 ? contact.slice(1).join(" ") : contact[0], contact.length > 1 ? contact[0] : "NOT APPLICABLE", "", payer.email, digits(payer.phone));
    put(13, abn, org.name, from.bsb, from.account, from.name);
    put(18, digits(f.abn), f.usi, fund, f.smsf?.esa ?? "");
    if (f.smsf) put(27, f.smsf.bank.bsb, f.smsf.bank.account, f.smsf.bank.name);
    put(30, abn, "", org.name, f.employer.slice(0, 12));
    put(37, last, first, p.middle, SEX[p.gender] ?? "0", p.dob, "RES", p.addr1.slice(0, 50), p.addr2.slice(0, 50), "", "", p.suburb, p.postcode, p.state, "au", e.email ?? "", digits(p.phone), digits(p.mobile), member.slice(0, 16), e.id);
    put(58, s.start, s.end, amount(c.sg), "", amount(c.personal), amount(c.sacrificed), amount(c.extra));
    if (e.rec?.ended && e.rec.ended.on <= s.pay) put(56, e.rec.ended.on);
    rows.push(row);
  }
  if (!rows.length) return { ok: false, error: out.length ? `Nobody is ready to go in the file. ${out.map((x) => `${x.name} needs ${x.needs.join(", ")}`).join("; ")}.` : "There is no super in that pay run." };
  const groups = new Array<string>(SAFF_COLUMNS.length).fill("");
  for (const [at, name] of GROUPS) groups[at - 1] = name;
  const id = run.replace(/[^0-9A-Za-z_.-]/g, "").slice(0, 20);
  const text = [["VERSION", "1.0", "NEGATIVES SUPPORTED", "false", "FILE ID", id], groups, [...SAFF_COLUMNS], ...rows].map((r) => r.join(",")).join("\r\n") + "\r\n";
  return { ok: true, file: { name: `super-${pay}.csv`, text, people: rows.length, out } };
}
