/**
 * What a pay item of the firm's own is to the ATO (2026-12-11, from Xero's earnings categories): the part of the
 * STP report it goes under (stp-codes.ts). Pure. Pay for leaving (redundancy, termination payments, unused leave) is
 * not among them: End employment works that out, with its own tax.
 *
 * Only the report and where super starts follow from it: PAYG is worked out on it with the rest of the pay.
 */
import type { EarnCategory, PayItem } from "./types";

export interface EarnCategoryInfo {
  k: EarnCategory;
  label: string;
  /** What it is for, under the list. */
  line: string;
  /** Super is usually paid on it: how the tick starts. */
  ote: boolean;
}
export const EARN_CATEGORIES: readonly EarnCategoryInfo[] = [
  { k: "ord", label: "Ordinary time earnings", line: "Pay for ordinary hours, reported as gross pay.", ote: true },
  { k: "ot", label: "Overtime earnings", line: "Pay for hours outside ordinary hours.", ote: false },
  { k: "allow", label: "Allowance", line: "Each kind of allowance is reported on its own.", ote: true },
  { k: "bonus", label: "Bonuses and commissions", line: "Bonuses, commissions and incentives.", ote: true },
  { k: "dir", label: "Directors' fees", line: "Fees for being a director of the business.", ote: true },
  { k: "ppl", label: "Paid parental leave", line: "Parental leave the business pays, or pays for the government.", ote: false },
  { k: "wc", label: "Workers' compensation", line: "Compensation for hours they didn't work.", ote: false },
  { k: "lumpe", label: "Lump sum E", line: "Back pay for an earlier financial year. Tax comes off with the rest of their pay, so it may be more than they owe: check it on the payslip.", ote: true },
  { k: "lumpw", label: "Lump sum W", line: "A payment for going back to work, such as one that ends a strike.", ote: false },
];
/** The ATO's kinds of allowance. */
export const ALLOWANCE_KINDS: readonly (readonly [string, string])[] = [
  ["CD", "Cents per kilometre"],
  ["AD", "Award transport payments"],
  ["LD", "Laundry"],
  ["MD", "Overtime meals"],
  ["RD", "Travel and accommodation"],
  ["TD", "Tools"],
  ["KN", "Tasks"],
  ["QN", "Qualifications and certificates"],
  ["OD", "Other"],
];
/** The years back pay can be for, by the year each ends: "2025" is 2024–25. */
export const LUMP_E_YEARS: readonly number[] = Array.from({ length: 35 }, (_, i) => 2015 + i);
export const lumpYearLabel = (end: string): string => `${+end - 1}–${end.slice(2)}`;

/** A pay item's category; one from before they were asked for has the one its settings meant. */
export const earnCategoryOf = (x: Pick<PayItem, "as" | "how" | "ote" | "tax">): EarnCategory => x.as ?? (x.how === "multiple" && !x.ote ? "ot" : !x.tax ? "allow" : "ord");
export const earnCategory = (k: string): EarnCategoryInfo | undefined => EARN_CATEGORIES.find((c) => c.k === k);

/** "Allowance, laundry". */
export function categoryWords(x: PayItem): string {
  const k = earnCategoryOf(x);
  const more = k === "allow" ? ALLOWANCE_KINDS.find(([a]) => a === (x.sub ?? "OD"))?.[1].toLowerCase() : k === "lumpe" && x.sub ? lumpYearLabel(x.sub) : "";
  return [earnCategory(k)?.label, more].filter(Boolean).join(", ");
}

/** The part of the report it goes under. */
export function partOfItem(x: PayItem): string {
  switch (earnCategoryOf(x)) {
    case "ot": return "OT";
    case "allow": return `A:${x.sub ?? "OD"}`;
    case "bonus": return "BC";
    case "dir": return "DF";
    case "ppl": return "LP";
    case "wc": return "LW";
    case "lumpe": return x.sub ? `LS:E${x.sub}` : "G";
    case "lumpw": return "LS:W";
    default: return "G";
  }
}

/** The category sent for an earnings pay item, or what is wrong with it. `today` (ISO) says which years are over. */
export function readCategory(d: { as?: unknown; sub?: unknown }, today: string): { as: EarnCategory; sub?: string } | { errors: Record<string, string[]> } {
  const c = earnCategory(String(d.as ?? ""));
  if (!c) return { errors: { as: ["Choose an earnings category."] } };
  const sub = String(d.sub ?? "");
  if (c.k === "allow") return ALLOWANCE_KINDS.some(([k]) => k === sub) ? { as: c.k, sub } : { errors: { sub: ["Choose the kind of allowance."] } };
  if (c.k === "lumpe") {
    const now = +today.slice(0, 4) + (today.slice(5, 7) >= "07" ? 1 : 0);
    return LUMP_E_YEARS.includes(+sub) && +sub < now ? { as: c.k, sub } : { errors: { sub: ["Choose the financial year it was for."] } };
  }
  return { as: c.k };
}
