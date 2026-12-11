/**
 * The report a pay run makes to the ATO under Single Touch Payroll Phase 2 (2026-12-11, from Xero's filing): who
 * is in it, everyone's year so far, and what has to be fixed before it can go. Pure.
 *
 * Payroll isn't connected to the ATO, so nothing here sends it: the report is checked, declared ready and
 * downloaded, then lodged some other way and marked as reported. It never holds a whole TFN.
 */
import { r2 } from "./format";
import { exemptionOf, incomeSetOf } from "./stp-details";
import { isEarning, openingPart, partsOf, STP_PARTS } from "./stp-codes";
import { offW1 } from "./payg";
import { payInputsOf, tfnExcuse } from "./pay-inputs";
import { payRunsOf, withSlips, type RunRow } from "./pay-runs";
import { nameParts } from "./roster";
import { rescOf, taxYearOf } from "./stp-year";
import { tfnCheck } from "./tfn";
import type { AppState, Employee, Payslip, StpPayer } from "./types";

export interface StpProblem {
  /** Whose, or "" for the business's own. */
  id: string;
  name: string;
  text: string;
  /** Where it is put right: a tab of their page, or "setup". */
  tab: string;
}
export interface StpPayee {
  id: string;
  name: string;
  first: string;
  last: string;
  dob: string;
  address: string;
  started: string;
  ended: string;
  cessation: string;
  basis: string;
  income: string;
  treatment: string;
  tfn: string;
  /** This pay. */
  gross: number;
  tax: number;
  /** The year so far. `parts` are `STP_PARTS` with something in them. */
  parts: { code: string; label: string; amt: number }[];
  ytdGross: number;
  ytdTax: number;
  /** What super was worked out on (qualifying earnings from 1 July 2026), the guarantee, and reportable super. */
  ytdOte: number;
  ytdSuper: number;
  ytdResc: number;
}
export interface StpReport {
  run: RunRow;
  payer: StpPayer;
  w1: number;
  w2: number;
  payees: StpPayee[];
  problems: StpProblem[];
}

export const NO_PAYER: StpPayer = { branch: "001", contact: "", phone: "", email: "", by: "employer", agent: "" };
export const stpPayerOf = (s: Pick<AppState, "stp">): StpPayer => ({ ...NO_PAYER, ...s.stp?.payer });

const BASIS = { ft: "F", pt: "P", cas: "C" } as const;
const CESSATION: Record<string, string> = { "Resigned or retired": "V", "Ill health": "I", Deceased: "D", Redundancy: "R", Dismissed: "F", "Contract ended": "C", Transferred: "T" };
/** How the report says why there is no TFN. */
const NO_TFN = { pensioner: "Exempt, pensioner (444444444)", under18: "Exempt, under 18 (333333333)", awaiting: "Applied for (111111111)" } as const;

/** The six-character tax treatment code: the kind of tax, its option, study loan, Medicare surcharge, exemption and reduction. */
export function taxTreatmentOf(e: Employee, pay: string): string {
  const { contractor, whm, tax } = payInputsOf(e);
  if (contractor) return "DZXXXX";
  if (whm) return "HRXXXX";
  if (tax.variation) return "DVXXXX";
  if (tfnCheck(e.tfn).s !== "ok" && !tfnExcuse(e, pay)) return `N${e.resident ? "A" : "F"}XXXX`;
  const tail = `${e.help ? "S" : "X"}X${e.medicare === "half" ? "H" : e.medicare === "full" ? "F" : "X"}X`;
  if (tax.scale === "horticulture") return `C${e.resident ? "T" : "F"}XXXX`;
  if (!e.resident) return `FF${e.help ? "S" : "X"}XXX`;
  if (tax.scale === "seniors") return `S${tax.scaleDetail === "couple" ? "M" : tax.scaleDetail === "illness" ? "I" : "S"}${tail}`;
  if (tax.scale === "actors") return `A${tax.scaleDetail === "promo" ? "P" : e.tft ? "T" : "N"}XXXX`;
  return `R${e.tft ? "T" : "N"}${tail}`;
}

const addressOf = (e: Employee): string => {
  const p = e.personal;
  return p ? [p.addr1, p.addr2, p.suburb, p.state, p.postcode].filter(Boolean).join(", ") : "";
};

function checksOf(e: Employee, slip: Payslip): Omit<StpProblem, "id" | "name">[] {
  const out: Omit<StpProblem, "id" | "name">[] = [];
  const add = (bad: unknown, text: string, tab: string) => bad && out.push({ text, tab });
  const { first, last } = nameParts(e);
  const p = e.personal;
  const job = e.rec?.employment;
  add(!first || !last, "Enter their first and last name", "details");
  add(!p?.dob, "Enter their date of birth", "details");
  add(!p?.addr1 || !p.suburb || !p.state || !p.postcode, "Complete their address", "details");
  add(!incomeSetOf(e), "Choose their income type", "employment");
  add(!e.started, "Enter their start date", "employment");
  add(job?.income === "WHM" && !job.country, "Enter the country they come from", "employment");
  const t = tfnCheck(e.tfn).s;
  if (job?.payee !== "contractor") {
    add(t === "bad", "Their TFN isn't valid", "taxes");
    add(t === "none" && !exemptionOf(e), "Enter their TFN, or an exemption", "taxes");
  }
  add(!e.fund && slip.sup > 0, "Choose their super fund", "employment");
  return out;
}

