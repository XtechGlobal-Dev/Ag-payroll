/**
 * A pay in the parts the ATO's Single Touch Payroll Phase 2 report asks for (2026-12-11). Pure. Each payslip keeps
 * its own (`Payslip.stp`), worked out when the run is confirmed; stp-file.ts adds them up for the year.
 *
 * What goes where is the ATO's STP Phase 2 employer reporting guidelines, as read through other sources (the ATO's
 * site refuses automated reading). Family violence leave goes with gross pay: the ATO asks for it to be reported
 * as the payslip shows it, and a payslip must never name it.
 */
import { HOUR_TYPES } from "./award";
import { ALLOWANCE_KINDS, LUMP_E_YEARS, partOfItem } from "./earn-category";
import { isFinalLine, type FinalTax } from "./final-pay";
import type { Computation } from "./types";
import { r2 } from "./format";
import { PRE_TAX_TYPE, payInputsOf } from "./pay-inputs";
import type { Employee, PayAdd, PayItem, PayLine, Payslip, Settings } from "./types";

/** "G" gross and the rest of it taken out: each allowance is "A:" and its type. Sacrifices and deductions stand beside gross. */
export const STP_PARTS: readonly (readonly [string, string])[] = [
  ["G", "Gross"],
  ["OT", "Overtime"],
  ["BC", "Bonuses and commissions"],
  ["LO", "Other paid leave"],
  ["LP", "Paid parental leave"],
  ["LW", "Workers' compensation"],
  ["DF", "Directors' fees"],
  ["LC", "Leave cashed out"],
  ["LU", "Unused leave paid out"],
  ["LS:R", "Lump sum A: unused leave, redundancy or invalidity"],
  ["LS:D", "Lump sum D: redundancy, tax free"],
  ...LUMP_E_YEARS.map((y) => [`LS:E${y}`, `Lump sum E: back pay for ${y - 1}–${String(y).slice(2)}`] as const),
  ["LS:W", "Lump sum W: return to work"],
  ["E:R", "Termination payment: redundancy (code R)"],
  ["E:O", "Termination payment: other (code O)"],
  ...ALLOWANCE_KINDS.map(([k, l]) => [`A:${k}`, `Allowance: ${l.toLowerCase()}`] as const),
  ["SS:S", "Salary sacrifice: super"],
  ["SS:O", "Salary sacrifice: other benefits"],
  ["D:F", "Union and professional fees"],
  ["T:E", "Tax on the termination payment"],
];
/** The parts that add up to the pay. */
export const isEarning = (k: string): boolean => !/^(SS|D|T):/.test(k);

const ALLOWANCE: Record<string, string> = { fa: "A:KN", cold: "A:KN", meal: "A:MD", laundry: "A:LD", car: "A:CD" };
const LEAVE = new Set(["al", "pl", "cl", "lsl"]);

function partOf(x: PayLine, e: Employee, items: readonly PayItem[]): string {
  if (x.kind === "ot") return "OT";
  if (x.kind === "bonus") return "BC";
  if (x.kind === "allow") return ALLOWANCE[x.k.slice(3)] ?? "A:OD";
  // loading that super isn't paid on makes up for overtime that was missed
  if (x.kind === "load") return x.ote ? "LO" : "OT";
  if (/^cash/.test(x.k)) return "LC";
  if (LEAVE.has(x.k)) return "LO";
  if (x.k.startsWith("tpl-")) {
    const l = [...payInputsOf(e).lines, ...(e.once ?? [])].find((t) => `tpl-${t.id}` === x.k);
    const item = items.find((i) => i.id === l?.item);
    if (item) return partOfItem(item);
    if (HOUR_TYPES.find((t) => t.l === l?.type)?.g === "ot") return "OT";
  }
  return "G";
}

/** What a deduction comes under, or "" when the report doesn't ask for it. */
const takenAs = (a: PayAdd): string => (a.kind === "pre" ? (a.fund ? "SS:S" : "SS:O") : a.kind === "post" && a.l.startsWith("Union fees") ? "D:F" : "");

export function stpParts(e: Employee, c: Pick<Computation, "all">, adds: readonly PayAdd[], settings: Pick<Settings, "items">, final: FinalTax | null = null): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (k: string, n: number) => {
    if (k && n) out[k] = r2((out[k] ?? 0) + n);
  };
  for (const x of c.all) if (!final || !isFinalLine(x.k)) put(partOf(x, e, settings.items ?? []), x.amt);
  for (const a of adds) put(takenAs(a), a.amt);
  if (final) {
    put(final.lumpA ? "LS:R" : "LU", final.leave);
    put("LS:D", final.free);
    put("E:R", final.etpR);
    put("E:O", final.etpO);
    put("T:E", final.etpTax);
  }
  return out;
}

/** A payslip's parts; one from before they were kept counts as gross pay. */
export function partsOf(s: Payslip): Record<string, number> {
  if (s.stp) return s.stp;
  const out: Record<string, number> = { G: s.gross };
  for (const a of s.adds ?? []) {
    const k = takenAs(a);
    if (k) out[k] = r2((out[k] ?? 0) + a.amt);
  }
  return out;
}

/** The opening balances' lines, in the same parts. */
export function openingPart(l: { kind: string; type: string }, items: readonly PayItem[] = []): string {
  if (l.kind === "leave") return "LO";
  const item = l.kind === "earn" ? items.find((i) => i.kind === "earn" && i.name === l.type) : undefined;
  if (item) return partOfItem(item);
  if (l.kind === "earn") return HOUR_TYPES.find((t) => t.l === l.type)?.g === "ot" ? "OT" : "G";
  if (l.kind === "ded") return l.type === PRE_TAX_TYPE ? "SS:O" : l.type.startsWith("Union fees") ? "D:F" : "";
  return "";
}
