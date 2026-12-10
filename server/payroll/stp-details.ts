import { INCOME_TYPES, type PayeeType } from "./invite";
import { NO_TFN_REASONS } from "./onboard";
import { taxScaleFor } from "./payg";
import { reopenFor } from "./roster";
import { maskTfn, tfnCheck, tfnDigits } from "./tfn";
import type { AppState, Employee } from "./types";

/**
 * "Update employee details for Single Touch Payroll Phase 2" (`/o/[clientId]/employees/[employeeId]/update`; user
 * request 2026-12-10, from a capture of Xero's page: "ours isn't right on Update, fix it"): what the Update page
 * asks, checked and saved here.
 *
 * Real data in Xero's places:
 * - Employment type: Employee or Contractor, kept on the file as `Employee.payee` (user request 2026-12-10: "some
 *   things are switched off on Update, let them change everything"; before that a contractor was refused). It is
 *   a record only: pay runs, tax and super still treat everyone as an employee.
 * - Income type: the STP Phase 2 code from the chosen employment type's list (`INCOME_TYPES`), kept on the file as
 *   `Employee.income`. Nothing uses it yet: Payroll has no STP reporting.
 * - TFN or TFN exemption: a typed TFN must pass the ATO's check; a blank keeps the one on file (the page never
 *   receives it). An exemption is why someone has no TFN, kept where self-onboarding keeps it
 *   (`Employee.onboarded.noTfnReason`, as its words). One or the other, never both.
 * - Tax scale type: only "Regular" (ATO Schedule 1), which is what the tax figures use. Which of its scales
 *   applies is still worked out from the TFN declaration (`taxScaleFor`), so nothing is saved for it.
 */
export const TFN_EXEMPTIONS: readonly { code: string; label: string }[] = [
  { code: "declined", label: "No TFN quoted" },
  { code: "waiting", label: "TFN pending" },
  { code: "pension", label: "Pensioner" },
];
export const TAX_SCALE_TYPES: readonly { code: string; label: string }[] = [{ code: "regular", label: "Regular" }];

export const STP_FIELDS = ["payee", "income", "tfn", "exemption", "scale"] as const;

export interface StpInput {
  payee: PayeeType;
  /** STP Phase 2 income type code, from that employment type's list. */
  income: string;
  /** 9 digits that pass the check; "" keeps what is on file. */
  tfn: string;
  /** Why there is no TFN ("declined", "waiting", "pension"); "" for none. */
  exemption: string;
}

export type StpCheck = { ok: true; input: StpInput } | { ok: false; fieldErrors: Record<string, string[]> };

const reasonWords = (code: string): string => NO_TFN_REASONS.find((r) => r[0] === code)?.[1] ?? "";

/** The exemption on an employee's file as the list's code; "" when there is none (or they have a TFN). */
export function exemptionOf(e: Pick<Employee, "tfn" | "onboarded">): string {
  if (e.tfn) return "";
  const words = e.onboarded?.noTfnReason;
  return (words && NO_TFN_REASONS.find((r) => r[1] === words)?.[0]) || "";
}

/** Check the Update page's form against the employee it is for. Field names are the form's inputs (`STP_FIELDS`). */
export function checkStpDetails(raw: Record<string, unknown>, e: Pick<Employee, "tfn" | "onboarded">): StpCheck {
  const errors: Record<string, string[]> = {};
  const payeeRaw = String(raw.payee ?? "");
  const payee: PayeeType = payeeRaw === "contractor" ? "contractor" : "employee";
  const income = String(raw.income ?? "");
  const tfn = tfnDigits(String(raw.tfn ?? "").slice(0, 20));
  const exemption = String(raw.exemption ?? "");
  const scale = String(raw.scale ?? "");

  if (payeeRaw !== "employee" && payeeRaw !== "contractor") errors.payee = ["Choose the employment type."];
  if (!INCOME_TYPES[payee].some((t) => t.code === income)) errors.income = ["Choose an income type."];
  if (exemption && !TFN_EXEMPTIONS.some((x) => x.code === exemption)) errors.exemption = ["Choose from the list."];
  else if (tfn && exemption) errors.exemption = ["Give a TFN or an exemption, not both."];
  else if (tfn && tfnCheck(tfn).s !== "ok") errors.tfn = ["That TFN is not valid. It has 9 digits and must pass the ATO check-digit test."];
  else if (exemption && e.tfn) errors.exemption = ["Their TFN is on file, so no exemption applies."];
  else if (!tfn && !exemption && !e.tfn) errors.tfn = ["Enter their TFN, or choose a TFN exemption."];
  if (!TAX_SCALE_TYPES.some((t) => t.code === scale)) errors.scale = ["Choose a tax scale type."];

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, input: { payee, income, tfn, exemption } };
}

/**
 * Save the checked Update page onto the employee. A new TFN changes their tax, so they are un-confirmed in an open
 * pay run, which goes back to draft (`reopened`). Null when the id is not on file.
 */
export function applyStpDetails(state: AppState, id: string, input: StpInput): { employee: Employee; reopened: boolean } | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  if (input.payee === "contractor") e.payee = "contractor";
  else delete e.payee;
  e.income = input.income;
  let taxChanged = false;
  if (input.tfn) {
    taxChanged = e.tfn !== input.tfn;
    e.tfn = input.tfn;
    if (e.onboarded) {
      delete e.onboarded.noTfnReason;
      if (!Object.keys(e.onboarded).length) delete e.onboarded;
    }
  } else if (input.exemption) {
    e.onboarded = { ...e.onboarded, noTfnReason: reasonWords(input.exemption) };
  }
  return { employee: e, reopened: taxChanged && reopenFor(state, id) };
}

/** What the Update page starts from. The TFN never leaves the server: only its mask does. */
export interface StpForm {
  id: string;
  name: string;
  payee: PayeeType;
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
  const payee = payeeOf(e);
  return {
    id: e.id,
    name: e.name || "Unnamed employee",
    payee,
    income: INCOME_TYPES[payee].some((t) => t.code === e.income) ? (e.income ?? "") : "",
    tfnMask: e.tfn ? maskTfn(e.tfn) : "",
    exemption: exemptionOf(e),
    scale: scale.name,
    scaleWhy: scale.why,
    special: e.onboarded?.work ?? "",
  };
}

/** The employment type on an employee's file: an employee unless the Update page said contractor. */
export const payeeOf = (e: Pick<Employee, "payee">): PayeeType => (e.payee === "contractor" ? "contractor" : "employee");

/** An income type's name for an employee's file ("Salary and wages"), from their employment type's list; "" when none is set. */
export const incomeNameOf = (e: Pick<Employee, "income" | "payee">): string => INCOME_TYPES[payeeOf(e)].find((t) => t.code === e.income)?.label ?? "";
