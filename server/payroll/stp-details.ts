import { employmentOf, PAYEE_INCOME, taxRecordOf, TFN_EXEMPTIONS } from "./employee-tabs";
import type { PayeeType } from "./invite";
import { NO_TFN_REASONS } from "./onboard";
import { taxScaleFor } from "./payg";
import { reopenFor, setEmployeeActive } from "./roster";
import { maskTfn, tfnCheck, tfnDigits } from "./tfn";
import type { AppState, Employee } from "./types";

/**
 * "Update employee details for Single Touch Payroll Phase 2" (`/o/[clientId]/employees/[employeeId]/update`; user
 * request 2026-12-10, from a capture of Xero's page: "ours isn't right on Update, fix it"): what the Update page
 * asks, checked and saved here.
 *
 * **It keeps nothing of its own.** What it asks is also on the employee's Employment and Taxes tabs
 * (`employee-tabs.ts`), so it reads and writes their record (`Employee.rec.employment`, `Employee.rec.tax`) and
 * chooses from their lists (`PAYEE_INCOME`, `TFN_EXEMPTIONS`): the page and the tabs always agree. Before the
 * tabs were merged in (2026-12-10) it kept `Employee.payee` and `Employee.income`; `upgradeState` moves those over.
 *
 * - Employment type: Employee or Contractor. As on the Employment tab, a contractor is left out of pay runs
 *   (Payroll has no contractor payments), and someone in the pay run can't be made one.
 * - Income type: from the chosen employment type's list. "Set" means a Save has put one on file: until then the
 *   tabs show Salary and wages, and the list still asks for it.
 * - TFN or TFN exemption: a typed TFN must pass the ATO's check; a blank keeps the one on file (the page never
 *   receives it). One or the other, never both. Here an exemption is refused while a TFN is on file; the Taxes tab
 *   is where a TFN is taken off.
 * - Tax scale type: only "Regular" (ATO Schedule 1), which is what the tax figures use. Which of its scales
 *   applies is still worked out from the TFN declaration (`taxScaleFor`), so nothing is saved for it.
 */
export const TAX_SCALE_TYPES: readonly { code: string; label: string }[] = [{ code: "regular", label: "Regular" }];

export const STP_FIELDS = ["payee", "income", "tfn", "exemption", "scale"] as const;

export interface StpInput {
  payee: PayeeType;
  /** Income type code, from that employment type's list (`PAYEE_INCOME`). */
  income: string;
  /** 9 digits that pass the check; "" keeps what is on file. */
  tfn: string;
  /** Why there is no TFN (a code of `TFN_EXEMPTIONS`); "" for none. */
  exemption: string;
}

export type StpCheck = { ok: true; input: StpInput } | { ok: false; fieldErrors: Record<string, string[]> };

/** Why someone said they have no TFN when onboarding themselves (`NO_TFN_REASONS`'s codes), as the exemption list's code. */
const ONBOARD_EXEMPTION: Record<string, string> = { waiting: "awaiting", pension: "pensioner", declined: "notquoted" };

/** The TFN exemption on an employee's file as the list's code; "" when there is none (or they have a TFN). */
export function exemptionOf(e: Pick<Employee, "tfn" | "onboarded" | "rec">): string {
  if (e.tfn) return "";
  const kept = e.rec?.tax?.exemption;
  if (kept) return kept;
  // self-onboarding keeps the reason as its words; one that is no longer in its list reads as "not quoted"
  const words = e.onboarded?.noTfnReason;
  if (!words) return "";
  return ONBOARD_EXEMPTION[NO_TFN_REASONS.find((r) => r[1] === words)?.[0] ?? ""] ?? "notquoted";
}

/** The income type a Save has put on their file; "" until then (the tabs show Salary and wages meanwhile). */
export function incomeSetOf(e: Pick<Employee, "rec">): string {
  const kept = e.rec?.employment;
  return kept && PAYEE_INCOME[kept.payee === "contractor" ? "contractor" : "employee"].some(([code]) => code === kept.income) ? kept.income : "";
}

/**
 * Check the Update page's form against the employee it is for. Field names are the form's inputs (`STP_FIELDS`).
 * `inRun`: they are in the pay run, so they can't be made a contractor.
 */