/** What the business still has to say before anything can be lodged. */
function payerChecks(p: StpPayer, abn: string | null): Omit<StpProblem, "id" | "name">[] {
  const out: Omit<StpProblem, "id" | "name">[] = [];
  if (!abn) out.push({ text: "Add the business's ABN in Accountant Genie", tab: "" });
  if (!p.contact || !p.phone || !p.email) out.push({ text: "Add a contact name, phone and email for the ATO", tab: "setup" });
  if (p.by === "agent" && !p.agent) out.push({ text: "Add the registered agent number", tab: "setup" });
  return out;
}

/** A contractor who isn't an employee is reported for their super alone. */
const superOnly = (e: Employee): boolean => e.rec?.employment?.payee === "contractor" && e.rec.employment.income === "NON";

function payeeOf(e: Employee, slip: Payslip, items: AppState["settings"]["items"]): StpPayee {
  const only = superOnly(e);
  const year = taxYearOf(slip.pay);
  const slips = (e.rec?.slips ?? []).filter((s) => s.pay <= slip.pay && taxYearOf(s.pay) === year);
  const open = e.rec?.opening && taxYearOf(e.rec.opening.date) === year ? e.rec.opening : null;
  const sums: Record<string, number> = {};
  const put = (k: string, n: number) => {
    if (k) sums[k] = r2((sums[k] ?? 0) + n);
  };
  for (const s of only ? [] : slips) for (const [k, n] of Object.entries(partsOf(s))) put(k, n);
  for (const l of (!only && open?.lines) || []) put(openingPart(l, items), l.amount);
  const own = (contrib = "") => /RESC|voluntary/i.test(contrib);
  const line = (f: (contrib?: string) => boolean) => (open?.lines ?? []).reduce((n, l) => n + (l.kind === "super" && f(l.contrib) ? l.amount : 0), 0);
  const total = (f: (s: Payslip) => number) => slips.reduce((n, s) => n + f(s), 0);
  const { first, last } = nameParts(e);
  const tfn = tfnCheck(e.tfn).s;
  const excuse = tfnExcuse(e, slip.pay);
  return {
    id: e.id,
    name: e.name || "Unnamed employee",
    first,
    last,
    dob: e.personal?.dob ?? "",
    address: addressOf(e),
    started: e.started ?? "",
    ended: e.rec?.ended?.on ?? "",
    cessation: CESSATION[e.rec?.ended?.reason ?? ""] ?? "",
    basis: e.rec?.employment?.payee === "contractor" ? (only ? "N" : "L") : BASIS[e.type],
    income: only ? "" : incomeSetOf(e),
    treatment: only ? "" : taxTreatmentOf(e, slip.pay),
    tfn: tfn === "ok" ? "On file" : excuse ? NO_TFN[excuse] : "Not given (000000000)",
    gross: slip.gross,
    tax: slip.tax,
    parts: STP_PARTS.filter(([k]) => sums[k]).map(([code, label]) => ({ code, label, amt: sums[code] })),
    ytdGross: r2(Object.entries(sums).reduce((n, [k, v]) => n + (isEarning(k) ? v : 0), 0)),
    ytdTax: only ? 0 : r2(total((s) => s.tax) + (open?.tax ?? 0)),
    ytdOte: r2(total((s) => s.ote ?? s.gross)),
    ytdSuper: r2(total((s) => s.sup) + line((c) => !own(c))),
    ytdResc: r2(total(rescOf) + line((c) => /RESC/.test(c ?? ""))),
  };
}

/** One confirmed pay run's report. Null when there is no such run. */
export function stpReportOf(state: AppState, runId: string, abn: string | null): StpReport | null {
  const run = payRunsOf(state).find((r) => r.status === "confirmed" && r.id === runId);
  if (!run) return null;
  const payer = stpPayerOf(state);
  const payees: StpPayee[] = [];
  const problems: StpProblem[] = payerChecks(payer, abn).map((p) => ({ id: "", name: "This business", ...p }));
  let w1 = 0;
  for (const e of [...withSlips(state).emps].sort((a, b) => a.name.localeCompare(b.name))) {
    const slip = e.rec?.slips?.find((s) => s.run === runId);
    if (!slip) continue;
    const p = payeeOf(e, slip, state.settings.items);
    payees.push(p);
    problems.push(...checksOf(e, slip).map((x) => ({ id: e.id, name: p.name, ...x })));
    if (!superOnly(e)) w1 += slip.gross - (slip.adds ?? []).reduce((n, a) => n + (offW1(a) ? a.amt : 0), 0) - (slip.final?.free ?? 0);
  }
  return { run, payer, w1: r2(w1), w2: run.tax, payees, problems };
}

/** The report as rows for a spreadsheet: a heading row, then one for each person. */
export function stpReportRows(r: StpReport): (string | number)[][] {
  const codes = STP_PARTS.filter(([k]) => r.payees.some((p) => p.parts.some((x) => x.code === k)));
  return [
    ["Payment date", "First name", "Last name", "Date of birth", "Address", "TFN", "Start date", "End date", "Cessation reason", "Employment basis", "Income type", "Tax treatment", "Gross this pay", "Tax this pay", ...codes.map(([, l]) => `${l} (year to date)`), "Total gross (year to date)", "Tax (year to date)", "Qualifying earnings (year to date)", "Super (year to date)", "Reportable super (year to date)"],
    ...r.payees.map((p) => [
      r.run.pay, p.first, p.last, p.dob, p.address, p.tfn, p.started, p.ended, p.cessation, p.basis, p.income, p.treatment, p.gross, p.tax,
      ...codes.map(([k]) => p.parts.find((x) => x.code === k)?.amt ?? 0),
      p.ytdGross, p.ytdTax, p.ytdOte, p.ytdSuper, p.ytdResc,
    ]),
  ];
}

export const stpReportName = (r: StpReport): string => `stp-report-${r.run.pay}`;
