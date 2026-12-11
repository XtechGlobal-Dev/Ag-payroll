/**
 * What an employee's own page adds to their pay (2026-12-11): the Taxes tab, the pay template's lines, approved
 * leave, public holidays and whether they are a contractor. Pure. The server reads it from their record (`rec`);
 * the pay run screen gets `Employee.pay`, which `stateForBrowser` fills in.
 */
import { r2 } from "./format";
import { AWAITING_DAYS } from "./schedules";
import { tfnCheck } from "./tfn";
import type { Employee, PayInputs, TaxRecord, TemplateLine } from "./types";

/** The employer's own contribution: a super line of this type takes the place of the 12% every employee gets. */
export const SG_TYPE = "Superannuation guarantee (SG)";
/** The one kind of deduction that comes off before tax; the firm's own pay items say so themselves. */
export const PRE_TAX_TYPE = "Other pre-tax deductions";

const NO_TAX: TaxRecord = { exemption: "", variation: false, variationPct: 0, scale: "", scaleDetail: "", offset: 0, extra: 0, loadingSuper: false };

/** `run` is the open pay run's id: what its own payslips paid isn't settled yet. */
export function payInputsOf(e: Employee, run = ""): PayInputs {
  if (e.pay) return e.pay;
  const { employment, tax, template, leave, slips, opening, final, ended } = e.rec ?? {};
  const contractor = employment?.payee === "contractor" ? employment.income || "NON" : "";
  return {
    contractor,
    whm: !contractor && employment?.income === "WHM",
    tax: { ...NO_TAX, extra: e.onboarded?.extraTax ?? 0, ...(e.onboarded?.noTfnReason ? { exemption: exemptionFor(e.onboarded.noTfnReason) } : {}), ...tax },
    taxSaved: !!tax,
    lines: template ?? [],
    leave: (leave?.requests ?? []).filter((r) => r.status === "approved" && !(ended && r.start > ended.on)),
    settled: Object.fromEntries(
      (leave?.requests ?? []).filter((r) => r.late).map((r) => [r.id, r2((slips ?? []).reduce((n, s) => n + (s.run === run ? 0 : (s.leave?.[r.id] ?? 0)), 0))]),
    ),
    holiday: !contractor && employment?.holidays ? employment.holiday : "",
    // until a confirmed pay run has paid it; the open run's own payslip doesn't count
    ...(final && !contractor && !slips?.some((s) => s.run !== run && s.final?.id === final.id) ? { final } : {}),
    paid:
      employment?.income === "WHM" || final
        ? [
            ...(slips ?? []).map((s) => ({ pay: s.pay, amt: s.gross })),
            ...(opening ? [{ pay: opening.date, amt: opening.lines.filter((l) => l.kind === "earn" || l.kind === "leave").reduce((n, l) => n + l.amount, 0) }] : []),
          ]
        : [],
    pays: (slips ?? []).filter((s) => s.run !== run).map((s) => ({ start: s.start, taxable: s.taxable ?? r2(s.gross - (s.adds ?? []).reduce((n, a) => n + (a.kind === "pre" ? a.amt : 0), 0)), tax: r2(s.tax - (s.final?.tax ?? 0)), ...(s.extra ? { extra: true } : {}) })),
  };
}

/** The pay template's lines this pay has: the ones taken off its payslip are left out. */
export const keptLines = (e: Employee, lines: readonly TemplateLine[]): TemplateLine[] => lines.filter((l) => !e.skip?.includes(l.id));

/** Self-onboarding's reason for no TFN (it keeps the words), as the Taxes tab's exemption. */
const exemptionFor = (words: string): string => (/waiting/i.test(words) ? "awaiting" : /pension/i.test(words) ? "pensioner" : "notquoted");

/** Their age on a day, or null when there is no date of birth on file. */
function ageAt(e: Employee, day: string): number | null {
  const dob = e.personal?.dob ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !day) return null;
  return +day.slice(0, 4) - +dob.slice(0, 4) - (day.slice(5) < dob.slice(5) ? 1 : 0);
}

/**
 * No TFN on file, but a reason the law takes as one: a pension (ITAA 1936 s 202EA), or applied for within the last
 * 28 days (s 202CB). "under18" is nothing withheld up to a limit a pay, checked against their date of birth.
 * `pay` is the pay day. "" when the no-TFN rate applies.
 */
export function tfnExcuse(e: Employee, pay = ""): "" | "pensioner" | "awaiting" | "under18" {
  if (tfnCheck(e.tfn).s !== "none") return "";
  const { exemption, exemptOn } = payInputsOf(e).tax;
  if (exemption === "pensioner") return "pensioner";
  if (exemption === "awaiting") {
    const late = pay && exemptOn && (Date.parse(pay) - Date.parse(exemptOn)) / 86_400_000 > AWAITING_DAYS;
    return late ? "" : "awaiting";
  }
  if (exemption === "under18") return (ageAt(e, pay) ?? 0) >= 18 ? "" : "under18";
  return "";
}
/** No valid TFN, and their page says why: nothing for the pay run to ask about. */
export const tfnExcused = (e: Employee, pay = ""): boolean => tfnExcuse(e, pay) !== "";