export function checkStpDetails(raw: Record<string, unknown>, e: Pick<Employee, "name" | "tfn" | "onboarded">, inRun = false): StpCheck {
  const errors: Record<string, string[]> = {};
  const payeeRaw = String(raw.payee ?? "");
  const payee: PayeeType = payeeRaw === "contractor" ? "contractor" : "employee";
  const income = String(raw.income ?? "");
  const tfn = tfnDigits(String(raw.tfn ?? "").slice(0, 20));
  const exemption = String(raw.exemption ?? "");
  const scale = String(raw.scale ?? "");

  if (payeeRaw !== "employee" && payeeRaw !== "contractor") errors.payee = ["Choose the employment type."];
  else if (payee === "contractor" && inRun) errors.payee = [`${e.name || "This employee"} is in the pay run, and pay runs can't pay contractors. Take them out of it on the pay run screen first.`];
  if (!PAYEE_INCOME[payee].some(([code]) => code === income)) errors.income = ["Choose an income type."];
  if (exemption && !TFN_EXEMPTIONS.some(([code]) => code === exemption)) errors.exemption = ["Choose from the list."];
  else if (tfn && exemption) errors.exemption = ["Give a TFN or an exemption, not both."];
  else if (tfn && tfnCheck(tfn).s !== "ok") errors.tfn = ["That TFN is not valid. It has 9 digits and must pass the ATO check-digit test."];
  else if (exemption && e.tfn) errors.exemption = ["Their TFN is on file, so no exemption applies."];
  else if (!tfn && !exemption && !e.tfn) errors.tfn = ["Enter their TFN, or choose a TFN exemption."];
  if (!TAX_SCALE_TYPES.some((t) => t.code === scale)) errors.scale = ["Choose a tax scale type."];

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, input: { payee, income, tfn, exemption } };
}

/**
 * Save the checked Update page onto the employee's record, the one their Employment and Taxes tabs keep. A new TFN
 * changes their tax, so they are un-confirmed in an open pay run, which goes back to draft (`reopened`). A
 * contractor is left out of new pay runs (`leftOut`: they were included until now). Null when the id is not on file.
 */
export function applyStpDetails(state: AppState, id: string, input: StpInput): { employee: Employee; reopened: boolean; leftOut: boolean } | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  const was = employmentOf(e);
  const contractor = input.payee === "contractor";
  const employment = {
    ...was,
    payee: input.payee,
    income: input.income,
    // what only one income type has goes with it, as on the Employment tab
    country: input.income === "WHM" ? was.country : "",
    abn: input.income === "NON" ? was.abn : "",
    holiday: contractor ? "" : was.holiday,
    holidays: contractor ? false : was.holidays,
  };
  let tax = e.rec?.tax;
  let taxChanged = false;
  if (input.tfn) {
    taxChanged = e.tfn !== input.tfn;
    e.tfn = input.tfn;
    if (tax?.exemption) tax = { ...tax, exemption: "" };
  } else if (input.exemption) {
    tax = { ...taxRecordOf(e), exemption: input.exemption };
  }
  // the reason given at self-onboarding is answered here now, by the TFN or by the exemption
  if ((input.tfn || input.exemption) && e.onboarded?.noTfnReason) {
    const { noTfnReason: _answered, ...rest } = e.onboarded;
    if (Object.keys(rest).length) e.onboarded = rest;
    else delete e.onboarded;
  }
  e.rec = { ...e.rec, employment, ...(tax ? { tax } : {}) };
  const leftOut = contractor && e.inc !== false;
  if (leftOut) setEmployeeActive(state, id, false);
  return { employee: e, reopened: taxChanged && reopenFor(state, id), leftOut };
}

/** What the Update page starts from. The TFN never leaves the server: only its mask does. */
export interface StpForm {
  id: string;
  name: string;
  payee: PayeeType;
  /** "" until an income type has been saved for them. */
  income: string;
  /** "••• ••• 782", or "" when no TFN is on file. */
  tfnMask: string;
  exemption: string;
  /** The scale the tax figures use for them today, and why ("Scale 2", "Claims the tax-free threshold"). */
  scale: string;
  scaleWhy: string;
  /** A special schedule they answered when onboarding themselves (not used by the figures); "" for none. */
  special: string;
}

export function stpFormOf(state: AppState, id: string): StpForm | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  const scale = taxScaleFor(e);
  return {
    id: e.id,
    name: e.name || "Unnamed employee",
    payee: payeeOf(e),
    income: incomeSetOf(e),
    tfnMask: e.tfn ? maskTfn(e.tfn) : "",
    exemption: exemptionOf(e),
    scale: scale.name,
    scaleWhy: scale.why,
    special: e.onboarded?.work ?? "",
  };
}

/** The employment type on an employee's file: an employee unless the Update page or the Employment tab said contractor. */
export const payeeOf = (e: Pick<Employee, "rec">): PayeeType => (e.rec?.employment?.payee === "contractor" ? "contractor" : "employee");

/** A saved income type's name for an employee's file ("Salary and wages"); "" when none is set. */
export const incomeNameOf = (e: Pick<Employee, "rec">): string => {
  const code = incomeSetOf(e);
  return PAYEE_INCOME[payeeOf(e)].find(([c]) => c === code)?.[1] ?? "";
};
